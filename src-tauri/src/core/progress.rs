//! 进度模型（constitution §6 可观测）：结构化进度事件与百分比计算。
//!
//! 纯逻辑：`ProgressEvent` 为序列化数据结构（camelCase 对齐前端），
//! `compute_percent` 为纯函数。不 `use tauri`、无 IO。

use serde::Serialize;

/// 进度状态（用 enum，非 stringly-typed）。
#[derive(Debug, Serialize, Clone, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum ProgressStatus {
    Running,
    Done,
    Failed,
}

/// 结构化进度事件，向前端推送（字段 camelCase 与 TS 对齐）。
#[derive(Debug, Serialize, Clone, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ProgressEvent {
    /// 当前步骤 id（可观测维度：正在执行哪一步）。
    pub step: String,
    /// 当前第几步（1-based）。
    pub current: u32,
    /// 总步数。
    pub total: u32,
    /// 百分比（0–100，由 `compute_percent` 得出）。
    pub percent: u8,
    /// 当前状态。
    pub status: ProgressStatus,
}

/// 计算百分比：
/// - `total == 0` → 0（避免除零）；
/// - `current > total` → 封顶 100；
/// - 否则四舍五入到最近整数百分比。
pub fn compute_percent(current: u32, total: u32) -> u8 {
    if total == 0 {
        return 0;
    }
    if current >= total {
        return 100;
    }
    ((current as f64 / total as f64) * 100.0).round() as u8
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn percent_zero_at_start() {
        assert_eq!(compute_percent(0, 5), 0);
    }

    #[test]
    fn percent_full_at_end() {
        assert_eq!(compute_percent(5, 5), 100);
    }

    #[test]
    fn percent_midpoint() {
        assert_eq!(compute_percent(3, 5), 60);
    }

    #[test]
    fn percent_total_zero_is_zero() {
        assert_eq!(compute_percent(1, 0), 0);
    }

    #[test]
    fn percent_over_total_caps_at_100() {
        assert_eq!(compute_percent(7, 5), 100);
    }

    #[test]
    fn status_serializes_camel_case() {
        let json = serde_json::to_value(ProgressStatus::Running).unwrap();
        assert_eq!(json, serde_json::json!("running"));
    }

    #[test]
    fn event_serializes_camel_case_fields() {
        let ev = ProgressEvent {
            step: "download".to_string(),
            current: 1,
            total: 5,
            percent: 20,
            status: ProgressStatus::Running,
        };
        let json = serde_json::to_value(&ev).unwrap();
        assert_eq!(json["step"], "download");
        assert_eq!(json["current"], 1);
        assert_eq!(json["total"], 5);
        assert_eq!(json["percent"], 20);
        assert_eq!(json["status"], "running");
    }
}
