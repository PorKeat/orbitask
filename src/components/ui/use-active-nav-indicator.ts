"use client";

import { useLayoutEffect, useState, type RefObject } from "react";

export type NavIndicatorRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

/**
 * Measures the active item inside a navigation container so a single
 * absolutely positioned indicator can glide between items.
 */
export function useActiveNavIndicator(
  containerRef: RefObject<HTMLElement | null>,
  activeKey: string,
) {
  const [rect, setRect] = useState<NavIndicatorRect | null>(null);
  const [ready, setReady] = useState(false);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let frame = 0;
    const measure = () => {
      const active = container.querySelector<HTMLElement>(
        '[data-nav-active="true"]',
      );
      if (!active) {
        setRect(null);
        return;
      }
      const containerRect = container.getBoundingClientRect();
      const activeRect = active.getBoundingClientRect();
      setRect({
        x:
          activeRect.left -
          containerRect.left -
          container.clientLeft +
          container.scrollLeft,
        y:
          activeRect.top -
          containerRect.top -
          container.clientTop +
          container.scrollTop,
        width: activeRect.width,
        height: activeRect.height,
      });
    };

    measure();
    frame = requestAnimationFrame(() => setReady(true));

    const resizeObserver = new ResizeObserver(measure);
    resizeObserver.observe(container);
    const active = container.querySelector<HTMLElement>(
      '[data-nav-active="true"]',
    );
    if (active) resizeObserver.observe(active);

    const mutationObserver = new MutationObserver(measure);
    mutationObserver.observe(container, {
      subtree: true,
      attributes: true,
      attributeFilter: ["data-nav-active"],
    });
    window.addEventListener("resize", measure);

    return () => {
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      mutationObserver.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [activeKey, containerRef]);

  return { rect, ready };
}

export const navIndicatorTransition =
  "transition-[transform,width,height,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform";
