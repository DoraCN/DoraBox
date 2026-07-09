//! 工作目录管理（F01）。切片 A：路径合法性校验。

pub mod validate;

pub use validate::{validate_path, IssueKind, PathIssue, PathValidation, Severity};
