import { useState, useRef } from "react";
import { Button, Typography, Tag, Card, Flex, Tooltip } from "antd";
import {
  FolderOpenOutlined,
  FolderOutlined,
  CheckCircleFilled,
  WarningFilled,
  CloseCircleFilled,
} from "@ant-design/icons";
import { call } from "../../shared/ipc";
import type { PathValidation } from "../../shared/types";
import { folderName } from "../../shared/utils/path";

interface Props {
  onConfirm?: (validation: PathValidation) => void;
}

export function WorkspacePicker({ onConfirm }: Props) {
  const [validation, setValidation] = useState<PathValidation | null>(null);
  const [busy, setBusy] = useState(false);
  const prevRef = useRef<PathValidation | null>(null);

  async function handleSelect() {
    setBusy(true);
    prevRef.current = validation;
    try {
      const result = await call<PathValidation | null>("select_workspace_dir");
      if (result === null) {
        setValidation(prevRef.current);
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

  const hasSelection = validation !== null;
  const hasError = hasSelection && !validation.ok;
  const canContinue = hasSelection && validation.ok;

  return (
    <Flex
      align="center"
      justify="center"
      style={{
        minHeight: "calc(100vh - 48px)",
        background: "var(--color-bg)",
        padding: 24,
      }}
    >
      <Card
        style={{
          width: 580,
          borderRadius: 12,
          boxShadow: "0 2px 12px rgba(0,0,0,0.08)",
        }}
        styles={{ body: { padding: 40 } }}
      >
        <Flex vertical gap="large" align="center">
          <FolderOpenOutlined style={{ fontSize: 48, color: "#1677ff" }} />

          <div style={{ textAlign: "center" }}>
            <Typography.Title level={3} style={{ margin: 0 }}>
              选择工作目录
            </Typography.Title>
            <Typography.Text type="secondary">
              请选择一个文件夹用于存放 DoraBox 隔离环境和课程文件
            </Typography.Text>
          </div>

          {!hasSelection && (
            <Button
              type="primary"
              icon={<FolderOutlined />}
              onClick={handleSelect}
              loading={busy}
              size="large"
              block
              style={{ height: 48, fontSize: 15, borderRadius: 8 }}
            >
              {busy ? "选择中..." : "浏览文件夹"}
            </Button>
          )}

          {hasSelection && (
            <Card
              size="small"
              style={{
                width: "100%",
                borderRadius: 8,
                background: "var(--color-surface)",
              }}
              styles={{ body: { padding: 16 } }}
            >
              <Flex vertical gap={12}>
                <Flex align="center" gap={8}>
                  <FolderOutlined style={{ color: "#1677ff" }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <Typography.Text strong style={{ fontSize: 15, display: "block" }}>
                      {folderName(validation.path)}
                    </Typography.Text>
                    <Tooltip title={validation.path}>
                      <Typography.Text
                        type="secondary"
                        ellipsis
                        style={{ fontSize: 12, display: "block" }}
                      >
                        {validation.path}
                      </Typography.Text>
                    </Tooltip>
                  </div>
                  {validation.issues.length === 0 && (
                    <Tag color="success" icon={<CheckCircleFilled />} style={{ margin: 0 }}>
                      路径可用
                    </Tag>
                  )}
                  {validation.issues.length > 0 && !hasError && (
                    <Tag color="warning" icon={<WarningFilled />} style={{ margin: 0 }}>
                      需注意
                    </Tag>
                  )}
                  {hasError && (
                    <Tag color="error" icon={<CloseCircleFilled />} style={{ margin: 0 }}>
                      不可用
                    </Tag>
                  )}
                </Flex>

                {validation.issues.map((issue, i) => (
                  <Flex key={i} align="flex-start" gap={6}>
                    {issue.severity === "error" ? (
                      <CloseCircleFilled style={{ color: "#ff4d4f", marginTop: 3 }} />
                    ) : (
                      <WarningFilled style={{ color: "#faad14", marginTop: 3 }} />
                    )}
                    <Typography.Text
                      type={issue.severity === "error" ? "danger" : "warning"}
                      style={{ fontSize: 13 }}
                    >
                      {issue.message}
                    </Typography.Text>
                  </Flex>
                ))}

                {hasError && (
                  <Typography.Text type="danger" style={{ fontSize: 12 }}>
                    请选择一个纯英文、无空格的合规目录。
                  </Typography.Text>
                )}
              </Flex>
            </Card>
          )}

          {hasSelection && (
            <Flex gap={12} style={{ width: "100%" }}>
              <Button
                type="primary"
                size="large"
                disabled={!canContinue}
                data-testid="continue"
                onClick={handleContinue}
                block
                style={{ borderRadius: 8 }}
              >
                确认并继续
              </Button>
              <Button
                size="large"
                onClick={handleSelect}
                loading={busy}
                style={{ borderRadius: 8 }}
              >
                重新选择
              </Button>
            </Flex>
          )}
        </Flex>
      </Card>
    </Flex>
  );
}
