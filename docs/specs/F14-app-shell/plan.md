# F14 · 应用外壳（App Shell）— 技术方案（plan.md）

- 特性 ID：F14-app-shell
- 对应 spec：`docs/specs/F14-app-shell/spec.md`（v1.0）
- 状态：已审核通过 v1.0（HashRouter、门控在 Router 内且双向、主题二态、去 alias、WorkspacePicker 扩展）
- 约束依据：`constitution.md`（§1.1 目录、§2 分层、§7 IPC、§8 命名）

> 本文件描述 **HOW**。仅覆盖"外壳"本身，不填充业务视图。

---

## 1. 目标回顾

立一个可运行的应用外壳：导航 Rail + 状态栏 StatusBar + 路由器 + 门控 + 主题 + 终端 Dock 占位。

---

## 2. 架构与分层

```
App.tsx
  └─ useTheme()            ← 读取 zustand uiStore，给 <html> 设 data-theme（副作用 hook，非 Provider）
  └─ <RouterProvider router={router}>   ← 路由是最外层容器（门控用 <Navigate> 必须在 Router 内）
       ├─ 受保护分支: <RequireWorkspace> → <Shell>（Rail + StatusBar + <Outlet/> + TerminalDock）
       │      hasWorkspace=false → <Navigate to="/onboarding">
       └─ /onboarding: <RedirectIfWorkspace> → <OnboardingPage>
              hasWorkspace=true → <Navigate to="/">
```

- **路由器选型（R1）**：Tauri 前端运行于自定义协议（`tauri://localhost` / `http://tauri.localhost`），History API 的 `createBrowserRouter` 在刷新/深链下易出问题；桌面应用采用 **`createHashRouter`**（哈希路由，无需服务端配合，Tauri 下稳定）。
- **门控在 Router 内**：`<Navigate>` 只能在 Router 上下文使用，故两个门控组件都是路由 `element`（layout route），不在 Router 外层包裹。
- **主题非 Provider**：主题只是给根元素设 `data-theme` + CSS 变量，用一个 `useTheme()` 副作用 hook 在 `App` 内调用即可，无需 Context Provider。
- 前端只经 `shared/ipc` 跟后端交互。

---

## 3. 目录与文件布局

扩展 constitution §1.1（新增 `app/`、`store/`、`shared/ui/`、`shared/theme/`）。**保持相对路径导入**（与现有代码一致，不引入 `@/` alias，减少改动面）：

```
src/
  app/                    # 应用外壳
    Shell.tsx             # 整体布局：Rail + StatusBar + TerminalDock + Outlet
    Shell.test.tsx
    Rail.tsx              # 左侧导航栏（图标按钮列表）
    Rail.test.tsx
    StatusBar.tsx         # 顶部状态栏
    StatusBar.test.tsx
    TerminalDock.tsx      # 底部终端容器（可折叠，F03 填充）
    TerminalDock.test.tsx
    guards.tsx            # RequireWorkspace + RedirectIfWorkspace（两个门控 layout route）
    guards.test.tsx
    router.tsx            # createHashRouter 定义
    router.test.tsx
  store/
    workspaceStore.ts     # 工作目录状态（hasWorkspace, path 等）
    envStore.ts           # 环境状态（就绪？ Python/dora 版本等）
    uiStore.ts            # UI 状态（Dock 折叠、主题）
  shared/
    ui/                   # 自建基础组件
      Button.tsx  Card.tsx  StatusDot.tsx  IconButton.tsx ...
    theme/
      theme.css            # CSS 变量 :root / [data-theme="dark"]
      useTheme.ts          # 主题 hook（跟随系统 + 手动切换 + 持久化）
```

各视图占位页放 `app/views/`（由 router 导入；`OnboardingPage` 包裹 F01 的 `WorkspacePicker`）：

```
app/views/
  OnboardingPage.tsx  # /onboarding（包 WorkspacePicker，成功后 setWorkspace 触发跳转）
  Dashboard.tsx       # /
  TerminalPage.tsx    # /terminal（暂为"F03 待填充"）
  CoursePage.tsx      # /course
  RunPage.tsx         # /run
  DiagnosticsPage.tsx # /diagnostics
  ToolsPage.tsx       # /tools
```

---

## 4. 组件设计

### 4.1 Shell 布局

```
+———————————————————————————————+
| StatusBar                      |
+——+————————————————————————————+
|  |                             |
| R |  <Outlet />                |
| a |  (主内容区, flex-grow)      |
| i |                             |
| l |                             |
+——+————————————————————————————+
| ▲ TerminalDock (可折叠, 占1/3)   |
+———————————————————————————————+
```

CSS Grid：`grid-template-columns: 56px 1fr` + `grid-template-rows: 40px 1fr auto`。Rail 固定宽度，StatusBar 固定高度，Dock `min-height: 0` 与主区 `1fr` 弹性分配。

### 4.2 Rail

`nav` 元素，渲染图标列表。每个条目 = 图标 + label（hover/选中高亮）。当前路由高亮用 `useLocation` 匹配。

| 图标 | Label | 路由 |
|---|---|---|
| 🏠 | 概览 | `/` |
| 💻 | 终端 | `/terminal` |
| 📚 | 课程 | `/course` |
| ▶️ | 运行 | `/run` |
| 🩺 | 诊断 | `/diagnostics` |
| 🧹 | 工具 | `/tools` |

条目标记 `data-route`，测试用 `getByTestId` 定位。

### 4.3 StatusBar

| 区域 | 内容 | 数据源 |
|---|---|---|
| 左 | 工作目录路径（省略中段） | workspaceStore.path |
| 中 | 环境状态圆点 + 文字（绿色"就绪" / 红色"未就绪"） | envStore.ready |
| 右 | dora 版本 + 主题切换按钮 | envStore.doraVersion / uiStore.toggleTheme |

### 4.4 TerminalDock

- zustand `uiStore.terminalDockOpen` 控制展开/折叠。
- 折叠：显示横条高度 32px，无内容。
- 展开：`min-height: 200px; max-height: 40vh`，div id="terminal-container"（F03 挂载 xterm）。
- Dock 内显示占位文字（如"终端将在此处挂载"）。
- 展开/折叠按钮 `▲/▼` 在 Dock 左上角。

### 4.5 门控组件（guards.tsx）

两个 layout route 组件，均在 Router 内、用 `<Navigate>`：

- **`RequireWorkspace`**：读 `workspaceStore.hasWorkspace`。
  - `false` → `<Navigate to="/onboarding" replace />`；
  - `true` → `<Outlet />`（渲染 Shell 及其子视图）。
- **`RedirectIfWorkspace`**：保护 `/onboarding`（满足 spec SM3 反向重定向）。
  - `true` → `<Navigate to="/" replace />`（已选目录不再回向导）；
  - `false` → `<Outlet />`（渲染 OnboardingPage）。

### 4.6 OnboardingPage 与 F01 组件扩展

- `OnboardingPage` 包裹 F01 的 `WorkspacePicker`，向其传入成功回调。
- **需扩展 F01 `WorkspacePicker`（跨特性小改，constitution §9）**：当前组件的「继续」按钮无 `onClick`，需新增可选 prop `onConfirm?: (path: string) => void`；当校验 `ok === true` 且用户点「继续」时调用 `onConfirm(validation.path)`。
  - `OnboardingPage` 传入的回调：`(path) => workspaceStore.setWorkspace(path)`；`setWorkspace` 置 `hasWorkspace=true` + `path`，`RedirectIfWorkspace` 随即把 `/onboarding` 重定向到 `/`（AC1）。
  - 该扩展**向后兼容**：不传 `onConfirm` 时「继续」按钮行为不变（F01 既有测试不受影响），仅新增行为分支需补测试。

---

## 5. 路由与门控

```tsx
// router.tsx —— Tauri 下用 HashRouter（见 §2 R1）
createHashRouter([
  {
    element: <RequireWorkspace />,      // 未选目录 → /onboarding
    children: [{
      element: <Shell />,
      children: [
        { index: true,                element: <Dashboard /> },      // "/"
        { path: "terminal",           element: <TerminalPage /> },
        { path: "course",             element: <CoursePage /> },
        { path: "run",                element: <RunPage /> },
        { path: "diagnostics",        element: <DiagnosticsPage /> },
        { path: "tools",              element: <ToolsPage /> },
      ],
    }],
  },
  {
    path: "/onboarding",
    element: <RedirectIfWorkspace />,    // 已选目录 → "/"（SM3 反向）
    children: [{ index: true, element: <OnboardingPage /> }],
  },
]);
```

`App.tsx` 仅：`useTheme()` + `<RouterProvider router={router} />`。

---

## 6. 主题

```css
/* shared/theme/theme.css */
:root {
  --color-bg: #ffffff;
  --color-surface: #f5f5f5;
  --color-text: #1a1a1a;
  --color-accent: #00D4AA;   /* dora green */
  --color-error: #e53e3e;
  --color-warning: #d69e2e;
  --rail-width: 56px;
  --status-bar-height: 40px;
}
[data-theme="dark"] {
  --color-bg: #1a1a1a;
  --color-surface: #2d2d2d;
  --color-text: #e0e0e0;
}
```

`useTheme.ts` hook 行为（明确语义，供测试断言）：

- **状态**：`uiStore.theme: 'system' | 'light' | 'dark'`，默认 `'system'`，从 `localStorage['dorabox.theme']` 恢复。
- **解析生效主题**：`system` 时读 `matchMedia('(prefers-color-scheme: dark)')` 得实际 light/dark；`light`/`dark` 时直接用。
- **应用**：给 `document.documentElement` 设 `data-theme="light|dark"`（始终是解析后的具体值，不是 `system`）。
- **system 监听**：当 `theme==='system'` 时，订阅 `matchMedia` 的 `change` 事件，系统切换时实时更新 `data-theme`；`theme` 非 system 时移除监听。
- **切换按钮语义（二态 toggle）**：StatusBar 主题按钮为**亮/暗二态切换**——点击时读当前**解析后的**主题，切到相反值并 `setTheme('light'|'dark')`（一旦手动切换即固定，不再跟随系统），写入 `localStorage`。（三态循环本切片不做，避免 UI 歧义。）

---

## 7. Zustand Store

```ts
// store/workspaceStore.ts
interface WorkspaceState {
  path: string | null;
  hasWorkspace: boolean;
  setWorkspace: (path: string) => void;
}

// store/envStore.ts
interface EnvState {
  ready: boolean;
  pythonVersion: string | null;
  doraVersion: string | null;
  // F11 补齐全量字段
}

// store/uiStore.ts
interface UiState {
  terminalDockOpen: boolean;
  theme: 'system' | 'light' | 'dark';   // 默认 'system'；持久化到 localStorage
  toggleDock: () => void;
  setTheme: (t: 'system' | 'light' | 'dark') => void;
}
// 说明：二态 toggle 由 useTheme 依「当前解析主题」调用 setTheme('light'|'dark') 实现（见 §6）。
```

---

## 8. 前端测试策略

| 测试 | 覆盖 |
|---|---|
| Shell RTL | 布局 4 区（Rail/StatusBar/Outlet/Dock）DOM 存在 |
| Rail | 点击切换路由、当前路由高亮 |
| StatusBar | mock store 数据渲染（含就绪/未就绪文字，非仅颜色） |
| TerminalDock | 折叠/展开切换、占位文本 |
| guards | RequireWorkspace: false→/onboarding、true→children；RedirectIfWorkspace: true→/、false→children |
| router | 路径匹配占位页、门控组合（用 MemoryRouter 包裹或注入 initialEntries 测试路由分支） |
| theme | `system` 解析、toggle 二态切换 data-theme、localStorage 持久化 |
| WorkspacePicker（F01 扩展） | 传 `onConfirm` 时点「继续」触发回调；不传时行为不变（回归） |

> **占位组件测试豁免（参照 F00 N1）**：6 个占位视图（`Dashboard`/`TerminalPage`/… 仅渲染「Fxx 待实现」静态文本）与纯展示型 `shared/ui` 基础组件，不单列组件测试——其渲染由 Shell/router 测试间接覆盖；后续对应特性填充逻辑时再补测。`OnboardingPage` 因含跳转回调编排，需测。

命令：`bun run test`；构建门 `bun run build`（`noUnusedLocals` 严格）。

---

## 9. 关键实现步骤（供 tasks 拆解）

1. 安装依赖：`react-router`（提供 `createHashRouter`/`RouterProvider`）、`zustand`。**不引入 `@/` alias**（保持相对路径）。
2. CSS 变量与主题 `shared/theme/theme.css` + `useTheme.ts`（含 system 监听 + 二态 toggle）。
3. Zustand 三个 store（workspace/env/ui）。
4. 占位视图（`Dashboard` 等 6 个 + `OnboardingPage`）。
5. `Shell.tsx` 布局（Grid）、`Rail.tsx`、`StatusBar.tsx`、`TerminalDock.tsx`。
6. `guards.tsx`（RequireWorkspace + RedirectIfWorkspace）+ `router.tsx`（createHashRouter）。
7. **扩展 F01 `WorkspacePicker`**：加可选 `onConfirm` prop（向后兼容），`OnboardingPage` 传入 `setWorkspace`。
8. 改 `App.tsx`：`useTheme()` + `<RouterProvider>`；`main.tsx` 保持不变。
9. 测试（Shell 布局 + Rail + StatusBar + TerminalDock + guards + router + theme + WorkspacePicker 扩展）。
10. 全量验证：`bun run test`/`bun run build`。

---

## 10. 完成定义（DoD）

- spec §2 自动化 SM 通过。
- `bun run test`/`bun run build` 全绿；F01 既有测试不回归。
- `bun run tauri dev` 人工冒烟：未选目录进向导 → 选合规目录跳主工作台 → 导航切换 → 主题亮/暗切换 → Dock 折叠展开。
