import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { Rail } from "./Rail";

describe("Rail", () => {
  function renderRail(path: string) {
    return render(
      <MemoryRouter initialEntries={[path]}>
        <Rail />
      </MemoryRouter>,
    );
  }

  it("renders all 6 nav items", () => {
    renderRail("/");
    expect(screen.getByTestId("nav-dashboard")).toBeInTheDocument();
    expect(screen.getByTestId("nav-terminal")).toBeInTheDocument();
    expect(screen.getByTestId("nav-course")).toBeInTheDocument();
    expect(screen.getByTestId("nav-run")).toBeInTheDocument();
    expect(screen.getByTestId("nav-diagnostics")).toBeInTheDocument();
    expect(screen.getByTestId("nav-tools")).toBeInTheDocument();
  });

  it("highlights the active route", () => {
    renderRail("/terminal");
    const terminalLink = screen.getByTestId("nav-terminal");
    expect(terminalLink.getAttribute("style")).toMatch(/var\(--color-accent\)/);
  });
});
