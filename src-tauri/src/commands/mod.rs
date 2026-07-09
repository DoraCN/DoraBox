// commands：IPC 入口层（薄）+ Tauri IO 适配边界（emit/dialog/pty 桥接）。

pub mod reporter;
pub mod sample;
pub mod terminal;
pub mod workspace;

pub use sample::{normalize_path_cmd, start_sample_task};
