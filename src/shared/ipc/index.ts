import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { normalizeError } from "./errors";
import type { ErrorPayload } from "../types";

/// 唯一的 IPC 调用入口：包装 invoke，reject 归一为结构化 ErrorPayload。
/// 组件永远拿到 { code, message, hint } 而非裸异常。
export async function call<T>(
  command: string,
  args?: Record<string, unknown>,
): Promise<T> {
  try {
    return await invoke<T>(command, args);
  } catch (err) {
    const payload: ErrorPayload = normalizeError(err);
    throw payload;
  }
}

/// 唯一的事件订阅入口：包装 listen，返回取消订阅函数（Promise）。
export function onEvent<T>(
  name: string,
  cb: (payload: T) => void,
): Promise<UnlistenFn> {
  return listen<T>(name, (event) => cb(event.payload));
}
