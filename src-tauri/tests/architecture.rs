//! 守宪法：依赖方向 / 分层边界校验（constitution §2，SM3）。
//!
//! 用字符串扫描断言 `core`/`infra` 源码不 `use tauri`、`core` 不依赖 `commands`、
//! `core` 不直接做 IO。轻量方案（不引额外 crate）；技术债见 F00 plan §3.6（S3）。
//!
//! 路径锚定 `CARGO_MANIFEST_DIR`，不依赖运行时 CWD（S3）。

use std::fs;
use std::path::{Path, PathBuf};

fn rust_files(dir: &Path) -> Vec<PathBuf> {
    let mut out = Vec::new();
    if let Ok(entries) = fs::read_dir(dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.is_dir() {
                out.extend(rust_files(&path));
            } else if path.extension().and_then(|e| e.to_str()) == Some("rs") {
                out.push(path);
            }
        }
    }
    out
}

fn manifest_subdir(rel: &str) -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join(rel)
}

/// 读取模块源码，剔除单元测试块（`#[cfg(test)]` 之后的内容）与注释行，
/// 只保留真实代码行，避免文档注释/测试代码里的字样触发误报。
fn code_lines(path: &Path) -> Vec<String> {
    let content = fs::read_to_string(path).unwrap_or_default();
    let effective = match content.find("#[cfg(test)]") {
        Some(idx) => &content[..idx],
        None => &content[..],
    };
    effective
        .lines()
        .map(|l| l.trim())
        .filter(|l| !l.starts_with("//") && !l.starts_with("*") && !l.starts_with("/*"))
        .map(|l| l.to_string())
        .collect()
}

/// 判断某文件的真实代码是否包含给定的**语句级** token（按行前缀匹配 `use`；
/// 其余 token 用整行包含）。
fn code_contains(path: &Path, needle: &str) -> bool {
    code_lines(path).iter().any(|line| line.contains(needle))
}

#[test]
fn core_and_infra_do_not_use_tauri() {
    for dir in ["src/core", "src/infra"] {
        for file in rust_files(&manifest_subdir(dir)) {
            assert!(
                !code_contains(&file, "use tauri"),
                "{:?} 不应 `use tauri`（core/infra 须可脱离 Tauri 编译）",
                file
            );
        }
    }
}

#[test]
fn core_does_not_depend_on_commands() {
    for file in rust_files(&manifest_subdir("src/core")) {
        assert!(
            !code_contains(&file, "use crate::commands"),
            "{:?} 不应依赖 commands（依赖方向须 commands→core）",
            file
        );
    }
}

#[test]
fn core_does_not_do_direct_io() {
    for file in rust_files(&manifest_subdir("src/core")) {
        for forbidden in ["std::fs::", "std::process::", "std::net::"] {
            assert!(
                !code_contains(&file, forbidden),
                "{:?} 不应直接 IO（含 {}），须经 infra trait",
                file,
                forbidden
            );
        }
    }
}
