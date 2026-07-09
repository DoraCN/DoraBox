# F04 · Python 环境安装 — 技术方案（plan.md）

- 特性 ID：F04-python-env
- 对应 spec：`docs/specs/F04-python-env/spec.md`（已审核 v2）
- 状态：已审核通过 v2（多来源 base Python、代理、step 命名空间、去镜像 URL）
- 约束依据：`constitution.md`（§0 纯 Python/零污染/进程级 env/版本锁、§1.2 目录、§2 分层、§5 TDD、§6 可观测、§7 IPC）

> 本文件描述 **HOW**：架构、模块、接口、关键步骤、测试策略。经审核后进入 `tasks.md`。

> **前向依赖提示（B4）**：本 plan 复用 F01 的 `WorkspacePaths`、`.dorabox` 状态/日志基础设施与 F00 的 `ProgressReporter`/`AppError`。F01 spec/plan 尚未编写——以下相关类型为**假设契约**，F01 落地后须回看对齐（constitution §9 变更治理）。

---

## 1. 目标回顾

在用户工作目录内准备**隔离 Python 环境**：得到一个 base Python（多来源）+ 用 `uv venv` 建的**单一共享 venv**；全程零系统污染、进度可观测、可断点续做、`core` 逻辑可单测。产物供 F06（装 dora wheel）、F09（装课程依赖）、F02/F03（注入/终端）消费。

技术定调（spec §7 已关闭）：
- **base Python 多来源**：
  - **全量版 app**：Python 内置于 app，环境准备时从 app 资源拷入工作目录。
  - **精简版 app**：用 app 内置 uv 联网下载 python-build-standalone（`uv python install`）。
- **精简版网络**：仅代理（`HTTPS_PROXY`/`HTTP_PROXY`，应用配置），注入给 uv 子进程；不做镜像 URL 配置。
- **uv 二进制**：两版都随 app 预置（`resolve_resource`/sidecar 定位）。
- **venv**：`uv venv`（注：`uv venv -p <ver>` 在缺 Python 时会自动下载，精简版可借此简化，见 §3.2）。
- **Python 版本**：锁定值（`<PY_VERSION>` 占位，实现取 `.dorabox/config.json`）。

---

## 2. 架构与分层（遵循 constitution §2）

```
commands::prepare_python_env ─ 注入 infra 实现 + 转发进度 event
        │
        ▼
core::python_env（纯逻辑·无 IO·不 use tauri）
   - 计划编排：install_runtime → create_venv → verify（状态机）
   - 路径拼装（python/runtime、python/venv、caches/pip、caches/uv）
   - uv 命令参数构造（纯函数：入参→argv + env 片段）
   - 版本判定 / 幂等判定（已就绪则跳过）
   - 进度事件生成、断点续做状态推进
        │ 依赖 trait
        ▼
infra traits（与 Tauri 无关）
   - CommandRunner   ：跑 uv 子进程（传 argv + env，流式拿输出）
   - FsProbe         ：探测 runtime/venv 是否已存在、可执行探测
   - Clock/Ids（可选）：耗时统计
   - AppResources    ：解析 app 内 uv 二进制路径（真实现用 Tauri resolve_resource，放 commands 侧注入）
     **（已废弃：最终设计改为 commands 直接把解析好的 `uv_bin: PathBuf` 注入 ctx，无需此 trait；故 tasks 不建 AppResources，见 §3.4 与 tasks T05）**
```

要点：
- **uv 路径来自 app**：解析 uv 二进制路径需 Tauri 资源 API，属"Tauri 绑定"，其真实实现放 `commands` 侧，`core` 只拿到一个"uv 可执行路径"字符串（由 commands 注入）——与 constitution §2 的 Tauri IO 边界一致。
- `core::python_env` 把"要跑哪些 uv 命令、带什么 env、按什么顺序、如何判定成功/幂等"表达为**纯数据 + 纯函数**；真正执行交 `CommandRunner`。
- 复用 F01 的 state/log 基础设施（`.dorabox/state.json`、`.dorabox/logs/`）与 F00 的 `ProgressReporter`/`AppError`。

---

## 3. 后端设计

### 3.1 模块布局

```
src-tauri/src/
  commands/
    python_env.rs      # prepare_python_env 命令；构造 infra 实现 + AppResources(uv路径) + TauriProgressReporter
  core/
    python_env/
      mod.rs           # pub：编排入口 install_python_env(ctx, reporter)
      plan.rs          # Step 枚举 + 状态机推进（install_runtime/create_venv/verify）
      uvcmd.rs         # 纯函数：构造 uv argv 与 env 片段（install python / venv）
      paths.rs         # 工作目录内路径拼装（单一路径源，复用 F01 的 WorkspacePaths）
      version.rs       # Python 版本解析/比对
  infra/
    command_runner.rs  # CommandRunner trait + 真实实现（std::process，流式）
    fs_probe.rs        # FsProbe trait + 真实实现
```

### 3.2 core 关键类型与接口（纯逻辑）

```rust
// core/python_env/plan.rs
pub enum PySource { Bundled { src_dir: PathBuf }, Download }  // 全量版内置 / 精简版下载
pub enum Step { ProvisionRuntime, CreateVenv, Verify }        // ProvisionRuntime = 拷内置 或 uv 下载

pub struct PythonEnvCtx<'a> {
    pub paths: &'a WorkspacePaths,     // 来自 F01（前向依赖，假设契约）
    pub uv_bin: PathBuf,               // 由 commands 从 app 解析注入
    pub py_version: String,            // 来自 .dorabox/config.json
    pub source: PySource,              // 由 commands 探测（app 是否内置 Python）注入
    pub proxy: Option<String>,         // 精简版：应用配置的代理，注入 uv 子进程 env
}

pub fn install_python_env(
    ctx: &PythonEnvCtx,
    runner: &dyn CommandRunner,
    fs: &dyn FsProbe,
    reporter: &dyn ProgressReporter,
) -> Result<(), AppError>;
```

- **step id 命名空间（B6）**：本特性 `ProgressEvent.step` 统一带 `python:` 前缀（如 `python:provision_runtime`/`python:create_venv`/`python:verify`），与 F06 的 `dora:` 前缀区分，供 F07 向导连续进度不混淆。
- **ProvisionRuntime 分支**：`PySource::Bundled` → 经 `FsProbe`/`CommandRunner` 从 app 内置目录拷贝到工作目录；`PySource::Download` → 跑 uv（见 §3.3）。
- **幂等**：每步前用 `FsProbe` 判定是否已就绪（runtime 版本正确、venv 存在且可用）→ 已就绪则跳过并上报 `skipped`。
- **断点续做**：每步完成写 `state.json`（经 F01 状态写入 trait）；重试读 state 跳过已完成步。
- **错误**：`AppError` 富错误（含 stderr 摘要），命令边界转 `ErrorPayload`（中文 message + hint，如"下载超时→检查网络/配置代理后重试"）。

### 3.3 uv 命令构造（uvcmd.rs，纯函数，单测重点）

- `download_runtime_argv(ctx) -> (argv, env)`（仅 `PySource::Download`）：
  - argv：`["python", "install", "<PY_VERSION>"]`
  - env：`UV_PYTHON_INSTALL_DIR=<workdir>/python/runtime`、`UV_CACHE_DIR=<workdir>/caches/uv`；**若 `ctx.proxy` 有值**则加 `HTTPS_PROXY`/`HTTP_PROXY`。**不设** `UV_PYTHON_INSTALL_MIRROR`（无现成国内镜像，改走全量版/代理，见 spec Q1）。
- `create_venv_argv(ctx) -> (argv, env)`：
  - argv：`["venv", "<workdir>/python/venv", "--python", "<PY_VERSION 或 bundled python 路径>"]`
  - env：`UV_CACHE_DIR=...`
- 纯函数：给定 ctx → 确定性 argv/env；单测断言参数正确（含平台差异：venv 目录同名、路径分隔）。

### 3.4 命令层（commands/python_env.rs）

```rust
#[tauri::command]
async fn prepare_python_env(app: AppHandle, /* workspace 已在会话状态 */)
    -> Result<(), ErrorPayload> {
    let uv_bin = resolve_app_uv(&app)?;         // Tauri resolve_resource（Tauri IO 边界）
    let ctx = build_ctx(uv_bin, /* paths, version, mirror */)?;
    let runner = RealCommandRunner::new();
    let fs = RealFsProbe;
    let reporter = TauriProgressReporter::new(app.clone(), "env://progress");
    core::python_env::install_python_env(&ctx, &runner, &fs, &reporter)
        .map_err(ErrorPayload::from)
}
```

- 事件名 `env://progress`（constitution §7 `domain://event`）。
- 命令为 async（下载耗时长）；在阻塞任务中跑 CommandRunner（`tauri::async_runtime::spawn_blocking` 或等价），避免卡 UI。

### 3.5 依赖（Cargo）

- 复用现有；`CommandRunner` 用 `std::process`（暂不引 tokio 进程，够用）。若 async 流式需要，评估 `tokio::process`（留 plan 决策项，倾向 spawn_blocking + std）。
- dev：`tempfile`（infra 集成测试临时工作目录）。

---

## 4. 前端设计（最小）

- `features/onboarding`（F07 全量做）此处仅需一个可触发点用于验证：`shared/ipc.call('prepare_python_env')` + `onEvent('env://progress')` 更新进度。
- 复用 F00 `shared/ipc`、`ProgressEvent` 类型。
- 本特性不做完整向导 UI（归 F07）；前端仅"能触发 + 能看进度"以支撑验收。

---

## 5. IPC 契约

| 类型 | 名称 | 入参 | 出参 | 说明 |
|---|---|---|---|---|
| command | `prepare_python_env` | `{}`（工作目录取自会话状态） | `Result<void, ErrorPayload>` | 装 Python 运行时 + 共享 venv |
| event | `env://progress` | — | `ProgressEvent{step,current,total,percent,status}` | 进度上报（复用 F00 结构） |

---

## 6. 测试策略（TDD 红→绿→重构）

| 层 | 测试 | 覆盖 spec |
|---|---|---|
| core/uvcmd | install/venv 的 argv+env 构造（正常 + 平台分支 + 代理 env） | SM1/SM4，AC5 |
| core/version | 版本解析/比对（相等/不等/脏输出） | SM4 |
| core/plan | 状态机：全新→三步执行；已就绪→跳过（幂等）；中断→断点续做 | SM3/SM5/SM7，AC2/AC3 |
| core/plan（mock runner） | 注入 MockCommandRunner/MockFsProbe：验证调用序列、失败传播、进度上报次数 | SM6/SM8，AC5 |
| infra/command_runner | 真实跑一个无害命令（如 `uv --version`）验证流式输出（集成，可标 ignore 依赖 uv） | SM1（部分） |
| tests/no_pollution | 断言所有目标路径以工作目录为前缀；mock 下无系统路径写入 | SM5，AC4 |
| 前端 | `call` + 进度订阅（mock invoke/event） | SM6 |

命令：`cargo test`；质量门 `cargo clippy -D warnings` + `cargo fmt --check`（constitution §5 / F00 N4）。

> 说明：真实下载 Python（联网、耗时）不进单测；以 mock runner 验证"编排正确"，真实链路由人工 Validate（SM9）与 F07 集成冒烟覆盖。

---

## 7. 关键实现步骤（供 tasks 拆解）

1. `core/python_env/paths.rs`：复用/扩展 F01 `WorkspacePaths`，加 runtime/venv/uv-cache 路径（先测后写）。
2. `core/python_env/uvcmd.rs`：argv/env 纯函数（先测后写）。
3. `core/python_env/version.rs`：版本解析比对（先测后写）。
4. `infra`：`CommandRunner`/`FsProbe` trait + Mock + 真实实现。
5. `core/python_env/plan.rs`：状态机编排（注入 mock 先测；含幂等/断点续做）。
6. `commands/python_env.rs`：`prepare_python_env` + `resolve_app_uv` + reporter 注入。
7. `tests/no_pollution`：路径边界断言。
8. 前端触发点 + 进度订阅（最小）。
9. 全量验证：`cargo test`/`clippy`/`fmt` + 人工冒烟（真实装一次 Python）。

---

## 8. 风险与规避

- **R1 无现成国内 Python 镜像**（调研 uv #5224 证实）：不依赖镜像 URL；改用**全量版内置 Python**（离线）+ **精简版 uv 下载可配代理**双来源覆盖。全量版体积增大是已知代价；精简版在无代理弱网下可能失败 → 明确引导用户改用全量版。
- **R2 uv/内置资源路径解析**：不同打包形态（.app/AppImage/MSI）资源路径不同 → uv 二进制用 Tauri 官方 path API（或 sidecar 机制，与 F06 dora CLI 一致），三平台各验一次；全量版内置 Python 目录同理。
- **R3 async 与阻塞**：长下载/拷贝不能卡 UI → spawn_blocking 跑 runner，进度经 event。
- **R4 幂等误判**：venv "存在但损坏" → FsProbe 除存在性外做一次可执行探测（`python --version`）再判就绪。
- **R5 磁盘不足中途失败**：操作前用 F01 磁盘检查；失败给中文 hint。
- **R6 uv venv 自动下载副作用**：`uv venv -p <ver>` 缺 Python 时会自动联网下载——精简版可借此简化（合并 ProvisionRuntime+CreateVenv）；但全量版须确保 uv 用**内置 Python**而非触发下载（显式 `-p <bundled python 路径>`）。实现时按 source 分支控制。

---

## 9. 完成定义（DoD）

- spec §2 自动化 SM 通过；人工 SM/AC 经 Review。
- `cargo test`/`clippy`/`fmt` 全绿；`core` 无 `use tauri`、无直接 IO（架构测试守卫）。
- 人工冒烟：干净工作目录成功装出锁定版 Python + venv；`python --version` 正确；重复执行幂等；断网中断可续。
- 无系统级写入（no_pollution 测试 + 人工确认）。
