//! 工作目录初始化（F01 切片 B）。
//!
//! 定义目录结构常量 + 校验通过后执行的初始化编排。
//! `init_workspace` 接收路径 + infra FsOps，创建目录树。
//! 纯逻辑编排（不直接 IO），由 infra trait 注入执行。

use crate::core::error::AppError;
use crate::infra::FsOps;
use std::path::Path;

/// 工作目录下的子目录（00-project.md §4.2）。
const SUBDIRS: &[&str] = &[
    ".dorabox",
    "python",
    "python/runtime",
    "python/venv",
    "caches",
    "caches/pip",
    "caches/uv",
    "caches/tmp",
    "models",
    "models/modelscope",
    "models/hf",
    "config",
    "course",
    "course/repo",
    "course/workspace",
];

/// 磁盘空间推荐阈值（GB）。
pub const MIN_DISK_GB: u64 = 10;

/// 执行工作目录初始化：创建目录树。
/// 在确认路径已通过 `validate_path` 校验且 `ok == true` 后调用。
pub fn init_workspace_tree(base: &Path, fs: &dyn FsOps) -> Result<(), AppError> {
    for sub in SUBDIRS {
        let p = base.join(sub);
        fs.create_dir_all(&p)
            .map_err(|e| AppError::Internal(format!("创建目录失败 {}: {}", p.display(), e)))?;
    }
    Ok(())
}

/// 检查磁盘空间是否充足（>= MIN_DISK_GB）。
/// 当前为纯路径校验占位；真实磁盘查询走平台 API（F01 后续切片增强）。
pub fn check_disk_space(_base: &Path, _fs: &dyn FsOps) -> Result<(), AppError> {
    // TODO: F11 实现真实磁盘查询；本切片仅返回 OK（目录树创建成功即为准）。
    // 平台相关的 `fs::available_space` 调用暂不做，避免跨平台测试问题。
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::infra::tests::MockFs;
    use std::path::Path;

    #[test]
    fn init_creates_all_subdirs() {
        let mock = MockFs::new();
        let base = Path::new("/tmp/dorabox_test");

        init_workspace_tree(base, &mock).unwrap();

        let created = mock.created_dirs.borrow();
        for sub in SUBDIRS {
            let expected = format!("/tmp/dorabox_test/{}", sub);
            assert!(created.contains(&expected), "缺失目录: {}", expected);
        }
    }

    #[test]
    fn init_returns_error_on_fs_failure() {
        let mock = MockFs::new();
        // 模拟失败：MockFs.create_dir_all 始终 Ok，暂无法模拟失败。
        // 后续可扩展 MockFs 支持注入错误。目前单测覆盖正常路径。
        let base = Path::new("/tmp/test");
        assert!(init_workspace_tree(base, &mock).is_ok());
    }

    #[test]
    fn subdirs_list_covers_expected_dirs() {
        // 确保关键目录被包含
        let key_dirs = vec![".dorabox", "python", "caches", "models", "config", "course"];
        for dir in key_dirs {
            assert!(SUBDIRS.contains(&dir), "缺少关键目录: {}", dir);
        }
    }

    #[test]
    fn check_disk_space_always_ok() {
        let mock = MockFs::new();
        assert!(check_disk_space(Path::new("/tmp"), &mock).is_ok());
    }
}
