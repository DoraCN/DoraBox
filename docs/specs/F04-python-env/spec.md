# F04 · Python 环境安装 — 需求规格（spec.md）

- 特性 ID：F04-python-env
- 阶段：P2（环境供给）
- 状态：已审核通过 v2（多来源 base Python：全量版内置 / 精简版联网+代理；Q2 Python 版本号待实测）
- 上游依据：`docs/00-project.md`（§2 环境隔离引擎、§3 初始化步骤、§4.2/§4.3 目录与 env、§4.6 磁盘）、`constitution.md`（§0 纯 Python 红线、§0.6 版本锁、§0.7 镜像、§1.2 目录、§2 分层、§5 测试、§6 可观测）、`docs/specs/ROADMAP.md`（F04）
- 变更背景：本特性经"纯 Python 路线"重构，由旧 `F04 toolchain（Rust+Python 工具链）` 收敛为**只装 Python 环境**——不再安装 Rust 工具链、maturin，不再检测 C 编译器。

> 本文件只描述 **WHAT + WHY**。具体库选型、命令细节归 `plan.md`。

---

## 1. Problem Statement（为什么做）

朵拉魔盒承诺"零系统污染、打开即用"的纯 Python 隔离环境。要跑 dora 的 Python 节点与课程代码，必须先有一个**与系统隔离、版本锁定、可复现**的 Python 运行时和虚拟环境；且该环境须落在用户所选工作目录内、由内置终端注入使用、可被分级清理。

系统自带的 Python（版本不一、可能缺失、装包会污染系统）无法满足"零污染 + 可复现"。因此需要 DoraBox **自行提供一个独立 Python 运行时 + 一个共享隔离 venv**，作为后续 F06（装 dora wheel）、F09（装第三方依赖）、F03（终端调用 python/pip）的地基。

零基础学生不应手动装 Python、配 venv、记环境变量——这些必须由魔盒自动完成。

---

## 2. Success Metrics（做到什么程度算完 · 分自动化/人工两类）

**【自动化可判定】**

- **SM1 隔离运行时就位**：base Python 就位于工作目录内（全量版=从 app 内置拷入；精简版=uv 下载到 uv 管理位置），版本 == 锁定版本；**不是**系统 Python（路径位于工作目录内）。`uv` 二进制来自 app 预置。
- **SM2 共享 venv 就位**：在 `python/venv` 下存在一个虚拟环境；激活/注入后 `python` 解析到该 venv，`pip`/`python` 可用。
- **SM3 单一共享**：同一工作目录只创建**一个** venv（不因课件/章节增多而新建）。
- **SM4 版本可复现**：运行时版本取自锁定值（记于 `.dorabox/config.json`）；同一 app 版本在任意机器安装出的 Python 版本一致。
- **SM4b 多来源就绪**：base Python 支持两种来源并按可用性选择——**全量版**用 app 内置 Python（离线）；**精简版**用 uv 联网下载（可配代理）。两来源装出的版本一致。
- **SM5 零系统污染**：安装全程不修改系统 Python、不写 `~/.local`、不改系统 `PATH`/shell 配置；产物全部落在工作目录内（有测试/检查佐证路径边界）。
- **SM6 可观测**：安装过程通过 event 上报结构化进度（步骤/状态/百分比）；关键日志落 `.dorabox/logs/`。
- **SM7 断点续做**：安装中断后重试，能从合理断点继续（已完成步骤不重复重来），状态记于 `.dorabox/state.json`。
- **SM8 core 纯逻辑单测**：路径拼装、env 片段生成、版本判定、状态机推进等 `core` 逻辑有单测（正常+边界），不触碰真实系统目录。

**【人工 Validate】**

- **SM9 就绪自检**：安装后 `python --version` 输出锁定版本；`pip` 可执行；venv 可被内置终端注入使用。
- **SM10 中文可诊断**：常见失败（下载失败/磁盘不足/权限不足）给出中文原因 + 修复建议。

---

## 3. User Stories

- **US1（零基础学生·首次）**：我点"准备环境"，魔盒自动装好隔离 Python 与 venv，我不用懂 Python 安装、不用配环境变量。
- **US2（学生·日常）**：我打开内置终端就能直接用 `python`/`pip`，且它们是隔离的、不影响我系统里的 Python。
- **US3（后续特性 F06/F09）**：我依赖一个"已就绪的共享 venv"来装 dora wheel 与第三方包，无需自己管理 Python。
- **US4（维护者）**：我能确认所有人装出的 Python 版本一致（可复现），且环境完全在工作目录内、可一键清理。
- **US5（弱网/国内用户）**：我下载"全量版"魔盒（内置 Python），完全离线即可装好，不用处理任何网络问题。
- **US6（网络受限但会配代理的用户）**：我用"精简版"魔盒，在设置里填代理，让 uv 通过代理下载 Python。

---

## 4. Acceptance Criteria

- **AC1**：干净工作目录执行"准备 Python 环境"→ `python/runtime` 与 `python/venv` 均创建成功，`python --version` == 锁定版本。
- **AC2**：重复执行（幂等）→ 不重建已就绪环境、不报错；已存在时可跳过或校验通过。
- **AC3**：安装中断（如断网）后重试 → 从断点继续并最终成功（SM7）。
- **AC4**：全过程无系统级写入（自动化路径边界检查 + 人工确认）（SM5）。
- **AC5**：`core` 逻辑单测通过（SM8）；安装编排在 `core`、副作用经 `infra` trait（符合 constitution §2）。
- **AC6**：失败路径给出中文 `message`(+`hint`)（SM10）。

---

## 5. Non-Goals

- **NG1**：不安装 Rust 工具链、不安装 `maturin`、不检测/安装 C 编译器（纯 Python 路线，dora 已预编译）。
- **NG2**：不安装 dora（CLI 在 app、wheel 由 F06 装）——本特性只负责"Python 运行时 + 空 venv 就绪"。
- **NG3**：不安装课程第三方依赖（numpy/pyarrow 等）——归 F06（dora 依赖）/F09（课程依赖）。
- **NG4**：不做 env 注入到终端（那是 F02/F03 的职责；本特性只产出"环境存在"，注入由 F02 映射、F03 落地）。
- **NG5**：不支持每课件独立 venv（宪法定：单一共享 venv）。
- **NG6**：不管理多个 Python 版本共存（只装锁定的那一个）。

---

## 6. Constraints

- **C1**：遵守 constitution 全部条款，尤其 §0（纯 Python、零污染、进程级 env、版本锁）、§2（分层）、§5（TDD）。
- **C2**：Python 运行时与 venv 必须落在工作目录 `python/` 内；缓存落 `caches/`（`PIP_CACHE_DIR`/`UV_CACHE_DIR`）。
- **C3**：Python 版本锁定（值记于 `.dorabox/config.json`；须与 dora wheel 的 ABI 匹配——见 F06）。
- **C4**：安装编排为 `core` 纯逻辑，真实下载/解压/建 venv 经 `infra` trait；可脱离 Tauri 单测。
- **C5**：base Python 支持**多来源**：① **全量版** app 内置 Python（离线，无网络依赖）；② **精简版** 用 app 内置 uv 联网下载 python-build-standalone。精简版联网**仅支持代理设置**（`HTTPS_PROXY`/`HTTP_PROXY`，应用配置项，注入给 uv 子进程），不做镜像 URL 配置。`uv` 二进制两版都随 app 预置。
- **C6**：三平台一致（macOS/Windows/Linux）；平台差异集中在平台适配模块（venv 目录 `bin` vs `Scripts` 等）。
- **C7**：发行两种安装包——**精简版**（不含 Python，装时联网）与**全量版**（含各平台 Python，离线）；属 F06b 打包职责，本特性消费其产物（"是否内置 Python"由运行时探测/配置得知）。

---

## 7. 开放问题

- **Q1（已定）· base Python 多来源**：① **全量版**：Python 内置于 app 安装包（离线，解压/拷到工作目录建 venv）；② **精简版**：用 app 内置 **uv 联网下载** python-build-standalone。**uv 本身两版都打进 app**。venv 一律用 **`uv venv`** 创建（Q3）。
  - **精简版网络**：仅提供**代理设置**（`HTTPS_PROXY`/`HTTP_PROXY`）注入给 uv；不做镜像 URL 配置。
  - **背景**：调研（uv Issue #5224）显示 python-build-standalone 无广为人知的公共国内镜像，故靠"全量版内置 + 精简版代理"覆盖各网络场景，而非依赖某个国内镜像。
- **Q2（待你实测确定）· Python 锁定版本值**：需与 dora wheel 的 ABI（`cpXY`）匹配（与 F06 联动）。spec 先占位"待定 3.x（如 3.11）"；确定后写入 `.dorabox/config.json` 与本 spec。
- **Q3（已定）· venv 创建工具**：`uv venv`（快，且与 uv 管理的运行时统一）。

---

## 8. 依赖与顺序

- **前置**：F01（工作目录 + `.dorabox/` 状态/日志基础设施）、F02（env 映射，本特性产出的路径供其映射）。
- **被依赖**：F06（在本特性的 venv 里装 dora wheel）、F09（装课程第三方包）、F03（终端调用 python/pip）。
- 说明：F04 spec 可先于 F01/F02 实现完成而编写（WHAT 不依赖实现顺序）；但**实现**须待 F01/F02 就绪。
