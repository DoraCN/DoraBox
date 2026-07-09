//! 环境隔离引擎（F02）。
//!
//! 纯函数：输入工作目录路径结构 → 输出完整的 env 映射表。
//! 供 F03 终端注入与子进程隔离。无 IO、不 `use tauri`。

use std::collections::HashMap;
use std::path::PathBuf;

/// env 映射输出。
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct EnvMap {
    pub vars: HashMap<String, String>,
}

/// 平台路径配置。
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Platform {
    Unix, // macOS / Linux
    Windows,
}

impl Platform {
    /// PATH 分隔符。
    pub fn path_separator(self) -> char {
        match self {
            Platform::Unix => ':',
            Platform::Windows => ';',
        }
    }

    /// venv 可执行目录名。
    pub fn venv_bin_name(self) -> &'static str {
        match self {
            Platform::Unix => "bin",
            Platform::Windows => "Scripts",
        }
    }
}

/// 环境映射所需输入。
#[derive(Debug, Clone)]
pub struct EnvInput {
    pub workspace_root: PathBuf,
    pub dora_cli_dir: Option<PathBuf>,
    pub platform: Platform,
}

/// 构建完整的隔离环境映射表。
pub fn build_env_map(input: &EnvInput) -> EnvMap {
    let root = &input.workspace_root;
    let venv_dir = root.join("python").join("venv");
    let venv_bin = venv_dir.join(input.platform.venv_bin_name());
    let sep = input.platform.path_separator();

    let mut vars = HashMap::new();

    // 读取当前系统 PATH
    let system_path = std::env::var("PATH").unwrap_or_default();

    vars.insert(
        "VIRTUAL_ENV".to_string(),
        venv_dir.to_string_lossy().to_string(),
    );
    vars.insert(
        "PIP_CACHE_DIR".to_string(),
        root.join("caches")
            .join("pip")
            .to_string_lossy()
            .to_string(),
    );
    vars.insert(
        "UV_CACHE_DIR".to_string(),
        root.join("caches").join("uv").to_string_lossy().to_string(),
    );
    vars.insert(
        "UV_PYTHON_INSTALL_DIR".to_string(),
        root.join("python")
            .join("runtime")
            .to_string_lossy()
            .to_string(),
    );
    vars.insert(
        "PIP_CONFIG_FILE".to_string(),
        root.join("config")
            .join("pip.conf")
            .to_string_lossy()
            .to_string(),
    );
    vars.insert(
        "MODELSCOPE_CACHE".to_string(),
        root.join("models")
            .join("modelscope")
            .to_string_lossy()
            .to_string(),
    );
    vars.insert(
        "HF_HOME".to_string(),
        root.join("models").join("hf").to_string_lossy().to_string(),
    );

    // TMPDIR: Unix 用 TMPDIR，Windows 用 TEMP+TMP
    let tmp_dir = root.join("caches").join("tmp");
    if input.platform == Platform::Unix {
        vars.insert("TMPDIR".to_string(), tmp_dir.to_string_lossy().to_string());
    } else {
        let tmp = tmp_dir.to_string_lossy().to_string();
        vars.insert("TEMP".to_string(), tmp.clone());
        vars.insert("TMP".to_string(), tmp);
    }

    // PATH 拼接：venv bin 前置 + dora CLI 目录
    let mut path_parts = vec![venv_bin.to_string_lossy().to_string()];
    if let Some(dora_dir) = &input.dora_cli_dir {
        path_parts.push(dora_dir.to_string_lossy().to_string());
    }
    if !system_path.is_empty() {
        path_parts.push(system_path);
    }
    vars.insert("PATH".to_string(), path_parts.join(&sep.to_string()));

    EnvMap { vars }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn unix_input() -> EnvInput {
        EnvInput {
            workspace_root: PathBuf::from("/users/dev/dorabox"),
            dora_cli_dir: None,
            platform: Platform::Unix,
        }
    }

    fn win_input() -> EnvInput {
        EnvInput {
            workspace_root: PathBuf::from("C:\\dorabox"),
            dora_cli_dir: None,
            platform: Platform::Windows,
        }
    }

    #[test]
    fn unix_has_required_env_vars() {
        let map = build_env_map(&unix_input());
        let required = [
            "VIRTUAL_ENV",
            "PIP_CACHE_DIR",
            "UV_CACHE_DIR",
            "UV_PYTHON_INSTALL_DIR",
            "PIP_CONFIG_FILE",
            "MODELSCOPE_CACHE",
            "HF_HOME",
            "TMPDIR",
            "PATH",
        ];
        for key in required {
            assert!(map.vars.contains_key(key), "缺少 env: {}", key);
        }
    }

    #[test]
    fn windows_has_temp_not_tmpdir() {
        let map = build_env_map(&win_input());
        assert!(!map.vars.contains_key("TMPDIR"));
        assert!(map.vars.contains_key("TEMP"));
        assert!(map.vars.contains_key("TMP"));
    }

    #[test]
    fn unix_path_uses_colon() {
        let map = build_env_map(&unix_input());
        let path = map.vars.get("PATH").unwrap();
        assert!(path.contains(':'));
        assert!(!path.contains(';'));
    }

    #[test]
    fn windows_path_uses_semicolon() {
        let map = build_env_map(&win_input());
        let path = map.vars.get("PATH").unwrap();
        assert!(path.contains(';'), "Windows PATH 应使用 ; 分隔");
    }

    #[test]
    fn unix_venv_bin_is_bin() {
        let map = build_env_map(&unix_input());
        let path = map.vars.get("PATH").unwrap();
        assert!(path.contains("/python/venv/bin"), "Unix venv 应为 bin");
    }

    #[test]
    fn windows_venv_bin_is_scripts() {
        let map = build_env_map(&win_input());
        let path = map.vars.get("PATH").unwrap();
        // 仅验证目录名是 Scripts（分隔符随平台可能 / 或 \）
        assert!(
            path.contains("Scripts"),
            "Windows venv 应为 Scripts, path={}",
            path
        );
    }

    #[test]
    fn path_venv_is_first() {
        let map = build_env_map(&unix_input());
        let path = map.vars.get("PATH").unwrap();
        assert!(path.starts_with("/users/dev/dorabox/python/venv/bin"));
    }

    #[test]
    fn dora_cli_dir_included_in_path() {
        let mut input = unix_input();
        input.dora_cli_dir = Some(PathBuf::from("/Applications/DoraBox.app/dora"));
        let map = build_env_map(&input);
        let path = map.vars.get("PATH").unwrap();
        assert!(path.contains("/Applications/DoraBox.app/dora"));
    }

    #[test]
    fn path_starts_with_venv() {
        let map = build_env_map(&unix_input());
        let path = map.vars.get("PATH").unwrap();
        assert!(path.starts_with("/users/dev/dorabox/python/venv/bin"));
    }

    #[test]
    fn virutal_env_path_correct() {
        let map = build_env_map(&unix_input());
        assert_eq!(
            map.vars.get("VIRTUAL_ENV").unwrap(),
            "/users/dev/dorabox/python/venv"
        );
    }

    #[test]
    fn pip_config_file_path() {
        let map = build_env_map(&unix_input());
        assert_eq!(
            map.vars.get("PIP_CONFIG_FILE").unwrap(),
            "/users/dev/dorabox/config/pip.conf"
        );
    }

    #[test]
    fn is_pure_same_input_same_output() {
        let a = build_env_map(&unix_input());
        let b = build_env_map(&unix_input());
        assert_eq!(a, b);
    }
}
