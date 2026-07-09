//! 工作目录持久化（F01 切片 B）。
//!
//! 将最近使用的工作目录路径保存到 Tauri 应用数据目录，
//! 避免被系统清理工具误删，且路径干净（无 Local Storage 等浏览器缓存中间目录）。

use crate::core::error::AppError;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Serialize, Deserialize)]
struct WorkspaceConfig {
    last_path: Option<String>,
}

/// 获取持久化文件路径（Tauri 应用数据目录）。
pub fn config_path(app_data_dir: &Path) -> PathBuf {
    app_data_dir.join("workspace.json")
}

/// 从持久化文件读取上次使用的工作目录。
pub fn load_last_workspace(app_data_dir: &Path) -> Result<Option<String>, AppError> {
    let path = config_path(app_data_dir);
    if !path.exists() {
        return Ok(None);
    }
    let content = fs::read_to_string(&path)
        .map_err(|e| AppError::Internal(format!("读取配置失败: {}", e)))?;
    let config: WorkspaceConfig = serde_json::from_str(&content)
        .map_err(|e| AppError::Internal(format!("解析配置失败: {}", e)))?;
    Ok(config.last_path)
}

/// 保存工作目录路径到持久化文件。
pub fn save_last_workspace(app_data_dir: &Path, path: &str) -> Result<(), AppError> {
    let config_path = config_path(app_data_dir);
    // 确保目录存在
    if let Some(parent) = config_path.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| AppError::Internal(format!("创建配置目录失败: {}", e)))?;
    }
    let config = WorkspaceConfig {
        last_path: Some(path.to_string()),
    };
    let content = serde_json::to_string_pretty(&config)
        .map_err(|e| AppError::Internal(format!("序列化配置失败: {}", e)))?;
    fs::write(&config_path, content)
        .map_err(|e| AppError::Internal(format!("写入配置失败: {}", e)))?;
    Ok(())
}
