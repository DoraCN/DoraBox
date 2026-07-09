// infra：与 Tauri 无关的副作用适配层（fs/net/process/pty），以 trait 暴露便于 mock。
// F00 无真实 IO 需求，仅保留目录占位；真实 IO 适配将于 F01+ 引入。
