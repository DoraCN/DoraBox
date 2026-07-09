import { useEffect, useRef, useState } from "react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { Alert } from "antd";
import "@xterm/xterm/css/xterm.css";
import { call, onEvent } from "../../shared/ipc";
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
    const a = l[pad[i]] ?? 0, b = l[pad[i + 1]] ?? 0, c = l[pad[i + 2]] ?? 0, d = l[pad[i + 3]] ?? 0;
    o.push((a << 2) | (b >> 4));
    if (pad[i + 2] !== "=") o.push(((b & 15) << 4) | (c >> 2));
    if (pad[i + 3] !== "=") o.push(((c & 3) << 6) | d);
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

    // 先 resize 再启动（确保 PTY 尺寸立即正确）
    fit.fit();
    const d = fit.proposeDimensions();

    call("start_terminal", { workspacePath: ws })
      .then(() => {
        if (d) call("resize_terminal", { rows: d.rows, cols: d.cols });
        fit.fit();
        term.focus();
        console.log("[terminal] started OK");
      })
      .catch((err: unknown) => {
        const msg = (err as { message?: string })?.message || "终端启动失败";
        console.error("[terminal] start error:", msg);
        setError(msg);
        started.current = false;
      });

    const ul = onEvent<string>("terminal://data", (enc) => {
      console.log("[terminal] data received, len:", enc.length);
      term.write(b64decode(enc));
    });

    term.onData((input) => {
      call("write_terminal", { data: b64encode(new TextEncoder().encode(input)) }).catch(() => {});
    });

    return () => {
      ro.disconnect();
      ul.then((fn) => fn());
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
