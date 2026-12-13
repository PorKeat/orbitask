"use client";

import { flushSync } from "react-dom";

type ViewTransitionDocument = Document & {
  startViewTransition?: (update: () => void) => {
    ready: Promise<void>;
    finished: Promise<void>;
  };
};

type ThemeSetter = (theme: "light" | "dark") => void;

export function setThemeWithTransition(
  setTheme: ThemeSetter,
  theme: "light" | "dark",
) {
  const root = document.documentElement;
  const apply = () => {
    root.classList.remove("light", "dark");
    root.classList.add(theme);
    root.style.colorScheme = theme;
    flushSync(() => setTheme(theme));
  };

  if (
    window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
    document.documentElement.classList.contains("reduce-motion")
  ) {
    apply();
    return;
  }

  const viewTransitionDocument = document as ViewTransitionDocument;
  if (!viewTransitionDocument.startViewTransition) {
    root.classList.add("theme-transition");
    apply();
    window.setTimeout(() => root.classList.remove("theme-transition"), 320);
    return;
  }

  try {
    viewTransitionDocument.startViewTransition(apply);
  } catch {
    apply();
  }
}
