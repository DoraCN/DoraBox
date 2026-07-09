import { Outlet } from "react-router";
import { Layout } from "antd";
import { Rail } from "./Rail";
import { StatusBar } from "./StatusBar";
import { TerminalDock } from "./TerminalDock";
import { useUiStore } from "../store/uiStore";

const { Sider, Content } = Layout;

export function Shell() {
  const collapsed = useUiStore((s) => s.railCollapsed);

  return (
    <Layout data-testid="shell" style={{ height: "100vh", background: "var(--color-bg)" }}>
      <StatusBar />
      <Layout>
        <Sider
          width={collapsed ? 56 : 160}
          collapsedWidth={56}
          trigger={null}
          collapsible
          collapsed={collapsed}
          style={{ background: "var(--color-surface)", borderRight: "1px solid var(--color-border)" }}
        >
          <Rail />
        </Sider>
        <Content
          data-testid="main-content"
          style={{
            padding: 24,
            overflow: "auto",
            background: "var(--color-bg)",
          }}
        >
          <Outlet />
        </Content>
      </Layout>
      <TerminalDock />
    </Layout>
  );
}

