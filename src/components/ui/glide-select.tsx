"use client";

import { createPortal } from "react-dom";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type AnimationEvent,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { DismissableLayerBranch } from "@radix-ui/react-dismissable-layer";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowDown01Icon,
  Search01Icon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";

import "./glide-select.css";

type Option =
  | string
  | { value: string; label: ReactNode; tag?: string; text?: string };
type NormalizedOption = {
  value: string;
  label: ReactNode;
  tag?: string;
  text?: string;
};
type Phase = "closed" | "open" | "closing";
type Side = "top" | "bottom";

const SIZES = {
  sm: { chip: 28, row: 26, font: 12 },
  md: { chip: 32, row: 30, font: 13 },
  lg: { chip: 44, row: 40, font: 14 },
};
const PAD = 4;
const GAP = 1;
const MENU_GAP = 6;
const DEFAULT_OPTIONS = ["One", "Two", "Three"];

const norm = (option: Option): NormalizedOption =>
  typeof option === "string" ? { value: option, label: option } : option;
const textOf = (item: NormalizedOption) =>
  item.text ?? (typeof item.label === "string" ? item.label : item.value);
const typeaheadIndex = (
  items: NormalizedOption[],
  from: number,
  char: string,
) => {
  const lower = char.toLowerCase();
  const length = items.length;
  for (let step = 1; step <= length; step += 1) {
    const index = (from + step) % length;
    if (textOf(items[index]).toLowerCase().startsWith(lower)) return index;
  }
  return from;
};

const filterItems = (items: NormalizedOption[], query: string) => {
  const needle = query.trim().toLowerCase();
  if (!needle) return items;
  return items.filter((item) =>
    `${textOf(item)} ${item.value}`.toLowerCase().includes(needle),
  );
};

export default function GlideSelect({
  options = DEFAULT_OPTIONS,
  value,
  defaultValue,
  onChange,
  placeholder = "Select…",
  showTags = true,
  accentColor = "var(--brand)",
  surfaceColor = "var(--popover)",
  highlightColor = "var(--accent)",
  textColor = "var(--popover-foreground)",
  size = "md",
  radius = 10,
  menuWidth = 176,
  placement = "bottom",
  align = "left",
  popDuration = 180,
  glideDuration = 220,
  rememberPosition = true,
  disabled = false,
  ariaLabel,
  ariaLabelledBy,
  className = "",
  id,
  leading,
  searchable = false,
  searchPlaceholder = "Search…",
  variant = "default",
}: {
  options?: Option[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string, option: NormalizedOption) => void;
  placeholder?: string;
  showTags?: boolean;
  accentColor?: string;
  surfaceColor?: string;
  highlightColor?: string;
  textColor?: string;
  size?: "sm" | "md" | "lg";
  radius?: number;
  menuWidth?: number;
  placement?: Side;
  align?: "left" | "right";
  popDuration?: number;
  glideDuration?: number;
  rememberPosition?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  className?: string;
  id?: string;
  leading?: ReactNode;
  searchable?: boolean;
  searchPlaceholder?: string;
  variant?: "default" | "ghost";
}) {
  const items = options.map(norm);
  const [inner, setInner] = useState(defaultValue ?? "");
  const current = value ?? inner;
  const selected = items.findIndex((item) => item.value === current);
  const [phase, setPhase] = useState<Phase>("closed");
  const [active, setActive] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [side, setSide] = useState<Side>(placement);
  const [menuPosition, setMenuPosition] = useState<{
    top: number;
    left: number;
    width: number;
    mode: "fixed" | "absolute";
  } | null>(null);
  const [portalContainer, setPortalContainer] = useState<HTMLElement | null>(
    null,
  );
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const pillRef = useRef<HTMLSpanElement>(null);
  const instant = useRef(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const scrub = useRef<{ id: number; top: number } | null>(null);
  const listId = useId();
  const sizeSpec = SIZES[size] ?? SIZES.md;
  const step = sizeSpec.row + GAP;
  const popOut = Math.round((popDuration * 2) / 3);
  const filteredItems = searchable ? filterItems(items, query) : items;

  const positionMenu = () => {
    const element = menuRef.current;
    const root = rootRef.current;
    if (!element || !root) return;

    const rect = root.getBoundingClientRect();
    const menuHeight = element.offsetHeight;
    const container =
      portalContainer && portalContainer !== document.body
        ? portalContainer
        : null;
    const boundary = container
      ? container.getBoundingClientRect()
      : {
          top: 0,
          left: 0,
          right: window.innerWidth,
          bottom: window.innerHeight,
          width: window.innerWidth,
          height: window.innerHeight,
        };
    const borderLeft = container?.clientLeft ?? 0;
    const borderTop = container?.clientTop ?? 0;
    const maxWidth = Math.min(320, boundary.width - 16);
    const nextWidth = Math.min(maxWidth, Math.max(menuWidth, rect.width));
    const spaceBelow =
      boundary.bottom - rect.bottom - MENU_GAP - borderTop;
    const spaceAbove = rect.top - boundary.top - MENU_GAP - borderTop;
    const nextSide: Side =
      placement === "bottom" &&
      menuHeight > spaceBelow &&
      spaceAbove > spaceBelow
        ? "top"
        : placement === "top" &&
            menuHeight > spaceAbove &&
            spaceBelow > spaceAbove
          ? "bottom"
          : placement;
    const topViewport =
      nextSide === "bottom"
        ? rect.bottom + MENU_GAP
        : rect.top - menuHeight - MENU_GAP;
    const rawLeft =
      align === "left"
        ? rect.left - boundary.left
        : rect.right - boundary.left - nextWidth;
    const left = Math.max(
      8,
      Math.min(rawLeft, boundary.width - nextWidth - 8),
    );
    setSide(nextSide);
    setMenuPosition({
      top: container
        ? topViewport - boundary.top - borderTop
        : topViewport,
      left: container ? left - borderLeft : left,
      width: nextWidth,
      mode: container ? "absolute" : "fixed",
    });
  };

  useLayoutEffect(() => {
    if (phase !== "open") return;
    const element = menuRef.current;
    const root = rootRef.current;
    if (!element || !root) return;

    positionMenu();
    window.addEventListener("resize", positionMenu);
    document.addEventListener("scroll", positionMenu, true);

    element.style.transitionDuration = instant.current ? "0ms" : "";
    element.dataset.state = "closed";
    void element.offsetHeight;
    element.dataset.state = "open";
    const pill = pillRef.current;
    if (pill) {
      pill.style.transition = "none";
      pill.style.transform = `translateY(${Math.max(0, selected) * step}px)`;
      pill.style.opacity = "0";
      void pill.offsetHeight;
      pill.style.transition = "";
    }
    return () => {
      window.removeEventListener("resize", positionMenu);
      document.removeEventListener("scroll", positionMenu, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, placement, align, menuWidth, portalContainer]);

  useLayoutEffect(() => {
    if (phase === "open") positionMenu();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, phase]);

  useLayoutEffect(() => {
    const pill = pillRef.current;
    if (!pill || phase !== "open") return;
    if (active === null) {
      pill.style.opacity = "0";
      return;
    }
    const jump = instant.current || pill.style.opacity !== "1";
    pill.style.transitionDuration = jump ? "0ms, 150ms" : "";
    pill.style.transform = `translateY(${active * step}px)`;
    pill.style.opacity = "1";
    instant.current = false;
  }, [active, phase, step]);

  useEffect(() => {
    if (phase !== "open" || !searchable) return undefined;
    const frame = requestAnimationFrame(() => {
      searchRef.current?.focus({ preventScroll: true });
      searchRef.current?.select();
    });
    return () => cancelAnimationFrame(frame);
  }, [phase, searchable]);

  const open = (viaKey: boolean) => {
    if (disabled) return;
    clearTimeout(closeTimer.current);
    instant.current = true;
    const dialog = searchable
      ? rootRef.current?.closest<HTMLElement>(
          '[data-slot="dialog-content"], [data-slot="sheet-content"], [data-slot="drawer-content"]',
        )
      : null;
    setPortalContainer(dialog ?? null);
    setMenuPosition(null);
    setQuery("");
    setActive(selected >= 0 ? selected : viaKey ? 0 : null);
    setPhase("open");
  };

  const close = (mode: "instant" | "pop") => {
    setActive(null);
    clearTimeout(closeTimer.current);
    const element = menuRef.current;
    if (mode === "instant" || !element) {
      setPhase("closed");
      return;
    }
    element.style.transitionDuration = "";
    element.dataset.state = "closed";
    setPhase("closing");
    closeTimer.current = setTimeout(() => setPhase("closed"), popOut + 20);
  };

  const pick = (index: number, viaKey: boolean) => {
    const item = filteredItems[index];
    if (!item) {
      close("instant");
      return;
    }
    if (item.value !== current) {
      if (value === undefined) setInner(item.value);
      onChange?.(item.value, item);
      if (!viaKey && rootRef.current) rootRef.current.dataset.swap = "";
    }
    close("instant");
    triggerRef.current?.focus({ preventScroll: true });
  };

  const updateQuery = (next: string) => {
    const matches = filterItems(items, next);
    setQuery(next);
    instant.current = true;
    setActive(
      matches.length > 0
        ? Math.max(
            0,
            matches.findIndex((item) => item.value === current),
          )
        : null,
    );
  };

  const onSearchKey = (event: KeyboardEvent<HTMLInputElement>) => {
    const key = event.key;
    const length = filteredItems.length;
    const currentIndex = active ?? 0;
    if (key === "ArrowDown" || key === "ArrowUp") {
      event.preventDefault();
      if (length === 0) {
        setActive(null);
        return;
      }
      instant.current = true;
      const next =
        active === null
          ? key === "ArrowDown"
            ? 0
            : length - 1
          : currentIndex + (key === "ArrowDown" ? 1 : -1);
      setActive(Math.min(length - 1, Math.max(0, next)));
    } else if (key === "Home" || key === "End") {
      event.preventDefault();
      if (length === 0) {
        setActive(null);
        return;
      }
      instant.current = true;
      setActive(key === "Home" ? 0 : length - 1);
    } else if (key === "Enter") {
      event.preventDefault();
      pick(currentIndex, true);
    } else if (key === "Escape") {
      event.preventDefault();
      close("instant");
      triggerRef.current?.focus({ preventScroll: true });
    } else if (key === "Tab") {
      close("instant");
    }
  };

  const onTriggerKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    const key = event.key;
    const length = filteredItems.length;
    const selectedVisible = filteredItems.findIndex(
      (item) => item.value === current,
    );
    const currentIndex = active ?? Math.max(0, selectedVisible);
    if (phase !== "open") {
      if (
        key === "Enter" ||
        key === " " ||
        key === "ArrowDown" ||
        key === "ArrowUp"
      ) {
        event.preventDefault();
        open(true);
        return;
      }
      if (
        searchable &&
        key.length === 1 &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey
      ) {
        event.preventDefault();
        open(true);
        updateQuery(key);
      }
      return;
    }
    const go = (index: number) => {
      event.preventDefault();
      if (length === 0) return;
      instant.current = true;
      setActive(Math.min(length - 1, Math.max(0, index)));
    };
    if (key === "ArrowDown" || key === "ArrowUp") {
      go(
        active === null
          ? currentIndex
          : currentIndex + (key === "ArrowDown" ? 1 : -1),
      );
    } else if (key === "Home" || key === "End") {
      go(key === "Home" ? 0 : length - 1);
    } else if (key === "Enter" || key === " ") {
      event.preventDefault();
      pick(currentIndex, true);
    } else if (key === "Escape" || key === "Tab") {
      if (key === "Escape") event.preventDefault();
      close("instant");
    } else if (
      key.length === 1 &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.altKey
    ) {
      go(typeaheadIndex(filteredItems, currentIndex, key));
    }
  };

  useEffect(() => {
    if (phase === "closed") return undefined;
    const onDown = (event: globalThis.PointerEvent) => {
      const target = event.target as Node;
      if (
        rootRef.current &&
        !rootRef.current.contains(target) &&
        menuRef.current &&
        !menuRef.current.contains(target)
      ) {
        close("pop");
      }
    };
    document.addEventListener("pointerdown", onDown, true);
    return () => document.removeEventListener("pointerdown", onDown, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- close the menu when the control becomes disabled
    if (disabled && phase !== "closed") close("instant");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [disabled]);

  useEffect(() => () => clearTimeout(closeTimer.current), []);

  const rowAt = (clientY: number) => {
    const currentScrub = scrub.current;
    if (!currentScrub) return null;
    const index = Math.floor((clientY - currentScrub.top - PAD) / step);
    return index >= 0 && index < filteredItems.length ? index : null;
  };

  const onListDown = (event: PointerEvent<HTMLDivElement>) => {
    if (scrub.current) return;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture can fail in older browsers.
    }
    scrub.current = {
      id: event.pointerId,
      top: event.currentTarget.getBoundingClientRect().top,
    };
    instant.current = true;
    setActive(rowAt(event.clientY));
  };

  const onListMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!scrub.current || scrub.current.id !== event.pointerId) return;
    const index = rowAt(event.clientY);
    if (index !== active) setActive(index);
  };

  const onListUp = (event: PointerEvent<HTMLDivElement>) => {
    if (!scrub.current || scrub.current.id !== event.pointerId) return;
    const index = event.type === "pointerup" ? rowAt(event.clientY) : null;
    scrub.current = null;
    if (index !== null) pick(index, false);
    else if (!rememberPosition) setActive(null);
  };

  const onListOver = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "touch" || scrub.current) return;
    const row = (event.target as HTMLElement).closest("[data-index]");
    if (!row) return;
    const index = Number((row as HTMLElement).dataset.index);
    if (index !== active) setActive(index);
  };

  const origin = `${side === "bottom" ? "top" : "bottom"} ${align}`;
  const style = {
    "--gs-accent": accentColor,
    "--gs-surface": surfaceColor,
    "--gs-highlight": highlightColor,
    "--gs-text": textColor,
    "--gs-radius": `${radius}px`,
    "--gs-inner-radius": `${Math.max(3, radius - 4)}px`,
    "--gs-chip": `${sizeSpec.chip}px`,
    "--gs-row": `${sizeSpec.row}px`,
    "--gs-font": `${sizeSpec.font}px`,
    "--gs-menu-w": `${menuWidth}px`,
    "--gs-pop": `${popDuration}ms`,
    "--gs-pop-out": `${popOut}ms`,
    "--gs-glide": `${glideDuration}ms`,
    "--gs-origin": origin,
  } as CSSProperties;

  return (
    <div
      ref={rootRef}
      className={`glide-select${className ? ` ${className}` : ""}`}
      data-size={size}
      data-variant={variant}
      data-disabled={disabled ? "" : undefined}
      style={style}
      onAnimationEnd={(event: AnimationEvent<HTMLDivElement>) => {
        if (event.animationName === "gs-swap" && rootRef.current) {
          delete rootRef.current.dataset.swap;
        }
      }}
    >
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={phase === "open"}
        aria-controls={`${listId}-list`}
        aria-activedescendant={
          active !== null && filteredItems[active]
            ? `${listId}-${active}`
            : undefined
        }
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        disabled={disabled}
        className="glide-select__trigger"
        onPointerDown={(event) => {
          if (event.button !== 0 || disabled) return;
          event.currentTarget.focus({ preventScroll: true });
          if (phase === "open") close("pop");
          else open(false);
        }}
        onKeyDown={onTriggerKey}
      >
        {leading ? (
          <span className="glide-select__leading" aria-hidden="true">
            {leading}
          </span>
        ) : null}
        <span
          className="glide-select__label"
          key={current}
          data-empty={selected < 0 ? "" : undefined}
        >
          {selected >= 0 ? items[selected].label : placeholder}
        </span>
        <span className="glide-select__chevron" aria-hidden="true">
          <HugeiconsIcon icon={ArrowDown01Icon} size={12} strokeWidth={2.5} />
        </span>
      </button>
      {phase !== "closed" && typeof document !== "undefined"
        ? createPortal(
            <DismissableLayerBranch
              ref={menuRef}
              className="glide-select__menu"
              data-state="open"
              data-side={side}
              data-align={align}
              style={{
                ...style,
                position: menuPosition?.mode ?? "fixed",
                top: menuPosition?.top ?? 0,
                left: menuPosition?.left ?? 0,
                width: menuPosition?.width ?? menuWidth,
                visibility: menuPosition ? "visible" : "hidden",
              }}
            >
              {searchable && (
                <div className="glide-select__search">
                  <HugeiconsIcon
                    icon={Search01Icon}
                    size={14}
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                  <input
                    ref={searchRef}
                    type="text"
                    role="combobox"
                    aria-expanded="true"
                    aria-controls={`${listId}-list`}
                    aria-activedescendant={
                      active !== null && filteredItems[active]
                        ? `${listId}-${active}`
                        : undefined
                    }
                    aria-autocomplete="list"
                    aria-label={searchPlaceholder}
                    placeholder={searchPlaceholder}
                    value={query}
                    onChange={(event) => updateQuery(event.target.value)}
                    onKeyDown={onSearchKey}
                    autoComplete="off"
                    spellCheck={false}
                  />
                </div>
              )}
              <div
                id={`${listId}-list`}
                role="listbox"
                aria-label={ariaLabel ?? "Options"}
                className="glide-select__list"
                data-live={active !== null ? "" : undefined}
                onPointerOver={onListOver}
                onPointerLeave={() => {
                  if (!scrub.current && !rememberPosition) setActive(null);
                }}
                onPointerDown={onListDown}
                onPointerMove={onListMove}
                onPointerUp={onListUp}
                onPointerCancel={onListUp}
                onLostPointerCapture={onListUp}
              >
                <span
                  ref={pillRef}
                  className="glide-select__pill"
                  aria-hidden="true"
                />
                {filteredItems.length === 0 ? (
                  <div
                    className="glide-select__empty"
                    role="status"
                    aria-live="polite"
                  >
                    No matches
                  </div>
                ) : (
                  filteredItems.map((item, index) => (
                    <div
                      key={item.value}
                      id={`${listId}-${index}`}
                      role="option"
                      aria-selected={item.value === current}
                      data-index={index}
                      className="glide-select__option"
                    >
                      <span className="glide-select__name">{item.label}</span>
                      {showTags && item.tag ? (
                        <span className="glide-select__tag">{item.tag}</span>
                      ) : null}
                      <span
                        className="glide-select__check"
                        data-on={item.value === current ? "" : undefined}
                        aria-hidden="true"
                      >
                        <HugeiconsIcon
                          icon={Tick02Icon}
                          size={13}
                          strokeWidth={2.5}
                        />
                      </span>
                    </div>
                  ))
                )}
              </div>
            </DismissableLayerBranch>,
            portalContainer ?? document.body,
          )
        : null}
    </div>
  );
}
