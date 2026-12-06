use std::fs;
use std::path::PathBuf;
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

#[tauri::command]
pub fn load_app_state(app: tauri::AppHandle) -> Result<Option<String>, String> {
    let path = state_path(&app)?;
    if !path.exists() {
        return Ok(None);
    }
    fs::read_to_string(path)
        .map(Some)
        .map_err(|error| format!("Could not read app data: {error}"))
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
    if path.exists() {
        fs::remove_file(path).map_err(|error| format!("Could not remove app data: {error}"))?;
    }
    Ok(())
}
