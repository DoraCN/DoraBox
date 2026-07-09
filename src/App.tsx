import "./shared/theme/theme.css";
import { useTheme } from "./shared/theme/useTheme";
import { AppRouter } from "./app/router";
import { ConfigProvider, theme } from "antd";
import { useResolvedTheme } from "./shared/theme/useTheme";

const doraTheme = {
  token: {
    colorPrimary: "#00d4aa",
    borderRadius: 6,
  },
};

function App() {
  useTheme();
  const resolved = useResolvedTheme();

  return (
    <ConfigProvider theme={{ ...doraTheme, algorithm: resolved === "dark" ? theme.darkAlgorithm : theme.defaultAlgorithm }}>
      <AppRouter />
    </ConfigProvider>
  );
}

export default App;
