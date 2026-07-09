//! 终端命令（F03，Tauri IO 边界）。
//!
//! 数据流：后端把 PTY 输出采集到全局缓冲区，前端轮询 `read_terminal_output` 读取。
//! 避免事件系统可能存在的延迟/兼容问题。

use crate::core::env::{build_env_map, EnvInput, Platform};
use crate::core::error::ErrorPayload;
use crate::infra::terminal::TerminalSession;
use base64::{engine::general_purpose::STANDARD as BASE64, Engine};
use std::path::PathBuf;
use std::sync::Mutex;
use std::sync::OnceLock;

static TERMINAL: OnceLock<TerminalSession> = OnceLock::new();
/// 环形缓冲区：PTY 输出写入此缓冲，前端轮询读取。
static OUTPUT_BUF: OnceLock<Mutex<Vec<u8>>> = OnceLock::new();

fn get_terminal() -> Option<&'static TerminalSession> {
    TERMINAL.get()
}

fn get_output_buf() -> &'static Mutex<Vec<u8>> {
    OUTPUT_BUF.get_or_init(|| Mutex::new(Vec::with_capacity(65536)))
}

/// 启动终端：创建 PTY + spawn shell，读循环采集到 OUTPUT_BUF。
#[tauri::command]
pub async fn start_terminal(workspace_path: String) -> Result<(), ErrorPayload> {
    if get_terminal().is_some() {
        return Ok(());
    }

    let workspace_root = PathBuf::from(&workspace_path);
    let env_input = EnvInput {
        workspace_root: workspace_root.clone(),
        dora_cli_dir: None,
        platform: if cfg!(windows) { Platform::Windows } else { Platform::Unix },
    };
    let env_map = build_env_map(&env_input);

    let session = TerminalSession::spawn(&workspace_root, &env_map.vars).map_err(|e| {
        ErrorPayload {
            code: "TERMINAL_SPAWN_FAILED".to_string(),
            message: format!("启动终端失败: {}", e),
            hint: Some("请检查系统 shell 是否可用。".to_string()),
        }
    })?;

    let _ = TERMINAL.set(session);
    let _ = OUTPUT_BUF.set(Mutex::new(Vec::with_capacity(65536)));

    // 读循环：PTY 输出 → 全局缓冲区
    std::thread::spawn(move || {
        let mut buf = [0u8; 4096];
        while let Some(n) = get_terminal().and_then(|t| t.try_read(&mut buf)) {
            if let Ok(mut locked) = get_output_buf().lock() {
                locked.extend_from_slice(&buf[..n]);
            }
        }
        eprintln!("[terminal] read loop ended");
    });

    Ok(())
}

/// 读取终端输出缓冲区（前端每 50ms 轮询）。
#[tauri::command]
pub fn read_terminal_output() -> String {
    let mut locked = get_output_buf().lock().unwrap();
    if locked.is_empty() {
        return String::new();
    }
    let encoded = BASE64.encode(&*locked);
    locked.clear();
    encoded
}

/// 写入 keystrokes 到 PTY。
#[tauri::command]
pub fn write_terminal(data: String) -> Result<(), ErrorPayload> {
    let term = get_terminal().ok_or_else(|| ErrorPayload {
        code: "TERMINAL_NOT_STARTED".to_string(),
        message: "终端未启动。".to_string(),
        hint: None,
    })?;
    let bytes = BASE64.decode(&data).map_err(|_| ErrorPayload {
        code: "TERMINAL_DECODE_FAILED".to_string(),
        message: "解码终端输入失败。".to_string(),
        hint: None,
    })?;
    term.write(&bytes).map_err(|e| ErrorPayload {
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
