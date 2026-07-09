import { useEffect, useRef } from "react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import "@xterm/xterm/css/xterm.css";
import { call, onEvent } from "../../shared/ipc";
import { useWorkspaceStore } from "../../store/workspaceStore";

function b64encode(data: Uint8Array): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let result = "";
  for (let i = 0; i < data.length; i += 3) {
    const b0 = data[i];
    const b1 = i + 1 < data.length ? data[i + 1] : 0;
    const b2 = i + 2 < data.length ? data[i + 2] : 0;
    result += chars[b0 >> 2];
    result += chars[((b0 & 3) << 4) | (b1 >> 4)];
    result += i + 1 < data.length ? chars[((b1 & 15) << 2) | (b2 >> 6)] : "=";
    result += i + 2 < data.length ? chars[b2 & 63] : "=";
  }
  return result;
}

function b64decode(str: string): Uint8Array {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const lookup: Record<string, number> = {};
  for (let i = 0; i < chars.length; i++) lookup[chars[i]] = i;

  const padded = str.padEnd(Math.ceil(str.length / 4) * 4, "=");
  const out: number[] = [];
  for (let i = 0; i < padded.length; i += 4) {
    if (padded[i + 1] === undefined) break;
    const c0 = lookup[padded[i]] ?? 0;
    const c1 = lookup[padded[i + 1]] ?? 0;
    const c2 = lookup[padded[i + 2]] ?? 0;
    const c3 = lookup[padded[i + 3]] ?? 0;
    out.push((c0 << 2) | (c1 >> 4));
    if (padded[i + 2] !== "=") out.push(((c1 & 15) << 4) | (c2 >> 2));
    if (padded[i + 3] !== "=") out.push(((c2 & 3) << 6) | c3);
  }
  return new Uint8Array(out);
}

interface Props {
  id?: string;
}

export function TerminalView({ id }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const startedRef = useRef(false);
  const workspacePath = useWorkspaceStore((s) => s.path);

  useEffect(() => {
    if (startedRef.current || !containerRef.current || !workspacePath) return;
    startedRef.current = true;

    const term = new Terminal({
      cursorBlink: true,
      fontSize: 13,
      fontFamily: "'SF Mono', 'Fira Code', Menlo, Consolas, monospace",
      theme: {
        background: "#1a1a1a",
        foreground: "#e0e0e0",
        cursor: "#e0e0e0",
      },
    });

    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.open(containerRef.current);

    fitAddon.fit();
    const resizeObserver = new ResizeObserver(() => fitAddon.fit());
    if (containerRef.current) {
      resizeObserver.observe(containerRef.current);
    }

    termRef.current = term;
    fitRef.current = fitAddon;

    call("start_terminal", { workspacePath }).then(() => {
      fitAddon.fit();
      const dims = fitAddon.proposeDimensions();
      if (dims) {
        call("resize_terminal", { rows: dims.rows, cols: dims.cols });
      }
    });

    const unlistenPromise = onEvent<string>("terminal://data", (encoded) => {
      const bytes = b64decode(encoded);
      term.write(bytes);
    });

    term.onData((input) => {
      const encoded = b64encode(new TextEncoder().encode(input));
      call("write_terminal", { data: encoded }).catch(() => {});
    });

    return () => {
      resizeObserver.disconnect();
      unlistenPromise.then((fn) => fn());
      term.dispose();
    };
  }, [workspacePath]);

  return (
    <div
      id={id}
      ref={containerRef}
      style={{ width: "100%", height: "100%", background: "#1a1a1a" }}
    />
  );
}
