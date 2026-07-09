# F00 · 后端骨架与 IPC 约定 — 技术方案（plan.md）

- 特性 ID：F00-project-skeleton
- 对应 spec：`docs/specs/F00-project-skeleton/spec.md`（已审核 v1.2）
- 状态：已审核通过 v2（含第三轮复审订正 D1-D6）
- 约束依据：`constitution.md`（§1/§2/§3/§5/§6/§7/§8；§2 已于本轮回写 Tauri IO 边界）

> 本文件描述 **HOW**：架构、模块、接口、关键实现步骤、测试策略。经人工审核后进入 `tasks.md` 拆解与实现。

> **v2 修订摘要**（审核闭环）：
> - **B2**：明确"与 Tauri 绑定的副作用（emit/dialog/pty 桥接）由 `commands` 层承载；`core` 只依赖抽象 trait `ProgressReporter`；`infra` 只承载与 Tauri 无关的 IO"。已回写 `constitution.md §2`。
> - **B1**：长任务编排逻辑下沉到 `core::run_sample_task(reporter)`，`commands` 仅注入 Tauri 实现；core 单测用 mock reporter 验证步数/百分比，使进度样例成为可复用真骨架。
> - **S1**：`tests/no_pollution` 改为诚实形态（断言 F00 不发生任何 fs 写），SM9 在 F00 降级为"约定 + 占位"。
> - **S2**：SM/AC 区分「自动化可判定」与「人工 Validate」。
> - 次要项 N1（前端错误兜底）、N2（status 用 enum）、N3（opener 去留）、N4（clippy/fmt 入 DoD）已纳入。

---

## 1. 目标回顾（与 spec 对齐）

交付一套贯穿前后端三层、带统一错误、IPC 命令与事件样例、TDD 测试设施、可观测样例、依赖方向与无污染校验的**最小骨架**，不含业务功能。样例业务占位 = "路径规范化纯计算"。

技术定调（来自 spec §7 已关闭的开放问题）：
- 前端测试：Vitest + React Testing Library。
- 合规校验：用 Rust 测试断言，不加额外脚本。
- 样例命令：`core` 的路径规范化纯函数。
- 错误类型：`thiserror` 定义 `AppError`。

环境事实：Rust 1.95、Cargo 1.95、bun 1.3、Node 22、Tauri v2、React 19、Vite 7。

---

## 2. 架构与依赖方向

```
┌─────────────────────────── 前端 (src/) ───────────────────────────┐
│  features/skeleton/           样例占位界面（触发命令 + 订阅事件）    │
│  shared/ipc/                  invoke 封装 + event 订阅封装（唯一入口）│
│  shared/types/                与后端对齐的 TS 类型（手工，AppError…） │
└───────────────────────────┬───────────────────────────────────────┘
                            │  invoke(command)  /  listen(event)
┌───────────────────────────▼─────────── 后端 (src-tauri/src/) ──────┐
│  lib.rs            Builder 装配：注册命令、初始化                   │
│  commands/         IPC 入口层 + Tauri IO 边界（含 ProgressReporter  │
│      mod.rs, sample.rs, reporter.rs   的 Tauri 实现：emit 事件）     │
│  core/             领域逻辑（纯，无 IO，不 use tauri）               │
│      error.rs(AppError) path.rs(纯函数) progress.rs task.rs(编排+trait)│
│  infra/            与 Tauri 无关的 IO 适配（trait；F00 占位无真实 IO）│
│      mod.rs                                                          │
└────────────────────────────────────────────────────────────────────┘
```

依赖规则（constitution §2，v2 回写后）：
- `commands` → `core` → `infra(trait)`，单向。
- `core` 不 `use tauri::*`、不 `use crate::commands`、不直接做 IO；需要副作用时依赖注入的 trait。
- `infra` 承载**与 Tauri 无关**的 IO（fs/net/process/pty），通过 trait 暴露；不 `use tauri::*`。
- **Tauri 绑定副作用（emit/dialog/pty 桥接）由 `commands` 层承载**：`core` 只依赖抽象 `ProgressReporter`；其 Tauri 实现（内部持 `AppHandle` 做 `emit`）定义在 `commands` 侧并注入 `core`。
- 前端组件不得直接 `import { invoke/listen }`，只能经 `shared/ipc`。

---

## 3. 后端设计

### 3.1 crate 结构与模块

`src-tauri/src/` 布局：

```
lib.rs              # pub mod commands/core/infra; pub fn run() 装配 Builder
main.rs             # 现状保留：调用 dora_box_lib::run()
commands/
  mod.rs            # pub use；集中 generate_handler 列表
  sample.rs         # normalize_path_cmd + start_sample_task
  reporter.rs       # TauriProgressReporter：实现 core::task::ProgressReporter，内部持 AppHandle 做 emit
core/
  mod.rs            # pub mod error/path/progress/task
  error.rs          # AppError（thiserror）+ ErrorPayload（Serialize）
  path.rs           # normalize_path()：样例纯函数（校验+规范化，无 IO）
  progress.rs       # ProgressEvent + ProgressStatus(enum) + compute_percent()
  task.rs           # ProgressReporter trait + run_sample_task(reporter)：长任务编排（纯逻辑）
infra/
  mod.rs            # 与 Tauri 无关的 IO trait（本特性暂无真实 IO，占位/示例）
```

> **解耦要点（B1+B2 落地）**：
> - `ProgressReporter` trait 定义在 `core::task`（因 core 要依赖它），**非** infra——因为它的真实实现是 Tauri 绑定 IO。
> - 长任务编排 `run_sample_task(reporter: &dyn ProgressReporter)` 全在 `core`：计算每步 `ProgressEvent` 并调 `reporter.report(...)`。**纯逻辑**，core 单测用 `MockReporter` 断言"上报了 N 步、百分比正确、终态为 done"。
> - `commands::reporter::TauriProgressReporter` 实现该 trait，`report()` 内 `app.emit("skeleton://progress", ev)`。`start_sample_task` 命令构造它并调 `core::run_sample_task`。
> - 由此：`core`/`infra` 均不 `use tauri`；Tauri 绑定 IO 仅存在于 `commands`（符合回写后的 constitution §2）。
> - `infra` 在 F00 无真实 IO 需求，仅保留目录与一个占位 trait 以立骨架（NG1：不为造功能而加 IO）。

### 3.2 统一错误 `AppError`

```rust
// core/error.rs
#[derive(Debug, thiserror::Error)]
pub enum AppError {
    #[error("{0}")]
    InvalidInput(String),
    #[error("{0}")]
    Internal(String),
    // 后续特性按域扩展（保持 code 稳定）
}

impl AppError {
    pub fn code(&self) -> &'static str { /* 稳定机器码：INVALID_INPUT / INTERNAL */ }
    pub fn hint(&self) -> Option<String> { /* 可选中文修复建议 */ }
}

// 序列化为前端契约（constitution §7）
#[derive(serde::Serialize)]
pub struct ErrorPayload {
    pub code: String,      // 机器可读
    pub message: String,   // 中文，面向用户
    pub hint: Option<String>,
}
impl From<AppError> for ErrorPayload { /* ... */ }
```

- 命令签名统一：`Result<T, ErrorPayload>`（`T: Serialize`）。命令体内用 `AppError`，`?` 传播，最外层 `.map_err(ErrorPayload::from)`。
- 禁止 panic/裸 String 抛给前端（SM4/AC3）。

### 3.3 样例纯函数（core/path.rs）

`normalize_path(input: &str) -> Result<String, AppError>`：
- 校验非空、无非法字符（占位规则，真正的工作目录校验在 F01）。
- 规范化：trim、统一分隔符表示（此处仅字符串层面，不触碰真实文件系统 → 保证纯函数、无 IO、可单测）。
- 空输入 / 非法输入 → `AppError::InvalidInput`（带中文 message）。
- 单测覆盖：正常、空串、含非法字符、含多余空白（正常+边界，AC6）。

### 3.4 样例命令与事件（commands/sample.rs）

- `normalize_path_cmd(input: String) -> Result<String, ErrorPayload>`：调用 `core::path::normalize_path`，`.map_err(ErrorPayload::from)`。成功/失败两路径（SM5）。
- `start_sample_task(app: AppHandle) -> Result<(), ErrorPayload>`：构造 `TauriProgressReporter{app}`，调用 `core::task::run_sample_task(&reporter)`。**编排逻辑在 core，命令只做注入**（B1）。`reporter.report()` 内部 `app.emit("skeleton://progress", ev)` 逐步发出（如 5 步、0→100%），终态 `done`。事件名遵循 `domain://event`（constitution §7）。
  - **emit 类型注意（D5）**：Tauri `Emitter::emit` 要求 payload `Serialize + Clone`；`ProgressEvent` 已 derive `Clone`。`report(&self, ev: &ProgressEvent)` 中传 `ev`（`&T` 满足 `Serialize`）或 `ev.clone()` 均可。

### 3.5 进度模型（core/progress.rs + core/task.rs）

```rust
// core/progress.rs
#[derive(serde::Serialize, Clone, PartialEq, Debug)]
#[serde(rename_all = "camelCase")]
pub enum ProgressStatus { Running, Done, Failed }   // N2：enum，非 stringly-typed

#[derive(serde::Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ProgressEvent {
    pub step: String,          // 当前步骤 id（可观测维度②）
    pub current: u32,
    pub total: u32,
    pub percent: u8,           // 由 compute_percent 得出
    pub status: ProgressStatus,
}

pub fn compute_percent(current: u32, total: u32) -> u8 { /* total=0 → 0；封顶 100 */ }

// core/task.rs
pub trait ProgressReporter {
    fn report(&self, ev: &ProgressEvent);
}
pub fn run_sample_task(reporter: &dyn ProgressReporter) { /* 纯编排：循环生成 ev + report */ }
```
- `compute_percent` 单测：正常、`total=0`、`current>total`（封顶）三类边界（SM7）。
- `run_sample_task` 单测：注入 `MockReporter`，断言上报步数、末步 `percent==100 && status==Done`（SM6/SM7，B1）。

### 3.6 依赖方向 / 无污染 校验（Rust 测试断言，SM3 / SM9）

- **依赖方向测试**（SM3，自动化）：新增 `tests/architecture.rs`，读取 `src/core/` 与 `src/infra/` 下 `*.rs` 源码文本，断言不出现 `use tauri`、`core` 不出现 `use crate::commands`、不出现直接 IO 标志（`std::fs::`、`std::process::`、`std::net::`）。字符串扫描实现（轻量，不引额外 crate；用 `std::fs` 读源码——测试代码本身可做 IO，不受 core 约束）。
  - **技术债记录（S3）**：字符串扫描较脆弱（可被写法绕过/误判）。后续可升级为「把 `core` 拆为独立子 crate，用 Cargo 依赖图硬约束边界（core 的 `Cargo.toml` 不含 tauri 依赖即编译期保证）」。F00 暂用轻量方案（规避工具复杂性，SKILL 陷阱⑤）。
- **无污染测试**（SM9，F00 降级为"约定 + 占位"，S1 修订）：F00 全流程**不写盘**。`tests/no_pollution.rs` 采用**诚实形态**：断言 `core::path::normalize_path` 为纯函数（同输入同输出、多次调用无外部状态变化），并以注释声明"真实的写盘路径约束验证随 F01（首个写盘特性）落地"。**不再**为凑 SM9 给 `normalize_path` 硬塞"拒绝系统级前缀"逻辑（避免为测试造功能）。

### 3.7 Cargo 依赖新增

`src-tauri/Cargo.toml` `[dependencies]` 增加：
- `thiserror = "2"`（AppError）

`[dev-dependencies]`：F00 无需新增（架构/无污染测试用 `std` 即可）。`tempfile` 留待 F01 写盘特性再引入（NG：不提前引未用依赖）。

保留现有 `serde`/`serde_json`/`tauri`。`tauri-plugin-opener` 见 §3.8 决定去留。

### 3.8 插件与 lib.rs 装配（N3）

- 当前模板含 `tauri-plugin-opener`。F00 不使用外部打开能力 → **移除** `tauri-plugin-opener`（Cargo 依赖 + `lib.rs` `.plugin(...)` + `package.json` 的 `@tauri-apps/plugin-opener` + `capabilities/default.json` 的 `"opener:default"`），保持骨架最小干净。若后续特性需要再按需引入。
- `lib.rs`：`pub mod commands; pub mod core; pub mod infra;`；`run()` 中 `invoke_handler(generate_handler![commands::normalize_path_cmd, commands::start_sample_task])`；移除 `greet`。

---

## 4. 前端设计

### 4.1 目录

```
src/
  main.tsx                 # 保留入口
  App.tsx                  # 精简为渲染 features/skeleton（移除模板）
  features/skeleton/
    SkeletonPanel.tsx      # 输入 path→调用命令→显示结果/错误；按钮触发长任务→进度条
  shared/
    ipc/
      index.ts             # call<T>(cmd,args) 封装 + onEvent(name,cb) 封装
      errors.ts            # AppErrorPayload 类型守卫 / 归一
    types/
      index.ts             # ErrorPayload、ProgressEvent 等与后端对齐的 TS 类型
```

### 4.2 `shared/ipc`

- `call<T>(command, args?)`：包 `@tauri-apps/api/core` 的 `invoke`；捕获 reject，归一为 `AppErrorPayload`（含 code/message/hint）。前端组件永远拿到结构化错误（AC3）。
- **错误归一兜底（N1）**：reject 值形状不定（后端 `ErrorPayload` / 网络异常 / 字符串 / 未知）。`errors.ts` 用类型守卫判断是否合法 `ErrorPayload`；不合法则包装成 `{ code: 'UNKNOWN', message: String(err), hint: undefined }`。保证 `call` **永远** reject 出结构化 `AppErrorPayload`，AC3 在异常路径亦稳定。
- `onEvent<T>(name, cb)`：包 `@tauri-apps/api/event` 的 `listen`，返回取消订阅（Promise<UnlistenFn>）。组件在 `useEffect` cleanup 调用（遵循官方 pitfall：await 后再 unlisten）。
- 组件禁止直接 import `invoke`/`listen`（约定，Review + 架构习惯检查）。

### 4.3 样例界面 `SkeletonPanel`

- 输入框 + "规范化"按钮 → `call<string>('normalize_path_cmd',{input})` → 成功显示结果，失败显示 `message`(+`hint`)。
- "运行样例任务"按钮 → `call('start_sample_task')`；`useEffect` 内 `onEvent<ProgressEvent>('skeleton://progress')` 更新进度（step/percent/status），卸载时清理订阅。
- 纯占位样式，无 UI 库（NG2/NG3）。

### 4.4 前端测试

- 引入 devDependencies：`vitest`、`@testing-library/react`、`@testing-library/jest-dom`、`jsdom`（`@vitejs/plugin-react` 已有）。
- 在 `vite.config.ts` 内加 `test` 字段（`environment: 'jsdom'`、`globals: true`、setup 引入 jest-dom），文件顶部加 `/// <reference types="vitest/config" />`。`test` 字段不影响 `tauri dev`（R1）。
- `package.json` 增 `"test": "vitest run"`、`"test:watch": "vitest"`。
- 用例（SM8）：
  1. mock `@tauri-apps/api/core` 的 `invoke`，验证 `call` 成功分支返回值；
  2. mock invoke reject 合法 `ErrorPayload` → `call` 归一后 code/message 正确；
  3. mock invoke reject **非法形状**（如裸字符串）→ 归一为 `code: 'UNKNOWN'`（N1 兜底）。

---

## 5. IPC 契约汇总（本特性落地）

| 类型 | 名称 | 入参 | 出参 | 说明 |
|---|---|---|---|---|
| command | `normalize_path_cmd` | `{ input: string }` | `Result<string, ErrorPayload>` | 样例纯计算贯通三层 |
| command | `start_sample_task` | `{}` | `Result<void, ErrorPayload>` | 触发样例长任务 |
| event | `skeleton://progress` | — | `ProgressEvent` | 长任务进度上报 |

命名规范固化：命令 `snake_case` 动宾；事件 `domain://event`；错误统一 `ErrorPayload`。后续特性沿用。

---

## 6. 测试策略（TDD 红→绿→重构）

| 层 | 测试 | 覆盖 spec |
|---|---|---|
| core/path | 正常/空/非法/空白 单测 | SM7, AC6 |
| core/progress | `compute_percent`：正常 + total=0 + current>total 封顶 | SM7 |
| core/task | `run_sample_task` 注入 MockReporter：步数、末步 percent==100 && Done | SM6, SM7（B1） |
| core/error | `AppError`→`ErrorPayload` 序列化形状（code/message/hint） | SM4 |
| tests/architecture | core/infra 无 `use tauri`；core 无 `use crate::commands`；core 无直接 IO | SM3 |
| tests/no_pollution | `normalize_path` 纯函数性（无副作用）；F00 不写盘（诚实占位，S1） | SM9（占位） |
| 前端 shared/ipc | invoke 成功 / 合法 ErrorPayload / 非法形状兜底 UNKNOWN | SM8（N1） |
| 构建 | `cargo build`/`bun run build` | SM1 |
| 运行 | `bun run tauri dev` 冒烟 | SM2（人工 Validate） |

命令：后端 `cargo test`（在 `src-tauri/`）；前端 `bun run test`。质量门：`cargo fmt --check` + `cargo clippy -- -D warnings`（N4，纳入 DoD）。

---

## 7. 关键实现步骤（供 tasks 拆解参考）

1. 后端加依赖 `thiserror`；移除 `tauri-plugin-opener`（Cargo + lib.rs + package.json + capabilities）（§3.8）。
2. 建 `core/error.rs`（先写 `AppError`→`ErrorPayload` 序列化测试 → 实现）。
3. 建 `core/path.rs`（先写单测 → 实现 normalize_path，纯函数无 IO）。
4. 建 `core/progress.rs`（先写 `compute_percent` 边界测试 → 实现；`ProgressStatus` 用 enum）。
5. 建 `core/task.rs`（`ProgressReporter` trait + `run_sample_task`；先写 MockReporter 测试 → 实现编排）。
6. 建 `infra/mod.rs`（占位，F00 无真实 IO）。
7. 建 `commands/reporter.rs`（`TauriProgressReporter` 实现 trait，emit）+ `commands/sample.rs`（两命令）+ `lib.rs` 注册；移除 `greet`。
8. 加 `tests/architecture.rs`、`tests/no_pollution.rs`。
9. 前端：`shared/types`、`shared/ipc`（含 errors 兜底）（先写 ipc 测试 → 实现）。
10. 前端：`SkeletonPanel` + 精简 `App.tsx`，移除模板资源（logo 三件套、App.css 模板样式）。
11. 前端测试设施：装 vitest 等、配 `vite.config.ts` test 字段、加 scripts。
12. 全量验证：`cargo test`/`cargo clippy`/`cargo fmt --check` + `bun run test` + `bun run build` 全绿 + `tauri dev` 冒烟 + 目录/命名 Review。

---

## 8. 风险与规避

- **R1 vitest 与 Tauri 的 vite server 配置冲突**：`test` 字段只在测试时生效，不影响 `tauri dev`；必要时拆 `vitest.config.ts`。
- **R2 架构测试用字符串扫描误判**：限定扫描 `src/core/`、`src/infra/`，用精确 token（`use tauri`、`std::fs::`、`std::process::`、`std::net::`），必要时白名单注释豁免。轻量方案，技术债见 §3.6（S3）。
- **R3 core 不依赖 tauri 却要 emit**：`ProgressReporter` trait 在 `core`、Tauri 实现在 `commands` 侧注入，已在 §3.1 / §3.4 处理（B1/B2，并回写 constitution §2）。
- **R4 过度设计**：F00 只放"一个样例"证明每条链路，不铺开多命令（对齐 NG1、SKILL 陷阱①）。
- **R5 移除 opener 影响构建**：需同步四处（Cargo/lib.rs/package.json/capabilities），遗漏会编译或运行报错；步骤 1 统一处理并即时 `cargo build` 验证。

---

## 9. 完成定义（DoD）

- spec §2 全部「自动化可判定」SM 通过；「人工 Validate」SM/AC 经 Review 确认。
- `cargo test` 全绿；`cargo clippy -- -D warnings` 无告警；`cargo fmt --check` 通过。
- `bun run test` 全绿；`cargo build` / `bun run build` 成功；`tauri dev` 冒烟通过。
- 目录/命名/依赖方向经人工 Review 符合 constitution（含 §2 v2 边界）。
- 默认模板（greet / logo 三件套 / opener 插件）已移除。
