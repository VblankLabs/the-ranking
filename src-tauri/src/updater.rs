use crate::api::ApiState;
use serde::{Deserialize, Serialize};

const LATEST_RELEASE_URL: &str =
    "https://api.github.com/repos/VblankLabs/the-ranking/releases/latest";

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateInfo {
    pub current_version: String,
    pub latest_version: String,
    pub update_available: bool,
    pub release_url: String,
    pub download_url: Option<String>,
    pub release_notes: String,
}

#[derive(Deserialize)]
struct GithubAsset {
    name: String,
    browser_download_url: String,
}

#[derive(Deserialize)]
struct GithubRelease {
    tag_name: String,
    html_url: String,
    body: Option<String>,
    assets: Vec<GithubAsset>,
}

fn parse_semver(raw: &str) -> Option<(u64, u64, u64)> {
    let cleaned = raw.trim().trim_start_matches(['v', 'V']);
    let core = cleaned.split(['-', '+']).next()?;
    let mut parts = core.split('.');
    let major = parts.next()?.parse::<u64>().ok()?;
    let minor = parts.next()?.parse::<u64>().ok()?;
    let patch = parts.next().unwrap_or("0").parse::<u64>().ok()?;
    Some((major, minor, patch))
}

pub fn is_newer_version(current: &str, latest: &str) -> bool {
    match (parse_semver(current), parse_semver(latest)) {
        (Some(cur), Some(lat)) => lat > cur,
        _ => false,
    }
}

fn select_platform_asset(assets: &[GithubAsset]) -> Option<String> {
    let preferred_suffixes: &[&str] = if cfg!(target_os = "windows") {
        &["-setup.exe", ".exe", ".msi"]
    } else if cfg!(target_os = "macos") {
        if cfg!(target_arch = "aarch64") {
            &["aarch64.dmg", "universal.dmg", ".dmg"]
        } else {
            &["x64.dmg", "x86_64.dmg", "universal.dmg", ".dmg"]
        }
    } else {
        &[".AppImage", ".deb", ".rpm"]
    };

    for suffix in preferred_suffixes {
        if let Some(asset) = assets.iter().find(|a| a.name.ends_with(suffix)) {
            return Some(asset.browser_download_url.clone());
        }
    }
    None
}

#[tauri::command]
pub async fn check_for_updates(state: tauri::State<'_, ApiState>) -> Result<UpdateInfo, String> {
    let current_version = env!("CARGO_PKG_VERSION").to_string();
    let response = state
        .client()
        .get(LATEST_RELEASE_URL)
        .header("Accept", "application/vnd.github+json")
        .send()
        .await
        .map_err(|error| format!("Update check failed: {error}"))?;

    if !response.status().is_success() {
        return Err(format!("GitHub API error: {}", response.status()));
    }

    let release: GithubRelease = response
        .json()
        .await
        .map_err(|error| format!("Release parse error: {error}"))?;

    let latest_version = release
        .tag_name
        .trim()
        .trim_start_matches(['v', 'V'])
        .to_string();
    let update_available = is_newer_version(&current_version, &latest_version);
    let download_url = select_platform_asset(&release.assets);

    Ok(UpdateInfo {
        current_version,
        latest_version,
        update_available,
        release_url: release.html_url,
        download_url,
        release_notes: release.body.unwrap_or_default(),
    })
}

#[cfg(test)]
mod tests {
    use super::is_newer_version;

    #[test]
    fn compares_semantic_versions_accurately() {
        assert!(is_newer_version("1.0.0", "1.0.1"));
        assert!(is_newer_version("1.0.0", "v1.1.0"));
        assert!(is_newer_version("1.2.3", "2.0.0"));
        assert!(!is_newer_version("1.0.0", "1.0.0"));
        assert!(!is_newer_version("1.1.0", "1.0.9"));
        assert!(!is_newer_version("1.0.0", "invalid"));
    }
}
