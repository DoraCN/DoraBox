import type { ErrorPayload } from "../types";

/// 类型守卫：判断任意值是否为合法的后端 ErrorPayload。
export function isErrorPayload(value: unknown): value is ErrorPayload {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return typeof v.code === "string" && typeof v.message === "string";
}

/// 把任意 reject 值归一为结构化 ErrorPayload。
/// 非法形状（网络异常/裸字符串/未知）兜底为 { code: 'UNKNOWN', ... }。
export function normalizeError(err: unknown): ErrorPayload {
  if (isErrorPayload(err)) return err;
  return { code: "UNKNOWN", message: String(err) };
}
