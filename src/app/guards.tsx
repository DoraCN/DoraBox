import { Navigate, Outlet } from "react-router";
import { useWorkspaceStore } from "../store/workspaceStore";

export function RequireWorkspace() {
  const hasWorkspace = useWorkspaceStore((s) => s.hasWorkspace);
  if (!hasWorkspace) {
    return <Navigate to="/onboarding" replace />;
  }
  return <Outlet />;
}

export function RedirectIfWorkspace() {
  const hasWorkspace = useWorkspaceStore((s) => s.hasWorkspace);
  if (hasWorkspace) {
    return <Navigate to="/" replace />;
  }
  return <Outlet />;
}
