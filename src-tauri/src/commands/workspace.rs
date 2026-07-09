//! 工作目录相关命令（F01 切片 A，Tauri IO 边界）。
//!
//! - `select_workspace_dir`：弹系统原生目录选择框，选中后对整路径做校验并返回。
//! - `validate_workspace_path_cmd`：仅校验（复验用）。
//!
//! 命令为薄适配：弹框（Tauri IO）+ 转发 `core::workspace::validate_path`；
//! 校验逻辑已由 core 单测覆盖，交互由前端测试 + 人工冒烟验证（constitution §5 例外）。

use crate::core::error::ErrorPayload;
use crate::core::workspace::{validate_path, PathValidation};
use tauri::AppHandle;
use tauri_plugin_dialog::DialogExt;

/// 弹出系统原生目录选择对话框；用户取消返回 `None`，否则返回该路径的校验结果。
#[tauri::command]
pub async fn select_workspace_dir(app: AppHandle) -> Result<Option<PathValidation>, ErrorPayload> {
    let picked = app.dialog().file().blocking_pick_folder();
    match picked {
        Some(file_path) => {
            let path = file_path.to_string();
            Ok(Some(validate_path(&path)))
        }
        None => Ok(None),
    }
}

/// 仅校验给定路径（不弹框）；供前端对已选/手动输入路径复验。
#[tauri::command]
pub fn validate_workspace_path_cmd(path: String) -> Result<PathValidation, ErrorPayload> {
    Ok(validate_path(&path))
}
