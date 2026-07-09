import { create } from "zustand";

type ThemeMode = "system" | "light" | "dark";

interface UiState {
  terminalDockOpen: boolean;
  railCollapsed: boolean;
  theme: ThemeMode;
  toggleDock: () => void;
  toggleRail: () => void;
  setTheme: (t: ThemeMode) => void;
}

export const useUiStore = create<UiState>((set) => ({
  terminalDockOpen: false,
  railCollapsed: true,
  theme: (localStorage.getItem("dorabox.theme") as ThemeMode) || "system",
  toggleDock: () => set((s) => ({ terminalDockOpen: !s.terminalDockOpen })),
  toggleRail: () => set((s) => ({ railCollapsed: !s.railCollapsed })),
  setTheme: (theme) => {
    localStorage.setItem("dorabox.theme", theme);
    set({ theme });
  },
}));
