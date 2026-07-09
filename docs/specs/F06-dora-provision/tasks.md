# F06 · dora 预置 — 任务清单（tasks.md）

- 特性 ID：F06-dora-provision
- 对应 spec：`docs/specs/F06-dora-provision/spec.md`（v1.1）
- 对应 plan：`docs/specs/F06-dora-provision/plan.md`（v2）
- 状态：已审核通过 · 待执行（前置 F04 实现后方可开工，见下）

> 每个任务是一个**可独立验证的原子交付物**，遵循 TDD 红→绿→重构。
> 状态标记：`[ ]` 待办 / `[~]` 进行中 / `[x]` 完成。
> 测试过滤统一：单模块用 `cargo test --lib core::<mod>::`；集成测试 `cargo test --test <name>`（沿用 F00 约定）。

---

## 0. 前置依赖与约定（开工前必读）

- **依赖 F00**：`AppError`/`ErrorPayload`、`ProgressReporter` trait、`shared/ipc`、测试设施必须已就绪。
- **依赖 F04**：`CommandRunner`/`FsProbe` trait（+ Mock）、venv 路径、venv python 必须已就绪；本特性直接复用其 infra，不重复建。
- **依赖 F05**：`config/pip.conf`（`PIP_CONFIG_FILE`，清华源）已写入，供 wheel 运行依赖联网补齐。
- **依赖 F01（尚未实现）**：`WorkspacePaths`、`.dorabox/state.json`、`.dorabox/logs/`。
  - **处理策略（B4）**：F01/F04 契约以其 plan 为准；未落地部分以**临时 trait/桩**在 core 内定义，落地后替换并删桩。标 `【F01桩】`/`【F04依赖】` 的任务须回看对齐。
- **step id 命名空间**：本特性所有 `ProgressEvent.step` 带 `dora:` 前缀（`dora:locate_cli`/`dora:install_wheel`/`dora:verify`），与 F04 的 `python:` 前缀区分。
- **打包来源**：dora CLI 用 **sidecar（`externalBin`）** 打包（只读、注入 PATH、不拷入工作目录、不 `.sidecar()` 代跑）；dora wheel 用 `bundle.resources` 打包。
- **dora 版本**：`<DORA_VERSION>` 占位，实现取 `.dorabox/config.json`；wheel 的 `cpXY` 须匹配 F04 锁定 Python 版本（F04-Q2 联动）。

---

## 执行顺序与依赖

```
T01(骨架) ─┬─ T02(pipcmd)
           ├─ T03(version)
           └─ T04(plan 状态机)─ T05(commands) ─ T06(no_pollution)
前端:        T07(触发点+进度订阅)
                                 T08(全量验证 + 人工冒烟)
```

- **组内串行**：T02–T05 改后端 `core`/`commands`，按序。
- T02/T03 可并行（互不依赖）。
- infra 复用 F04（`CommandRunner`/`FsProbe` + Mock），本特性不新建 infra。

---

## 后端任务

### [ ] T01 · 特性骨架
- **改动**：建 `core/dora_provision/`（`mod.rs`）；`core/mod.rs` 挂 `pub mod dora_provision`；无新增外部 crate（复用 F04 infra；dev 用 `tempfile`）。
- **完成标准**：`cargo build` 成功；空模块可编译。
- **覆盖**：plan §4.1。

### [ ] T02 · core/dora_provision/pipcmd.rs — pip 装本地 wheel 命令构造（TDD）
- **红**：单测 `install_wheel_argv(ctx) -> (argv, env)`：
  1. argv=`[venv_pip,"install","<dora_wheel_path>"]`；**断言不含 `--no-index`**（依赖需联网）；**断言不含 `--no-build-isolation`**（装预编译 wheel，B5）。
  2. env 含 `PIP_CACHE_DIR=<caches/pip>`、`PIP_CONFIG_FILE=<config/pip.conf>`、`VIRTUAL_ENV=<venv>`；**断言 argv 不硬编码 `--index-url`**（镜像统一走 `PIP_CONFIG_FILE`，N1）。
  3. 平台路径正确（venv pip：`bin` vs `Scripts`）。
- **绿**：实现纯函数（ctx → 确定性 argv/env）。
- **完成标准**：`cargo test --lib core::dora_provision::pipcmd::` 通过；纯函数无 IO。
- **覆盖**：SM2/SM4，C4，AC5，plan §4.3。

### [ ] T03 · core/dora_provision/version.rs — 版本解析 + 一致性判定（TDD）
- **红**：单测：
  1. CLI 版本解析（`dora --version` 输出 → 结构）。
  2. 包版本解析（`python -c` 输出 dora 版本 → 结构）。
  3. 一致性判定：相等/不等/脏输出/空 → 正确结论。
- **绿**：实现解析 + 一致性判定（Q3：读取方式于此确定，CLI `--version` 解析 + venv `python -c` 打印版本）。
- **完成标准**：`cargo test --lib core::dora_provision::version::` 通过；纯函数。
- **覆盖**：SM3，AC7，plan §4.2。

### [ ] T04 · core/dora_provision/plan.rs — 状态机编排（TDD）
- **红**：注入 `MockCommandRunner`/`MockFsProbe`/`MockReporter`（复用 F04），单测：
  1. 全新：序列 = `LocateCli`→`InstallWheel`→`Verify`；进度事件带 `dora:` 前缀、末步 done。
  2. `LocateCli`：只校验 CLI 存在且可执行（`FsProbe`），产出 `cli_dir`；**断言无写盘/拷贝调用**。
  3. 幂等：dora 已装且版本对（FsProbe/version 判定）→ 跳过 InstallWheel、上报 `skipped`。
  4. 断点续做：state 显示 wheel 已装 → 从 Verify 继续。
  5. Verify：跑 `dora --version` + venv `import dora`，版本一致 → `DoraInfo{consistent:true}`；不一致 → `AppError`（提示"重装 app"）。
  6. 失败传播：CLI 缺失 / wheel 装失败 → `AppError`，进度 `failed`，中文可诊断信息。
- **绿**：实现 `Step`（LocateCli/InstallWheel/Verify）与 `install_dora`（编排 + 幂等 + 断点续做 + 进度），返回 `DoraInfo{cli_dir,cli_version,pkg_version,consistent}`。
- **完成标准**：`cargo test --lib core::dora_provision::plan::` 通过；`core` 不 `use tauri`、无直接 IO。
- **覆盖**：SM1/SM3/SM5/SM6/SM7/SM8，AC3/AC4/AC5/AC7，plan §4.2。

### [ ] T05 · commands/dora_provision.rs — provision_dora
- **改动**：`provision_dora` 命令（async）：
  - `resolve_sidecar_path(app,"dora")` 取 sidecar CLI 真实路径（Tauri IO 边界，不 `.sidecar()` 执行）；`resolve_resource(app,"wheels/…whl")` 取 wheel 路径；
  - 读 venv/paths（F01/F04）、`pip_config_file`（F05）、锁定 dora 版本（config.json）；
  - 构造 `DoraCtx` + 真实 infra（复用 F04）+ `TauriProgressReporter(app,"env://progress")`；
  - `spawn_blocking` 跑 `core::dora_provision::install_dora`；`.map_err(ErrorPayload::from)`；返回 `DoraInfoDto`。
  - `commands/mod.rs` 注册；`lib.rs` 加入 `generate_handler!`。
- **完成标准**：`cargo build`/`cargo test` 全绿；事件 `env://progress`、step 前缀 `dora:`。
- **无单测说明（N1 类）**：命令层为薄适配（解析资源 + 注入 + 转发），逻辑已由 T02–T04 覆盖；端到端由 T08 冒烟验证。
- **覆盖**：SM6，AC6，plan §4.4/§5，constitution §2/§7。

### [ ] T06 · tests/no_pollution（守宪法）
- **红/守卫**：注入 mock，断言：core 编排的写操作只落工作目录内 venv；无系统级路径（系统 Python/site-packages、`~/.local` 等）出现在 argv/env/写操作；`LocateCli` 不产生任何写盘/拷贝。
- **完成标准**：`cargo test --test no_pollution` 通过（并入 F00 同名文件，追加 F06 用例）。
- **覆盖**：SM7，AC4。

---

## 前端任务

### [ ] T07 · 触发点 + 进度订阅（最小）
- **改动**：`features/onboarding`（占位，F07 全量做）或临时面板：按钮 `call('provision_dora')` + `onEvent('env://progress')` 展示进度（step/percent/status），过滤/显示 `dora:` 步骤；展示返回 `DoraInfoDto`（cli/包版本、一致性）。
- **红**：Vitest mock invoke/event，验证调用与进度渲染（含失败分支归一）。
- **完成标准**：`bun run test` 相关用例通过；`bun run build` 无 TS 报错（注意 `noUnusedLocals`）。
- **覆盖**：SM6。

---

## 验证任务

### [ ] T08 · 全量验证 + 人工冒烟
- **自动化**（须全绿）：`cargo test` / `cargo clippy -- -D warnings` / `cargo fmt --check` / `bun run test` / `bun run build`。
- **人工 Validate（不可省略）**：
  - F04 就绪工作目录执行 → `dora --version` 成功、venv 内 `python -c "import dora"` 成功（SM9，AC1）。
  - CLI 与包版本一致，诊断可读出两者（SM3，AC7）。
  - 断网：dora 本体（内置 wheel + CLI）仍就位；仅运行依赖缺失且无缓存时提示需联网（SM4，AC2）。
  - 重复执行幂等（SM5，AC3）；中断后重试可续（断点续做）。
  - 确认 CLI 未被拷入工作目录、无系统级写入（SM7，AC4）。
- **完成标准**：以上全通过；spec §2 自动化 SM 判定、人工 SM/AC 确认。
- **覆盖**：SM1–SM10，AC1–AC7，DoD。

---

## 交付物汇总

| 文件 | 任务 |
|---|---|
| `src-tauri/src/core/dora_provision/{mod,pipcmd,version,plan}.rs` | T01–T04 |
| `src-tauri/src/commands/dora_provision.rs` + `mod.rs`/`lib.rs` | T05 |
| `src-tauri/tests/no_pollution.rs`（追加） | T06 |
| `src/features/onboarding/*`（最小触发点） | T07 |

> infra（`CommandRunner`/`FsProbe` + Mock）复用 F04，无新增交付物。

---

## 待实测/待对齐（不阻塞拆分，实现期解决）
- **sidecar 路径解析**（R2/R2b）：`resolve_sidecar_path` 取 sidecar dora 真实路径的具体 API，三平台（.app/MSI/AppImage）各验一次；sidecar 按 target-triple 命名，与 F06b 打包命名对齐。
- **wheel/Python ABI 匹配**（R4）：wheel `cpXY` 须匹配 F04 锁定 Python 版本（F04-Q2 定版时对齐）。
- **F01/F04 契约**：paths/venv/state/log 桩，落地后替换对齐（标 `【F01桩】`/`【F04依赖】`）。
- **依赖联网补齐**（R1）：pyarrow 等经清华源下载的稳定性实测；失败中文 hint + `caches/pip` 缓存便于重试。
