import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { ConfigProvider } from "antd";
import { Shell } from "./Shell";

function renderWithAntd(ui: React.ReactNode) {
  return render(<MemoryRouter initialEntries={["/"]}><ConfigProvider>{ui}</ConfigProvider></MemoryRouter>);
}

describe("Shell", () => {
  it("renders all 4 layout regions", () => {
    renderWithAntd(<Shell />);
    expect(screen.getByTestId("shell")).toBeInTheDocument();
    expect(screen.getByTestId("rail")).toBeInTheDocument();
    expect(screen.getByTestId("status-bar")).toBeInTheDocument();
    expect(screen.getByTestId("main-content")).toBeInTheDocument();
    expect(screen.getByTestId("terminal-dock")).toBeInTheDocument();
  });
});
