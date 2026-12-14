use crate::api::ApiState;
use base64::Engine;
use std::collections::HashSet;
use std::fs;
use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::Manager;

const COVERS_DIR: &str = "covers";
const MAX_COVER_BYTES: usize = 10 * 1024 * 1024;

fn covers_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|error| format!("App data directory error: {error}"))?
        .join(COVERS_DIR);
    fs::create_dir_all(&dir)
        .map_err(|error| format!("Could not create covers directory: {error}"))?;
    Ok(dir)
}

fn sanitize_id(raw: &str) -> Result<String, String> {
    let cleaned: String = raw
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_'))
        .take(64)
        .collect();
    if cleaned.is_empty() {
        return Err("Invalid cover identifier".to_string());
    }
    Ok(cleaned)
}

fn validate_filename(filename: &str) -> Result<String, String> {
    let trimmed = filename.trim();
    if trimmed.is_empty()
        || trimmed.contains('/')
        || trimmed.contains('\\')
        || trimmed.contains("..")
        || trimmed.starts_with('.')
    {
        return Err("Invalid cover filename".to_string());
    }
    if !trimmed
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.'))
    {
        return Err("Invalid characters in cover filename".to_string());
    }
    Ok(trimmed.to_string())
}

fn detect_image_format(bytes: &[u8]) -> Option<(&'static str, &'static str)> {
    if bytes.len() >= 3 && bytes[0] == 0xFF && bytes[1] == 0xD8 && bytes[2] == 0xFF {
        return Some(("jpg", "image/jpeg"));
    }
    if bytes.len() >= 8 && &bytes[0..8] == b"\x89PNG\r\n\x1a\n" {
        return Some(("png", "image/png"));
    }
    if bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        return Some(("webp", "image/webp"));
    }
    if bytes.len() >= 6 && (&bytes[0..6] == b"GIF87a" || &bytes[0..6] == b"GIF89a") {
        return Some(("gif", "image/gif"));
    }
    None
}

fn validate_cover_url(url: &str) -> Result<String, String> {
    let trimmed = url.trim();
    if !trimmed.starts_with("https://") {
        return Err("Only HTTPS image URLs are allowed".to_string());
    }
    if trimmed.len() > 2048 {
        return Err("Image URL is too long".to_string());
    }
    Ok(trimmed.to_string())
}

fn write_cover_bytes(
    bytes: &[u8],
    item_id: &str,
    app: &tauri::AppHandle,
) -> Result<String, String> {
    if bytes.is_empty() {
        return Err("Image is empty".to_string());
    }
    if bytes.len() > MAX_COVER_BYTES {
        return Err("Image exceeds the 10 MB limit".to_string());
    }
    let (ext, _) = detect_image_format(bytes)
        .ok_or_else(|| "Unsupported image format (use JPG, PNG, WebP, or GIF)".to_string())?;
    let safe_id = sanitize_id(item_id)?;
    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    let filename = format!("{safe_id}-{stamp}.{ext}");
    let dir = covers_dir(app)?;
    let path = dir.join(&filename);
    let tmp = dir.join(format!("{filename}.tmp"));

    fs::write(&tmp, bytes).map_err(|error| format!("Could not write cover: {error}"))?;
    if path.exists() {
        let _ = fs::remove_file(&path);
    }
    fs::rename(&tmp, &path).map_err(|error| format!("Could not finalize cover: {error}"))?;

    // Remove previous cover variants for the same item_id (legacy "{id}.{ext}" or older "{id}-{ts}.{ext}")
    let legacy_prefix = format!("{safe_id}.");
    let versioned_prefix = format!("{safe_id}-");
    if let Ok(entries) = fs::read_dir(&dir) {
        for entry in entries.flatten() {
            let entry_path = entry.path();
            if entry_path.is_file() {
                if let Some(name) = entry_path.file_name().and_then(|n| n.to_str()) {
                    if name != filename
                        && (name.starts_with(&legacy_prefix) || name.starts_with(&versioned_prefix))
                    {
                        let _ = fs::remove_file(entry_path);
                    }
                }
            }
        }
    }

    Ok(filename)
}

#[tauri::command]
pub async fn save_cover_from_url(
    url: String,
    item_id: String,
    state: tauri::State<'_, ApiState>,
    app: tauri::AppHandle,
) -> Result<String, String> {
    let url = validate_cover_url(&url)?;
    let response = state
        .client()
        .get(&url)
        .send()
        .await
        .map_err(|error| format!("Could not download cover: {error}"))?;

    if !response.status().is_success() {
        return Err(format!("Cover download error: {}", response.status()));
    }

    if let Some(len) = response.content_length() {
        if len as usize > MAX_COVER_BYTES {
            return Err("Image exceeds the 10 MB limit".to_string());
        }
    }

    let bytes = response
        .bytes()
        .await
        .map_err(|error| format!("Could not read cover bytes: {error}"))?;

    write_cover_bytes(&bytes, &item_id, &app)
}

#[tauri::command]
pub fn save_cover_from_bytes(
    bytes: Vec<u8>,
    item_id: String,
    app: tauri::AppHandle,
) -> Result<String, String> {
    write_cover_bytes(&bytes, &item_id, &app)
}

#[tauri::command]
pub fn get_cover_path(filename: String, app: tauri::AppHandle) -> Result<Option<String>, String> {
    let safe = validate_filename(&filename)?;
    let path = covers_dir(&app)?.join(safe);
    if !path.exists() {
        return Ok(None);
    }
    Ok(Some(path.to_string_lossy().to_string()))
}

#[tauri::command]
pub fn read_cover_data_url(
    filename: String,
    app: tauri::AppHandle,
) -> Result<Option<String>, String> {
    let safe = validate_filename(&filename)?;
    let path = covers_dir(&app)?.join(safe);
    if !path.exists() {
        return Ok(None);
    }
    let bytes = fs::read(&path).map_err(|error| format!("Could not read cover: {error}"))?;
    let (_, mime) = detect_image_format(&bytes)
        .ok_or_else(|| "Stored cover has an unsupported format".to_string())?;
    let encoded = base64::engine::general_purpose::STANDARD.encode(&bytes);
    Ok(Some(format!("data:{mime};base64,{encoded}")))
}

#[tauri::command]
pub fn delete_cover(filename: String, app: tauri::AppHandle) -> Result<(), String> {
    let safe = validate_filename(&filename)?;
    let path = covers_dir(&app)?.join(safe);
    if path.exists() {
        fs::remove_file(path).map_err(|error| format!("Could not delete cover: {error}"))?;
    }
    Ok(())
}

#[tauri::command]
pub fn cleanup_unused_covers(
    active_filenames: Vec<String>,
    app: tauri::AppHandle,
) -> Result<usize, String> {
    let dir = covers_dir(&app)?;
    let keep: HashSet<String> = active_filenames.into_iter().collect();
    let mut removed = 0usize;

    let entries =
        fs::read_dir(&dir).map_err(|error| format!("Could not list covers directory: {error}"))?;
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_file() {
            if let Some(name) = path.file_name().and_then(|n| n.to_str()) {
                if !keep.contains(name) && fs::remove_file(&path).is_ok() {
                    removed += 1;
                }
            }
        }
    }
    Ok(removed)
}

#[cfg(test)]
mod tests {
    use super::{detect_image_format, sanitize_id, validate_cover_url, validate_filename};

    #[test]
    fn detects_supported_image_signatures() {
        assert_eq!(
            detect_image_format(&[0xFF, 0xD8, 0xFF, 0xE0]),
            Some(("jpg", "image/jpeg"))
        );
        assert_eq!(
            detect_image_format(b"\x89PNG\r\n\x1a\nrest"),
            Some(("png", "image/png"))
        );
        assert_eq!(
            detect_image_format(b"RIFF1234WEBPVP8 "),
            Some(("webp", "image/webp"))
        );
        assert_eq!(
            detect_image_format(b"GIF89a..."),
            Some(("gif", "image/gif"))
        );
        assert_eq!(detect_image_format(b"<svg></svg>"), None);
    }

    #[test]
    fn rejects_path_traversal_in_filenames() {
        assert!(validate_filename("../secret.json").is_err());
        assert!(validate_filename("sub/cover.jpg").is_err());
        assert!(validate_filename("sub\\cover.jpg").is_err());
        assert!(validate_filename(".hidden").is_err());
        assert_eq!(
            validate_filename("abc-123_cover.webp").unwrap(),
            "abc-123_cover.webp"
        );
    }

    #[test]
    fn sanitizes_cover_ids_and_validates_urls() {
        assert_eq!(sanitize_id("id-123/../x").unwrap(), "id-123x");
        assert!(sanitize_id("///").is_err());
        assert!(validate_cover_url("http://insecure.example/a.jpg").is_err());
        assert!(validate_cover_url("file:///etc/passwd").is_err());
        assert!(validate_cover_url("https://image.tmdb.org/t/p/w500/abc.jpg").is_ok());
    }
}
