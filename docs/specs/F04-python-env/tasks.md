# F04 · Python 环境安装 — 任务清单（tasks.md）

- 特性 ID：F04-python-env
- 对应 spec：`docs/specs/F04-python-env/spec.md`（v2）
- 对应 plan：`docs/specs/F04-python-env/plan.md`（v2）
- 状态：已审核通过 · 待执行（前置 F00/F01 实现后方可开工，见下）

> 每个任务是一个**可独立验证的原子交付物**，遵循 TDD 红→绿→重构。
> 状态标记：`[ ]` 待办 / `[~]` 进行中 / `[x]` 完成。
> 测试过滤统一：单模块用 `cargo test --lib core::<mod>::`；集成测试 `cargo test --test <name>`（沿用 F00 约定）。

---

## 0. 前置依赖与约定（开工前必读）

- **依赖 F00**：三层骨架、`AppError`/`ErrorPayload`、`ProgressReporter` trait、`shared/ipc`、测试设施必须已就绪。
- **依赖 F01（尚未实现）**：`WorkspacePaths`（工作目录路径源）、`.dorabox/state.json` 状态框架、`.dorabox/logs/` 日志框架、磁盘检查。
  - **处理策略（B4）**：F01 未完成时，本特性所需的最小契约以**临时 trait/桩**在 core 内定义（`WorkspacePathsLike`、`StateStore`、`Logger` 接口），F01 落地后替换为其真实类型并删桩。tasks 中标 `【F01桩】` 的任务须在 F01 完成后回看对齐。
- **step id 命名空间**：本特性所有 `ProgressEvent.step` 带 `python:` 前缀。
- **多来源**：`PySource::Bundled`（全量版内置 Python）/ `PySource::Download`（精简版 uv 下载，可代理）。
- **Python 版本**：`<PY_VERSION>` 占位，实现取 `.dorabox/config.json`；具体值待实测（F04-Q2）。

---

## 执行顺序与依赖

```
T01(依赖/骨架) ─┬─ T02(paths)【F01桩】
                ├─ T03(version)
                ├─ T04(uvcmd)
                ├─ T05(infra: CommandRunner/FsProbe + Mock)
                └─ T06(plan 状态机·多来源)─ T07(commands) ─ T08(no_pollution)
前端: T09(触发点+进度订阅)
                                            T10(全量验证 + 人工冒烟)
```

- **组内串行**：T02–T07 改后端 `core`/`commands`，按序。
- T03/T04 可与 T02 并行（互不依赖）。
- T05 供 T06 注入 mock。

---

## 后端任务

### [ ] T01 · 特性骨架与依赖
- **改动**：建 `core/python_env/`（`mod.rs`）、`infra`（若 F04 首引则建）目录；`core/mod.rs` 挂 `pub mod python_env`；无新增外部 crate（`std::process` 足够；dev 用 `tempfile`）。
- **完成标准**：`cargo build` 成功；空模块可编译。
- **覆盖**：plan §3.1。

### [ ] T02 · core/python_env/paths.rs — 工作目录路径（TDD）【F01桩】
- **红**：单测断言 `runtime_dir/venv_dir/uv_cache_dir/venv_python_exe` 等基于工作目录根拼出的路径正确（含平台分支：venv 可执行目录 `bin` vs `Scripts`）。
- **绿**：实现路径拼装；F01 未就绪时用最小 `WorkspacePathsLike` 桩（仅"工作目录根 → 各子路径"）。
- **完成标准**：`cargo test --lib core::python_env::paths::` 通过；纯函数无 IO；`pub` 供集成测试引用。
- **覆盖**：SM1/SM2，C2，AC5。

### [ ] T03 · core/python_env/version.rs — 版本解析/比对（TDD）
- **红**：单测覆盖 `python --version` 输出解析（`Python 3.11.x` → 结构）、与锁定版本比对（相等/不等/脏输出/空）。
- **绿**：实现解析 + 比对。
- **完成标准**：`cargo test --lib core::python_env::version::` 通过。
- **覆盖**：SM4，AC1。

### [ ] T04 · core/python_env/uvcmd.rs — uv 命令构造（TDD）
- **红**：单测：
  1. `download_runtime_argv`：argv=`["python","install","<PY_VERSION>"]`；env 含 `UV_PYTHON_INSTALL_DIR`/`UV_CACHE_DIR`；**有 proxy 时**含 `HTTPS_PROXY`/`HTTP_PROXY`；**断言不含 `UV_PYTHON_INSTALL_MIRROR`**。
  2. `create_venv_argv`：argv=`["venv",<venv>,"--python",<ver或bundled路径>]`；env 含 `UV_CACHE_DIR`。
  3. 平台路径正确。
- **绿**：实现两个纯函数（入参 ctx → 确定性 argv/env）。
- **完成标准**：`cargo test --lib core::python_env::uvcmd::` 通过；纯函数。
- **覆盖**：SM1/SM4b，C5，AC5。

### [ ] T05 · infra — CommandRunner / FsProbe（trait + Mock + 真实）
- **改动**：`infra/command_runner.rs`（trait：跑子进程传 argv+env，返回 code/stdout/stderr；真实用 `std::process`）；`infra/fs_probe.rs`（trait：路径存在/可执行探测；真实实现）；各配 `Mock*`（记录调用、可编排返回）。
- **完成标准**：`cargo test --lib infra::` 通过（mock 行为测试）；`infra` 不 `use tauri`。
- **无独立业务单测说明**：真实实现是薄 IO 适配，由 T06 的 mock 集成与 T10 冒烟覆盖；Mock 自身有行为测试。
- **覆盖**：SM8，AC5，constitution §2/§5。

### [ ] T06 · core/python_env/plan.rs — 多来源状态机编排（TDD）
- **红**：注入 `MockCommandRunner`/`MockFsProbe`/`MockReporter`，单测：
  1. `PySource::Download` 全新：序列 = provision(uv download)→create_venv→verify；进度事件带 `python:` 前缀、末步 done。
  2. `PySource::Bundled` 全新：provision = 从内置目录拷贝（经 trait），不调 uv download；再 create_venv→verify。
  3. 幂等：runtime/venv 已就绪（FsProbe 返回存在+版本对）→ 跳过、上报 `skipped`。
  4. 断点续做：state 显示 provision 已完成 → 从 create_venv 继续。
  5. 失败传播：download 失败 → `AppError`，进度 `failed`，中文可诊断信息。
- **绿**：实现 `PySource`/`Step` 与 `install_python_env`（编排 + 幂等 + 断点续做 + 进度）。
- **完成标准**：`cargo test --lib core::python_env::plan::` 通过；`core` 不 `use tauri`、无直接 IO。
- **覆盖**：SM3/SM4b/SM6/SM7/SM8，AC2/AC3/AC5。

### [ ] T07 · commands/python_env.rs — prepare_python_env
- **改动**：`prepare_python_env` 命令（async）：
  - 解析 app 内 uv 路径（Tauri 资源/ sidecar API，Tauri IO 边界）；
  - 探测 `PySource`（app 是否内置 Python）；读代理配置（应用配置）；读锁定 Python 版本（config.json）；
  - 构造 `PythonEnvCtx` + 真实 infra + `TauriProgressReporter(app,"env://progress")`；
  - `spawn_blocking` 跑 `core::install_python_env`；`.map_err(ErrorPayload::from)`。
  - `commands/mod.rs` 注册；`lib.rs` 加入 `generate_handler!`。
- **完成标准**：`cargo build`/`cargo test` 全绿；事件 `env://progress`、step 前缀 `python:`。
- **无单测说明（N1 类）**：命令层为薄适配（解析资源+注入+转发），逻辑已由 T02–T06 覆盖；端到端由 T10 冒烟验证。
- **覆盖**：SM6，AC6，constitution §2/§7。

### [ ] T08 · tests/no_pollution（守宪法）
- **红/守卫**：注入 mock，断言 core 编排产生的所有目标路径以工作目录为前缀；无系统级路径（`~/.local`、系统 Python 目录等）出现在 argv/env/写操作。
- **完成标准**：`cargo test --test no_pollution` 通过（可并入 F00 的同名测试文件，追加 F04 用例）。
- **覆盖**：SM5，AC4。

---

## 前端任务

### [ ] T09 · 触发点 + 进度订阅（最小）
- **改动**：`features/onboarding`（占位，F07 全量做）或临时面板：按钮 `call('prepare_python_env')` + `onEvent('env://progress')` 展示进度（step/percent/status），过滤/显示 `python:` 步骤。
- **红**：Vitest mock invoke/event，验证调用与进度渲染（含失败分支归一）。
- **完成标准**：`bun run test` 相关用例通过；`bun run build` 无 TS 报错（注意 `noUnusedLocals`）。
- **覆盖**：SM6。

---

## 验证任务

### [ ] T10 · 全量验证 + 人工冒烟
- **自动化**（须全绿）：`cargo test` / `cargo clippy -- -D warnings` / `cargo fmt --check` / `bun run test` / `bun run build`。
- **人工 Validate（不可省略）**：
  - 干净工作目录执行 → `python/venv` 建成、`python --version` == 锁定版本（SM9）。
  - 重复执行幂等（SM3/AC2）；中断后重试可续（SM7/AC3）。
  - 精简版：断网+配代理下载成功；无代理弱网失败时提示改用全量版（SM10）。
  - 全量版：断网也能从内置 Python 建 venv（SM4b）。
  - 确认无系统级写入（SM5/AC4）。
- **完成标准**：以上全通过；spec §2 自动化 SM 判定、人工 SM/AC 确认。
- **覆盖**：SM1–SM10，AC1–AC6，DoD。

---

## 交付物汇总

| 文件 | 任务 |
|---|---|
| `src-tauri/src/core/python_env/{mod,paths,version,uvcmd,plan}.rs` | T01–T04, T06 |
| `src-tauri/src/infra/{command_runner,fs_probe}.rs` | T05 |
| `src-tauri/src/commands/python_env.rs` + `mod.rs`/`lib.rs` | T07 |
| `src-tauri/tests/no_pollution.rs`（追加） | T08 |
| `src/features/onboarding/*`（最小触发点） | T09 |

---

## 待实测/待对齐（不阻塞拆分，实现期解决）
- **Python 版本号**（F04-Q2）：需匹配 dora wheel 的 `cpXY`，与 F06 联动，你实测后填 `.dorabox/config.json`。
- **F01 契约**：T02/状态/日志的桩，F01 落地后替换对齐（标 `【F01桩】`）。
- **精简版代理下载**实际表现：uv 经代理拉 python-build-standalone 的稳定性实测。
