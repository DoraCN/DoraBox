//! 工作目录相关命令（F01 切片 A/B，Tauri IO 边界）。
//!
//! - `select_workspace_dir`：弹系统原生目录选择框，选中后对整路径做校验并返回。
//! - `validate_workspace_path_cmd`：仅校验（复验用）。
//! - `init_workspace_path`：在已校验通过的路径上创建目录树（切片 B）。
//!
//! 命令为薄适配；校验/编排逻辑由 core 单测覆盖。

use crate::core::error::ErrorPayload;
use crate::core::workspace::validate::PathValidation;
use crate::core::workspace::{init, validate_path};
use crate::infra::RealFs;
use std::path::PathBuf;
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

/// 在已校验通过的路径上初始化工作目录树。
/// 调用前需确认 `validate_path(path).ok == true`。
#[tauri::command]
pub fn init_workspace_path(path: String) -> Result<(), ErrorPayload> {
    let base = PathBuf::from(&path);
    let fs = RealFs;
    init::init_workspace_tree(&base, &fs).map_err(ErrorPayload::from)?;
    init::check_disk_space(&base, &fs).map_err(ErrorPayload::from)?;
    Ok(())
}
