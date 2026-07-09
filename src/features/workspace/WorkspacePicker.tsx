import { useState } from "react";
import { call } from "../../shared/ipc";
import type { PathValidation } from "../../shared/types";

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
    <main>
      <h1>选择工作目录</h1>
      <p>请选择一个用于存放 DoraBox 隔离环境的空文件夹（建议纯英文、无空格路径）。</p>

      <button onClick={handleSelect} disabled={busy}>
        {busy ? "选择中..." : "选择工作目录"}
      </button>

      {cancelled && <p role="status">未选择任何目录。</p>}

      {validation !== null && (
        <section>
          <p>
            已选择：<code>{validation.path}</code>
          </p>

          {validation.issues.length === 0 && (
            <p role="status" data-severity="ok">
              路径可用。
            </p>
          )}

          <ul>
            {validation.issues.map((issue, i) => (
              <li
                key={i}
                role={issue.severity === "error" ? "alert" : "status"}
                data-severity={issue.severity}
              >
                [{issue.severity === "error" ? "错误" : "警告"}] {issue.message}
              </li>
            ))}
          </ul>

          {hasError && (
            <p data-testid="blocked">
              该路径存在阻断性问题，请重新选择一个合规目录。
            </p>
          )}

          <button disabled={!canContinue} data-testid="continue" onClick={handleContinue}>
            继续
          </button>
        </section>
      )}
    </main>
  );
}
