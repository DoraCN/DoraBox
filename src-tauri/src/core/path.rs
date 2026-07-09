//! 样例纯函数：路径字符串规范化（F00 骨架演示 `core` 纯逻辑单测）。
//!
//! 注意：这是 F00 的**占位样例**，仅做字符串层面校验/规范化，**不触碰真实文件系统**
//! （保证纯函数、无 IO、可单测）。真正的工作目录路径校验属 F01。

use crate::core::error::AppError;

/// 占位的非法字符集合（真正的跨平台路径规则在 F01 定义）。
const ILLEGAL_CHARS: &[char] = &['\0', '\n', '\r', '\t'];

/// 规范化一个路径字符串：
/// - 去除首尾空白；
/// - 空串 / 仅空白 → `InvalidInput`；
/// - 含非法字符 → `InvalidInput`；
/// - 将连续的反斜杠/正斜杠统一为单个正斜杠（仅字符串层面，不解析真实文件系统）。
pub fn normalize_path(input: &str) -> Result<String, AppError> {
    let trimmed = input.trim();
    if trimmed.is_empty() {
        return Err(AppError::InvalidInput("路径不能为空。".to_string()));
    }
    if trimmed.chars().any(|c| ILLEGAL_CHARS.contains(&c)) {
        return Err(AppError::InvalidInput("路径包含非法字符。".to_string()));
    }

    let mut normalized = String::with_capacity(trimmed.len());
    let mut prev_sep = false;
    for c in trimmed.chars() {
        let is_sep = c == '/' || c == '\\';
        if is_sep {
            if !prev_sep {
                normalized.push('/');
            }
            prev_sep = true;
        } else {
            normalized.push(c);
            prev_sep = false;
        }
    }
    Ok(normalized)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalizes_regular_path() {
        assert_eq!(normalize_path("foo/bar").unwrap(), "foo/bar");
    }

    #[test]
    fn trims_surrounding_whitespace() {
        assert_eq!(normalize_path("  foo/bar  ").unwrap(), "foo/bar");
    }

    #[test]
    fn collapses_and_unifies_separators() {
        assert_eq!(normalize_path("foo\\\\bar//baz").unwrap(), "foo/bar/baz");
    }

    #[test]
    fn empty_input_is_rejected() {
        let err = normalize_path("").unwrap_err();
        assert_eq!(err.code(), "INVALID_INPUT");
    }

    #[test]
    fn whitespace_only_is_rejected() {
        assert!(normalize_path("   ").is_err());
    }

    #[test]
    fn illegal_char_is_rejected() {
        let err = normalize_path("foo\nbar").unwrap_err();
        assert_eq!(err.code(), "INVALID_INPUT");
    }

    #[test]
    fn is_pure_same_input_same_output() {
        let a = normalize_path("a\\b//c").unwrap();
        let b = normalize_path("a\\b//c").unwrap();
        assert_eq!(a, b);
    }
}
