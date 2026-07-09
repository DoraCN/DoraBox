import { createHashRouter, RouterProvider } from "react-router";
import { Shell } from "./Shell";
import { RequireWorkspace, RedirectIfWorkspace } from "./guards";
import { OnboardingPage } from "./views/OnboardingPage";
import { Dashboard } from "./views/Dashboard";
import { TerminalPage } from "./views/TerminalPage";
import { CoursePage } from "./views/CoursePage";
import { RunPage } from "./views/RunPage";
import { DiagnosticsPage } from "./views/DiagnosticsPage";
import { ToolsPage } from "./views/ToolsPage";

const router = createHashRouter([
  {
    element: <RequireWorkspace />,
    children: [
      {
        element: <Shell />,
        children: [
          { index: true, element: <Dashboard /> },
          { path: "terminal", element: <TerminalPage /> },
          { path: "course", element: <CoursePage /> },
          { path: "run", element: <RunPage /> },
          { path: "diagnostics", element: <DiagnosticsPage /> },
          { path: "tools", element: <ToolsPage /> },
        ],
      },
    ],
  },
  {
    path: "/onboarding",
    element: <RedirectIfWorkspace />,
    children: [{ index: true, element: <OnboardingPage /> }],
  },
]);

export function AppRouter() {
  return <RouterProvider router={router} />;
}
