# DoraBox 特性路线图（ROADMAP）

> 本文件是 SDD 特性拆分与执行顺序的**总索引**。
> 上游依据：`docs/00-project.md`（产品规格）+ `constitution.md`（项目宪法）。
> 每个特性有独立目录 `docs/specs/Fxx-.../{spec,plan,tasks}.md`，随代码一起版本管理。

---

## 1. 执行原则

- **迭代粒度 = 单个功能特性**，不是整个项目一次做完（SKILL §2）。
- **先难后易 / 先脊柱后枝叶**：优先打通"隔离承诺"垂直切片，最早暴露核心风险，而非按 docs 的 1→12 顺序平铺。
- **每个特性走完整四阶段**：Specify → Plan → Implement（TDD 红绿重构）→ Validate（测试 + 人工 Review）。
- **一次只推进一个特性**，其 spec 经人工审核后才进入 plan/实现。

---

## 2. 阶段总览

| 阶段 | 目标 | 特性 | 风险 |
|---|---|---|---|
| **P0** 地基 | 立框架、可测试骨架、IPC 约定 | F00 | — |
| **P1** 隔离脊柱 | 打通"选目录→注入 env→隔离终端所见即所得" | F01 · F02 · F03 | 中 |
| **P2** 环境供给 | 装 Python 环境、配镜像、从内置 wheel 装 dora、向导编排 | F04 · F05 · F06 · F07 | 中 |
| **P3** 课程与运行 | 课程工程、依赖/模型、运行面板 | F08 · F09 · F10 | 中 |
| **P4** 运维闭环 | 自检诊断、分级清理、更新维护 | F11 · F12 · F13 | 低 |

> P1 三特性构成最小可用**垂直切片**：完成后即可验证"零系统污染的隔离终端"这一核心承诺是否成立。
> **纯 Python 路线**：dora CLI/wheel 由作者预编译打进 app 安装包，学生端无 Rust 工具链、无 C 编译器、无本地编译，整体风险与工作量较旧"本地编译"方案大幅下降。

---

## 3. 特性清单

映射列指向 `docs/00-project.md` 的功能模块编号。

### P0 — 地基

#### F00 project-skeleton · 后端骨架与 IPC 约定
- **映射**：技术选型（§八）+ constitution §1/§2/§7
- **内容**：建立 `commands/core/infra` 三层目录；定义内部富错误类型 `AppError` + 边界 wire DTO `ErrorPayload`（两型分离，见 constitution §7）；定义 IPC 命令/事件命名规范落地；引入测试设施（Rust `core` 单测 + `MockReporter`、架构/无污染集成测试、前端 Vitest）；前端 `shared/ipc` 封装骨架；替换默认 `greet` 模板。
- **产出即验证**：一个贯穿三层的样例命令 + 单测跑通；前端能通过封装调用并渲染。
- **依赖**：无

#### F14 app-shell · 前端应用外壳
- **映射**：跨特性 UI 基础设施
- **内容**：Shell 布局（Rail + StatusBar + Terminal Dock）、react-router 路由、zustand 跨视图状态（workspace/env/UI）、门控（未就绪重定向）、主题（亮/暗 + dora 绿）。不填充业务视图。
- **依赖**：F00

### P1 — 隔离脊柱（核心风险，先做）

#### F01 workspace · 工作目录管理
- **映射**：功能模块 §1 + 目录结构 §四
- **内容**：启动引导选择工作目录；三平台路径校验（可写/空间/特殊字符/盘符长路径/外置卷权限）；初始化目录树（`.dorabox/`/`python/`/`caches/`/`models/`/`config/`/`course/`，单一路径定义源）；记忆最近工作目录（应用配置，非工作目录内）；支持切换/多工作目录。
- **磁盘空间阈值（§4.6）**：校验可用空间——建议≥10GB，不足给中文提示（阈值常量集中定义，供 F11 复用）。
- **附带基础设施（跨特性公共底座，Gap1/Gap2）**：因 F01 负责 `.dorabox/` 元数据，故一并搭建：
  - **断点续做状态框架**：`.dorabox/state.json` 的读写与状态机基元（供 F06/F07 复用，避免各自造轮子）。
  - **日志落盘框架**：`.dorabox/logs/` 的写入基元（供后续长任务复用；对应 F00 NG6 推迟的日志落地）。
- **依赖**：F00

#### F02 env-engine · 环境隔离引擎
- **映射**：功能模块 §2 + 环境变量映射表 §4.3
- **内容**：`core` 中实现 env 映射（`VIRTUAL_ENV`/`PIP_CACHE_DIR`/`UV_CACHE_DIR`/`UV_PYTHON_INSTALL_DIR`/`PIP_CONFIG_FILE`/`MODELSCOPE_CACHE`/`HF_HOME`/`TMPDIR`/`PATH`）纯函数；`PATH` 前置 venv 可执行目录 + dora CLI 所在目录（app 内，按平台解析）；平台分支（分隔符/`bin` vs `Scripts`）；子进程隔离 env 拼装。**纯逻辑，单测重点覆盖**。
- **依赖**：F01

#### F03 terminal · 内置终端
- **映射**：功能模块 §6
- **内容**：`infra` 集成 `portable-pty`；前端 xterm.js；打开即注入 F02 隔离 env、默认位于工作目录；`terminal://data` 事件流；复制粘贴、字体缩放、清屏（多标签可选后置）。
- **依赖**：F01, F02

### P2 — 环境供给

#### F04 python-env · Python 环境安装
- **映射**：功能模块 §2（安装部分）
- **内容**：基于 uv 安装独立 Python runtime（锁定版本）+ **单一共享 venv** 到 `python/`（所有课件公用，不每课件单建）；进度 event + 日志 + 断点续做。**无 Rust 工具链、无 maturin、无 C 编译器检测**（纯 Python 路线，dora 已预编译）。
- **依赖**：F02

#### F05 mirror · 镜像源管理
- **映射**：功能模块 §4 + config §4.3
- **内容**：写入 `config/pip.conf`（清华）；模型源 ModelScope 优先/hf-mirror 回退策略；设置面板"国内镜像/官方源"切换。（无 crates/git 镜像——dora 本体已内置。）
- **依赖**：F01（可与 F04 并行）

#### F06 dora-provision · dora 预置（内置 wheel 安装 + CLI 定位）
- **映射**：功能模块 §5
- **内容**：从 app 内置资源安装 dora——将内置 dora wheel `pip install` 进共享 venv（**wheel 来自 app、非 PyPI、不编译**；其依赖 pyarrow 等经清华源联网补齐）；解析 app 内 dora CLI 二进制路径供 F02 注入 PATH；`dora --version` + `import dora` 双向验证；进度 event + 日志。
- **无编译**：dora CLI/wheel 由作者预编译打进 app，本特性只做"安装内置 wheel + 定位 CLI"，不涉及任何编译；仅 wheel 的运行依赖走 pip 镜像联网补齐。
- **依赖**：F04（venv 就绪）、F05（pip 镜像已配，供补齐依赖）

#### F06b（作者工具，独立·不计入主特性序列）release-pipeline · 预编译与打包流水线
- **说明**：作者侧构建——按平台交叉编译 dora CLI + 构建各平台/Python ABI 的 dora wheel，打进对应平台的魔盒安装包；正式分发做代码签名（带时间戳，见 constitution §0.9）。**面向作者、非学生端功能**，独立于魔盒主程序（脚本/CI）。换 commit 或 dora 升级时运行、重新出包。
- **依赖**：无（独立工具链）

#### F07 onboarding · 一键环境初始化向导
- **映射**：功能模块 §3 + 典型流程 §五
- **内容**：图形向导编排 F01→F04→F05→F06 各步骤（建 Python 环境、配镜像、装内置 dora wheel、装第三方依赖）；进度可视化；某步失败可重试（断点续做）；结束环境自检报告"就绪"（`dora --version` 与 `import dora` 双向验证通过才算就绪）。无 Rust 编译，通常数分钟完成。
- **依赖**：F01, F04, F05, F06

### P3 — 课程与运行

#### F08 course · 工作区 / 课程工程管理
- **映射**：功能模块 §7
- **内容**：一键**下载课程包（zip）**并解压到 `course/repo`（后端 HTTP 下载+解压，**不依赖系统 git**；走国内可达地址、校验完整性）；或指向本地已有课程目录；章节导航列出 examples；一键在内置终端切换目录。
- **依赖**：F03, F05

#### F09 deps-models · 依赖与模型
- **映射**：功能模块 §8
- **内容**：dora Python 包由 F06 从内置 wheel 装入共享 venv（**非 PyPI、非编译**）；其他第三方包（numpy/pyarrow/opencv 等）在**同一共享 venv** 内 `pip install`（清华，所有课件公用、依赖由作者统一规划）；模型下载 ModelScope 优先→hf 回退，缓存 `models/`。
- **非目标**：**不支持 dora Node Hub（`hub:`）与 Rust 节点**；课程示例为 Python 节点，用本地 `path:` 引用（随课程包分发，无需 git）。
- **依赖**：F04, F05, F06

#### F10 run-panel · dora 运行辅助面板
- **映射**：功能模块 §9
- **内容**：图形按钮 `dora run`/停止/看日志（等价终端命令，便于教学对照）；结构化日志；dataflow/节点状态（进阶可选）。纯 Python dataflow 直接运行，**无需 `dora build` 编译**。
- **运行生命周期**：默认 `dora run` 本地模式（自动起止 coordinator/daemon、结束自动 down）；**魔盒退出或运行异常时兜底停止后台进程/`down`，不留孤儿进程**。
- **依赖**：F03, F06

### P4 — 运维闭环

#### F11 diagnostics · 环境自检与诊断
- **映射**：功能模块 §10
- **内容**：一键体检（工作目录 / Python 与 dora 版本 / **Python `import dora` 可用** / dora CLI 可执行 / 镜像连通 / 磁盘）；典型报错中文修复建议（重点覆盖"import dora 失败""venv 未就绪"）；版本信息面板（app 版本 / dora commit / Python / **dora 包版本** / 工作目录）。
- **复用而非重造（Gap4）**：磁盘空间阈值（§4.6）实现在 F01、镜像连通性校验实现在 F05；F11 仅**调用复用**，不重复实现。
- **依赖**：F02, F06

#### F12 cleanup · 卸载与分级清理
- **映射**：功能模块 §12 + 分级清理 §4.4
- **内容**：清理缓存 / 清理 Python 环境（venv，含 dora wheel）/ 清理模型 / 彻底清理工作目录 / 彻底卸载（卸 app + 删工作目录）；**清理/卸载前先停止 dora 后台进程与运行中 dataflow**；二次确认；保护 `course/` 学生代码不误删。
- **说明**：清理 Python 环境后，下次准备时重建 venv + 从内置 wheel 重装 dora；dora CLI/wheel 在 app 不受工作目录清理影响。
- **依赖**：F01, F06（复用重装能力）, F10（复用进程停止能力）

#### F13 updater · 更新与维护
- **映射**：功能模块 §11
- **内容**：dora 版本随魔盒 app 版本（CLI/wheel 内置）；换 dora commit = 作者重新出包 → 学生更新 app 平滑升级；课程包（`course/repo`）可重新下载新版 zip 更新（无需 git）；魔盒自身版本更新提示。
- **依赖**：F06

---

## 4. 依赖关系图

```
F00
 └─ F01 ──┬─ F02 ──┬─ F03 ──────────── F10 ── (F06)
          │        │
          │        └─ F04 ── F06 ──┬─ F07
          │                        ├─ F09 ── (F04,F05)
          │                        └─ F11 ── (F02)
          ├─ F05 ──┴─ (F06, F08, F09)
          ├─ F08 ── (F03,F05)
          └─ F12 ── (F06 重装能力 + F10 停进程能力)
                     F13 ── (F06)

（F06b 作者工具，独立于上图：预编译 + 打包 + 签名，产出各平台安装包）
```

> 关键关联（纯 Python 路线）：
> - **F06 = dora 预置（无编译）**：从 app 内置 wheel `pip install` 进 venv + 定位 app 内 dora CLI；dora 本体不从 PyPI/网络获取、不编译（仅其依赖走 pip 镜像补齐）。
> - **F06b（作者工具）**：预编译各平台 CLI/wheel + 打进安装包 + 代码签名（带时间戳）；面向作者、非学生端。
> - **F04 = 纯 Python 环境**：uv 装 Python runtime + 共享 venv；**无 Rust 工具链、无 maturin、无 C 编译器检测**。
> - **F09 依赖 F06**：dora Python 包来自 F06 内置 wheel（非 PyPI）。
> - **F12 依赖 F06 + F10**：清理 Python 环境后由 F06 重装 dora；清理前需 F10 停后台进程。
> - **产物落点**：dora CLI 在 app（随 app 签名）、dora wheel 装进 venv；工作目录只放可变环境。
> - **磁盘空间**：阈值实现在 F01（建议≥10GB，§4.6），F11 复用。
> - **不做**：dora Node Hub、Rust 节点、本地编译 dora。

---

## 5. 当前进度

| 文件 | 状态 |
|---|---|
| `constitution.md` | ✅ 已审核通过（含纯 Python 路线重构 §0/§1/§4/§6/§7） |
| `docs/specs/ROADMAP.md` | ✅ 已审核通过（本文件） |
| `docs/specs/F00-project-skeleton/spec.md` | ✅ 已审核通过 v1.2 |
| `docs/specs/F00-project-skeleton/plan.md` | ✅ 已审核通过 v2 |
| `docs/specs/F00-project-skeleton/tasks.md` | ✅ 已实现（T01–T11 全绿；自动化测试通过） |
| `docs/specs/F14-app-shell/spec.md`、`plan.md` | ✅ 已审核通过 v1.0（待实现） |
| `docs/specs/F01-workspace/spec.md`、`plan.md` → **切片 A** | ✅ 已实现（目录选择 + 路径校验；core+commands+前端 全绿） |
| `docs/specs/F01-workspace/`（切片 B/C/D） | ⬜ 待启动（目录树初始化、状态/日志、记忆最近） |
| `docs/specs/F04-python-env/spec.md` | ✅ 已审核通过 v2（多来源 base Python；Q2 版本号待实测） |
| `docs/specs/F04-python-env/plan.md` | ✅ 已审核通过 v2 |
| `docs/specs/F04-python-env/tasks.md` | ✅ 已产出（T01–T10） |
| `docs/specs/F06-dora-provision/spec.md` | ✅ 已审核通过 v1.1 |
| `docs/specs/F06-dora-provision/plan.md` | ✅ 已审核通过 v2（CLI sidecar 打包） |
| `docs/specs/F06-dora-provision/tasks.md` | ✅ 已产出（T01–T08） |

**下一步**：审核 F14 spec/plan，随后实现 F14 Shell 骨架（路由+门控+主题+布局）；之后按路线图继续 F01 剩余切片或 F04 实现。
**待你实测项**：Python 锁定版本号（F04-Q2，需匹配 dora wheel 的 cpXY）、dora 预编译/wheel/sidecar 打包（F06b）、精简版 uv 下载在代理下的实际表现。
