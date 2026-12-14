use crate::api::ApiState;
use keyring::Entry;
use serde::{Deserialize, Serialize};

const SERVICE: &str = "com.vblanklabs.the-ranking";
const TMDB_KEY: &str = "tmdb-api-key";
const RAWG_KEY: &str = "rawg-api-key";
const IGDB_ID: &str = "igdb-client-id";
const IGDB_SECRET: &str = "igdb-client-secret";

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

pub fn get_secret(account: &str) -> Result<String, String> {
    entry(account)?
        .get_password()
        .map_err(|_| "Credential is not configured".to_string())
}

fn has_secret(account: &str) -> bool {
    get_secret(account)
        .map(|value| !value.trim().is_empty())
        .unwrap_or(false)
}

fn set_if_present(account: &str, value: Option<String>) -> Result<(), String> {
    if let Some(value) = value {
        let value = value.trim();
        if !value.is_empty() {
            entry(account)?
                .set_password(value)
                .map_err(|error| format!("Could not save credential: {error}"))?;
        }
    }
    Ok(())
}

#[tauri::command]
pub fn credential_status() -> CredentialStatus {
    CredentialStatus {
        tmdb_configured: has_secret(TMDB_KEY),
        rawg_configured: has_secret(RAWG_KEY),
        igdb_configured: has_secret(IGDB_ID) && has_secret(IGDB_SECRET),
    }
}

#[tauri::command]
pub fn save_api_credentials(
    updates: CredentialUpdates,
    api_state: tauri::State<'_, ApiState>,
) -> Result<CredentialStatus, String> {
    let igdb_changed = updates.igdb_client_id.is_some() || updates.igdb_client_secret.is_some();
    set_if_present(TMDB_KEY, updates.tmdb_key)?;
    set_if_present(RAWG_KEY, updates.rawg_key)?;
    set_if_present(IGDB_ID, updates.igdb_client_id)?;
    set_if_present(IGDB_SECRET, updates.igdb_client_secret)?;
    if igdb_changed {
        api_state.invalidate_token_cache();
    }
    Ok(credential_status())
}

#[tauri::command]
pub fn clear_api_credentials(
    provider: String,
    api_state: tauri::State<'_, ApiState>,
) -> Result<CredentialStatus, String> {
    let accounts: &[&str] = match provider.as_str() {
        "tmdb" => &[TMDB_KEY],
        "rawg" => &[RAWG_KEY],
        "igdb" => &[IGDB_ID, IGDB_SECRET],
        _ => return Err("Unknown credential provider".to_string()),
    };

    for account in accounts {
        if let Ok(entry) = entry(account) {
            let _ = entry.delete_credential();
        }
    }
    if provider == "igdb" {
        api_state.invalidate_token_cache();
    }
    Ok(credential_status())
}

pub fn tmdb_key() -> Result<String, String> {
    get_secret(TMDB_KEY).map_err(|_| "Configura la API key de TMDB en Ajustes".to_string())
}

pub fn rawg_key() -> Result<String, String> {
    get_secret(RAWG_KEY).map_err(|_| "Configura la API key de RAWG en Ajustes".to_string())
}

pub fn igdb_credentials() -> Result<(String, String), String> {
    let id = get_secret(IGDB_ID)
        .map_err(|_| "Configura las credenciales de IGDB en Ajustes".to_string())?;
    let secret = get_secret(IGDB_SECRET)
        .map_err(|_| "Configura las credenciales de IGDB en Ajustes".to_string())?;
    Ok((id, secret))
}
