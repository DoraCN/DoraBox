import { useEffect, useRef } from "react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import "@xterm/xterm/css/xterm.css";
import { call, onEvent } from "../../shared/ipc";
import { useWorkspaceStore } from "../../store/workspaceStore";

function b64encode(data: Uint8Array): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let r = "";
  for (let i = 0; i < data.length; i += 3) {
    r += chars[data[i] >> 2];
    r += chars[((data[i] & 3) << 4) | (data[i + 1] >> 4)];
    r += i + 1 < data.length ? chars[((data[i + 1] & 15) << 2) | (data[i + 2] >> 6)] : "=";
    r += i + 2 < data.length ? chars[data[i + 2] & 63] : "=";
  }
  return r;
}

function b64decode(s: string): Uint8Array {
  const p =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const l: Record<string, number> = {};
  for (let i = 0; i < p.length; i++) l[p[i]] = i;

  const pad = s.padEnd(Math.ceil(s.length / 4) * 4, "=");
  const o: number[] = [];
  for (let i = 0; i < pad.length; i += 4) {
    const a = l[pad[i]] ?? 0;
    const b = l[pad[i + 1]] ?? 0;
    const c = l[pad[i + 2]] ?? 0;
    const d = l[pad[i + 3]] ?? 0;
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

  useEffect(() => {
    if (started.current || !ref.current || !ws) return;
    started.current = true;

    const term = new Terminal({
      cursorBlink: true,
      fontSize: 13,
      fontFamily: "'SF Mono', 'Fira Code', Menlo, Consolas, monospace",
      theme: { background: "#1a1a1a", foreground: "#e0e0e0", cursor: "#e0e0e0" },
    });

    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(ref.current);

    // 自动聚焦终端，点击容器也聚焦
    term.focus();
    ref.current.addEventListener("click", () => term.focus());

    const ro = new ResizeObserver(() => fit.fit());
    ro.observe(ref.current);

    call("start_terminal", { workspacePath: ws }).then(() => {
      fit.fit();
      term.focus();
      const d = fit.proposeDimensions();
      if (d) call("resize_terminal", { rows: d.rows, cols: d.cols });
    });

    const ul = onEvent<string>("terminal://data", (enc) => {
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

  return (
    <div
      id={id}
      ref={ref}
      tabIndex={0}
      style={{ width: "100%", height: "100%", background: "#1a1a1a", outline: "none" }}
    />
  );
}
