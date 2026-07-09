# F02 · 环境隔离引擎 — 需求规格（spec.md）

- 特性 ID：F02-env-engine
- 阶段：P1（隔离脊柱）
- 状态：草拟 v0.1
- 上游依据：`docs/00-project.md`（§2 环境隔离引擎、§4.3 环境变量映射表）、`constitution.md`（§0.5 进程级 env、§4 跨平台）、`docs/specs/ROADMAP.md`（F02）

---

## 1. Problem Statement

魔盒需要为内置终端和子进程注入**进程级隔离环境**，确保 `python`/`pip`/`dora` 等命令在工作目录内工作、不污染系统。所有 env 拼装是纯逻辑，无 IO。

---

## 2. Success Metrics

- **SM1**：输入工作目录路径结构 → 输出完整的 env 映射表（HashMap），覆盖 VIRTUAL_ENV/PIP_CACHE_DIR/UV_CACHE_DIR/UV_PYTHON_INSTALL_DIR/PIP_CONFIG_FILE/MODELSCOPE_CACHE/HF_HOME/TMPDIR/PATH。
- **SM2**：PATH 前置 venv 可执行目录 + dora CLI 目录。
- **SM3**：平台分支正确（macOS/Linux `bin` + `:`，Windows `Scripts` + `;`）。
- **SM4**：纯函数，无 IO、不 `use tauri`（架构守卫自动验证）。
- **SM5**：单测覆盖正常路径 + 平台分支 + 边界。

---

## 3. User Stories

- **F03 终端**：需要隔离 env 集来启动 pty 会话。
- **F04/F06**：子进程（uv/pip/dora）需要正确的 env 集。

---

## 4. Non-Goals

- **NG1**：不注入真实进程或终端（F03）。
- **NG2**：不验证路径是否存在（F01 已完成）。
- **NG3**：不读写文件（状态/日志 F01 后续切片）。

---

## 5. Constraints

- **C1**：`core` 纯逻辑，无 IO、不 `use tauri`。
- **C2**：按 constitution §0.5 仅做进程级注入，不写 shell rc。
- **C3**：平台差异（分隔符/目录名）集中在平台适配模块。
