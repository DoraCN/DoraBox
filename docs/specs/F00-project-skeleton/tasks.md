# F00 · 后端骨架与 IPC 约定 — 任务清单（tasks.md）

- 特性 ID：F00-project-skeleton
- 对应 spec：`docs/specs/F00-project-skeleton/spec.md`（v1.2）
- 对应 plan：`docs/specs/F00-project-skeleton/plan.md`（v2）
- 状态：✅ 已实现（T01–T11 全部完成；`cargo test`/`clippy`/`fmt` + `bun test`/`build` 全绿。人工 Validate `tauri dev` 冒烟待你确认）

> 每个任务是一个**可独立验证的原子交付物**，遵循 TDD 红→绿→重构。
> 状态标记：`[ ]` 待办 / `[~]` 进行中 / `[x]` 完成。
> 约定：后端命令在 `src-tauri/` 下执行；前端命令在仓库根执行。

---

## 执行顺序与依赖

```
T01(依赖清理+三层空壳) ─┬─ T02(core/error) ─┐
                        ├─ T03(core/path)   ├─ T06(commands+lib) ─ T07(架构/无污染测试) ─┐
                        ├─ T04(core/progress)┤                                            │
                        └─ T05(core/task)   ─┘                                            │
前端: T08(测试设施) ─ T09(shared/types+ipc) ─ T10(SkeletonPanel/App)                     │
                                                                                         │
                                                             T11(全量验证 + 人工 Validate)◄┘
```

- **组内串行**：T02–T06 都改后端 `src/` 与 `Cargo.toml`，按序做。
- **组间并发**：后端组（T01–T07）与前端设施 T08 可并行；但 T09/T10 依赖后端契约（类型/命令名）已在 plan 固定，故可与后端并行开发、最后于 T11 汇合验证。
- **可见性铁律（S2）**：凡被集成测试（`tests/*.rs`，独立 crate）引用的后端项，其模块链与函数须全程 `pub`（`pub mod core; pub mod path; pub fn normalize_path`…），否则集成测试编译不过。
- **测试过滤写法（D1）**：单模块任务用**模块路径**过滤且限定 lib 目标，避免子串误命中与跨目标运行——`cargo test --lib core::<mod>::`（如 `cargo test --lib core::path::`）。全量验证才用 `cargo test`。

---

## 后端任务

### [x] T01 · 清理模板依赖，建立三层模块骨架
- **改动**：
  - `src-tauri/Cargo.toml`：`[dependencies]` 加 `thiserror = "2"`；移除 `tauri-plugin-opener`。
  - `src-tauri/src/lib.rs`：声明 `pub mod commands; pub mod core; pub mod infra;`；移除 `greet` 与 `.plugin(tauri_plugin_opener::init())`；`invoke_handler` 暂空或占位。
  - 建空模块文件：`core/mod.rs`、`commands/mod.rs`（各含 `pub mod` 占位或注释）；`infra/mod.rs` 留占位注释（F00 无真实 IO；说明"与 Tauri 无关的 IO 适配将于 F01+ 引入"）。
  - `package.json`：移除 `@tauri-apps/plugin-opener`。
  - `src-tauri/capabilities/default.json`：移除 `"opener:default"`。
- **完成标准**：`cargo build`（在 `src-tauri/`）成功；`rg "greet|opener" src-tauri src package.json` 无业务残留；`core`/`infra` 不 `use tauri`。
- **覆盖**：SM1（部分）、SM3（三层目录含 infra 占位）、plan §3.1/§3.8。

### [x] T02 · core/error.rs — AppError + ErrorPayload（TDD）
- **红**：写单测：`AppError::InvalidInput("x")` → `ErrorPayload{ code:"INVALID_INPUT", message:"x", hint }`；`Internal` 同理。断言序列化 JSON 字段名（`code/message/hint`）。
- **绿**：实现 `AppError`（thiserror enum）、`code()`、`hint()`、`ErrorPayload`（`#[derive(Serialize)]`）、`From<AppError> for ErrorPayload`。
- **完成标准**：`cargo test --lib core::error::` 通过；`AppError` 不 `use tauri`；被集成测试引用的项须 `pub`（模块链 + 类型/函数，S2）。
- **覆盖**：SM4、AC3。

### [x] T03 · core/path.rs — normalize_path 纯函数（TDD）
- **红**：写单测覆盖：正常路径 → 规范化输出；空串 → `Err(InvalidInput)`；含非法字符 → `Err(InvalidInput)`；含首尾空白 → trim 后正常。
- **绿**：实现 `normalize_path(input:&str)->Result<String,AppError>`，纯字符串处理，无 IO。
- **完成标准**：`cargo test --lib core::path::` 通过；函数内无 `std::fs`/`std::process`；`pub mod path` + `pub fn normalize_path`（供 T07b 集成测试引用，S2）。
- **覆盖**：SM7、AC6、SM9（纯函数性由 T07b 校验）。

### [x] T04 · core/progress.rs — ProgressEvent/ProgressStatus/compute_percent（TDD）
- **红**：写单测 `compute_percent`：`(0,5)=0`、`(5,5)=100`、`(3,5)=60`、`(1,0)=0`（total=0）、`(7,5)=100`（封顶）。
- **绿**：定义 `ProgressStatus`（enum + serde camelCase）、`ProgressEvent`（serde camelCase）、实现 `compute_percent`。
- **完成标准**：`cargo test --lib core::progress::` 通过。
- **覆盖**：SM6、SM7、N2。

### [x] T05 · core/task.rs — ProgressReporter trait + run_sample_task（TDD）
- **红**：定义 `MockReporter`（记录收到的 `ProgressEvent` 列表）；写单测：调用 `run_sample_task(&mock)` 后，断言上报步数==预期、首步 `status==Running`、末步 `percent==100 && status==Done`、step id 序列正确。
- **绿**：定义 `ProgressReporter` trait；实现 `run_sample_task(reporter:&dyn ProgressReporter)`（固定 N 步循环，用 `compute_percent`，末步终态）。
- **完成标准**：`cargo test --lib core::task::` 通过；`core/task.rs` 不 `use tauri`。
- **覆盖**：SM6、SM7、B1。

### [x] T06 · commands — reporter.rs + sample.rs + lib.rs 注册
- **改动**：
  - `commands/reporter.rs`：`TauriProgressReporter{ app: AppHandle }` 实现 `core::task::ProgressReporter`，`report()` 内 `app.emit("skeleton://progress", ev)`。
  - `commands/sample.rs`：`normalize_path_cmd(input:String)->Result<String,ErrorPayload>`；`start_sample_task(app:AppHandle)->Result<(),ErrorPayload>`（构造 reporter → `core::task::run_sample_task`）。
  - `commands/mod.rs`：`pub use` 两命令。
  - `lib.rs`：`generate_handler![commands::normalize_path_cmd, commands::start_sample_task]`。
- **完成标准**：`cargo build` 成功；`cargo test` 全绿；事件名字符串 `skeleton://progress`（Tauri 校验通过）。
- **无单测说明（N1）**：命令层为薄适配（仅注入 + 调用 core + emit），逻辑已被 T02–T05 的 core 单测覆盖；其端到端表现由 T09（前端归一）+ T11（手动冒烟 + emit 观察）验证，故本任务不单列后端单测。
- **覆盖**：SM5、SM6、B2。

### [x] T07 · tests/architecture.rs + tests/no_pollution.rs（守宪法）
- **T07a 架构测试**：读取 `src/core/`、`src/infra/` 下 `*.rs`（路径锚定 `concat!(env!("CARGO_MANIFEST_DIR"), "/src/core")` 等，避免依赖 CWD，S3），断言不含 `use tauri`；`core` 不含 `use crate::commands`；`core` 不含 `std::fs::`/`std::process::`/`std::net::`。
- **T07b 无污染测试**：`use dora_box_lib::core::path::normalize_path`（依赖 S2 的 pub 链），断言纯函数性（同输入两次调用输出相等，无 panic）；注释声明真实写盘约束随 F01 落地。
- **完成标准**：`cargo test --test architecture --test no_pollution` 通过。
- **有效性自检**：守卫测试正常态为绿；临时在某个 `core/*.rs` 加一行 `use tauri;` 应使架构测试变红，确认断言真正生效，验证后回退。
- **覆盖**：SM3、SM9。

---

## 前端任务

### [x] T08 · 前端测试设施
- **改动**：
  - devDependencies 装：`vitest`、`@testing-library/react`、`@testing-library/jest-dom`、`jsdom`。
  - `vite.config.ts`：加 `/// <reference types="vitest/config" />` 与 `test`（`environment:'jsdom'`、`globals:true`、`setupFiles`）。
  - 新增 `src/test/setup.ts`：`import '@testing-library/jest-dom'`。
  - `package.json`：加 `"test":"vitest run"`、`"test:watch":"vitest"`。
- **完成标准**：`bun run test` 能运行（0 用例或占位用例通过），不影响 `bun run tauri dev` 配置。
- **RTL 预留说明（N3）**：F00 仅测 ipc 封装（纯函数），暂无组件测试；`@testing-library/react` 为后续特性的组件测试预装，非本特性未用依赖冗余。
- **覆盖**：SM8（设施）、R1。

### [x] T09 · shared/types + shared/ipc（TDD）
- **红**：写 `src/shared/ipc/ipc.test.ts`：mock `@tauri-apps/api/core` 的 `invoke`：
  1. resolve 值 → `call` 返回该值；
  2. reject 合法 `ErrorPayload` → `call` reject 出同形结构（code/message/hint）；
  3. reject 非法形状（裸字符串）→ 归一为 `{code:'UNKNOWN', message:<string>}`。
- **绿**：
  - `shared/types/index.ts`：`ErrorPayload`、`ProgressEvent`、`ProgressStatus`（对齐后端 camelCase）。
  - `shared/ipc/errors.ts`：`isErrorPayload` 守卫 + `normalizeError`（兜底 UNKNOWN）。
  - `shared/ipc/index.ts`：`call<T>(cmd,args?)`、`onEvent<T>(name,cb)`。
- **完成标准**：`bun run test` 相关用例全绿。
- **覆盖**：SM5、SM8、N1、AC3。

### [x] T10 · SkeletonPanel + 精简 App
- **改动**：
  - `features/skeleton/SkeletonPanel.tsx`：输入框 + "规范化"按钮（`call('normalize_path_cmd')`，显示结果/错误 message+hint）；"运行样例任务"按钮（`call('start_sample_task')` + `useEffect` 订阅 `skeleton://progress` 更新进度，cleanup 取消订阅）。
  - `App.tsx`：精简为渲染 `<SkeletonPanel/>`，移除 logo/greet 模板。
  - **待清理清单（D4）**：`src/App.css`（模板样式，删或清空）、`src/assets/react.svg`、`src/assets/`（若空则删）、`public/tauri.svg`、`public/vite.svg`；一并删除对它们的所有 `import`/引用。
  - **`index.html` 模板残留（D6）**：移除/替换 `<link rel="icon" href="/vite.svg">`（删除 `public/vite.svg` 后该引用会 404），标题 `<title>Tauri + React + Typescript</title>` 改为 `dora-box`（清除官方模板痕迹）。
- **完成标准**：`bun run build`（`tsc && vite build`）成功。**注意 `tsconfig` 已开 `noUnusedLocals`/`noUnusedParameters`，任何残留未用 import / 未用变量都会使 `tsc` 直接报错**（D4）；须零 TS 报错、无悬挂资源引用。
- **覆盖**：SM1、SM2、AC2、NG2/NG3。

---

## 验证任务

### [x] T11 · 全量验证 + 人工 Validate
- **自动化**（须全绿）：
  - `cd src-tauri && cargo test`
  - `cd src-tauri && cargo clippy -- -D warnings`
  - `cd src-tauri && cargo fmt --check`
  - `cd src-tauri && cargo build`
  - `bun run test`
  - `bun run build`
- **人工 Validate（不可省略）**：
  - `bun run tauri dev` 启动：窗口加载、无控制台报错、无 greet/logo 模板（SM2/AC2）。
  - 触发"规范化"失败分支 → 界面显示中文 `message`（AC3）。
  - 触发"样例任务" → 进度条按事件实时更新至 100% 终态（AC4）。
  - Review 目录/命名/依赖方向符合 constitution §1.1/§2/§8（SM10/AC7）。
- **完成标准**：以上全部通过；spec §2 自动化 SM 判定通过、人工 SM/AC 确认。
- **覆盖**：SM1–SM10、AC1–AC7、DoD。

---

## 交付物汇总（对照 plan）

| 文件 | 任务 |
|---|---|
| `src-tauri/Cargo.toml` / `capabilities/default.json` / `package.json` | T01, T08 |
| `src-tauri/src/lib.rs` | T01, T06 |
| `src-tauri/src/core/{mod,error,path,progress,task}.rs` | T01(mod), T02–T05 |
| `src-tauri/src/infra/mod.rs` | T01 |
| `src-tauri/src/commands/{mod,reporter,sample}.rs` | T06 |
| `src-tauri/tests/{architecture,no_pollution}.rs` | T07 |
| `src/shared/{types,ipc}/**` | T09 |
| `src/features/skeleton/SkeletonPanel.tsx`、`src/App.tsx`、`index.html` | T10 |
| `vite.config.ts`、`src/test/setup.ts` | T08 |
