import { NavLink, useLocation } from "react-router";

interface NavItem {
  icon: string;
  label: string;
  route: string;
}

const items: NavItem[] = [
  { icon: "🏠", label: "概览", route: "/" },
  { icon: "💻", label: "终端", route: "/terminal" },
  { icon: "📚", label: "课程", route: "/course" },
  { icon: "▶️", label: "运行", route: "/run" },
  { icon: "🩺", label: "诊断", route: "/diagnostics" },
  { icon: "🧹", label: "工具", route: "/tools" },
];

export function Rail() {
  const location = useLocation();

  return (
    <nav
      data-testid="rail"
      style={{
        width: 56,
        background: "var(--color-surface)",
        borderRight: "1px solid var(--color-border)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        paddingTop: 8,
        gap: 4,
      }}
    >
      {items.map((item) => {
        const isActive = location.pathname === item.route;
        return (
          <NavLink
            key={item.route}
            to={item.route}
            data-testid={`nav-${item.route === "/" ? "dashboard" : item.route.slice(1)}`}
            title={item.label}
            style={{
              width: 44,
              height: 44,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 8,
              textDecoration: "none",
              fontSize: 20,
              background: isActive ? "var(--color-accent)" : "transparent",
              color: isActive
                ? "#ffffff"
                : "var(--color-text-secondary)",
              transition: "background 0.15s",
            }}
          >
            {item.icon}
          </NavLink>
        );
      })}
    </nav>
  );
}
