mod api;
mod covers;
mod secrets;
mod storage;
mod updater;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let api_state = api::ApiState::new().expect("failed to initialize HTTP client");
    tauri::Builder::default()
        .manage(api_state)
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .invoke_handler(tauri::generate_handler![
            api::igdb_search,
            api::tmdb_search,
            api::rawg_search,
            api::jikan_search,
            api::openlibrary_search,
            api::itunes_search,
            api::itunes_movie_search,
            api::tvmaze_search,
            covers::save_cover_from_url,
            covers::save_cover_from_bytes,
            covers::get_cover_path,
            covers::read_cover_data_url,
            covers::delete_cover,
            covers::cleanup_unused_covers,
            secrets::credential_status,
            secrets::save_api_credentials,
            secrets::clear_api_credentials,
            storage::load_app_state,
            storage::save_app_state,
            storage::remove_app_state,
            updater::check_for_updates,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
