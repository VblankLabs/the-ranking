use crate::secrets;
use serde::Deserialize;
use std::collections::HashSet;
use std::sync::Mutex;
use std::time::{Duration, Instant};

struct TokenCache {
    client_id: String,
    client_secret: String,
    token: String,
    expires_at: Instant,
}

pub struct ApiState {
    client: reqwest::Client,
    token_cache: Mutex<Option<TokenCache>>,
}

impl ApiState {
    pub fn new() -> Result<Self, String> {
        let client = reqwest::Client::builder()
            .timeout(Duration::from_secs(20))
            .user_agent("the-ranking/1.2 (https://github.com/vblanklabs/the-ranking)")
            .build()
            .map_err(|error| format!("HTTP client error: {error}"))?;
        Ok(Self {
            client,
            token_cache: Mutex::new(None),
        })
    }

    pub fn client(&self) -> &reqwest::Client {
        &self.client
    }

    pub fn invalidate_token_cache(&self) {
        if let Ok(mut cache) = self.token_cache.lock() {
            *cache = None;
        }
    }
}

#[derive(Deserialize)]
struct TwitchToken {
    access_token: String,
    expires_in: u64,
}

async fn twitch_token(
    state: &ApiState,
    client_id: &str,
    client_secret: &str,
) -> Result<String, String> {
    {
        let cache = state
            .token_cache
            .lock()
            .map_err(|_| "Token cache is unavailable".to_string())?;
        if let Some(cache) = cache.as_ref() {
            if cache.client_id == client_id
                && cache.client_secret == client_secret
                && Instant::now() < cache.expires_at
            {
                return Ok(cache.token.clone());
            }
        }
    }

    let response = state
        .client
        .post("https://id.twitch.tv/oauth2/token")
        .form(&[
            ("client_id", client_id),
            ("client_secret", client_secret),
            ("grant_type", "client_credentials"),
        ])
        .send()
        .await
        .map_err(|error| format!("Token request failed: {error}"))?;

    if !response.status().is_success() {
        return Err(format!("Twitch auth error: {}", response.status()));
    }

    let data: TwitchToken = response
        .json()
        .await
        .map_err(|error| format!("Token parse error: {error}"))?;
    let expires_at =
        Instant::now() + Duration::from_secs(data.expires_in.saturating_sub(300).max(60));

    let mut cache = state
        .token_cache
        .lock()
        .map_err(|_| "Token cache is unavailable".to_string())?;
    *cache = Some(TokenCache {
        client_id: client_id.to_string(),
        client_secret: client_secret.to_string(),
        token: data.access_token.clone(),
        expires_at,
    });
    Ok(data.access_token)
}

fn normalized_query(query: &str) -> String {
    query
        .trim()
        .chars()
        .filter(|character| !character.is_control() && !matches!(character, '"' | '\\' | ';'))
        .take(120)
        .collect()
}

fn normalized_page(page: Option<u32>) -> u32 {
    page.unwrap_or(1).clamp(1, 25)
}

/// Builds a case-insensitive Apicalypse token filter so partial words like
/// "dragon ball figh" match "Dragon Ball FighterZ".
fn build_igdb_name_filter(query: &str) -> Option<String> {
    let tokens: Vec<String> = query
        .split_whitespace()
        .map(|word| {
            word.chars()
                .filter(|c| !c.is_control() && !matches!(c, '"' | '\\' | ';' | '*'))
                .collect::<String>()
        })
        .filter(|token| !token.is_empty())
        .take(8)
        .collect();

    if tokens.is_empty() {
        return None;
    }

    let clauses: Vec<String> = tokens
        .into_iter()
        .map(|token| format!(r#"name ~ *"{token}"*"#))
        .collect();
    Some(clauses.join(" & "))
}

async fn igdb_post(
    state: &ApiState,
    client_id: &str,
    token: &str,
    body: String,
) -> Result<Vec<serde_json::Value>, String> {
    let response = state
        .client
        .post("https://api.igdb.com/v4/games")
        .header("Client-ID", client_id)
        .bearer_auth(token)
        .header("Content-Type", "text/plain")
        .body(body)
        .send()
        .await
        .map_err(|error| format!("IGDB request failed: {error}"))?;

    if !response.status().is_success() {
        return Err(format!("IGDB error: {}", response.status()));
    }
    response
        .json::<Vec<serde_json::Value>>()
        .await
        .map_err(|error| format!("IGDB parse error: {error}"))
}

#[tauri::command]
pub async fn igdb_search(
    query: String,
    page: Option<u32>,
    strict_franchise: Option<bool>,
    state: tauri::State<'_, ApiState>,
    app: tauri::AppHandle,
) -> Result<serde_json::Value, String> {
    let query = normalized_query(&query);
    if query.is_empty() {
        return Ok(serde_json::Value::Array(vec![]));
    }
    let page = normalized_page(page);
    let limit = 25_u32;
    let offset = (page - 1) * limit;
    let strict = strict_franchise.unwrap_or(false);

    let (client_id, client_secret) = secrets::igdb_credentials(&app)?;
    let token = twitch_token(&state, &client_id, &client_secret).await?;
    let fields = "id,name,cover.image_id,first_release_date,genres.name,rating,aggregated_rating,aggregated_rating_count,total_rating_count,platforms.name,summary,category,version_parent,collection,franchises";
    let base_where = if strict {
        "cover != null & version_parent = null & (category = (0,4,8,9,10,11) | category = null) & (collection != null | franchises != null)"
    } else {
        "cover != null & version_parent = null & (category = (0,4,8,9,10,11) | category = null)"
    };

    let mut results = Vec::new();
    let mut seen = HashSet::new();

    if let Some(name_filter) = build_igdb_name_filter(&query) {
        // 1) Popular rated games matching every partial token (e.g. "dragon ball figh" -> FighterZ)
        let rated_body = format!(
            "fields {fields}; where {name_filter} & {base_where}; sort total_rating_count desc; limit {limit}; offset {offset};"
        );
        for item in igdb_post(&state, &client_id, &token, rated_body).await? {
            if let Some(id) = item.get("id").and_then(|v| v.as_u64()) {
                if seen.insert(id) {
                    results.push(item);
                }
            }
        }

        // 2) If rated games ran out on this page (new releases, indies, or niche titles with null rating count),
        //    fill remaining slots from unrated matches so nothing is hidden by IGDB's null-excluding sort.
        if results.len() < limit as usize {
            let remaining = (limit as usize - results.len()) as u32;
            let unrated_offset = if results.is_empty() && page > 1 {
                // Continue paging through unrated games on subsequent pages
                offset
            } else {
                0
            };
            let unrated_body = format!(
                "fields {fields}; where {name_filter} & {base_where} & total_rating_count = null; sort first_release_date desc; limit {remaining}; offset {unrated_offset};"
            );
            if let Ok(unrated) = igdb_post(&state, &client_id, &token, unrated_body).await {
                for item in unrated {
                    if let Some(id) = item.get("id").and_then(|v| v.as_u64()) {
                        if seen.insert(id) {
                            results.push(item);
                        }
                    }
                }
            }
        }
    }

    // 3) Full-text fallback when substring match yields few/no hits (abbreviations like "gtav", "botw", alt titles),
    //    supporting pagination across pages when substring search had 0 hits.
    if (page == 1 && results.len() < 8) || (page > 1 && results.is_empty()) {
        let search_body = format!(
            r#"fields {fields}; search "{query}"; where {base_where}; limit {limit}; offset {offset};"#
        );
        if let Ok(extra) = igdb_post(&state, &client_id, &token, search_body).await {
            for item in extra {
                if let Some(id) = item.get("id").and_then(|v| v.as_u64()) {
                    if seen.insert(id) {
                        results.push(item);
                    }
                }
            }
        }
    }

    Ok(serde_json::Value::Array(results))
}

#[tauri::command]
pub async fn tmdb_search(
    query: String,
    media_type: String,
    language: Option<String>,
    page: Option<u32>,
    state: tauri::State<'_, ApiState>,
    app: tauri::AppHandle,
) -> Result<serde_json::Value, String> {
    let query = normalized_query(&query);
    if query.is_empty() {
        return Ok(serde_json::Value::Array(vec![]));
    }
    let endpoint = match media_type.as_str() {
        "movie" => "movie",
        "tv" => "tv",
        _ => return Err("Unsupported TMDB media type".to_string()),
    };
    let tmdb_lang = match language.as_deref() {
        Some("es") | Some("es-ES") => "es-ES",
        _ => "en-US",
    };
    let page = normalized_page(page);
    let key = secrets::tmdb_key(&app)?;

    let response = state
        .client
        .get(format!("https://api.themoviedb.org/3/search/{endpoint}"))
        .query(&[
            ("api_key", key.as_str()),
            ("query", query.as_str()),
            ("language", tmdb_lang),
            ("page", &page.to_string()),
        ])
        .send()
        .await
        .map_err(|error| format!("TMDB request failed: {error}"))?;
    if !response.status().is_success() {
        return Err(format!("TMDB error: {}", response.status()));
    }
    let data: serde_json::Value = response
        .json()
        .await
        .map_err(|error| format!("TMDB parse error: {error}"))?;
    Ok(data
        .get("results")
        .cloned()
        .unwrap_or_else(|| serde_json::Value::Array(vec![])))
}

#[tauri::command]
pub async fn rawg_search(
    query: String,
    page: Option<u32>,
    state: tauri::State<'_, ApiState>,
    app: tauri::AppHandle,
) -> Result<serde_json::Value, String> {
    let query = normalized_query(&query);
    if query.is_empty() {
        return Ok(serde_json::Value::Array(vec![]));
    }
    let page = normalized_page(page);
    let key = secrets::rawg_key(&app)?;
    let response = state
        .client
        .get("https://api.rawg.io/api/games")
        .query(&[
            ("key", key.as_str()),
            ("search", query.as_str()),
            ("page_size", "25"),
            ("page", &page.to_string()),
            ("ordering", "-relevance"),
        ])
        .send()
        .await
        .map_err(|error| format!("RAWG request failed: {error}"))?;
    if !response.status().is_success() {
        return Err(format!("RAWG error: {}", response.status()));
    }
    let data: serde_json::Value = response
        .json()
        .await
        .map_err(|error| format!("RAWG parse error: {error}"))?;
    Ok(data
        .get("results")
        .cloned()
        .unwrap_or_else(|| serde_json::Value::Array(vec![])))
}

#[tauri::command]
pub async fn jikan_search(
    query: String,
    page: Option<u32>,
    state: tauri::State<'_, ApiState>,
) -> Result<serde_json::Value, String> {
    let query = normalized_query(&query);
    if query.is_empty() {
        return Ok(serde_json::Value::Array(vec![]));
    }
    let page = normalized_page(page);
    let response = state
        .client
        .get("https://api.jikan.moe/v4/anime")
        .query(&[
            ("q", query.as_str()),
            ("limit", "25"),
            ("page", &page.to_string()),
            ("sfw", "true"),
        ])
        .send()
        .await
        .map_err(|error| format!("Jikan request failed: {error}"))?;
    if !response.status().is_success() {
        return Err(format!("Jikan error: {}", response.status()));
    }
    let data: serde_json::Value = response
        .json()
        .await
        .map_err(|error| format!("Jikan parse error: {error}"))?;
    Ok(data
        .get("data")
        .cloned()
        .unwrap_or_else(|| serde_json::Value::Array(vec![])))
}

#[tauri::command]
pub async fn openlibrary_search(
    query: String,
    page: Option<u32>,
    state: tauri::State<'_, ApiState>,
) -> Result<serde_json::Value, String> {
    let query = normalized_query(&query);
    if query.is_empty() {
        return Ok(serde_json::Value::Array(vec![]));
    }
    let page = normalized_page(page);
    let response = state
        .client
        .get("https://openlibrary.org/search.json")
        .query(&[
            ("q", query.as_str()),
            ("limit", "25"),
            ("page", &page.to_string()),
            (
                "fields",
                "key,title,author_name,first_publish_year,cover_i,subject",
            ),
        ])
        .send()
        .await
        .map_err(|error| format!("Open Library request failed: {error}"))?;
    if !response.status().is_success() {
        return Err(format!("Open Library error: {}", response.status()));
    }
    let data: serde_json::Value = response
        .json()
        .await
        .map_err(|error| format!("Open Library parse error: {error}"))?;
    Ok(data
        .get("docs")
        .cloned()
        .unwrap_or_else(|| serde_json::Value::Array(vec![])))
}

#[tauri::command]
pub async fn itunes_search(
    query: String,
    page: Option<u32>,
    state: tauri::State<'_, ApiState>,
) -> Result<serde_json::Value, String> {
    let query = normalized_query(&query);
    if query.is_empty() {
        return Ok(serde_json::Value::Array(vec![]));
    }
    let page = normalized_page(page);
    let offset = (page - 1) * 25;
    let response = state
        .client
        .get("https://itunes.apple.com/search")
        .query(&[
            ("term", query.as_str()),
            ("media", "music"),
            ("entity", "album"),
            ("limit", "25"),
            ("offset", &offset.to_string()),
        ])
        .send()
        .await
        .map_err(|error| format!("iTunes request failed: {error}"))?;
    if !response.status().is_success() {
        return Err(format!("iTunes error: {}", response.status()));
    }
    let data: serde_json::Value = response
        .json()
        .await
        .map_err(|error| format!("iTunes parse error: {error}"))?;
    Ok(data
        .get("results")
        .cloned()
        .unwrap_or_else(|| serde_json::Value::Array(vec![])))
}

#[tauri::command]
pub async fn itunes_movie_search(
    query: String,
    language: Option<String>,
    page: Option<u32>,
    state: tauri::State<'_, ApiState>,
) -> Result<serde_json::Value, String> {
    let query = normalized_query(&query);
    if query.is_empty() {
        return Ok(serde_json::Value::Array(vec![]));
    }
    let country = match language.as_deref() {
        Some("es") | Some("es-ES") => "ES",
        _ => "US",
    };
    let page = normalized_page(page);
    let offset = (page - 1) * 25;
    let response = state
        .client
        .get("https://itunes.apple.com/search")
        .query(&[
            ("term", query.as_str()),
            ("media", "movie"),
            ("entity", "movie"),
            ("country", country),
            ("limit", "25"),
            ("offset", &offset.to_string()),
        ])
        .send()
        .await
        .map_err(|error| format!("iTunes Movies request failed: {error}"))?;
    if !response.status().is_success() {
        return Err(format!("iTunes Movies error: {}", response.status()));
    }
    let data: serde_json::Value = response
        .json()
        .await
        .map_err(|error| format!("iTunes Movies parse error: {error}"))?;
    Ok(data
        .get("results")
        .cloned()
        .unwrap_or_else(|| serde_json::Value::Array(vec![])))
}

#[tauri::command]
pub async fn tvmaze_search(
    query: String,
    state: tauri::State<'_, ApiState>,
) -> Result<serde_json::Value, String> {
    let query = normalized_query(&query);
    if query.is_empty() {
        return Ok(serde_json::Value::Array(vec![]));
    }
    let response = state
        .client
        .get("https://api.tvmaze.com/search/shows")
        .query(&[("q", query.as_str())])
        .send()
        .await
        .map_err(|error| format!("TVMaze request failed: {error}"))?;
    if !response.status().is_success() {
        return Err(format!("TVMaze error: {}", response.status()));
    }
    response
        .json()
        .await
        .map_err(|error| format!("TVMaze parse error: {error}"))
}

#[cfg(test)]
mod tests {
    use super::{build_igdb_name_filter, normalized_query};

    #[test]
    fn query_normalization_removes_query_breakout_characters() {
        assert_eq!(normalized_query("  Zelda\"\n; drop\\  "), "Zelda drop");
    }

    #[test]
    fn query_normalization_limits_input_length() {
        assert_eq!(normalized_query(&"a".repeat(200)).len(), 120);
    }

    #[test]
    fn igdb_name_filter_matches_partial_tokens_safely() {
        assert_eq!(
            build_igdb_name_filter("dragon ball figh").as_deref(),
            Some(r#"name ~ *"dragon"* & name ~ *"ball"* & name ~ *"figh"*"#)
        );
        assert_eq!(
            build_igdb_name_filter("elden* \"ring\";").as_deref(),
            Some(r#"name ~ *"elden"* & name ~ *"ring"*"#)
        );
    }
}
