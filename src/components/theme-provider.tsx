"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type Theme = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";

type ThemeContextValue = {
  theme: Theme;
  resolvedTheme: ResolvedTheme;
  setTheme: (theme: Theme) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

function applyTheme(theme: ResolvedTheme) {
  const root = document.documentElement;
  root.classList.remove("light", "dark");
  root.classList.add(theme);
  root.style.colorScheme = theme;
}

function readStoredTheme(): Theme {
  try {
    const stored = window.localStorage.getItem("theme");
    return stored === "light" || stored === "dark" || stored === "system"
      ? stored
      : "dark";
  } catch {
    return "dark";
  }
}

function systemTheme(): ResolvedTheme {
  if (typeof window === "undefined") return "dark";
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>("dark");
  const [system, setSystem] = useState<ResolvedTheme>("dark");

  useEffect(() => {
    const next = readStoredTheme();
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const updateSystem = () =>
      setSystem(media.matches ? "dark" : "light");
    setThemeState(next);
    setSystem(media.matches ? "dark" : "light");
    media.addEventListener("change", updateSystem);

    const onStorage = (event: StorageEvent) => {
      if (event.key !== "theme") return;
      setThemeState(readStoredTheme());
    };
    window.addEventListener("storage", onStorage);

    return () => {
      media.removeEventListener("change", updateSystem);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const resolvedTheme: ResolvedTheme = theme === "system" ? system : theme;

  useEffect(() => {
    applyTheme(resolvedTheme);
  }, [resolvedTheme]);

  const setTheme = useCallback((next: Theme) => {
    setThemeState(next);
    applyTheme(next === "system" ? systemTheme() : next);
    try {
      window.localStorage.setItem("theme", next);
    } catch {
      // Storage can be unavailable in private mode.
    }
  }, []);

  const value = useMemo(
    () => ({ theme, resolvedTheme, setTheme }),
    [theme, resolvedTheme, setTheme],
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    return {
      theme: "dark" as Theme,
      resolvedTheme: "dark" as ResolvedTheme,
      setTheme: () => undefined,
    };
  }
  return context;
}
