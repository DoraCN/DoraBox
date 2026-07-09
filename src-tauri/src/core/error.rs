//! 统一错误类型（constitution §7 两型分离）。
//!
//! - `AppError`：内部富错误类型，供 `core`/内部以 `?` 传播与匹配。
//! - `ErrorPayload`：命令边界序列化给前端的 wire DTO（code/message/hint）。
//!
//! `core` 不 `use tauri`；`AppError` 为纯逻辑类型。

use serde::Serialize;

/// 内部富错误类型。后续特性按域扩展变体，但须保持 `code()` 稳定。
#[derive(Debug, thiserror::Error)]
pub enum AppError {
    /// 入参非法（面向用户，`message` 用中文）。
    #[error("{0}")]
    InvalidInput(String),
    /// 内部错误（未预期的失败）。
    #[error("{0}")]
    Internal(String),
}

impl AppError {
    /// 稳定的机器可读错误码（前端据此做逻辑分支，不随文案变化）。
    pub fn code(&self) -> &'static str {
        match self {
            AppError::InvalidInput(_) => "INVALID_INPUT",
            AppError::Internal(_) => "INTERNAL",
        }
    }

    /// 可选的中文修复建议。
    pub fn hint(&self) -> Option<String> {
        match self {
            AppError::InvalidInput(_) => Some("请检查输入是否为空或包含非法字符。".to_string()),
            AppError::Internal(_) => None,
        }
    }
}

/// 前端契约：命令边界统一返回此结构（禁止裸 String/panic 抛给前端）。
#[derive(Debug, Serialize, PartialEq, Eq)]
pub struct ErrorPayload {
    /// 机器可读错误码。
    pub code: String,
    /// 面向用户的中文提示。
    pub message: String,
    /// 可选修复建议。
    pub hint: Option<String>,
}

impl From<AppError> for ErrorPayload {
    fn from(err: AppError) -> Self {
        ErrorPayload {
            code: err.code().to_string(),
            hint: err.hint(),
            message: err.to_string(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn invalid_input_maps_to_payload_with_stable_code() {
        let payload: ErrorPayload = AppError::InvalidInput("路径不能为空".to_string()).into();
        assert_eq!(payload.code, "INVALID_INPUT");
        assert_eq!(payload.message, "路径不能为空");
        assert!(payload.hint.is_some());
    }

    #[test]
    fn internal_maps_to_payload_without_hint() {
        let payload: ErrorPayload = AppError::Internal("boom".to_string()).into();
        assert_eq!(payload.code, "INTERNAL");
        assert_eq!(payload.message, "boom");
        assert_eq!(payload.hint, None);
    }

    #[test]
    fn serializes_with_expected_field_names() {
        let payload: ErrorPayload = AppError::InvalidInput("x".to_string()).into();
        let json = serde_json::to_value(&payload).unwrap();
        assert_eq!(json["code"], "INVALID_INPUT");
        assert_eq!(json["message"], "x");
        assert!(json.get("hint").is_some());
    }

    #[test]
    fn internal_hint_serializes_as_null() {
        let payload: ErrorPayload = AppError::Internal("x".to_string()).into();
        let json = serde_json::to_value(&payload).unwrap();
        assert!(json["hint"].is_null());
    }
}
