import { create } from "zustand";

type ThemeMode = "system" | "light" | "dark";

interface UiState {
  terminalDockOpen: boolean;
  theme: ThemeMode;
  toggleDock: () => void;
  setTheme: (t: ThemeMode) => void;
}

export const useUiStore = create<UiState>((set) => ({
  terminalDockOpen: false,
  theme: (localStorage.getItem("dorabox.theme") as ThemeMode) || "system",
  toggleDock: () => set((s) => ({ terminalDockOpen: !s.terminalDockOpen })),
  setTheme: (theme) => {
    localStorage.setItem("dorabox.theme", theme);
    set({ theme });
  },
}));
