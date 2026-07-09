import { useEffect, useRef } from "react";
import { useUiStore } from "../../store/uiStore";

function resolveTheme(theme: string): "light" | "dark" {
  if (theme === "system") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  }
  return theme as "light" | "dark";
}

export function useTheme() {
  const theme = useUiStore((s) => s.theme);
  const mediaRef = useRef<MediaQueryList | null>(null);

  useEffect(() => {
    const resolved = resolveTheme(theme);
    document.documentElement.setAttribute("data-theme", resolved);
  }, [theme]);

  useEffect(() => {
    if (theme !== "system") {
      mediaRef.current?.removeEventListener("change", handleChange);
      return;
    }

    mediaRef.current = window.matchMedia("(prefers-color-scheme: dark)");

    function handleChange() {
      const next = mediaRef.current!.matches ? "dark" : "light";
      document.documentElement.setAttribute("data-theme", next);
    }

    mediaRef.current.addEventListener("change", handleChange);
    return () => mediaRef.current?.removeEventListener("change", handleChange);
  }, [theme]);
}

export function useResolvedTheme(): "light" | "dark" {
  const theme = useUiStore((s) => s.theme);
  return resolveTheme(theme);
}

export { resolveTheme };
