import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { ConfigProvider } from "antd";
import type { PathValidation } from "../../shared/types";

const callMock = vi.fn();
vi.mock("../../shared/ipc", () => ({
  call: (cmd: string, args?: Record<string, unknown>) => callMock(cmd, args),
}));

import { WorkspacePicker } from "./WorkspacePicker";

function renderWithAntd(ui: React.ReactNode) {
  return render(<ConfigProvider>{ui}</ConfigProvider>);
}

const validResult: PathValidation = {
  path: "/Users/dev/my-project",
  ok: true,
  issues: [],
};

const errorResult: PathValidation = {
  path: "/Users/张三/my dorabox",
  ok: false,
  issues: [
    {
      kind: "nonAscii",
      severity: "error",
      message: "路径片段 “张三” 含有非英文字符",
      segment: "张三",
    },
  ],
};

const warningResult: PathValidation = {
  path: "/Users/Dev/dorabox",
  ok: true,
  issues: [
    {
      kind: "uppercase",
      severity: "warning",
      message: "含有大写字母",
      segment: "Users",
    },
  ],
};

describe("WorkspacePicker", () => {
  beforeEach(() => callMock.mockReset());

  it("shows browse button when no selection", () => {
    renderWithAntd(<WorkspacePicker />);
    expect(screen.getByText("选择工作目录")).toBeInTheDocument();
    expect(screen.getByText("浏览文件夹")).toBeInTheDocument();
  });

  it("shows folder name not full path after selection", async () => {
    callMock.mockImplementationOnce(() => Promise.resolve(validResult));
    renderWithAntd(<WorkspacePicker />);
    fireEvent.click(screen.getByText("浏览文件夹"));

    await waitFor(() => {
      expect(screen.getByText("my-project")).toBeInTheDocument();
    });
    expect(screen.getByText("路径可用")).toBeInTheDocument();
    expect(screen.queryByText("浏览文件夹")).not.toBeInTheDocument();
    expect(screen.getByText("重新选择")).toBeInTheDocument();
    expect(screen.getByTestId("continue")).toBeInTheDocument();
  });

  it("shows error status and disables continue when path has error", async () => {
    callMock.mockImplementationOnce(() => Promise.resolve(errorResult));
    renderWithAntd(<WorkspacePicker />);
    fireEvent.click(screen.getByText("浏览文件夹"));

    await waitFor(() => {
      expect(screen.getByText("不可用")).toBeInTheDocument();
    });
    expect(screen.getByTestId("continue")).toBeDisabled();
  });

  it("shows warning but allows continue when only warnings", async () => {
    callMock.mockImplementationOnce(() => Promise.resolve(warningResult));
    renderWithAntd(<WorkspacePicker />);
    fireEvent.click(screen.getByText("浏览文件夹"));

    await waitFor(() => {
      expect(screen.getByText("需注意")).toBeInTheDocument();
    });
    expect(screen.getByTestId("continue")).toBeEnabled();
  });

  it("restores previous selection when cancel during re-select", async () => {
    callMock.mockImplementationOnce(() => Promise.resolve(validResult));
    renderWithAntd(<WorkspacePicker />);
    fireEvent.click(screen.getByText("浏览文件夹"));
    await waitFor(() => expect(screen.getByText("my-project")).toBeInTheDocument());

    callMock.mockImplementationOnce(() => Promise.resolve(null));
    fireEvent.click(screen.getByText("重新选择"));
    await waitFor(() => {
      expect(screen.getByText("my-project")).toBeInTheDocument();
    });
  });

  it("calls onConfirm when ok path continues", async () => {
    const onConfirm = vi.fn();
    callMock.mockImplementationOnce(() => Promise.resolve(validResult));
    renderWithAntd(<WorkspacePicker onConfirm={onConfirm} />);
    fireEvent.click(screen.getByText("浏览文件夹"));
    await waitFor(() => expect(screen.getByTestId("continue")).toBeEnabled());
    fireEvent.click(screen.getByTestId("continue"));
    expect(onConfirm).toHaveBeenCalledWith(validResult);
  });

  it("does not call onConfirm when path has errors", async () => {
    const onConfirm = vi.fn();
    callMock.mockImplementationOnce(() => Promise.resolve(errorResult));
    renderWithAntd(<WorkspacePicker onConfirm={onConfirm} />);
    fireEvent.click(screen.getByText("浏览文件夹"));
    await waitFor(() => expect(screen.getByText("不可用")).toBeInTheDocument());
    fireEvent.click(screen.getByTestId("continue"));
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
