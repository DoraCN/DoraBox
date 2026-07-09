//! PTY 终端会话封装（F03）。
//!
//! 基于 `portable-pty` 创建真实伪终端，spawn 系统默认 shell，
//! 支持读写与 resize。无 Tauri 依赖。

use portable_pty::{CommandBuilder, MasterPty, NativePtySystem, PtySize, PtySystem};
use std::collections::HashMap;
use std::io::{Read, Write};
use std::path::PathBuf;
use std::sync::Mutex;

/// PTY 会话句柄（全局单例，供命令层读写）。
pub struct TerminalSession {
    pub master: Mutex<Box<dyn MasterPty + Send>>,
    pub writer: Mutex<Box<dyn Write + Send>>,
    pub reader: Mutex<Box<dyn Read + Send>>,
    pub child_pid: Mutex<Option<u32>>,
}

impl TerminalSession {
    /// 创建 PTY 并 spawn 系统默认 shell，注入指定 env。
    pub fn spawn(
        working_dir: &PathBuf,
        env: &HashMap<String, String>,
    ) -> Result<Self, Box<dyn std::error::Error>> {
        let pty_system = NativePtySystem::default();

        let pair = pty_system.openpty(PtySize {
            rows: 24,
            cols: 80,
            pixel_width: 0,
            pixel_height: 0,
        })?;

        let mut cmd = CommandBuilder::new_default_prog();
        cmd.cwd(working_dir);
        for (k, v) in env {
            cmd.env(k, v);
        }

        let child = pair.slave.spawn_command(cmd)?;
        let child_pid = child.process_id();
        // child 持有 slave 端，drop 后 slave 关闭进程退出
        // 我们需要保持 child 存活。保存即可。
        std::mem::forget(child);

        let reader = pair.master.try_clone_reader()?;
        let writer = pair.master.take_writer()?;

        Ok(TerminalSession {
            master: Mutex::new(pair.master),
            writer: Mutex::new(writer),
            reader: Mutex::new(reader),
            child_pid: Mutex::new(child_pid),
        })
    }

    /// 非阻塞读 PTY 输出。返回读取的字节数。
    pub fn try_read(&self, buf: &mut [u8]) -> Option<usize> {
        let mut reader = self.reader.lock().unwrap();
        match reader.read(buf) {
            Ok(0) | Err(_) => None,
            Ok(n) => Some(n),
        }
    }

    /// 写 keystrokes 到 PTY。
    pub fn write(&self, data: &[u8]) -> Result<(), Box<dyn std::error::Error>> {
        let mut writer = self.writer.lock().unwrap();
        writer.write_all(data)?;
        Ok(())
    }

    /// 调整 PTY 尺寸。
    pub fn resize(&self, rows: u16, cols: u16) -> Result<(), Box<dyn std::error::Error>> {
        let master = self.master.lock().unwrap();
        master.resize(PtySize {
            rows,
            cols,
            pixel_width: 0,
            pixel_height: 0,
        })?;
        Ok(())
    }
}

unsafe impl Send for TerminalSession {}
unsafe impl Sync for TerminalSession {}
