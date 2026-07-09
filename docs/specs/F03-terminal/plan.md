# F03 · 内置终端 — 技术方案

## 1. 架构

```
xterm.js (features/terminal/TerminalView)
  ↕ invoke/event (terminal://data/input/resize)
commands/terminal.rs (Tauri IO 边界)
  - start_terminal: 创建 PTY + spawn shell → 读循环发射 terminal://data
  - write_terminal: 写入 keystrokes
  - resize_terminal: resize PTY
  ↕
infra/terminal.rs (portable-pty wrapper)
  - TerminalSession: openpty → spawn → read → write → resize
  ↕
core/env: build_env_map() 输出注入 pty env
```

## 2. 后端设计

### infra/terminal.rs
```rust
pub struct TerminalSession { master: Box<dyn MasterPty>, writer: Box<dyn Write + Send> }
impl TerminalSession {
    pub fn spawn(env: HashMap<String,String>) -> Result<Self>
    pub fn write(&mut self, data: &[u8])  // 写 keystrokes
    pub fn try_read(&mut self, buf: &mut [u8]) -> Option<usize>  // 非阻塞读
    pub fn resize(&self, rows: u16, cols: u16)
    pub fn child_pid(&self) -> Option<u32>
}
```

### commands/terminal.rs
- `start_terminal(app, env:Vec<(String,String)>)` — async，spawn 后 spawn 读线程，每读到数据 emit `terminal://data`
- `write_terminal(data: Vec<u8>)` — 写入 PTY
- `resize_terminal(rows: u16, cols: u16)` — resize PTY

## 3. 前端设计

- `features/terminal/TerminalView.tsx` — xterm.js 组件，Fit addon 自动宽高
- 挂载到 TerminalDock 的 `#terminal-container` + 全屏 `/terminal` 路由
- xterm 实例用 ref 持久，跨路由不销毁
- 订阅 `terminal://data`，调用 `write_terminal` 发送 keystrokes
- Fit addon 监听 resize

## 4. 测试策略

- infra/terminal: 集成测试（实际 PTY，仅在本地跑，mock 不可行）
- frontend: mock invoke/events 验证渲染
