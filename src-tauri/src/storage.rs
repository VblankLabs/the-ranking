use std::fs;
use std::path::{Path, PathBuf};
use tauri::Manager;

const STATE_FILE: &str = "app-state.json";
const MAX_STATE_BYTES: usize = 25 * 1024 * 1024;

fn state_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let directory = app
        .path()
        .app_data_dir()
        .map_err(|error| format!("App data directory error: {error}"))?;
    fs::create_dir_all(&directory)
        .map_err(|error| format!("Could not create app data directory: {error}"))?;
    Ok(directory.join(STATE_FILE))
}

fn read_valid_json(path: &Path) -> Option<String> {
    let contents = fs::read_to_string(path).ok()?;
    serde_json::from_str::<serde_json::Value>(&contents).ok()?;
    Some(contents)
}

fn load_state_with_fallback(path: &Path) -> Result<Option<String>, String> {
    let backup = path.with_extension("json.bak");
    if path.exists() {
        if let Some(valid) = read_valid_json(path) {
            return Ok(Some(valid));
        }
        // Primary exists but is corrupted or unreadable; try backup
        if backup.exists() {
            if let Some(recovered) = read_valid_json(&backup) {
                let _ = fs::copy(&backup, path);
                return Ok(Some(recovered));
            }
        }
        return Err("App data file is corrupted and no valid backup was found".to_string());
    }

    if backup.exists() {
        if let Some(recovered) = read_valid_json(&backup) {
            let _ = fs::copy(&backup, path);
            return Ok(Some(recovered));
        }
    }

    Ok(None)
}

#[tauri::command]
pub fn load_app_state(app: tauri::AppHandle) -> Result<Option<String>, String> {
    let path = state_path(&app)?;
    load_state_with_fallback(&path)
}

#[tauri::command]
pub fn save_app_state(contents: String, app: tauri::AppHandle) -> Result<(), String> {
    if contents.len() > MAX_STATE_BYTES {
        return Err("App data exceeds the 25 MB safety limit".to_string());
    }
    serde_json::from_str::<serde_json::Value>(&contents)
        .map_err(|error| format!("Refusing to save invalid JSON: {error}"))?;

    let path = state_path(&app)?;
    let temporary = path.with_extension("json.tmp");
    let backup = path.with_extension("json.bak");
    fs::write(&temporary, contents)
        .map_err(|error| format!("Could not write app data: {error}"))?;

    if path.exists() {
        let _ = fs::copy(&path, &backup);
        fs::remove_file(&path).map_err(|error| format!("Could not replace app data: {error}"))?;
    }
    fs::rename(temporary, path).map_err(|error| format!("Could not finalize app data: {error}"))
}

#[tauri::command]
pub fn remove_app_state(app: tauri::AppHandle) -> Result<(), String> {
    let path = state_path(&app)?;
    let backup = path.with_extension("json.bak");
    if path.exists() {
        fs::remove_file(&path).map_err(|error| format!("Could not remove app data: {error}"))?;
    }
    if backup.exists() {
        let _ = fs::remove_file(&backup);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::load_state_with_fallback;
    use std::fs;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn temp_state_path(label: &str) -> std::path::PathBuf {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let dir = std::env::temp_dir().join(format!("the-ranking-test-{label}-{nanos}"));
        fs::create_dir_all(&dir).unwrap();
        dir.join("app-state.json")
    }

    #[test]
    fn recovers_from_backup_when_primary_missing() {
        let path = temp_state_path("missing");
        let backup = path.with_extension("json.bak");
        fs::write(&backup, r#"{"state":{"collections":[]}}"#).unwrap();

        let loaded = load_state_with_fallback(&path).unwrap();
        assert_eq!(loaded.as_deref(), Some(r#"{"state":{"collections":[]}}"#));
        assert!(path.exists());

        let _ = fs::remove_dir_all(path.parent().unwrap());
    }

    #[test]
    fn recovers_from_backup_when_primary_corrupted() {
        let path = temp_state_path("corrupt");
        let backup = path.with_extension("json.bak");
        fs::write(&path, "{broken json").unwrap();
        fs::write(&backup, r#"{"ok":true}"#).unwrap();

        let loaded = load_state_with_fallback(&path).unwrap();
        assert_eq!(loaded.as_deref(), Some(r#"{"ok":true}"#));

        let _ = fs::remove_dir_all(path.parent().unwrap());
    }
}
