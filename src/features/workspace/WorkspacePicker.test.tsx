import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import type { PathValidation } from "../../shared/types";

const callMock = vi.fn();
vi.mock("../../shared/ipc", () => ({
  call: (cmd: string, args?: Record<string, unknown>) => callMock(cmd, args),
}));

import { WorkspacePicker } from "./WorkspacePicker";

describe("WorkspacePicker", () => {
  beforeEach(() => callMock.mockReset());

  it("shows error and disables continue when path has error", async () => {
    const result: PathValidation = {
      path: "/Users/张三/my dorabox",
      ok: false,
      issues: [
        {
          kind: "nonAscii",
          severity: "error",
          message: "路径片段 “张三” 含有非英文字符（如中文）",
          segment: "张三",
        },
      ],
    };
    callMock.mockImplementationOnce(() => Promise.resolve(result));

    render(<WorkspacePicker />);
    fireEvent.click(screen.getByRole("button", { name: "选择工作目录" }));

    await waitFor(() => {
      expect(screen.getAllByRole("alert").length).toBeGreaterThan(0);
    });
    expect(screen.getByTestId("continue")).toBeDisabled();
    expect(screen.getByTestId("blocked")).toBeInTheDocument();
  });

  it("shows warning but allows continue when only warnings", async () => {
    const result: PathValidation = {
      path: "/Users/Dev/dorabox",
      ok: true,
      issues: [
        {
          kind: "uppercase",
          severity: "warning",
          message: "含有大写字母，建议使用全小写",
          segment: "Users",
        },
      ],
    };
    callMock.mockImplementationOnce(() => Promise.resolve(result));

    render(<WorkspacePicker />);
    fireEvent.click(screen.getByRole("button", { name: "选择工作目录" }));

    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("大写字母"),
    );
    expect(screen.getByTestId("continue")).toBeEnabled();
    expect(screen.queryByTestId("blocked")).not.toBeInTheDocument();
  });

  it("shows usable when no issues", async () => {
    const result: PathValidation = {
      path: "/users/dev/dorabox",
      ok: true,
      issues: [],
    };
    callMock.mockImplementationOnce(() => Promise.resolve(result));

    render(<WorkspacePicker />);
    fireEvent.click(screen.getByRole("button", { name: "选择工作目录" }));

    await waitFor(() =>
      expect(screen.getByText("路径可用。")).toBeInTheDocument(),
    );
    expect(screen.getByTestId("continue")).toBeEnabled();
  });

  it("shows not-selected message when user cancels", async () => {
    callMock.mockImplementationOnce(() => Promise.resolve(null));

    render(<WorkspacePicker />);
    fireEvent.click(screen.getByRole("button", { name: "选择工作目录" }));

    await waitFor(() =>
      expect(screen.getByText("未选择任何目录。")).toBeInTheDocument(),
    );
  });

  it("calls onConfirm when ok path continues", async () => {
    const onConfirm = vi.fn();
    const result: PathValidation = {
      path: "/users/dev/dorabox",
      ok: true,
      issues: [],
    };
    callMock.mockImplementationOnce(() => Promise.resolve(result));

    render(<WorkspacePicker onConfirm={onConfirm} />);
    fireEvent.click(screen.getByRole("button", { name: "选择工作目录" }));
    await waitFor(() => expect(screen.getByTestId("continue")).toBeEnabled());
    fireEvent.click(screen.getByTestId("continue"));
    expect(onConfirm).toHaveBeenCalledWith(result);
  });

  it("does not call onConfirm when path has errors", async () => {
    const onConfirm = vi.fn();
    const result: PathValidation = {
      path: "/users/my dorabox",
      ok: false,
      issues: [{ kind: "whitespace", severity: "error", message: "含有空格", segment: "my dorabox" }],
    };
    callMock.mockImplementationOnce(() => Promise.resolve(result));

    render(<WorkspacePicker onConfirm={onConfirm} />);
    fireEvent.click(screen.getByRole("button", { name: "选择工作目录" }));
    await waitFor(() => expect(screen.getByTestId("continue")).toBeDisabled());
    fireEvent.click(screen.getByTestId("continue"));
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
