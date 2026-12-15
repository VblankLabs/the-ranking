use crate::api::ApiState;
use keyring::Entry;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use tauri::Manager;

const SERVICE: &str = "com.vblanklabs.the-ranking";
const TMDB_KEY: &str = "tmdb-api-key";
const RAWG_KEY: &str = "rawg-api-key";
const IGDB_ID: &str = "igdb-client-id";
const IGDB_SECRET: &str = "igdb-client-secret";
const FALLBACK_FILENAME: &str = "credentials.json";

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CredentialStatus {
    pub tmdb_configured: bool,
    pub rawg_configured: bool,
    pub igdb_configured: bool,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CredentialUpdates {
    pub tmdb_key: Option<String>,
    pub rawg_key: Option<String>,
    pub igdb_client_id: Option<String>,
    pub igdb_client_secret: Option<String>,
}

fn entry(account: &str) -> Result<Entry, String> {
    Entry::new(SERVICE, account).map_err(|error| format!("Credential store error: {error}"))
}

fn fallback_path(app: &tauri::AppHandle) -> Option<PathBuf> {
    app.path()
        .app_data_dir()
        .ok()
        .map(|dir| dir.join(FALLBACK_FILENAME))
}

fn read_fallback_map(path: &Path) -> HashMap<String, String> {
    fs::read_to_string(path)
        .ok()
        .and_then(|raw| serde_json::from_str::<HashMap<String, String>>(&raw).ok())
        .unwrap_or_default()
}

fn write_fallback_map(path: &Path, map: &HashMap<String, String>) -> Result<(), String> {
    if map.is_empty() {
        if path.exists() {
            let _ = fs::remove_file(path);
        }
        return Ok(());
    }
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)
            .map_err(|error| format!("Could not create credential dir: {error}"))?;
    }
    let json = serde_json::to_string_pretty(map)
        .map_err(|error| format!("Could not serialize credentials: {error}"))?;
    let tmp = path.with_extension("json.tmp");
    fs::write(&tmp, json).map_err(|error| format!("Could not write credentials: {error}"))?;

    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(&tmp, fs::Permissions::from_mode(0o600));
    }

    if path.exists() {
        let _ = fs::remove_file(path);
    }
    fs::rename(&tmp, path).map_err(|error| format!("Could not finalize credentials: {error}"))
}

fn keyring_get(account: &str) -> Option<String> {
    entry(account)
        .ok()
        .and_then(|e| e.get_password().ok())
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
}

fn keyring_set_verified(account: &str, value: &str) -> Result<(), String> {
    let e = entry(account)?;
    e.set_password(value)
        .map_err(|error| format!("Could not save credential: {error}"))?;
    match e.get_password() {
        Ok(read_back) if read_back.trim() == value => Ok(()),
        Ok(_) => Err("Credential verification mismatch in OS keyring".to_string()),
        Err(error) => Err(format!("Credential did not persist in OS keyring: {error}")),
    }
}

pub fn get_secret(account: &str, app: &tauri::AppHandle) -> Result<String, String> {
    if let Some(value) = keyring_get(account) {
        return Ok(value);
    }
    if let Some(path) = fallback_path(app) {
        if let Some(value) = read_fallback_map(&path)
            .get(account)
            .map(|v| v.trim().to_string())
            .filter(|v| !v.is_empty())
        {
            return Ok(value);
        }
    }
    Err("Credential is not configured".to_string())
}

fn has_secret(account: &str, app: &tauri::AppHandle) -> bool {
    get_secret(account, app).is_ok()
}

fn set_if_present(
    account: &str,
    value: Option<String>,
    app: &tauri::AppHandle,
) -> Result<(), String> {
    if let Some(value) = value {
        let value = value.trim();
        if !value.is_empty() {
            match keyring_set_verified(account, value) {
                Ok(()) => {
                    // Remove any stale fallback copy now that OS keyring holds it
                    if let Some(path) = fallback_path(app) {
                        if path.exists() {
                            let mut map = read_fallback_map(&path);
                            if map.remove(account).is_some() {
                                let _ = write_fallback_map(&path, &map);
                            }
                        }
                    }
                }
                Err(keyring_err) => {
                    // Fallback to local app-data file if OS keyring daemon is unavailable
                    let path = fallback_path(app).ok_or(keyring_err)?;
                    let mut map = read_fallback_map(&path);
                    map.insert(account.to_string(), value.to_string());
                    write_fallback_map(&path, &map)?;
                }
            }
        }
    }
    Ok(())
}

#[tauri::command]
pub fn credential_status(app: tauri::AppHandle) -> CredentialStatus {
    CredentialStatus {
        tmdb_configured: has_secret(TMDB_KEY, &app),
        rawg_configured: has_secret(RAWG_KEY, &app),
        igdb_configured: has_secret(IGDB_ID, &app) && has_secret(IGDB_SECRET, &app),
    }
}

#[tauri::command]
pub fn save_api_credentials(
    updates: CredentialUpdates,
    api_state: tauri::State<'_, ApiState>,
    app: tauri::AppHandle,
) -> Result<CredentialStatus, String> {
    let igdb_changed = updates.igdb_client_id.is_some() || updates.igdb_client_secret.is_some();
    set_if_present(TMDB_KEY, updates.tmdb_key, &app)?;
    set_if_present(RAWG_KEY, updates.rawg_key, &app)?;
    set_if_present(IGDB_ID, updates.igdb_client_id, &app)?;
    set_if_present(IGDB_SECRET, updates.igdb_client_secret, &app)?;
    if igdb_changed {
        api_state.invalidate_token_cache();
    }
    Ok(credential_status(app))
}

#[tauri::command]
pub fn clear_api_credentials(
    provider: String,
    api_state: tauri::State<'_, ApiState>,
    app: tauri::AppHandle,
) -> Result<CredentialStatus, String> {
    let accounts: &[&str] = match provider.as_str() {
        "tmdb" => &[TMDB_KEY],
        "rawg" => &[RAWG_KEY],
        "igdb" => &[IGDB_ID, IGDB_SECRET],
        _ => return Err("Unknown credential provider".to_string()),
    };

    for account in accounts {
        if let Ok(e) = entry(account) {
            let _ = e.delete_credential();
        }
    }

    if let Some(path) = fallback_path(&app) {
        if path.exists() {
            let mut map = read_fallback_map(&path);
            let mut changed = false;
            for account in accounts {
                if map.remove(*account).is_some() {
                    changed = true;
                }
            }
            if changed {
                let _ = write_fallback_map(&path, &map);
            }
        }
    }

    if provider == "igdb" {
        api_state.invalidate_token_cache();
    }
    Ok(credential_status(app))
}

pub fn tmdb_key(app: &tauri::AppHandle) -> Result<String, String> {
    get_secret(TMDB_KEY, app).map_err(|_| "Configura la API key de TMDB en Ajustes".to_string())
}

pub fn rawg_key(app: &tauri::AppHandle) -> Result<String, String> {
    get_secret(RAWG_KEY, app).map_err(|_| "Configura la API key de RAWG en Ajustes".to_string())
}

pub fn igdb_credentials(app: &tauri::AppHandle) -> Result<(String, String), String> {
    let id = get_secret(IGDB_ID, app)
        .map_err(|_| "Configura las credenciales de IGDB en Ajustes".to_string())?;
    let secret = get_secret(IGDB_SECRET, app)
        .map_err(|_| "Configura las credenciales de IGDB en Ajustes".to_string())?;
    Ok((id, secret))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    #[test]
    fn fallback_file_roundtrips_credentials() {
        let stamp = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let path = std::env::temp_dir()
            .join(format!("the-ranking-cred-test-{stamp}"))
            .join(FALLBACK_FILENAME);

        let mut map = HashMap::new();
        map.insert(IGDB_ID.to_string(), "test-client-id".to_string());
        write_fallback_map(&path, &map).expect("write fallback");

        let loaded = read_fallback_map(&path);
        assert_eq!(
            loaded.get(IGDB_ID).map(String::as_str),
            Some("test-client-id")
        );

        let _ = fs::remove_dir_all(path.parent().unwrap());
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn windows_native_keyring_persists_and_reads_back() {
        let account = "the-ranking-unit-test-probe";
        let secret = "probe-secret-value-123";
        keyring_set_verified(account, secret).expect("Windows Credential Manager should persist");
        assert_eq!(keyring_get(account).as_deref(), Some(secret));
        let _ = entry(account).and_then(|e| {
            e.delete_credential()
                .map_err(|err| format!("cleanup failed: {err}"))
        });
    }
}
