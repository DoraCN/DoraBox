import { describe, it, expect, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router";
import { useWorkspaceStore } from "../store/workspaceStore";
import { RequireWorkspace, RedirectIfWorkspace } from "./guards";

describe("RequireWorkspace", () => {
  beforeEach(() => {
    useWorkspaceStore.setState({ path: null, hasWorkspace: false });
  });

  it("renders children when workspace is set", () => {
    useWorkspaceStore.setState({ path: "/x", hasWorkspace: true });
    render(
      <MemoryRouter initialEntries={["/test"]}>
        <Routes>
          <Route element={<RequireWorkspace />}>
            <Route path="/test" element={<p data-testid="child">ok</p>} />
          </Route>
          <Route path="/onboarding" element={<p data-testid="onboarding">onboarding</p>} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByTestId("child")).toHaveTextContent("ok");
    expect(screen.queryByTestId("onboarding")).not.toBeInTheDocument();
  });

  it("redirects to /onboarding when no workspace", () => {
    render(
      <MemoryRouter initialEntries={["/test"]}>
        <Routes>
          <Route element={<RequireWorkspace />}>
            <Route path="/test" element={<p>child</p>} />
          </Route>
          <Route path="/onboarding" element={<p data-testid="onboarding">onboarding</p>} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByTestId("onboarding")).toHaveTextContent("onboarding");
  });
});

describe("RedirectIfWorkspace", () => {
  beforeEach(() => {
    useWorkspaceStore.setState({ path: null, hasWorkspace: false });
  });

  it("renders children when no workspace", () => {
    render(
      <MemoryRouter initialEntries={["/onboarding"]}>
        <Routes>
          <Route element={<RedirectIfWorkspace />}>
            <Route path="/onboarding" element={<p data-testid="onboard-child">register</p>} />
          </Route>
          <Route path="/" element={<p data-testid="main">main</p>} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByTestId("onboard-child")).toHaveTextContent("register");
  });

  it("redirects to / when workspace is set", () => {
    useWorkspaceStore.setState({ path: "/x", hasWorkspace: true });
    render(
      <MemoryRouter initialEntries={["/onboarding"]}>
        <Routes>
          <Route element={<RedirectIfWorkspace />}>
            <Route path="/onboarding" element={<p>register</p>} />
          </Route>
          <Route path="/" element={<p data-testid="main">main</p>} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByTestId("main")).toHaveTextContent("main");
  });
});
