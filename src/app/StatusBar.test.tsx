import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ConfigProvider } from "antd";
import { useWorkspaceStore } from "../store/workspaceStore";
import { useEnvStore } from "../store/envStore";
import { useUiStore } from "../store/uiStore";
import { StatusBar } from "./StatusBar";

const openMock = vi.fn();
vi.mock("@tauri-apps/plugin-opener", () => ({
  revealItemInDir: (...args: unknown[]) => openMock(...args),
}));

function renderWithAntd(ui: React.ReactNode) {
  return render(<ConfigProvider>{ui}</ConfigProvider>);
}

describe("StatusBar", () => {
  beforeEach(() => {
    useWorkspaceStore.setState({ path: null, hasWorkspace: false });
    useEnvStore.setState({ ready: false, pythonVersion: null, doraVersion: null });
    useUiStore.setState({ theme: "light", terminalDockOpen: false });
  });

  it("shows no directory by default", () => {
    renderWithAntd(<StatusBar />);
    expect(screen.getByText("未选择工作目录")).toBeInTheDocument();
    expect(screen.getByText("未就绪")).toBeInTheDocument();
  });

  it("shows folder name not full path", () => {
    useWorkspaceStore.setState({ path: "/Users/developer/my-project", hasWorkspace: true });
    renderWithAntd(<StatusBar />);
    expect(screen.getByText("my-project")).toBeInTheDocument();
    expect(screen.queryByText("/Users/developer/my-project")).not.toBeInTheDocument();
  });

  it("opens folder on click", () => {
    useWorkspaceStore.setState({ path: "/Users/dev/dorabox", hasWorkspace: true });
    renderWithAntd(<StatusBar />);
    fireEvent.click(screen.getByText("dorabox"));
    expect(openMock).toHaveBeenCalledWith("/Users/dev/dorabox");
  });

  it("shows ready and dora version when env is ready", () => {
    useEnvStore.setState({ ready: true, doraVersion: "0.5.0" });
    renderWithAntd(<StatusBar />);
    expect(screen.getByText("环境就绪")).toBeInTheDocument();
    expect(screen.getByText("dora 0.5.0")).toBeInTheDocument();
  });

  it("has a theme toggle button", () => {
    renderWithAntd(<StatusBar />);
    expect(screen.getByTestId("theme-toggle")).toBeInTheDocument();
  });
});
