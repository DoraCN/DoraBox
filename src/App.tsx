import "./shared/theme/theme.css";
import { useTheme } from "./shared/theme/useTheme";
import { AppRouter } from "./app/router";

function App() {
  useTheme();
  return <AppRouter />;
}

export default App;
