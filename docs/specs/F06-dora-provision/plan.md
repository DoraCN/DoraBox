# F06 · dora 预置 — 技术方案（plan.md）

- 特性 ID：F06-dora-provision
- 对应 spec：`docs/specs/F06-dora-provision/spec.md`（已审核 v1.1）
- 状态：已审核通过 v2（CLI sidecar 打包、去 --no-build-isolation、step 前缀、统一 pip 配置）
- 约束依据：`constitution.md`（§0.1 纯 Python/预编译、§0.3 产物环境分置、§0.6 版本锁、§0.7 镜像、§2 分层、§5 TDD、§6 可观测、§7 IPC）

> 本文件描述 **HOW**。经审核后进入 `tasks.md`。

> **前向依赖提示（B4）**：复用 F00（`AppError`/`ErrorPayload`/`ProgressReporter`）、F01（state/log/`WorkspacePaths`）、F04（`CommandRunner`/`FsProbe` trait + venv 路径 + venv python）。F01/F04 契约以其 plan 为准；F01 尚未编写，相关类型为假设契约，落地后回看对齐。

---

## 1. 目标回顾

在 F04 就绪的共享 venv 上，把 **app 内置的预编译 dora** 就位：
1. **定位** app 内 dora CLI 二进制路径（供 F02 注入 PATH，不拷入工作目录）；
2. **安装** app 内置 dora wheel 进 venv（`pip install` 本地 wheel；其运行依赖如 pyarrow 经清华源联网补齐）；
3. **验证** `dora --version`（CLI）+ `import dora`（包）双向可用且版本一致。

技术定调（spec §7 已关闭）：
- CLI **只在 app 内引用**：dora CLI 用 **Tauri sidecar（`externalBin`）** 打包（保证可执行权限、多架构 target-triple、随 app 签名），运行时**解析其真实路径 + F02 注入 PATH**（不用 `.sidecar()` API 执行、不拷贝到工作目录）。
- 只内置 dora wheel（用 `bundle.resources` 打包，非可执行、resources 合适）；依赖联网补齐（pip 清华源，F05 配好）。
- 不 clone、不编译、不从 PyPI 装 dora。

---

## 2. dora CLI「只在 app 内引用」工作逻辑（本特性核心）

> **打包方式（B1，调研修正）**：dora CLI 是**要被 pty 终端执行的二进制**，故用 **sidecar/`externalBin`**（Tauri v2 为"嵌入并执行外部二进制"设计，保证 +x 权限与多架构；resources 不保证可执行权限、有 macOS 权限坑）。但我们**不用 `app.shell().sidecar()` 让 Tauri 代跑**，而是取其打包后的真实路径注入终端 PATH，让学生在 pty 里直接敲 `dora`。dora wheel 是普通文件，用 `bundle.resources`。

```
app 安装包（只读、随 app 签名）
  ├─ externalBin: dora（sidecar，按平台 target-triple 命名，保留可执行权限）
  └─ resources/wheels/dora-*.whl        ← 预编译 wheel（普通资源）

准备阶段（F06）：
  1) commands 解析 sidecar dora 的真实路径（Tauri 路径 API）+ resolve_resource 拿 wheel 路径
  2) core 校验 CLI 存在且可执行（不拷贝），产出「dora_cli_dir」
  3) core 用 venv 的 pip 安装本地 wheel（给 wheel 文件路径；依赖走清华源，不加 --no-index）
运行阶段（F02/F03）：
  4) F02 把 dora_cli_dir 前置注入内置终端 PATH
  5) 终端里 `dora` 命中 app 内 CLI；CLI 再用注入的 VIRTUAL_ENV/PATH 调 venv Python
```

要点：
- CLI **只读**：不写工作目录；dora 运行期产物经 env（`TMPDIR` 等，F02 注入）落工作目录 `caches/`。
- **多工作目录共享同一 CLI**（都指向 app 内同一路径），版本绝对一致。
- **换版本 = 换 app**：CLI/wheel 随 app 版本；本特性无"下载 dora"逻辑。

---

## 3. 架构与分层

```
commands::provision_dora
   - resolve_resource → dora CLI 路径、wheel 路径（Tauri IO 边界，在 commands 侧）
   - 注入 infra 实现 + TauriProgressReporter，调用 core
        │
        ▼
core::dora_provision（纯逻辑·无 IO·不 use tauri）
   - 编排：locate_cli → install_wheel → verify（状态机 + 幂等 + 断点续做）
   - pip argv 构造（纯函数：装本地 wheel 的参数 + 依赖走镜像）
   - 版本一致性判定（CLI 版本 vs 包版本）
        │ 依赖 trait
        ▼
infra traits
   - CommandRunner ：跑 venv 内 pip / dora / python（复用 F04 的 trait）
   - FsProbe       ：wheel 是否存在、dora 是否已装（复用 F04）
   - AppResources  ：解析 app 内 CLI/wheel 路径（真实现 = Tauri，放 commands 注入）
     **（已废弃：最终设计改为 commands 直接把解析好的 `dora_cli_path`/`dora_wheel_path: PathBuf` 注入 ctx，无需此 trait；故 tasks 不新建 infra，见 §4.4 与 tasks T05）**
```

- 复用 F00（`AppError`/`ErrorPayload`/`ProgressReporter`）、F01（state/log/paths）、F04（`CommandRunner`/`FsProbe` trait + venv 路径）。
- CLI/wheel 的资源解析是"Tauri 绑定 IO"→ 放 `commands`，`core` 只拿路径字符串。

---

## 4. 后端设计

### 4.1 模块布局

```
src-tauri/src/
  commands/
    dora_provision.rs   # provision_dora 命令；resolve_resource(CLI/wheel) + 注入
  core/
    dora_provision/
      mod.rs            # install_dora(ctx, runner, fs, reporter)
      plan.rs           # Step: LocateCli / InstallWheel / Verify（状态机）
      pipcmd.rs         # 纯函数：pip 装本地 wheel 的 argv + env（--no-index for dora，依赖走 index-url）
      version.rs        # CLI 版本 & 包版本解析 + 一致性判定
  infra/                # 复用 F04 的 CommandRunner / FsProbe
```

### 4.2 core 关键接口

```rust
// core/dora_provision/mod.rs
pub struct DoraCtx<'a> {
    pub paths: &'a WorkspacePaths,   // venv 路径等（F01/F04，前向依赖假设契约）
    pub venv_python: PathBuf,        // venv 内 python（F04 产出）
    pub dora_cli_path: PathBuf,      // app 内 sidecar CLI 真实路径（commands 注入）
    pub dora_wheel_path: PathBuf,    // app 内 wheel（commands 注入）
    pub pip_config_file: PathBuf,    // config/pip.conf（F05 写入；统一走它，不再单传 index_url）
    pub expected_version: String,    // 锁定 dora 版本标识（.dorabox/config.json）
}

pub fn install_dora(
    ctx: &DoraCtx,
    runner: &dyn CommandRunner,
    fs: &dyn FsProbe,
    reporter: &dyn ProgressReporter,
) -> Result<DoraInfo, AppError>;   // DoraInfo{ cli_dir, cli_version, pkg_version, consistent }
```

- **step id 命名空间（B6）**：本特性 `ProgressEvent.step` 统一带 `dora:` 前缀（`dora:locate_cli`/`dora:install_wheel`/`dora:verify`），与 F04 的 `python:` 前缀区分。
- **Step::LocateCli**：校验 `dora_cli_path` 存在且可执行（`FsProbe`），产出 `cli_dir`（供 F02）；不拷贝。
- **Step::InstallWheel**：`CommandRunner` 跑 venv pip 装本地 wheel（见 4.3）；幂等：已装且版本对则跳过。
- **Step::Verify**：跑 `dora --version` 与 venv `python -c "import dora; ..."`，解析版本，判定一致性。
- 断点续做/进度/错误：同 F04 规则；`AppError`→中文 `ErrorPayload`（如"wheel 缺失→重装 app"、"依赖下载失败→检查网络/代理"）。

### 4.3 pip 命令构造（pipcmd.rs，纯函数，单测重点）

- `install_wheel_argv(ctx) -> (argv, env)`：
  - argv：`[venv_pip, "install", "<dora_wheel_path>"]`
    - dora 本体来自本地 wheel 文件（直接给路径，pip 从文件名解析包名/版本）；
    - 其依赖（pyarrow 等）由 pip 自动解析 → 经 `PIP_CONFIG_FILE`（清华源）联网下载。
    - **不加 `--no-build-isolation`（B5）**：装的是预编译 wheel、不构建，无需该 flag。
    - **不加 `--no-index`**：那样依赖也不许联网会失败；dora 本体给文件路径已是本地 wheel，依赖仍走 index。
  - env：`PIP_CACHE_DIR=<caches/pip>`、`PIP_CONFIG_FILE=<config/pip.conf>`、`VIRTUAL_ENV=<venv>`（N1：镜像统一走 `PIP_CONFIG_FILE`，不在 argv 硬编码 `--index-url`）。
- 纯函数：ctx → 确定性 argv/env；单测覆盖参数（无 --no-index/--no-build-isolation）、env、平台路径。

### 4.4 命令层

```rust
#[tauri::command]
async fn provision_dora(app: AppHandle) -> Result<DoraInfoDto, ErrorPayload> {
    let cli = resolve_sidecar_path(&app, "dora")?;         // sidecar 真实路径（Tauri IO 边界）
    let wheel = resolve_resource(&app, "wheels/…whl")?;    // wheel 是普通资源
    let ctx = build_ctx(cli, wheel, /* venv, paths, pip_config_file, version */)?;
    let reporter = TauriProgressReporter::new(app.clone(), "env://progress");
    let info = core::dora_provision::install_dora(&ctx, &runner, &fs, &reporter)
        .map_err(ErrorPayload::from)?;
    Ok(info.into())
}
```

- `resolve_sidecar_path`：取 sidecar dora 打包后的真实路径（不 `.sidecar()` 执行，只拿路径给 F02 注入 PATH）；具体 API 三平台实测（同 F04 R2）。
- 复用 `env://progress` 事件（与 F04 同域，向导阶段连续显示；step 带 `dora:` 前缀区分）。
- 返回 `DoraInfoDto`（cli 版本/包版本/一致性）供 F11 诊断与 F07 就绪判定。

---

## 5. IPC 契约

| 类型 | 名称 | 入参 | 出参 | 说明 |
|---|---|---|---|---|
| command | `provision_dora` | `{}` | `Result<DoraInfoDto, ErrorPayload>` | 定位 CLI + 装 wheel + 验证 |
| event | `env://progress` | — | `ProgressEvent` | 进度（复用 F00/F04） |

`DoraInfoDto{ cliDir, cliVersion, pkgVersion, consistent }`（camelCase，前后端对齐）。

---

## 6. 测试策略（TDD）

| 层 | 测试 | 覆盖 spec |
|---|---|---|
| core/pipcmd | 装本地 wheel 的 argv+env（dora 走本地文件、依赖走镜像、不误加 --no-index） | SM2/SM4，AC5 |
| core/version | CLI/包版本解析 + 一致性（相等/不等/脏输出） | SM3，AC7 |
| core/plan（mock） | 序列 locate→install→verify；幂等跳过；断点续做；CLI 缺失/失败传播；进度上报 | SM1/SM5/SM6/SM8，AC3 |
| core/plan | LocateCli 只校验不拷贝（断言无写盘调用） | SM7，AC4 |
| tests/no_pollution | 安装仅写工作目录 venv；mock 下无系统路径 | SM7，AC4 |
| 前端 | `call('provision_dora')` + 进度订阅（mock） | SM6 |

- 真实装 wheel（联网拉 pyarrow）不进单测；mock runner 验证编排；真实链路人工 Validate（SM9）+ F07 冒烟。
- 质量门：`cargo test`/`clippy -D warnings`/`fmt --check`。

---

## 7. 关键实现步骤（供 tasks 拆解）

1. `core/dora_provision/pipcmd.rs`：argv/env 纯函数（先测后写）。
2. `core/dora_provision/version.rs`：版本解析 + 一致性（先测后写）。
3. `core/dora_provision/plan.rs`：状态机（locate/install/verify；注入 mock 先测；幂等/断点续做）。
4. `commands/dora_provision.rs`：`provision_dora` + `resolve_sidecar_path`（CLI）+ `resolve_resource`（wheel）+ reporter；`DoraInfoDto`。
5. `tests/no_pollution`：路径边界 + LocateCli 不写盘断言。
6. 前端触发点 + 进度订阅（最小）。
7. 全量验证：`cargo test`/`clippy`/`fmt` + 人工冒烟（真实装一次 dora，双向验证）。

---

## 8. 风险与规避

- **R1 wheel 依赖联网失败**（弱网/镜像缺包）：依赖走清华源；失败给中文 hint（检查网络/切换源）；pip 缓存 `caches/pip` 便于重试。
- **R2 sidecar/资源路径打包差异**：dora CLI 用 sidecar（`externalBin`）保证可执行权限与多架构；三平台（.app/MSI/AppImage）路径解析不同 → 用 Tauri path API 取 sidecar 真实路径，各平台验一次（与 F04-R2 共用平台适配）。wheel 用 resources。
- **R2b sidecar 命名/target-triple**：sidecar 二进制需按 target-triple 命名（如 `dora-x86_64-apple-darwin`）；打包（F06b）与运行时解析须对齐命名约定。
- **R3 CLI 版本与包版本不一致**（打包出错）：Verify 强校验一致性，不一致即报错并提示"重装 app"，防止运行期诡异错误。
- **R4 wheel 与 Python ABI 不匹配**：wheel 的 `cpXY` 必须匹配 F04 装的 Python 版本（版本锁联动）；Verify 阶段 `import dora` 失败即暴露；根因在版本锁，F04-Q2 定版时对齐。
- **R5 CLI 只读却被写**：dora 运行产物必须经 env 重定向到工作目录（F02 已注入 TMPDIR 等）；本特性不在 CLI 旁写任何东西。

---

## 9. 完成定义（DoD）

- spec §2 自动化 SM 通过；人工 SM/AC 经 Review。
- `cargo test`/`clippy`/`fmt` 全绿；`core` 无 `use tauri`、无直接 IO。
- 人工冒烟：F04 就绪后执行 → `dora --version` + `import dora` 均成功、版本一致；重复执行幂等；CLI 未被拷入工作目录。
- 无系统级写入（no_pollution + 人工确认）。
