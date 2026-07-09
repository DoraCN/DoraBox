import { Button } from "antd";
import { TerminalView } from "../features/terminal/TerminalView";
import { useUiStore } from "../store/uiStore";

export function TerminalDock() {
  const open = useUiStore((s) => s.terminalDockOpen);
  const toggleDock = useUiStore((s) => s.toggleDock);

  return (
    <div
      data-testid="terminal-dock"
      style={{
        borderTop: "1px solid var(--color-border)",
        background: "#1a1a1a",
        minHeight: open ? 250 : 32,
        maxHeight: open ? "40vh" : 32,
        display: "flex",
        flexDirection: "column",
        transition: "min-height 0.2s",
      }}
    >
      <div
        style={{
          padding: "2px 8px",
          background: "var(--color-surface)",
          display: "flex",
          alignItems: "center",
        }}
      >
        <Button
          type="text"
          size="small"
          onClick={toggleDock}
          data-testid="dock-toggle"
          style={{ color: "var(--color-text-secondary)" }}
        >
          {open ? "▼" : "▲"} 终端
        </Button>
      </div>

      {open && (
        <div style={{ flex: 1, minHeight: 0 }}>
          <TerminalView id="terminal-dock-instance" />
        </div>
      )}
    </div>
  );
}
