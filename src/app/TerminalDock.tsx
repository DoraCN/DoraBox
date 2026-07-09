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
      <button
        onClick={toggleDock}
        data-testid="dock-toggle"
        title={open ? "折叠终端" : "展开终端"}
        style={{
          background: "none",
          border: "none",
          cursor: "pointer",
          padding: "4px 8px",
          fontSize: 12,
          textAlign: "left",
          color: "var(--color-text-secondary)",
          display: "flex",
          alignItems: "center",
          gap: 4,
        }}
      >
        {open ? "▼" : "▲"} 终端
      </button>

      {open && (
        <div
          data-testid="dock-content"
          id="terminal-container"
          style={{ flex: 1, padding: "0 8px 8px", fontSize: 13, color: "var(--color-text-secondary)" }}
        >
          终端将在此处挂载 — F03 待实现
        </div>
      )}
    </div>
  );
}
