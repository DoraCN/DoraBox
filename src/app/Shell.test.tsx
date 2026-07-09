import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { Shell } from "./Shell";

describe("Shell", () => {
  function renderShell() {
    return render(
      <MemoryRouter initialEntries={["/"]}>
        <Shell />
      </MemoryRouter>,
    );
  }

  it("renders all 4 layout regions", () => {
    renderShell();
    expect(screen.getByTestId("shell")).toBeInTheDocument();
    expect(screen.getByTestId("rail")).toBeInTheDocument();
    expect(screen.getByTestId("status-bar")).toBeInTheDocument();
    expect(screen.getByTestId("main-content")).toBeInTheDocument();
    expect(screen.getByTestId("terminal-dock")).toBeInTheDocument();
  });
});
