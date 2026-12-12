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

export type Density = "comfortable" | "compact";

type DensityContextValue = {
  density: Density;
  setDensity: (density: Density) => void;
  toggleDensity: () => void;
};

const DensityContext = createContext<DensityContextValue | null>(null);

function applyDensity(density: Density) {
  document.documentElement.dataset.density = density;
}

export function DensityProvider({ children }: { children: ReactNode }) {
  const [density, setDensityState] = useState<Density>("comfortable");

  useEffect(() => {
    let stored: Density = "comfortable";
    try {
      const value = window.localStorage.getItem("density");
      if (value === "compact") stored = "compact";
    } catch {
      // Storage can be unavailable in private mode.
    }
    setDensityState(stored);
    applyDensity(stored);
  }, []);

  const setDensity = useCallback((next: Density) => {
    setDensityState(next);
    applyDensity(next);
    try {
      window.localStorage.setItem("density", next);
    } catch {
      // Storage can be unavailable in private mode.
    }
  }, []);

  const toggleDensity = useCallback(() => {
    setDensity(density === "compact" ? "comfortable" : "compact");
  }, [density, setDensity]);

  const value = useMemo(
    () => ({ density, setDensity, toggleDensity }),
    [density, setDensity, toggleDensity],
  );

  return (
    <DensityContext.Provider value={value}>{children}</DensityContext.Provider>
  );
}

export function useDensity() {
  const context = useContext(DensityContext);
  if (!context) {
    return {
      density: "comfortable" as Density,
      setDensity: () => undefined,
      toggleDensity: () => undefined,
    };
  }
  return context;
}
