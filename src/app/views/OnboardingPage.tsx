import { useState } from "react";
import { Typography, Spin } from "antd";
import { useWorkspaceStore } from "../../store/workspaceStore";
import { call } from "../../shared/ipc";
import { WorkspacePicker } from "../../features/workspace/WorkspacePicker";

export function OnboardingPage() {
  const setWorkspace = useWorkspaceStore((s) => s.setWorkspace);
  const [initializing, setInitializing] = useState(false);

  async function handleConfirm(path: string) {
    setInitializing(true);
    try {
      await call("init_workspace_path", { path });
      setWorkspace(path);
    } finally {
      setInitializing(false);
    }
  }

  if (initializing) {
    return (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          height: "100vh",
          gap: 16,
        }}
      >
        <Spin size="large" />
        <Typography.Text type="secondary">正在初始化工作目录...</Typography.Text>
      </div>
    );
  }

  return (
    <WorkspacePicker
      onConfirm={(v) => handleConfirm(v.path)}
    />
  );
}
