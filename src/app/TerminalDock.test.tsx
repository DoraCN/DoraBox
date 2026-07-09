import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { useUiStore } from "../store/uiStore";
import { TerminalDock } from "./TerminalDock";

vi.mock("../features/terminal/TerminalView", () => ({
  TerminalView: () => <div data-testid="mock-terminal">mock terminal</div>,
}));

describe("TerminalDock", () => {
  beforeEach(() => {
    useUiStore.setState({ terminalDockOpen: false, theme: "light" });
  });

  it("renders collapsed by default", () => {
    render(<TerminalDock />);
    expect(screen.getByText("▲ 终端")).toBeInTheDocument();
    expect(screen.queryByTestId("mock-terminal")).not.toBeInTheDocument();
  });

  it("expands on toggle and shows terminal", async () => {
    render(<TerminalDock />);
    fireEvent.click(screen.getByTestId("dock-toggle"));
    expect(await screen.findByText("▼ 终端")).toBeInTheDocument();
    expect(await screen.findByTestId("mock-terminal")).toBeInTheDocument();
  });

  it("collapses on second toggle", async () => {
    render(<TerminalDock />);
    fireEvent.click(screen.getByTestId("dock-toggle"));
    expect(await screen.findByText("▼ 终端")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("dock-toggle"));
    expect(await screen.findByText("▲ 终端")).toBeInTheDocument();
    expect(screen.queryByTestId("mock-terminal")).not.toBeInTheDocument();
  });
});
