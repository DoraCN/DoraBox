import { create } from "zustand";

interface WorkspaceState {
  path: string | null;
  hasWorkspace: boolean;
  setWorkspace: (path: string) => void;
  clearWorkspace: () => void;
}

export const useWorkspaceStore = create<WorkspaceState>((set) => ({
  path: null,
  hasWorkspace: false,
  setWorkspace: (path: string) => set({ path, hasWorkspace: true }),
  clearWorkspace: () => set({ path: null, hasWorkspace: false }),
}));
