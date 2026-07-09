import { create } from "zustand";

interface EnvState {
  ready: boolean;
  pythonVersion: string | null;
  doraVersion: string | null;
  setReady: (ready: boolean) => void;
  setVersions: (python: string, dora: string) => void;
}

export const useEnvStore = create<EnvState>((set) => ({
  ready: false,
  pythonVersion: null,
  doraVersion: null,
  setReady: (ready) => set({ ready }),
  setVersions: (python, dora) => set({ pythonVersion: python, doraVersion: dora }),
}));
