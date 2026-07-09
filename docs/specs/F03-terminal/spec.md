# F03 · 内置终端 — 需求规格

- 特性 ID：F03-terminal
- 阶段：P1（隔离脊柱）
- 上游依据：00-project.md §6、constitution §2/§7

## 1. Problem Statement

内置终端是魔盒的唯一官方路径。需要基于 pty 的真实交互终端，注入 F02 隔离环境变量，显示在 TerminalDock 与全屏页面。

## 2. Success Metrics

- SM1：启动终端后 TerminalDock 显示 xterm 界面
- SM2：终端默认 shell 为系统默认（bash/zsh/pwsh）
- SM3：env 注入 F02 的隔离环境
- SM4：输入回显、回车执行命令
- SM5：Ctrl+C、方向键、Tab 补全等交互正常
- SM6：resize 联动（TerminalDock 折叠/展开 / 全屏页）
- SM7：切换路由终端会话不中断
- SM8：后端不 use tauri（architecture guard）

## 3. Non-Goals

- NG1：不多标签（F03 后续）
- NG2：不做分屏
- NG3：不做文件拖拽上传

## 4. Constraints

- C1：`infra` 用 portable-pty；`core` 不直接操控 pty
- C2：前后端通过 events `terminal://data`、`terminal://resize` 通信
- C3：TerminalDock 内 xterm 实例全局持久，路由切换不销毁
- C4：F02 env 注入 pty 子进程
