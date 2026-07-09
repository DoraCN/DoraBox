//! 样例命令（IPC 入口，薄层）：贯通 前端 → commands → core。
//!
//! 命令体内用 `AppError`，最外层 `.map_err(ErrorPayload::from)` 转前端契约。
//! 编排逻辑在 `core`，命令只做参数解析 + 注入 + 转发（constitution §2 B1/B2）。

use crate::commands::reporter::TauriProgressReporter;
use crate::core::error::{AppError, ErrorPayload};
use crate::core::{path, task};
use tauri::AppHandle;

/// 样例命令：调用 `core` 纯函数规范化路径，成功/失败两路径贯通。
#[tauri::command]
pub fn normalize_path_cmd(input: String) -> Result<String, ErrorPayload> {
    normalize_path_inner(&input).map_err(ErrorPayload::from)
}

fn normalize_path_inner(input: &str) -> Result<String, AppError> {
    path::normalize_path(input)
}

/// 样例长任务命令：注入 Tauri reporter，调用 `core::task::run_sample_task`。
#[tauri::command]
pub fn start_sample_task(app: AppHandle) -> Result<(), ErrorPayload> {
    let reporter = TauriProgressReporter::new(app, "skeleton://progress");
    task::run_sample_task(&reporter);
    Ok(())
}
