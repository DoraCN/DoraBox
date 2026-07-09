# F14 · 应用外壳（App Shell）— 需求规格（spec.md）

- 特性 ID：F14-app-shell
- 阶段：P0（地基）
- 状态：已审核通过 v1.0（审核修订：门控双向、主题二态语义、Rail 宽度统一、WorkspacePicker 扩展、测试豁免）
- 上游依据：`docs/00-project.md`（§3 初始化、§6 内置终端、§9 运行面板）、`constitution.md`（§1.1 目录、§2 分层、§6 可观测）、`docs/specs/ROADMAP.md`（F07/F03/F11）

> 本文件只描述 **WHAT + WHY**。具体组件实现、路由配置归 `plan.md`。

---

## 1. Problem Statement（为什么做）

当前前端只有最小占位界面（`WorkspacePicker`），无法支撑后续特性的终端（F03）、课程（F08）、运行面板（F10）、诊断（F11）、工具（F12）等复杂视图。

需要在路线图推进前先立一个**应用外壳（App Shell）**，统一：
1. **布局结构**：左侧导航 Rail、顶部状态栏、底部终端 Dock。
2. **路由与门控**：未就绪时强制导览、就绪后切换六个主视图。
3. **跨视图状态**：环境状态、终端会话、主题的单一数据源。
4. **视觉主题**：跟随系统亮/暗、dora 品牌绿点缀。

F14 本身**不实现**终端的 pty 连接、不实现课程阅读器、不实现 dora 运行——这些由各自 F 特性填充。F14 只立"容器"。

---

## 2. Success Metrics

**【自动化可判定】**

- **SM1 Shell 渲染**：Shell 组件挂载后，Rail、StatusBar、主内容区（`<Outlet/>`）、终端 Dock 占位均在 DOM 中（用 RTL 快照或 role 查询验证）。
- **SM2 路由跳转**：`/` 路由渲染 Dashboard 占位页；`/terminal` 路由渲染终端占位页；导航 Rail 点击切换路由。
- **SM3 门控/重定向**：`workspaceStore.hasWorkspace=false` 时访问受保护路由（`/` 等）→ 重定向 `/onboarding`；`hasWorkspace=true` 时访问 `/onboarding` → 重定向 `/`（反向门控，`/onboarding` 亦受保护）。
- **SM4 主题切换**：默认跟随系统亮/暗（`theme='system'`，监听系统变化实时生效）；手动点主题按钮为**亮/暗二态切换**，切换后固定为 light/dark 并写入 `localStorage`；DOM 根元素 `data-theme` 始终为解析后的具体值（`light`/`dark`）。
- **SM5 状态栏**：StatusBar 渲染工作目录、环境状态（红色/绿色圆点）、dora 版本。
- **SM6 终端 Dock**：底部 Dock 可折叠展开（zustand `terminalDockOpen` 控制）；Dock 内占位文本指示 xterm 将在此挂载。
- **SM7 全量构建**：`bun run build` 通过，无 TS 报错（`noUnusedLocals`）。

**【人工 Validate】**

- **SM8 视觉连贯**：在亮/暗主题下确认各视图可读、布局不崩。

---

## 3. User Stories

- **US1（零基础学生）**：我打开魔盒，看到左侧导航、顶部状态、中间内容——不用猜当前在哪个页面。
- **US2（所有用户）**：我还没选工作目录 → 自动进入选择向导；选好后就绪 → 进主工作台。
- **US3（跟随课程操作的学生）**：我在课程页看教程，下面随时有终端可以敲命令，切回来看终端会话还在。

---

## 4. Acceptance Criteria

- **AC1**：`/onboarding` 路由渲染 F01 的 `WorkspacePicker`（**需为其扩展可选 `onConfirm` 回调 prop**，向后兼容）；校验通过后点「继续」触发 `workspaceStore.setWorkspace(path)`，`hasWorkspace=true` 使 `/onboarding` 自动重定向 `/`。
- **AC2**：导航 Rail 含 6 个平级入口（概览 `/`、终端、课程、运行、诊断、工具），点击切换路由，当前页面高亮。
- **AC3**：状态栏实时读取 zustand `envStore`/`workspaceStore`，展示目录和环境状态（占位数据可 mock）。
- **AC4**：底部终端 Dock 有折叠/展开按钮，默认折叠，展开后占据底部 1/3 高度；独立终端页 `/terminal` 将同一实例最大化。
- **AC5**：测试覆盖路由跳转、双向门控、主题二态切换、Dock 折叠、`WorkspacePicker` 扩展回调（含不传回调的回归）。

---

## 5. Non-Goals

- **NG1**：不连接 pty/实现真实终端转发（F03）。
- **NG2**：不实现课程阅读器/章节导航（F08）。
- **NG3**：不实现 dora run/停止/日志面板（F10）。
- **NG4**：不做环境状态后端命令（F11）；本特性用 zustand mock/占位数据验证渲染。
- **NG5**：不实现终端 Dock 内 xterm 实例（仅占位容器，F03 填充）。

---

## 6. Constraints

- **C1**：前端技术栈固定：React 19 + TypeScript + Vite 7 + Bun（F00）。
- **C2**：路由用 `react-router`（Tauri 下用 `createHashRouter`，避免 History 模式在自定义协议下的问题）；状态管理用 `zustand`；组件自建放 `shared/ui`（已定选型）。保持相对路径导入，不引入 `@/` alias。
- **C3**：布局约定：左侧 Rail（宽 56px）+ 剩余内容区 + 底部终端 Dock。
- **C4**：主题 CSS 变量集在 `:root` 与 `[data-theme="dark"]` 下定义，dora 品牌绿（`#00D4AA`）为强调色。
- **C5**：所有视图占位页标 Fxx 特性归属，便于后续填充时定位。
- **C6**（测试豁免，参照 F00 §5 N1）：6 个纯静态占位视图与纯展示型 `shared/ui` 基础组件不单列组件测试，其渲染由 Shell/router 测试间接覆盖；含逻辑编排的组件（Shell/Rail/StatusBar/TerminalDock/guards/OnboardingPage/主题）须测。

---

## 7. 开放问题

- **Q1（已定）**：路由路径 `/onboarding / /terminal /course /run /diagnostics /tools`。
- **Q2（已定）**：zustand 三个 store：`workspaceStore`（路径/是否有目录）、`envStore`（环境状态/版本）、`uiStore`（Dock 折叠/主题）。

---

## 8. 依赖与顺序

- **前置**：F00（前端骨架、`shared/ipc`、`shared/types`、测试设施）。
- **被依赖**：F03（填充终端 Dock）、F07（串起 F01→F04→F05→F06 向导）、F08/F10/F11（填充各视图）。
