//! 文件系统操作适配层（constitution §2）。
//!
//! `FsOps` trait 抽象所有与 Tauri 无关的 fs 副作用，供 core 编排注入。
//! 真实实现用 `std::fs` 与平台 API；mock 实现用于单测。

use std::path::Path;

/// 文件系统操作 trait。F01 切片 B 所需的最小集合。
pub trait FsOps {
    /// 递归创建目录。
    fn create_dir_all(&self, path: &Path) -> Result<(), std::io::Error>;
    /// 检测路径是否存在。
    fn path_exists(&self, path: &Path) -> bool;
    /// 检测路径是否可写（尝试创建临时文件并删除）。
    fn is_writable(&self, path: &Path) -> bool;
}

/// 真实现（`std::fs`）。
pub struct RealFs;

impl FsOps for RealFs {
    fn create_dir_all(&self, path: &Path) -> Result<(), std::io::Error> {
        std::fs::create_dir_all(path)
    }

    fn path_exists(&self, path: &Path) -> bool {
        path.exists()
    }

    fn is_writable(&self, path: &Path) -> bool {
        // 如果路径已存在，尝试写入一个临时文件
        if path.exists() {
            let test_file = path.join(".dorabox_write_test");
            match std::fs::File::create(&test_file) {
                Ok(_) => {
                    let _ = std::fs::remove_file(&test_file);
                    true
                }
                Err(_) => false,
            }
        } else {
            // 不存在时尝试创建父目录链
            std::fs::create_dir_all(path).is_ok()
        }
    }
}

#[cfg(test)]
pub mod tests {
    use super::*;

    /// Mock FsOps：记录调用并返回可编排的结果。
    pub struct MockFs {
        pub created_dirs: std::cell::RefCell<Vec<String>>,
        pub exists_map: std::cell::RefCell<std::collections::HashMap<String, bool>>,
        pub writable: bool,
    }

    impl Default for MockFs {
        fn default() -> Self {
            Self::new()
        }
    }

    impl MockFs {
        pub fn new() -> Self {
            MockFs {
                created_dirs: std::cell::RefCell::new(Vec::new()),
                exists_map: std::cell::RefCell::new(std::collections::HashMap::new()),
                writable: true,
            }
        }

        pub fn set_exists(&self, path: &str, exists: bool) {
            self.exists_map
                .borrow_mut()
                .insert(path.to_string(), exists);
        }
    }

    impl FsOps for MockFs {
        fn create_dir_all(&self, path: &Path) -> Result<(), std::io::Error> {
            self.created_dirs
                .borrow_mut()
                .push(path.to_string_lossy().to_string());
            Ok(())
        }

        fn path_exists(&self, path: &Path) -> bool {
            let key = path.to_string_lossy().to_string();
            self.exists_map.borrow().get(&key).copied().unwrap_or(false)
        }

        fn is_writable(&self, _path: &Path) -> bool {
            self.writable
        }
    }

    #[test]
    fn mock_records_create_calls() {
        let mock = MockFs::new();
        mock.create_dir_all(Path::new("/tmp/test")).unwrap();
        assert_eq!(mock.created_dirs.borrow().len(), 1);
        assert_eq!(mock.created_dirs.borrow()[0], "/tmp/test");
    }

    #[test]
    fn mock_path_exists_returns_set_value() {
        let mock = MockFs::new();
        mock.set_exists("/tmp/test", true);
        assert!(mock.path_exists(Path::new("/tmp/test")));
        assert!(!mock.path_exists(Path::new("/other")));
    }
}
