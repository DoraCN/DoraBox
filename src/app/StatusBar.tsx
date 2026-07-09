import { useWorkspaceStore } from "../store/workspaceStore";
import { useEnvStore } from "../store/envStore";
import { useUiStore } from "../store/uiStore";
import { useResolvedTheme } from "../shared/theme/useTheme";

export function StatusBar() {
  const path = useWorkspaceStore((s) => s.path);
  const ready = useEnvStore((s) => s.ready);
  const doraVersion = useEnvStore((s) => s.doraVersion);
  const setTheme = useUiStore((s) => s.setTheme);
  const resolved = useResolvedTheme();

  function toggleTheme() {
    setTheme(resolved === "dark" ? "light" : "dark");
  }

  return (
    <header
      data-testid="status-bar"
      style={{
        height: 40,
        background: "var(--color-surface)",
        borderBottom: "1px solid var(--color-border)",
        display: "flex",
        alignItems: "center",
        padding: "0 12px",
        gap: 16,
        fontSize: 13,
      }}
    >
      <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
        {path ?? "未选择工作目录"}
      </span>

      <span data-testid="env-status" style={{ display: "flex", alignItems: "center", gap: 4 }}>
        <span
          style={{
            width: 8,
            height: 8,
            borderRadius: "50%",
            background: ready ? "var(--color-accent)" : "var(--color-error)",
            display: "inline-block",
          }}
        />
        {ready ? "环境就绪" : "未就绪"}
      </span>

      {doraVersion && <span>dora {doraVersion}</span>}

      <button
        onClick={toggleTheme}
        data-testid="theme-toggle"
        title="切换主题"
        style={{
          background: "none",
          border: "1px solid var(--color-border)",
          borderRadius: 4,
          padding: "2px 8px",
          fontSize: 13,
          color: "var(--color-text)",
        }}
      >
        {resolved === "dark" ? "☀️" : "🌙"}
      </button>
    </header>
  );
}
