pub mod commands;
pub mod core;
pub mod infra;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            commands::sample::normalize_path_cmd,
            commands::sample::start_sample_task,
            commands::workspace::select_workspace_dir,
            commands::workspace::validate_workspace_path_cmd,
            commands::workspace::init_workspace_path,
            commands::workspace::get_last_workspace,
            commands::terminal::start_terminal,
            commands::terminal::write_terminal,
            commands::terminal::resize_terminal,
            commands::terminal::read_terminal_output,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
