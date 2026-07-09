import { describe, it, expect, vi } from "vitest";

const invokeMock = vi.fn();
vi.mock("@tauri-apps/api/core", () => ({
  invoke: (cmd: string, args?: Record<string, unknown>) =>
    invokeMock(cmd, args),
}));
vi.mock("@tauri-apps/api/event", () => ({
  listen: vi.fn(),
}));

import { call } from "./index";
import { isErrorPayload, normalizeError } from "./errors";

describe("call", () => {
  it("returns the resolved value on success", async () => {
    invokeMock.mockImplementationOnce(() => Promise.resolve("normalized/path"));
    await expect(
      call<string>("normalize_path_cmd", { input: "x" }),
    ).resolves.toBe("normalized/path");
    expect(invokeMock).toHaveBeenCalledWith("normalize_path_cmd", { input: "x" });
  });

  it("rejects with a structured ErrorPayload when backend rejects a valid payload", async () => {
    invokeMock.mockImplementationOnce(() =>
      Promise.reject({
        code: "INVALID_INPUT",
        message: "路径不能为空",
        hint: "请检查输入",
      }),
    );
    let caught: unknown;
    try {
      await call("normalize_path_cmd", { input: "" });
    } catch (e) {
      caught = e;
    }
    expect(caught).toEqual({
      code: "INVALID_INPUT",
      message: "路径不能为空",
      hint: "请检查输入",
    });
  });

  it("normalizes a non-payload rejection (bare string) to UNKNOWN", async () => {
    invokeMock.mockImplementationOnce(() => Promise.reject("boom"));
    let caught: unknown;
    try {
      await call("whatever");
    } catch (e) {
      caught = e;
    }
    expect(caught).toEqual({
      code: "UNKNOWN",
      message: "boom",
    });
  });
});

describe("error helpers", () => {
  it("isErrorPayload accepts valid shape and rejects invalid", () => {
    expect(isErrorPayload({ code: "X", message: "m" })).toBe(true);
    expect(isErrorPayload({ code: "X" })).toBe(false);
    expect(isErrorPayload("nope")).toBe(false);
    expect(isErrorPayload(null)).toBe(false);
  });

  it("normalizeError passes through valid payload and wraps invalid", () => {
    const valid = { code: "E", message: "m" };
    expect(normalizeError(valid)).toBe(valid);
    expect(normalizeError(123)).toEqual({ code: "UNKNOWN", message: "123" });
  });
});
