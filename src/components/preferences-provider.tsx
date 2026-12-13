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

type Preferences = {
  reduceMotion: boolean;
  sidebarCollapsedDefault: boolean;
  mentionNotifications: boolean;
};

type PreferencesContextValue = Preferences & {
  setReduceMotion: (value: boolean) => void;
  setSidebarCollapsedDefault: (value: boolean) => void;
  setMentionNotifications: (value: boolean) => void;
};

const STORAGE_KEYS = {
  reduceMotion: "reduce-motion",
  sidebarCollapsedDefault: "sidebar-collapsed-default",
  mentionNotifications: "mention-notifications",
} as const;

const DEFAULTS: Preferences = {
  reduceMotion: false,
  sidebarCollapsedDefault: false,
  mentionNotifications: true,
};

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

function applyReduceMotion(value: boolean) {
  document.documentElement.classList.toggle("reduce-motion", value);
}

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [preferences, setPreferences] = useState<Preferences>(DEFAULTS);

  useEffect(() => {
    try {
      const next: Preferences = {
        reduceMotion:
          window.localStorage.getItem(STORAGE_KEYS.reduceMotion) === "true",
        sidebarCollapsedDefault:
          window.localStorage.getItem(STORAGE_KEYS.sidebarCollapsedDefault) ===
          "true",
        mentionNotifications:
          window.localStorage.getItem(STORAGE_KEYS.mentionNotifications) !==
          "false",
      };
      setPreferences(next);
      applyReduceMotion(next.reduceMotion);
    } catch {
      applyReduceMotion(DEFAULTS.reduceMotion);
    }
  }, []);

  const update = useCallback(
    <K extends keyof Preferences>(key: K, value: Preferences[K]) => {
      setPreferences((current) => {
        const next = { ...current, [key]: value };
        try {
          window.localStorage.setItem(
            STORAGE_KEYS[key],
            typeof value === "boolean" ? String(value) : "",
          );
        } catch {
          // Storage can be unavailable in private mode.
        }
        if (key === "reduceMotion") {
          applyReduceMotion(Boolean(value));
        }
        return next;
      });
    },
    [],
  );

  const value = useMemo<PreferencesContextValue>(
    () => ({
      ...preferences,
      setReduceMotion: (next) => update("reduceMotion", next),
      setSidebarCollapsedDefault: (next) =>
        update("sidebarCollapsedDefault", next),
      setMentionNotifications: (next) => update("mentionNotifications", next),
    }),
    [preferences, update],
  );

  return (
    <PreferencesContext.Provider value={value}>
      {children}
    </PreferencesContext.Provider>
  );
}

export function usePreferences() {
  const context = useContext(PreferencesContext);
  if (!context) {
    return {
      ...DEFAULTS,
      setReduceMotion: () => undefined,
      setSidebarCollapsedDefault: () => undefined,
      setMentionNotifications: () => undefined,
    };
  }
  return context;
}
