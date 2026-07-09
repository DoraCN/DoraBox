import { useState } from "react";
import { Button, Alert, Typography, Space } from "antd";
import { call } from "../../shared/ipc";
import type { PathValidation } from "../../shared/types";

const { Text, Paragraph } = Typography;

interface Props {
  onConfirm?: (validation: PathValidation) => void;
}

export function WorkspacePicker({ onConfirm }: Props) {
  const [validation, setValidation] = useState<PathValidation | null>(null);
  const [cancelled, setCancelled] = useState(false);
  const [busy, setBusy] = useState(false);

  async function handleSelect() {
    setBusy(true);
    setCancelled(false);
    try {
      const result = await call<PathValidation | null>("select_workspace_dir");
      if (result === null) {
        setCancelled(true);
        setValidation(null);
      } else {
        setValidation(result);
      }
    } finally {
      setBusy(false);
    }
  }

  function handleContinue() {
    if (validation !== null && validation.ok) {
      onConfirm?.(validation);
    }
  }

  const hasError = validation !== null && !validation.ok;
  const canContinue = validation !== null && validation.ok;

  return (
    <div style={{ maxWidth: 640, margin: "0 auto", padding: 40 }}>
      <Typography.Title level={3}>选择工作目录</Typography.Title>
      <Paragraph>
        请选择一个用于存放 DoraBox 隔离环境的空文件夹（建议纯英文、无空格路径）。
      </Paragraph>

      <Space direction="vertical" style={{ width: "100%" }}>
        <Button type="primary" onClick={handleSelect} loading={busy} size="large">
          选择工作目录
        </Button>

        {cancelled && <Alert message="未选择任何目录。" type="info" showIcon />}

        {validation !== null && (
          <>
            <Text code>{validation.path}</Text>

            {validation.issues.length === 0 && (
              <Alert message="路径可用。" type="success" showIcon />
            )}

            {validation.issues.map((issue, i) => (
              <Alert
                key={i}
                message={issue.message}
                type={issue.severity === "error" ? "error" : "warning"}
                showIcon
                role={issue.severity === "error" ? "alert" : "status"}
              />
            ))}

            {hasError && (
              <Alert
                message="该路径存在阻断性问题，请重新选择一个合规目录。"
                type="error"
                showIcon
                data-testid="blocked"
              />
            )}

            <Button
              type="primary"
              disabled={!canContinue}
              data-testid="continue"
              onClick={handleContinue}
            >
              继续
            </Button>
          </>
        )}
      </Space>
    </div>
  );
}
