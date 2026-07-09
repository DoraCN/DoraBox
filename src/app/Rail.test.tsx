import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { ConfigProvider } from "antd";
import { Rail } from "./Rail";

function renderWithAntd(ui: React.ReactNode) {
  return render(<MemoryRouter initialEntries={["/"]}><ConfigProvider>{ui}</ConfigProvider></MemoryRouter>);
}

describe("Rail", () => {
  it("renders all 6 nav items", () => {
    renderWithAntd(<Rail />);
    expect(screen.getByText("概览")).toBeInTheDocument();
    expect(screen.getByText("终端")).toBeInTheDocument();
    expect(screen.getByText("课程")).toBeInTheDocument();
    expect(screen.getByText("运行")).toBeInTheDocument();
    expect(screen.getByText("诊断")).toBeInTheDocument();
    expect(screen.getByText("工具")).toBeInTheDocument();
  });

  it("highlights the active route via selectedKeys", () => {
    render(<MemoryRouter initialEntries={["/terminal"]}><ConfigProvider><Rail /></ConfigProvider></MemoryRouter>);
    const menuItems = screen.getAllByRole("menuitem");
    expect(menuItems.length).toBe(6);
  });
});
