import { useLocation } from "react-router";
import { Menu } from "antd";
import { useNavigate } from "react-router";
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

  return (
    <Menu
      data-testid="rail"
      mode="inline"
      inlineCollapsed
      selectedKeys={[location.pathname]}
      onClick={({ key }) => navigate(key)}
      items={items}
      style={{
        background: "transparent",
        borderInlineEnd: "none",
        marginTop: 4,
      }}
    />
  );
}
