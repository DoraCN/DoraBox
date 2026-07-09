//! 工作目录路径合法性校验（F01 切片 A，纯逻辑）。
//!
//! 对**整个绝对路径**逐段做字符校验，产出分级问题列表：
//! - error（阻止）：空、空格/空白、非 ASCII（中文等）、特殊/危险字符、控制字符；
//! - warning（提示不阻止）：含大写字母（跨平台大小写敏感性差异）。
//!
//! 纯字符串逻辑：不触碰文件系统、不 `use tauri`，三平台结论一致。

use serde::Serialize;

/// 问题严重级别。
#[derive(Serialize, Clone, PartialEq, Eq, Debug)]
#[serde(rename_all = "camelCase")]
pub enum Severity {
    /// 阻止选用。
    Error,
    /// 提示但允许继续。
    Warning,
}

/// 问题类别。
#[derive(Serialize, Clone, PartialEq, Eq, Debug)]
#[serde(rename_all = "camelCase")]
pub enum IssueKind {
    /// 空路径 / 纯空白。
    Empty,
    /// 含空格或其他空白字符。
    Whitespace,
    /// 含非 ASCII 字符（如中文）。
    NonAscii,
    /// 含特殊 / shell 危险字符。
    SpecialChar,
    /// 含控制字符。
    ControlChar,
    /// 含大写字母（warning）。
    Uppercase,
}

/// 单条校验问题。
#[derive(Serialize, Clone, PartialEq, Eq, Debug)]
#[serde(rename_all = "camelCase")]
pub struct PathIssue {
    pub kind: IssueKind,
    pub severity: Severity,
    /// 面向用户的中文说明。
    pub message: String,
    /// 命中问题的路径片段（可定位到父级；`Empty` 时为 None）。
    pub segment: Option<String>,
}

/// 校验结果。
#[derive(Serialize, Clone, PartialEq, Eq, Debug)]
#[serde(rename_all = "camelCase")]
pub struct PathValidation {
    pub path: String,
    /// 无 error 即为 true（可含 warning）。
    pub ok: bool,
    pub issues: Vec<PathIssue>,
}

/// 合法段字符集：小写字母、数字、`.`、`-`、`_`。
fn is_allowed_segment_char(c: char) -> bool {
    c.is_ascii_lowercase() || c.is_ascii_digit() || matches!(c, '.' | '-' | '_')
}

/// 判断一个片段是否为 Windows 盘符（如 `C:`、`d:`）——合法结构，不参与字符校验。
fn is_drive_letter(seg: &str) -> bool {
    let bytes = seg.as_bytes();
    bytes.len() == 2 && bytes[0].is_ascii_alphabetic() && bytes[1] == b':'
}

/// 校验一个绝对路径字符串。
pub fn validate_path(path: &str) -> PathValidation {
    // 空 / 纯空白：直接判定。
    if path.trim().is_empty() {
        return PathValidation {
            path: path.to_string(),
            ok: false,
            issues: vec![PathIssue {
                kind: IssueKind::Empty,
                severity: Severity::Error,
                message: "路径为空，请选择一个工作目录。".to_string(),
                segment: None,
            }],
        };
    }

    // 按 / 与 \ 分段；忽略空片段（根、连续分隔符、盘符后）。
    let segments = path.split(['/', '\\']).filter(|s| !s.is_empty());

    // 各类别是否已记录（去重：同类别整体只报一条，segment 取首个命中片段）。
    let mut found: Vec<(IssueKind, String)> = Vec::new();
    let mut record = |kind: IssueKind, seg: &str| {
        if !found.iter().any(|(k, _)| *k == kind) {
            found.push((kind, seg.to_string()));
        }
    };

    for seg in segments {
        if is_drive_letter(seg) {
            continue;
        }
        for c in seg.chars() {
            if c.is_control() {
                record(IssueKind::ControlChar, seg);
            } else if c.is_whitespace() {
                record(IssueKind::Whitespace, seg);
            } else if !c.is_ascii() {
                record(IssueKind::NonAscii, seg);
            } else if c.is_ascii_uppercase() {
                record(IssueKind::Uppercase, seg);
            } else if !is_allowed_segment_char(c) {
                // 其余 ASCII 可见字符（& | ; $ ( ) ' " * ? < > ~ 空格已单列 等）。
                record(IssueKind::SpecialChar, seg);
            }
        }
    }

    let issues: Vec<PathIssue> = found
        .into_iter()
        .map(|(kind, seg)| issue_for(kind, seg))
        .collect();

    let ok = !issues.iter().any(|i| i.severity == Severity::Error);
    PathValidation {
        path: path.to_string(),
        ok,
        issues,
    }
}

fn issue_for(kind: IssueKind, seg: String) -> PathIssue {
    let (severity, message) = match kind {
        IssueKind::Empty => (
            Severity::Error,
            "路径为空，请选择一个工作目录。".to_string(),
        ),
        IssueKind::Whitespace => (
            Severity::Error,
            format!("路径片段 “{seg}” 含有空格，可能导致命令解析失败，请改用无空格的英文目录名。"),
        ),
        IssueKind::NonAscii => (
            Severity::Error,
            format!("路径片段 “{seg}” 含有非英文字符（如中文），部分工具可能无法处理，请改用纯英文目录。"),
        ),
        IssueKind::SpecialChar => (
            Severity::Error,
            format!("路径片段 “{seg}” 含有特殊字符，可能被命令行错误解析，请仅使用字母、数字、. - _。"),
        ),
        IssueKind::ControlChar => (
            Severity::Error,
            format!("路径片段 “{seg}” 含有不可见控制字符，请重新选择目录。"),
        ),
        IssueKind::Uppercase => (
            Severity::Warning,
            format!("路径片段 “{seg}” 含有大写字母，跨平台迁移时可能引起大小写混淆，建议使用全小写。"),
        ),
    };
    PathIssue {
        kind,
        severity,
        message,
        segment: Some(seg),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn kinds(v: &PathValidation) -> Vec<IssueKind> {
        v.issues.iter().map(|i| i.kind.clone()).collect()
    }

    #[test]
    fn clean_lowercase_path_has_no_issues() {
        let v = validate_path("/users/dev/dorabox");
        assert!(v.ok);
        assert!(v.issues.is_empty());
    }

    #[test]
    fn empty_path_is_error() {
        let v = validate_path("");
        assert!(!v.ok);
        assert_eq!(kinds(&v), vec![IssueKind::Empty]);
    }

    #[test]
    fn whitespace_only_path_is_empty_error() {
        let v = validate_path("   ");
        assert!(!v.ok);
        assert_eq!(kinds(&v), vec![IssueKind::Empty]);
    }

    #[test]
    fn space_in_segment_is_error() {
        let v = validate_path("/users/dev/my dorabox");
        assert!(!v.ok);
        assert!(kinds(&v).contains(&IssueKind::Whitespace));
    }

    #[test]
    fn chinese_is_non_ascii_error() {
        let v = validate_path("/users/张三/dorabox");
        assert!(!v.ok);
        assert!(kinds(&v).contains(&IssueKind::NonAscii));
    }

    #[test]
    fn special_char_is_error() {
        let v = validate_path("/users/dev/dora$box");
        assert!(!v.ok);
        assert!(kinds(&v).contains(&IssueKind::SpecialChar));
    }

    #[test]
    fn control_char_is_error() {
        let v = validate_path("/users/dev/dora\tbox");
        // 制表符既是控制字符也是空白：控制字符优先归类。
        assert!(!v.ok);
        assert!(kinds(&v).contains(&IssueKind::ControlChar));
    }

    #[test]
    fn uppercase_only_is_warning_and_ok() {
        let v = validate_path("/Users/Dev/dorabox");
        assert!(v.ok, "仅大写应可继续");
        assert_eq!(kinds(&v), vec![IssueKind::Uppercase]);
        assert_eq!(v.issues[0].severity, Severity::Warning);
    }

    #[test]
    fn reports_offending_parent_segment() {
        let v = validate_path("/Users/张三/dorabox");
        let non_ascii = v
            .issues
            .iter()
            .find(|i| i.kind == IssueKind::NonAscii)
            .unwrap();
        assert_eq!(non_ascii.segment.as_deref(), Some("张三"));
    }

    #[test]
    fn windows_drive_letter_is_not_flagged() {
        let v = validate_path("C:\\dev\\dorabox");
        // 盘符 C: 不应触发 Uppercase/SpecialChar（冒号是结构）。
        assert!(v.ok);
        assert!(v.issues.is_empty());
    }

    #[test]
    fn windows_path_with_bad_segment_still_detected() {
        let v = validate_path("C:\\dev\\我的项目");
        assert!(!v.ok);
        assert!(kinds(&v).contains(&IssueKind::NonAscii));
    }

    #[test]
    fn root_slash_structure_not_flagged() {
        let v = validate_path("/");
        // 只有分隔符、无片段 → 无问题（ok）。
        assert!(v.ok);
        assert!(v.issues.is_empty());
    }

    #[test]
    fn duplicate_kind_is_deduplicated() {
        let v = validate_path("/users/张三/李四/dorabox");
        let non_ascii_count = v
            .issues
            .iter()
            .filter(|i| i.kind == IssueKind::NonAscii)
            .count();
        assert_eq!(non_ascii_count, 1, "同类别应去重为一条");
    }

    #[test]
    fn multiple_distinct_issues_all_reported() {
        let v = validate_path("/Users/dev/my 项目$x");
        let ks = kinds(&v);
        assert!(ks.contains(&IssueKind::Uppercase));
        assert!(ks.contains(&IssueKind::Whitespace));
        assert!(ks.contains(&IssueKind::NonAscii));
        assert!(ks.contains(&IssueKind::SpecialChar));
        assert!(!v.ok);
    }

    #[test]
    fn is_pure_same_input_same_output() {
        let a = validate_path("/Users/张三/my dorabox");
        let b = validate_path("/Users/张三/my dorabox");
        assert_eq!(a, b);
    }

    #[test]
    fn serializes_camel_case() {
        let v = validate_path("/users/dev/My box");
        let json = serde_json::to_value(&v).unwrap();
        assert!(json["ok"].is_boolean());
        assert!(json["issues"].is_array());
        let first = &json["issues"][0];
        assert!(first["kind"].is_string());
        assert!(first["severity"].is_string());
        assert!(first["message"].is_string());
    }
}
