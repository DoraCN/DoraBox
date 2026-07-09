//! `ProgressReporter` 的 Tauri 绑定实现（Tauri IO 边界，constitution §2）。
//!
//! `core` 只依赖抽象 `ProgressReporter`；此处持 `AppHandle` 做 `emit`，由命令注入 `core`。

use crate::core::progress::ProgressEvent;
use crate::core::task::ProgressReporter;
use tauri::{AppHandle, Emitter};

/// 把 `core` 的进度上报转成 Tauri 事件发出。
pub struct TauriProgressReporter {
    app: AppHandle,
    event_name: String,
}

impl TauriProgressReporter {
    pub fn new(app: AppHandle, event_name: impl Into<String>) -> Self {
        TauriProgressReporter {
            app,
            event_name: event_name.into(),
        }
    }
}

impl ProgressReporter for TauriProgressReporter {
    fn report(&self, ev: &ProgressEvent) {
        let _ = self.app.emit(&self.event_name, ev);
    }
}
