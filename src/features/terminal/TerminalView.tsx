import { useEffect, useRef, useState } from "react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { Alert } from "antd";
import "@xterm/xterm/css/xterm.css";
import { call } from "../../shared/ipc";
import { useWorkspaceStore } from "../../store/workspaceStore";

function b64encode(data: Uint8Array): string {
  const c = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let r = "";
  for (let i = 0; i < data.length; i += 3) {
    r += c[data[i] >> 2];
    r += c[((data[i] & 3) << 4) | (data[i + 1] >> 4)];
    r += i + 1 < data.length ? c[((data[i + 1] & 15) << 2) | (data[i + 2] >> 6)] : "=";
    r += i + 2 < data.length ? c[data[i + 2] & 63] : "=";
  }
  return r;
}

function b64decode(s: string): Uint8Array {
  const p = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const l: Record<string, number> = {};
  for (let i = 0; i < p.length; i++) l[p[i]] = i;
  const pad = s.padEnd(Math.ceil(s.length / 4) * 4, "=");
  const o: number[] = [];
  for (let i = 0; i < pad.length; i += 4) {
    const a = l[pad[i]] ?? 0, b = l[pad[i + 1]] ?? 0, cc = l[pad[i + 2]] ?? 0, d = l[pad[i + 3]] ?? 0;
    o.push((a << 2) | (b >> 4));
    if (pad[i + 2] !== "=") o.push(((b & 15) << 4) | (cc >> 2));
    if (pad[i + 3] !== "=") o.push(((cc & 3) << 6) | d);
  }
  return new Uint8Array(o);
}

export function TerminalView({ id }: { id?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const started = useRef(false);
  const ws = useWorkspaceStore((s) => s.path);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (started.current || !ref.current || !ws) return;
    started.current = true;

    const term = new Terminal({
      cursorBlink: true,
      fontSize: 14,
      fontFamily: "'SF Mono', 'Fira Code', Menlo, Consolas, monospace",
      theme: { background: "#1e1e1e", foreground: "#d4d4d4", cursor: "#d4d4d4" },
    });

    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(ref.current);
    term.focus();
    ref.current.addEventListener("click", () => term.focus());

    const ro = new ResizeObserver(() => fit.fit());
    ro.observe(ref.current);
    fit.fit();

    const dims = fit.proposeDimensions();

    // 启动后端终端
    call("start_terminal", { workspacePath: ws })
      .then(() => {
        if (dims) {
          call("resize_terminal", { rows: dims.rows, cols: dims.cols });
        }
        fit.fit();
        term.focus();
      })
      .catch((err: unknown) => {
        const msg = (err as { message?: string })?.message || "终端启动失败";
        setError(msg);
        started.current = false;
        return;
      });

    // 轮询读取后端输出
    let running = true;
    async function poll() {
      while (running) {
        const b64 = await call<string>("read_terminal_output");
        if (b64) {
          term.write(b64decode(b64));
        }
        await new Promise((r) => setTimeout(r, 50));
      }
    }
    poll();

    // 发送 keystrokes
    term.onData((input) => {
      call("write_terminal", { data: b64encode(new TextEncoder().encode(input)) }).catch(() => {});
    });

    return () => {
      running = false;
      ro.disconnect();
      term.dispose();
    };
  }, [ws]);

  if (error) {
    return (
      <div style={{ padding: 24, background: "#1e1e1e", height: "100%", color: "#d4d4d4" }}>
        <Alert message={error} type="error" showIcon />
      </div>
    );
  }

  if (!ws) {
    return (
      <div style={{ padding: 24, background: "#1e1e1e", height: "100%", color: "#d4d4d4" }}>
        <Alert message="请先选择工作目录" type="info" showIcon />
      </div>
    );
  }

  return (
    <div
      id={id}
      ref={ref}
      tabIndex={0}
      style={{ width: "100%", height: "100%", background: "#1e1e1e", outline: "none" }}
    />
  );
}
