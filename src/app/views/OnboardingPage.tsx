import { useWorkspaceStore } from "../../store/workspaceStore";
import { WorkspacePicker } from "../../features/workspace/WorkspacePicker";
import type { PathValidation } from "../../shared/types";

export function OnboardingPage() {
  const setWorkspace = useWorkspaceStore((s) => s.setWorkspace);

  function handleConfirm(validation: PathValidation) {
    if (validation.ok) {
      setWorkspace(validation.path);
    }
  }

  return <WorkspacePicker onConfirm={handleConfirm} />;
}
