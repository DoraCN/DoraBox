# F06 · dora 预置 — 需求规格（spec.md）

- 特性 ID：F06-dora-provision
- 阶段：P2（环境供给）
- 状态：已审核通过 v1.1（Q1 定为 sidecar 打包；Q2 依赖联网补齐；Q3 版本读取留 plan）
- 上游依据：`docs/00-project.md`（§5 dora 预置、§2 Python 隔离、§3 初始化、§4.3 env、§10 诊断）、`constitution.md`（§0.1 纯 Python/预编译、§0.3 产物环境分置、§0.6 版本锁、§0.7 镜像、§2 分层、§5 测试、§6 可观测）、`docs/specs/ROADMAP.md`（F06）
- 变更背景：本特性经"纯 Python 路线"重构，由旧 `F06 dora-build（源码克隆+编译 CLI+maturin 编译 wheel+双路线下载回退）` 收敛为**"安装 app 内置的预编译 dora"**——不克隆源码、不编译、不联网获取 dora 本体。

> 本文件只描述 **WHAT + WHY**。库/命令细节归 `plan.md`。

---

## 1. Problem Statement（为什么做）

课程要在隔离环境里运行 dora（纯 Python）。dora 由两部分构成：**CLI 二进制**（`dora` 命令）与 **Python 包**（`import dora`）。二者由作者按锁定 commit 预编译、打进朵拉魔盒 app 安装包。

F04 已备好隔离 Python 与空 venv，但此时 `dora` 命令与 `import dora` 都还不可用。本特性负责把 **app 内置的 dora 产物"就位"**：CLI 定位并纳入 PATH、Python 包装进 venv，并验证二者可用且版本一致。

关键价值：学生**无需下载 dora、无需 Rust、无需编译**——最慢最易失败的环节被作者预编译消除；同一 app 版本 = 同一 dora，保证可复现。

---

## 2. Success Metrics（分自动化/人工两类）

**【自动化可判定】**

- **SM1 CLI 就位**：能定位 app 内置的 dora CLI 二进制（按平台解析路径），其路径供 F02 注入 PATH；`dora --version` 可执行并输出锁定版本对应结果。
- **SM2 Python 包就位**：用 app 内置 dora wheel 安装进 F04 的共享 venv 后，venv 的 `python -c "import dora"` 成功。
- **SM3 版本一致**：CLI 与 Python 包来自同一锁定 commit（同 app 版本）；诊断可读出两者版本且一致。
- **SM4 dora 本体不联网/不编译**：安装 dora 本体只用 app 内置 wheel（不访问 PyPI、不 clone、不 cargo/maturin）；仅其**运行依赖**（如 pyarrow）经 pip 清华源联网补齐。
- **SM5 幂等**：dora 已就位时重复执行不重装/不报错（或校验通过跳过）。
- **SM6 可观测**：安装过程 event 上报结构化进度；日志落 `.dorabox/logs/`。
- **SM7 零系统污染**：wheel 只装进工作目录内的 venv；不碰系统 Python/site-packages（路径边界有测试佐证）。
- **SM8 core 纯逻辑单测**：CLI 路径解析（平台分支）、版本比对、状态推进等 `core` 逻辑有单测（正常+边界）。

**【人工 Validate】**

- **SM9 双向验证就绪**：内置终端里 `dora --version` 与 `python -c "import dora; print(dora.__version__ 或等价)"` 均成功，构成"环境就绪"判定的一部分。
- **SM10 中文可诊断**：常见失败（wheel 缺失/依赖下载失败/CLI 路径解析失败）给中文原因 + 修复建议。

---

## 3. User Stories

- **US1（零基础学生）**：我点"准备环境"后，终端里 `dora` 命令能用、Python 里 `import dora` 能用，我没装过 Rust、没等过编译。
- **US2（学生·运行课程）**：我能直接 `dora run xxx.yml` 跑数据流、在 Python 节点里 `from dora import Node`。
- **US3（F07 向导）**：我把 F06 作为"装 dora"这一步编排进向导，并用其双向验证结果判定"就绪"。
- **US4（F11 诊断）**：我能查询 dora CLI 版本、dora 包版本，并核对二者与锁定 commit 一致。
- **US5（维护者/换版本）**：换 dora commit 时，作者重新出包；学生更新 app 后重跑本特性即得到新版 dora，无需本地编译。

---

## 4. Acceptance Criteria

- **AC1**：F04 就绪的工作目录执行"装 dora"→ `dora --version` 成功、venv 内 `import dora` 成功（AC 依赖 F04 已完成）。
- **AC2**：断网情况下——dora 本体（内置 wheel + CLI）仍可就位；仅当其运行依赖缺失且无缓存时提示需联网补齐（SM4 边界）。
- **AC3**：重复执行幂等，不重装、不报错（SM5）。
- **AC4**：安装只写入工作目录内 venv，无系统级写入（自动化路径检查 + 人工确认）（SM7）。
- **AC5**：`core` 逻辑单测通过；安装编排在 `core`、副作用经 `infra` trait（constitution §2）。
- **AC6**：失败路径给中文 `message`(+`hint`)（SM10）。
- **AC7**：诊断能报出 CLI 版本、包版本、一致性结论（SM3，供 F11 复用）。

---

## 5. Non-Goals

- **NG1**：不克隆 dora 源码、不编译（Rust/cargo/maturin 全不涉及）——dora 已预编译打进 app。
- **NG2**：不从 PyPI 装 dora（PyPI 是旧版）；dora wheel 只来自 app 内置资源。
- **NG3**：不创建 Python/venv（那是 F04）；本特性假定 venv 已就绪。
- **NG4**：不装课程第三方依赖（numpy/opencv 等，归 F09）；本特性只负责 dora 本体及其**直接运行依赖**（如 pyarrow，随 dora wheel 依赖解析补齐）。
- **NG5**：不做 dora 运行/生命周期（归 F10）；不做 env 注入到终端（归 F02/F03）。
- **NG6**：不实现"下载预编译/源码编译回退"双路线（旧方案已废）——dora 恒来自 app 内置。
- **NG7**：不打包/签名/出各平台包（那是作者侧 F06b release-pipeline）。

---

## 6. Constraints

- **C1**：遵守 constitution，尤其 §0.1（纯 Python/预编译）、§0.3（产物在 app/环境在工作目录）、§0.6（版本锁）、§2（分层）、§5（TDD）。
- **C2**：dora CLI 用 Tauri **sidecar（`externalBin`）** 打包（保证可执行权限、多架构、随 app 签名），只读、不拷入工作目录；由魔盒解析其真实路径注入 PATH（不用 `.sidecar()` 代跑）。dora wheel 用 `bundle.resources` 打包。
- **C3**：dora wheel 装进 F04 的共享 venv；wheel 文件来自 app 内置资源。
- **C4**：wheel 的运行依赖走 pip 清华源（F05 已配 `PIP_CONFIG_FILE`）；本特性依赖 F05 的镜像配置就绪。
- **C5**：安装编排为 `core` 纯逻辑，下载/pip/文件操作经 `infra` trait；可脱离 Tauri 单测。
- **C6**：三平台一致；CLI 路径解析、wheel 选择（平台/ABI）差异集中在平台适配模块。
- **C7**：Python 版本须与 wheel 的 ABI 匹配（与 F04 的 Q2 锁定版本联动）。

---

## 7. 开放问题（已于审核关闭）

- **Q1（已定）· dora CLI 位置与打包**：**用 sidecar（`externalBin`）打包**（保证可执行权限/多架构/签名），**只在 app 内被引用、注入 PATH**，不拷入工作目录（避免拷贝后的权限/quarantine 处理与重复占用）。
- **Q2（已定）· wheel 依赖**：**只内置 dora wheel**；其运行依赖（pyarrow 等）走 pip 清华源联网补齐（与 docs §5/§8 一致）。真正全离线（依赖也内置）暂不做。
- **Q3（留 plan）· 版本读取方式**：dora 包版本读取用于一致性校验的具体方式（`dora.__version__` / `importlib.metadata` / CLI `--version` 解析）属 HOW，于 plan 定。

---

## 8. 依赖与顺序

- **前置**：F04（隔离 Python + 共享 venv 就绪）、F05（pip 镜像配好，供补齐 wheel 依赖）；间接 F01（工作目录/状态/日志）、F02（PATH 映射）。
- **被依赖**：F07（向导编排"装 dora"步 + 就绪判定）、F09（在同一 venv 装课程依赖）、F10（运行 dora）、F11（版本诊断）、F12（清理后重装 dora）、F13（换版本）。
- **作者侧关联**：F06b（release-pipeline）产出本特性消费的"app 内置 dora CLI + wheel"。
