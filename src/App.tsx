import "./shared/theme/theme.css";
import { useTheme } from "./shared/theme/useTheme";
import { AppRouter } from "./app/router";
import { ConfigProvider, theme } from "antd";
import { useResolvedTheme } from "./shared/theme/useTheme";

const themeConfig = {
  token: {
    colorPrimary: "#1677ff",
    borderRadius: 6,
  },
};

function App() {
  useTheme();
  const resolved = useResolvedTheme();

  return (
    <ConfigProvider theme={{ ...themeConfig, algorithm: resolved === "dark" ? theme.darkAlgorithm : theme.defaultAlgorithm }}>
      <AppRouter />
    </ConfigProvider>
  );
}

export default App;
