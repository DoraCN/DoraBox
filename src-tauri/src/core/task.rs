//! 长任务编排（constitution §6 可观测，B1/B2 解耦要点）。
//!
//! `ProgressReporter` trait 定义在 `core`（因 `core` 要依赖它），其 Tauri 绑定的真实实现
//! （`emit` 事件）放在 `commands` 侧并注入——保证 `core` 不 `use tauri`、可脱离 Tauri 单测。
//!
//! `run_sample_task` 是纯编排：计算每步 `ProgressEvent` 并调 `reporter.report(...)`。

use crate::core::progress::{compute_percent, ProgressEvent, ProgressStatus};

/// 进度上报抽象。真实实现（`commands::reporter::TauriProgressReporter`）内部 `emit` 事件。
pub trait ProgressReporter {
    fn report(&self, ev: &ProgressEvent);
}

/// 样例长任务的固定步骤 id（F00 骨架演示）。
const SAMPLE_STEPS: &[&str] = &["prepare", "download", "extract", "configure", "finish"];

/// 样例长任务编排：逐步上报进度，末步为 `Done` 且百分比 100。
/// 纯逻辑，副作用（上报）经注入的 `reporter`。
pub fn run_sample_task(reporter: &dyn ProgressReporter) {
    let total = SAMPLE_STEPS.len() as u32;
    for (idx, step) in SAMPLE_STEPS.iter().enumerate() {
        let current = idx as u32 + 1;
        let is_last = current == total;
        let ev = ProgressEvent {
            step: (*step).to_string(),
            current,
            total,
            percent: compute_percent(current, total),
            status: if is_last {
                ProgressStatus::Done
            } else {
                ProgressStatus::Running
            },
        };
        reporter.report(&ev);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::RefCell;

    /// 记录所有收到的进度事件，供断言编排正确性。
    struct MockReporter {
        events: RefCell<Vec<ProgressEvent>>,
    }

    impl MockReporter {
        fn new() -> Self {
            MockReporter {
                events: RefCell::new(Vec::new()),
            }
        }
    }

    impl ProgressReporter for MockReporter {
        fn report(&self, ev: &ProgressEvent) {
            self.events.borrow_mut().push(ev.clone());
        }
    }

    #[test]
    fn reports_one_event_per_step() {
        let mock = MockReporter::new();
        run_sample_task(&mock);
        assert_eq!(mock.events.borrow().len(), SAMPLE_STEPS.len());
    }

    #[test]
    fn first_step_is_running() {
        let mock = MockReporter::new();
        run_sample_task(&mock);
        let events = mock.events.borrow();
        assert_eq!(events.first().unwrap().status, ProgressStatus::Running);
        assert_eq!(events.first().unwrap().current, 1);
    }

    #[test]
    fn last_step_is_done_and_full() {
        let mock = MockReporter::new();
        run_sample_task(&mock);
        let events = mock.events.borrow();
        let last = events.last().unwrap();
        assert_eq!(last.status, ProgressStatus::Done);
        assert_eq!(last.percent, 100);
    }

    #[test]
    fn step_id_sequence_is_correct() {
        let mock = MockReporter::new();
        run_sample_task(&mock);
        let ids: Vec<String> = mock
            .events
            .borrow()
            .iter()
            .map(|e| e.step.clone())
            .collect();
        assert_eq!(ids, SAMPLE_STEPS);
    }

    #[test]
    fn percent_is_monotonic_non_decreasing() {
        let mock = MockReporter::new();
        run_sample_task(&mock);
        let events = mock.events.borrow();
        for pair in events.windows(2) {
            assert!(pair[1].percent >= pair[0].percent);
        }
    }
}
