# F01 · 工作目录管理 — 技术方案（plan.md）

- 特性 ID：F01-workspace
- 对应 spec：`docs/specs/F01-workspace/spec.md`（切片 A v0.1）
- 状态：草拟 v0.1（切片 A：目录选择对话框 + 路径合法性校验）
- 约束依据：`constitution.md`（§2 分层、§3 路径安全、§4 跨平台、§5 TDD、§7 IPC）

> 本文件描述 **HOW**。仅覆盖切片 A（选择 + 校验），其余 F01 能力后续切片补。

---

## 1. 目标回顾

在工作目录选择入口：
1. `commands` 层用 **Tauri dialog 插件**弹系统原生目录选择框，拿到用户选中的绝对路径（或"取消"）。
2. `core` 层对该绝对路径做**纯字符串**合法性校验，产出结构化结果（分级问题列表 + 总判定）。
3. 前端展示路径与校验结论：error 阻止继续、warning 提示但可继续。

分层（constitution §2）：对话框是 Tauri 绑定 IO → `commands`；校验是纯逻辑 → `core`；本切片无 `infra`（不碰真实文件系统）。

---

## 2. 架构与分层

```
前端 features/workspace/WorkspacePicker
   - call('select_workspace_dir')   → 弹原生对话框，拿路径
   - call('validate_workspace_path_cmd',{path}) → 拿校验结果（或选择后由命令一并返回）
        │ invoke
        ▼
commands/workspace.rs（Tauri IO 边界）
   - select_workspace_dir(app)      : dialog 选目录（异步）；返回 Option<PathReport>
   - validate_workspace_path_cmd(path): 转发 core 校验
        │ 调用
        ▼
core/workspace/validate.rs（纯逻辑·无 IO·不 use tauri）
   - validate_path(path:&str) -> PathValidation
   - 逐段扫描字符、分级归类、生成中文说明
```

- 复用 F00 的 `AppError`/`ErrorPayload`、`shared/ipc`、`ProgressReporter`（本切片用不到进度）。
- 选择框取消：命令返回 `Ok(None)`，前端按"未选择"处理（AC1）。

---

## 3. core 设计（纯逻辑，单测重点）

### 3.1 模块布局

```
src-tauri/src/core/
  workspace/
    mod.rs        # pub mod validate; 重导出类型
    validate.rs   # validate_path + 类型 + 单测
```

### 3.2 类型（serde camelCase，前端对齐）

```rust
// core/workspace/validate.rs
#[derive(Serialize, Clone, PartialEq, Eq, Debug)]
#[serde(rename_all = "camelCase")]
pub enum Severity { Error, Warning }

#[derive(Serialize, Clone, PartialEq, Eq, Debug)]
#[serde(rename_all = "camelCase")]
pub enum IssueKind {
    Empty,            // 空路径
    Whitespace,       // 含空格（含制表符等）
    NonAscii,         // 含非 ASCII（中文等）
    SpecialChar,      // 含特殊/ shell 危险字符
    ControlChar,      // 含控制字符
    Uppercase,        // 含大写字母（warning）
}

#[derive(Serialize, Clone, PartialEq, Eq, Debug)]
#[serde(rename_all = "camelCase")]
pub struct PathIssue {
    pub kind: IssueKind,
    pub severity: Severity,
    pub message: String,       // 中文说明
    pub segment: Option<String>, // 命中问题的路径片段（可定位到父级）
}

#[derive(Serialize, Clone, PartialEq, Eq, Debug)]
#[serde(rename_all = "camelCase")]
pub struct PathValidation {
    pub path: String,
    pub ok: bool,              // 无 error 即 true（可含 warning）
    pub issues: Vec<PathIssue>,
}
```

### 3.3 校验算法（`validate_path`）

- 空/纯空白 → `Empty`(error)，立即返回。
- **分段**：按 `/` 与 `\` 切分为片段；忽略空片段（连续分隔/根）；盘符片段（形如 `C:`）单独识别为合法结构，不进字符校验。
- 对**每个片段**逐字符判定，收集命中的问题类别（每类别每片段至多记一次，避免刷屏）：
  - 控制字符（`c.is_control()`）→ `ControlChar`(error)。
  - 空格及其他空白（`c.is_whitespace()`）→ `Whitespace`(error)。
  - 非 ASCII（`!c.is_ascii()`）→ `NonAscii`(error)。
  - ASCII 大写字母（`A–Z`）→ `Uppercase`(warning)。
  - 其余不在合法集 `[a-z0-9._-]` 的 ASCII 可见字符（如 `空格` 已单列；`& | ; $ ( ) ' " * ? < > ~ 空格...`）→ `SpecialChar`(error)。
- **去重汇总**：同类别多次命中合并为一条（`segment` 取首个命中片段，便于用户定位）；整体 `ok = issues 中无 Severity::Error`。
- 中文 message 模板（示例）：
  - Whitespace：「路径片段 “{seg}” 含有空格，可能导致命令解析失败」+ hint「请改用无空格的英文目录名」。
  - NonAscii：「路径片段 “{seg}” 含有非英文字符（如中文），部分工具可能无法处理」。
  - SpecialChar：「路径片段 “{seg}” 含有特殊字符，可能被命令行错误解析」。
  - Uppercase（warning）：「路径片段 “{seg}” 含有大写字母，跨平台迁移时可能引起大小写混淆」。

> 纯函数：给定字符串 → 确定性结果；不触碰文件系统、不 `use tauri`。架构测试（F00 tests/architecture）自动守卫。

---

## 4. commands 设计（Tauri IO 边界）

### 4.1 依赖：`tauri-plugin-dialog`

- Cargo：`tauri-plugin-dialog = "2"`；`lib.rs` `.plugin(tauri_plugin_dialog::init())`。
- 前端：`@tauri-apps/plugin-dialog`（如直接用插件 JS API）——但本方案让**选择在后端命令内完成**（`commands` 用 `app.dialog().file().blocking_pick_folder()` 或异步回调），前端只 `call('select_workspace_dir')`，符合"前端只经 shared/ipc"。
- capabilities：`default.json` 增 `"dialog:default"`（或所需最小权限）。

### 4.2 命令

```rust
#[tauri::command]
async fn select_workspace_dir(app: AppHandle) -> Result<Option<PathValidation>, ErrorPayload> {
    // 弹原生目录选择框（异步）
    let picked = app.dialog().file().blocking_pick_folder(); // 或 async 变体
    match picked {
        Some(p) => {
            let path = p.to_string();           // FilePath -> String
            Ok(Some(core::workspace::validate_path(&path)))
        }
        None => Ok(None),                        // 用户取消
    }
}

#[tauri::command]
fn validate_workspace_path_cmd(path: String) -> Result<PathValidation, ErrorPayload> {
    Ok(core::workspace::validate_path(&path))
}
```

- 选择即校验：`select_workspace_dir` 直接返回 `PathValidation`，减少一次往返（AC1/AC2）。
- `validate_workspace_path_cmd` 独立暴露：便于前端对"手动输入/已存路径"复验与前端单测打桩。
- 注册进 `generate_handler!`。
- dialog 的 blocking 调用需在非 UI 线程或用异步 API，避免卡窗口；实现期按 Tauri v2 dialog API 定（R1）。

### 4.3 命令层无独立单测（N1 类）

- 命令仅"弹框 + 转发 core"，逻辑由 core 单测覆盖，交互由前端测试 + 人工冒烟覆盖（constitution §5 例外，须注明）。

---

## 5. 前端设计

```
src/features/workspace/WorkspacePicker.tsx
src/shared/types/index.ts    # 增 Severity/IssueKind/PathIssue/PathValidation
```

- `WorkspacePicker`：
  - "选择工作目录"按钮 → `call<PathValidation|null>('select_workspace_dir')`。
  - 展示选中路径；遍历 `issues` 分级渲染（error 红、warning 黄）。
  - `ok === false` → 禁用"继续"按钮（本切片"继续"为占位，后续切片接目录树初始化）。
  - null（取消）→ 保持"未选择"。
- App 挂载 `WorkspacePicker`（与 F00 SkeletonPanel 并存或替换，本切片可并存于占位页）。

### 5.1 前端测试（Vitest）

- mock `shared/ipc.call`：
  1. 返回含 error 的 `PathValidation` → 渲染错误、"继续"禁用。
  2. 返回仅 warning → 渲染警告、"继续"可用。
  3. 返回 null（取消）→ 显示未选择。

---

## 6. IPC 契约

| 类型 | 名称 | 入参 | 出参 | 说明 |
|---|---|---|---|---|
| command | `select_workspace_dir` | `{}` | `Result<PathValidation \| null, ErrorPayload>` | 弹原生对话框 + 校验；取消返回 null |
| command | `validate_workspace_path_cmd` | `{ path: string }` | `Result<PathValidation, ErrorPayload>` | 仅校验（复验用） |

`PathValidation{ path, ok, issues:[{kind,severity,message,segment}] }`（camelCase）。

---

## 7. 测试策略（TDD）

| 层 | 测试 | 覆盖 spec |
|---|---|---|
| core/validate | 纯合法路径 → 无 issue、ok | SM2/SM5，AC4 |
| core/validate | 空格/中文/特殊/控制/空 → 对应 error、ok=false | SM3，AC2 |
| core/validate | 仅大写 → warning、ok=true | SM3，AC3 |
| core/validate | 父级片段问题（`/Users/张三/dorabox`）→ 报出片段 | SM4，AC5 |
| core/validate | 盘符 `C:\dev\dorabox`、根 `/` 结构不误判 | SM6 |
| core/validate | 同类多次命中去重为一条 | SM2 |
| tests/architecture | validate 无 use tauri / 无直接 IO（F00 已有守卫自动覆盖） | AC6 |
| 前端 | error 禁用继续 / warning 可继续 / 取消未选择 | SM7 |

命令：`cargo test`；`cargo clippy -D warnings`；`cargo fmt --check`；`bun run test`；`bun run build`。

---

## 8. 风险与规避

- **R1 dialog API 形态**：Tauri v2 dialog 的 pick_folder 有 blocking / async 回调两式；blocking 不能在主线程调 → 用异步命令 + 异步 API 或 `spawn_blocking`，三平台各验一次。
- **R2 FilePath→字符串**：不同平台返回类型（`FilePath`/`PathBuf`）与编码差异 → 统一转 `String` 再交 core；Windows 反斜杠在分段时一并处理。
- **R3 合法字符集过严误伤**：家目录常含大写（`/Users/Name`）→ 大写定为 warning 不阻止；`.`/`-`/`_` 列入合法集，避免把常见目录名误判。
- **R4 越权/注入**：本切片只读字符串、不执行路径；后续切片写盘时再叠加"路径必须在工作目录内"的 §3.1 校验。

---

## 9. 完成定义（DoD）

- spec §2 自动化 SM 通过；人工 SM 经冒烟确认。
- `cargo test`/`clippy`/`fmt` 全绿；`core` 无 `use tauri`、无直接 IO（架构守卫）。
- `bun run test`/`bun run build` 全绿。
- 人工冒烟：点击选择 → 原生框 → 选含中文/空格目录显示中文 error 且禁用继续；选纯净目录可继续；取消无异常。
