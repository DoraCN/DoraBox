import { Layout, Typography, Tag, Button, Tooltip } from "antd";
import { FolderOpenOutlined } from "@ant-design/icons";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import { useWorkspaceStore } from "../store/workspaceStore";
import { useEnvStore } from "../store/envStore";
import { useUiStore } from "../store/uiStore";
import { useResolvedTheme } from "../shared/theme/useTheme";
import { folderName } from "../shared/utils/path";

const { Header } = Layout;
const { Text } = Typography;

export function StatusBar() {
  const path = useWorkspaceStore((s) => s.path);
  const ready = useEnvStore((s) => s.ready);
  const doraVersion = useEnvStore((s) => s.doraVersion);
  const setTheme = useUiStore((s) => s.setTheme);
  const resolved = useResolvedTheme();

  function handleOpenFolder() {
    if (path) {
      revealItemInDir(path);
    }
  }

  return (
    <Header
      data-testid="status-bar"
      style={{
        height: 40,
        lineHeight: "40px",
        background: "var(--color-surface)",
        borderBottom: "1px solid var(--color-border)",
        display: "flex",
        alignItems: "center",
        padding: "0 12px",
        gap: 16,
      }}
    >
      {path ? (
        <Tooltip title={path}>
          <Button
            type="text"
            icon={<FolderOpenOutlined />}
            onClick={handleOpenFolder}
            size="small"
            style={{ fontSize: 13, color: "var(--color-link)" }}
          >
            {folderName(path)}
          </Button>
        </Tooltip>
      ) : (
        <Text style={{ fontSize: 13, color: "var(--color-text-secondary)" }}>
          未选择工作目录
        </Text>
      )}

      <div style={{ flex: 1 }} />

      <Tag
        color={ready ? "success" : "error"}
        style={{ margin: 0, fontSize: 12 }}
      >
        {ready ? "环境就绪" : "未就绪"}
      </Tag>

      {doraVersion && (
        <Text style={{ fontSize: 13, color: "var(--color-text-secondary)" }}>
          dora {doraVersion}
        </Text>
      )}

      <Button
        size="small"
        onClick={() => setTheme(resolved === "dark" ? "light" : "dark")}
        data-testid="theme-toggle"
      >
        {resolved === "dark" ? "☀️" : "🌙"}
      </Button>
    </Header>
  );
}
