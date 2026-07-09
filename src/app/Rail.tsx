import { useLocation, useNavigate } from "react-router";
import { Menu, Button } from "antd";
import { useUiStore } from "../store/uiStore";
import type { MenuProps } from "antd";

const items: MenuProps["items"] = [
  { key: "/", icon: <span>🏠</span>, label: "概览" },
  { key: "/terminal", icon: <span>💻</span>, label: "终端" },
  { key: "/course", icon: <span>📚</span>, label: "课程" },
  { key: "/run", icon: <span>▶️</span>, label: "运行" },
  { key: "/diagnostics", icon: <span>🩺</span>, label: "诊断" },
  { key: "/tools", icon: <span>🧹</span>, label: "工具" },
];

export function Rail() {
  const location = useLocation();
  const navigate = useNavigate();
  const collapsed = useUiStore((s) => s.railCollapsed);
  const toggleRail = useUiStore((s) => s.toggleRail);

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", userSelect: "none" }}>
      <Menu
        data-testid="rail"
        mode="inline"
        inlineCollapsed={collapsed}
        selectedKeys={[location.pathname]}
        onClick={({ key }) => navigate(key)}
        items={items}
        style={{
          background: "transparent",
          borderInlineEnd: "none",
          marginTop: 4,
          flex: 1,
        }}
      />
      <div style={{ padding: "4px", borderTop: "1px solid var(--color-border)" }}>
        <Button
          type="text"
          data-testid="rail-toggle"
          onClick={toggleRail}
          style={{ width: "100%", fontSize: 16, color: "var(--color-text-secondary)" }}
        >
          {collapsed ? "▶" : "◀"}
        </Button>
      </div>
    </div>
  );
}
