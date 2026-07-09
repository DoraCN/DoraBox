import { useEffect, useState } from "react";
import { call, onEvent } from "../../shared/ipc";
import type { ErrorPayload, ProgressEvent } from "../../shared/types";

export function SkeletonPanel() {
  const [input, setInput] = useState("");
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<ErrorPayload | null>(null);
  const [progress, setProgress] = useState<ProgressEvent | null>(null);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    onEvent<ProgressEvent>("skeleton://progress", (ev) => setProgress(ev)).then(
      (fn) => {
        unlisten = fn;
      },
    );
    return () => {
      unlisten?.();
    };
  }, []);

  async function handleNormalize() {
    setResult(null);
    setError(null);
    try {
      const out = await call<string>("normalize_path_cmd", { input });
      setResult(out);
    } catch (e) {
      setError(e as ErrorPayload);
    }
  }

  async function handleRunTask() {
    setProgress(null);
    await call("start_sample_task");
  }

  return (
    <main>
      <h1>DoraBox — 骨架自检</h1>

      <section>
        <input
          value={input}
          onChange={(e) => setInput(e.currentTarget.value)}
          placeholder="输入一个路径..."
        />
        <button onClick={handleNormalize}>规范化</button>
        {result !== null && <p>结果：{result}</p>}
        {error !== null && (
          <p role="alert">
            错误：{error.message}
            {error.hint ? `（${error.hint}）` : ""}
          </p>
        )}
      </section>

      <section>
        <button onClick={handleRunTask}>运行样例任务</button>
        {progress !== null && (
          <p>
            进度 [{progress.step}] {progress.percent}% — {progress.status}
          </p>
        )}
      </section>
    </main>
  );
}
