//! 终端命令（F03，Tauri IO 边界）。
//!
//! `start_terminal`：创建 PTY + spawn shell，读循环发射 `terminal://data` 事件。
//! `write_terminal`：写入 keystrokes。
//! `resize_terminal`：resize PTY。
//!
//! 注意：infra/terminal 本身无 Tauri 依赖，emit 事件在 commands 侧。

use crate::core::env::{build_env_map, EnvInput, Platform};
use crate::core::error::ErrorPayload;
use crate::infra::terminal::TerminalSession;
use std::path::PathBuf;
use std::sync::OnceLock;
use tauri::{AppHandle, Emitter};

static TERMINAL: OnceLock<TerminalSession> = OnceLock::new();

fn get_terminal() -> Option<&'static TerminalSession> {
    TERMINAL.get()
}

/// 启动终端：创建 PTY + spawn shell，开始读循环，输出通过 `terminal://data` 事件推送。
#[tauri::command]
pub async fn start_terminal(app: AppHandle, workspace_path: String) -> Result<(), ErrorPayload> {
    if get_terminal().is_some() {
        return Ok(()); // 已启动
    }

    let workspace_root = PathBuf::from(&workspace_path);

    // 用 F02 构建隔离 env
    let env_input = EnvInput {
        workspace_root: workspace_root.clone(),
        dora_cli_dir: None,
        platform: if cfg!(windows) {
            Platform::Windows
        } else {
            Platform::Unix
        },
    };
    let env_map = build_env_map(&env_input);

    let session =
        TerminalSession::spawn(&workspace_root, &env_map.vars).map_err(|e| ErrorPayload {
            code: "TERMINAL_SPAWN_FAILED".to_string(),
            message: format!("启动终端失败: {}", e),
            hint: Some("请检查系统 shell 是否可用。".to_string()),
        })?;

    let _ = TERMINAL.set(session);

    // 读循环：在后台线程读取 PTY 输出并 emit 事件
    let app_clone = app.clone();
    std::thread::spawn(move || {
        let mut buf = [0u8; 4096];
        while let Some(n) = get_terminal().and_then(|t| t.try_read(&mut buf)) {
            let data = buf[..n].to_vec();
            let _ = app_clone.emit("terminal://data", &data);
        }
    });

    Ok(())
}

/// 写入 keystrokes 到 PTY。
#[tauri::command]
pub fn write_terminal(data: Vec<u8>) -> Result<(), ErrorPayload> {
    let term = get_terminal().ok_or_else(|| ErrorPayload {
        code: "TERMINAL_NOT_STARTED".to_string(),
        message: "终端未启动。".to_string(),
        hint: None,
    })?;
    term.write(&data).map_err(|e| ErrorPayload {
        code: "TERMINAL_WRITE_FAILED".to_string(),
        message: format!("写入终端失败: {}", e),
        hint: None,
    })
}

/// 调整 PTY 尺寸。
#[tauri::command]
pub fn resize_terminal(rows: u16, cols: u16) -> Result<(), ErrorPayload> {
    let term = get_terminal().ok_or_else(|| ErrorPayload {
        code: "TERMINAL_NOT_STARTED".to_string(),
        message: "终端未启动。".to_string(),
        hint: None,
    })?;
    term.resize(rows, cols).map_err(|e| ErrorPayload {
        code: "TERMINAL_RESIZE_FAILED".to_string(),
        message: format!("调整终端尺寸失败: {}", e),
        hint: None,
    })
}
