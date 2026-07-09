import { Button } from "antd";
import { useUiStore } from "../store/uiStore";

export function TerminalDock() {
  const open = useUiStore((s) => s.terminalDockOpen);
  const toggleDock = useUiStore((s) => s.toggleDock);

  return (
    <div
      data-testid="terminal-dock"
      style={{
        borderTop: "1px solid var(--color-border)",
        background: "var(--color-surface)",
        minHeight: open ? 200 : 32,
        maxHeight: open ? "40vh" : 32,
        display: "flex",
        flexDirection: "column",
        transition: "min-height 0.2s",
      }}
    >
      <div style={{ padding: "2px 8px" }}>
        <Button
          type="text"
          size="small"
          onClick={toggleDock}
          data-testid="dock-toggle"
        >
          {open ? "▼" : "▲"} 终端
        </Button>
      </div>

      {open && (
        <div
          data-testid="dock-content"
          id="terminal-container"
          style={{
            flex: 1,
            padding: "0 8px 8px",
            fontSize: 13,
            color: "var(--color-text-secondary)",
          }}
        >
          终端将在此处挂载 — F03 待实现
        </div>
      )}
    </div>
  );
}
