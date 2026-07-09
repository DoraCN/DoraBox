// core：领域逻辑（纯逻辑，禁止直接 IO，不 use tauri）。
// 各子模块由 F00 tasks T02–T05 以 TDD 方式落地。

pub mod env;
pub mod error;
pub mod path;
pub mod progress;
pub mod task;
pub mod workspace;
