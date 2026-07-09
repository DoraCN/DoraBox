import { describe, it, expect, beforeEach } from "vitest";
import { act } from "@testing-library/react";
import { useUiStore } from "../store/uiStore";
import { resolveTheme } from "../shared/theme/useTheme";

describe("useTheme helpers", () => {
  beforeEach(() => {
    localStorage.removeItem("dorabox.theme");
  });

  describe("resolveTheme", () => {
    it("resolves 'light' to light", () => {
      expect(resolveTheme("light")).toBe("light");
    });

    it("resolves 'dark' to dark", () => {
      expect(resolveTheme("dark")).toBe("dark");
    });

    it("resolves 'system' based on prefers-color-scheme", () => {
      expect(resolveTheme("system")).toBe("light");
    });
  });

  describe("uiStore theme", () => {
    it("defaults to system", () => {
      expect(useUiStore.getState().theme).toBe("system");
    });

    it("setTheme persists to localStorage", () => {
      act(() => useUiStore.getState().setTheme("dark"));
      expect(localStorage.getItem("dorabox.theme")).toBe("dark");
      expect(useUiStore.getState().theme).toBe("dark");
    });
  });
});
