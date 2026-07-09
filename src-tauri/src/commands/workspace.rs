//! 工作目录相关命令（F01 切片 A/B，Tauri IO 边界）。
//!
//! - `select_workspace_dir`：弹系统原生目录选择框，选中后对整路径做校验并返回。
//! - `validate_workspace_path_cmd`：仅校验（复验用）。
//! - `init_workspace_path`：在已校验通过的路径上创建目录树 + 持久化路径。
//! - `get_last_workspace`：读取上次持久化的工作目录路径（启动时调用）。

use crate::core::error::ErrorPayload;
use crate::core::workspace::validate::PathValidation;
use crate::core::workspace::{init, persistence, validate_path};
use crate::infra::RealFs;
use std::path::PathBuf;
use tauri::{AppHandle, Manager};
use tauri_plugin_dialog::DialogExt;

fn app_data_dir(app: &AppHandle) -> Result<PathBuf, ErrorPayload> {
    app.path().app_data_dir().map_err(|e| ErrorPayload {
        code: "INTERNAL".to_string(),
        message: format!("获取应用数据目录失败: {}", e),
        hint: None,
    })
}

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

/// 在已校验通过的路径上初始化工作目录树并持久化路径。
#[tauri::command]
pub fn init_workspace_path(app: AppHandle, path: String) -> Result<(), ErrorPayload> {
    let base = PathBuf::from(&path);
    let fs = RealFs;
    init::init_workspace_tree(&base, &fs).map_err(ErrorPayload::from)?;
    init::check_disk_space(&base, &fs).map_err(ErrorPayload::from)?;
    let data_dir = app_data_dir(&app)?;
    persistence::save_last_workspace(&data_dir, &path)?;
    Ok(())
}

/// 获取上次持久化的工作目录路径（启动时调用，返回 null 表示从未设置）。
#[tauri::command]
pub fn get_last_workspace(app: AppHandle) -> Result<Option<String>, ErrorPayload> {
    let data_dir = app_data_dir(&app)?;
    persistence::load_last_workspace(&data_dir).map_err(ErrorPayload::from)
}
