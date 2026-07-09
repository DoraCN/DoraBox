import { useEffect, useRef } from "react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import "@xterm/xterm/css/xterm.css";
import { call, onEvent } from "../../shared/ipc";
import { useWorkspaceStore } from "../../store/workspaceStore";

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

    // Fit initially and on resize
    fitAddon.fit();
    const resizeObserver = new ResizeObserver(() => fitAddon.fit());
    if (containerRef.current) {
      resizeObserver.observe(containerRef.current);
    }

    termRef.current = term;
    fitRef.current = fitAddon;

    // Start backend terminal
    call("start_terminal", { workspacePath }).then(() => {
      fitAddon.fit();
      const dims = fitAddon.proposeDimensions();
      if (dims) {
        call("resize_terminal", { rows: dims.rows, cols: dims.cols });
      }
    });

    // Listen for output from backend
    const unlistenPromise = onEvent<number[]>("terminal://data", (data) => {
      term.write(new Uint8Array(data));
    });

    // Send user input to backend
    term.onData((input) => {
      const encoder = new TextEncoder();
      call("write_terminal", { data: Array.from(encoder.encode(input)) });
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
