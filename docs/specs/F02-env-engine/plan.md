# F02 · 环境隔离引擎 — 技术方案（plan.md）

- 特性 ID：F02-env-engine
- 对应 spec：`docs/specs/F02-env-engine/spec.md`（v0.1）
- 状态：草拟 v0.1
- 约束依据：`constitution.md`（§0.5、§4、§5）

---

## 1. 目标

纯函数：输入工作目录路径 → 输出完整 env 映射表，供 F03 终端注入。

---

## 2. 架构

```
core/env/
  mod.rs        # 重导出
  mapping.rs    # build_env_map() 纯函数 + 类型 + 单测
```

---

## 3. 核心类型

```rust
pub struct EnvMap {
    /// key=环境变量名, value=值
    pub vars: HashMap<String, String>,
}

pub struct EnvInput {
    pub workspace_root: PathBuf,          // 工作目录根
    pub venv_dir: PathBuf,                // python/venv
    pub venv_bin_dir: PathBuf,            // venv/bin 或 venv/Scripts
    pub dora_cli_dir: Option<PathBuf>,    // dora CLI 所在目录（F06 注入）
    pub pip_config_file: PathBuf,         // config/pip.conf
    pub path_separator: char,             // ':' 或 ';'
}
```

## 4. 环境变量映射表

| 变量 | 值 | 条件 |
|---|---|---|
| `VIRTUAL_ENV` | `{workspace_root}/python/venv` | 始终 |
| `PIP_CACHE_DIR` | `{workspace_root}/caches/pip` | 始终 |
| `UV_CACHE_DIR` | `{workspace_root}/caches/uv` | 始终 |
| `UV_PYTHON_INSTALL_DIR` | `{workspace_root}/python/runtime` | 始终 |
| `PIP_CONFIG_FILE` | `{workspace_root}/config/pip.conf` | 始终 |
| `MODELSCOPE_CACHE` | `{workspace_root}/models/modelscope` | 始终 |
| `HF_HOME` | `{workspace_root}/models/hf` | 始终 |
| `TMPDIR` / `TEMP`+`TMP` | `{workspace_root}/caches/tmp` | 始终 |
| `PATH` | `{venv_bin_dir}:{dora_cli_dir}:{系统PATH}` | venv 前置；dora CLI 可选；`$PATH` 已替换为真实系统 PATH（`std::env::var("PATH")`）|

---

## 5. 测试策略

覆盖：平台分支（`:` vs `;`、`bin` vs `Scripts`）、PATH 拼接、所有 env 键存在、无多余 env。
