import { create } from "zustand";

const STORAGE_KEY = "dorabox.workspace";

function loadPath(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

interface WorkspaceState {
  path: string | null;
  hasWorkspace: boolean;
  setWorkspace: (path: string) => void;
  clearWorkspace: () => void;
}

export const useWorkspaceStore = create<WorkspaceState>((set) => ({
  path: loadPath(),
  hasWorkspace: loadPath() !== null,
  setWorkspace: (path: string) => {
    try {
      localStorage.setItem(STORAGE_KEY, path);
    } catch { /* ignore quota errors */ }
    set({ path, hasWorkspace: true });
  },
  clearWorkspace: () => {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch { /* ignore */ }
    set({ path: null, hasWorkspace: false });
  },
}));
