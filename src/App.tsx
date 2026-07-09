import { useEffect, useState } from "react";
import { Spin } from "antd";
import "./shared/theme/theme.css";
import { useTheme } from "./shared/theme/useTheme";
import { AppRouter } from "./app/router";
import { ConfigProvider, theme } from "antd";
import { useResolvedTheme } from "./shared/theme/useTheme";
import { useWorkspaceStore } from "./store/workspaceStore";
import { call } from "./shared/ipc";

const themeConfig = {
  token: {
    colorPrimary: "#1677ff",
    borderRadius: 6,
  },
};

function App() {
  useTheme();
  const resolved = useResolvedTheme();
  const [ready, setReady] = useState(false);
  const setWorkspace = useWorkspaceStore((s) => s.setWorkspace);

  useEffect(() => {
    call<string | null>("get_last_workspace").then((lastPath) => {
      if (lastPath) {
        setWorkspace(lastPath);
      }
      setReady(true);
    });
  }, []);

  if (!ready) {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100vh" }}>
        <Spin size="large" />
      </div>
    );
  }

  return (
    <ConfigProvider theme={{ ...themeConfig, algorithm: resolved === "dark" ? theme.darkAlgorithm : theme.defaultAlgorithm }}>
      <AppRouter />
    </ConfigProvider>
  );
}

export default App;
