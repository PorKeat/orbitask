"use client";

import * as React from "react";

import GlideSelect from "@/components/ui/glide-select";

/**
 * Compatibility adapter for the existing shadcn/ui Select API.
 *
 * Feature code keeps using Select/SelectTrigger/SelectContent/SelectItem,
 * while every select renders the React Bits GlideSelect underneath: portaled
 * menu, gliding highlight, pointer scrubbing, and keyboard typeahead.
 */
type SelectItemElementProps = {
  value: string;
  children?: React.ReactNode;
};

type SelectValueElementProps = {
  placeholder?: string;
};

type SelectTriggerElementProps = {
  className?: string;
  size?: "sm" | "default" | "lg";
  id?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  children?: React.ReactNode;
};

type ParsedSelect = {
  items: Array<{ value: string; label: React.ReactNode; text: string }>;
  placeholder?: string;
  triggerClassName?: string;
  triggerId?: string;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  size?: "sm" | "md" | "lg";
  leading?: React.ReactNode;
  variant?: "default" | "ghost";
};

function extractText(node: React.ReactNode): string {
  if (typeof node === "string" || typeof node === "number") {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(extractText).join(" ");
  }
  if (React.isValidElement(node)) {
    return extractText((node.props as { children?: React.ReactNode }).children);
  }
  return "";
}

function parseSelect(children: React.ReactNode, parsed: ParsedSelect) {
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement(child)) return;
    const props = child.props as Record<string, unknown>;

    if (child.type === SelectItem) {
      const label = (props as SelectItemElementProps).children;
      parsed.items.push({
        value: String((props as SelectItemElementProps).value),
        label,
        text: extractText(label).replace(/\s+/g, " ").trim(),
      });
    } else if (child.type === SelectValue) {
      parsed.placeholder =
        (props as SelectValueElementProps).placeholder ?? parsed.placeholder;
    } else if (child.type === SelectTrigger) {
      const trigger = props as SelectTriggerElementProps;
      parsed.triggerClassName = trigger.className;
      parsed.triggerId = trigger.id;
      parsed.ariaLabel = trigger["aria-label"] ?? parsed.ariaLabel;
      parsed.ariaLabelledBy =
        trigger["aria-labelledby"] ?? parsed.ariaLabelledBy;
      parsed.size =
        trigger.size === "sm"
          ? "sm"
          : trigger.size === "lg"
            ? "lg"
            : trigger.size === "default"
              ? "md"
              : parsed.size;
      parsed.variant =
        trigger.className?.includes("border-0") &&
        trigger.className?.includes("bg-transparent")
          ? "ghost"
          : "default";
      const leading = React.Children.toArray(trigger.children).filter(
        (node) => !(React.isValidElement(node) && node.type === SelectValue),
      );
      parsed.leading = leading.length > 0 ? <>{leading}</> : undefined;
    }

    if (props.children) {
      parseSelect(props.children as React.ReactNode, parsed);
    }
  });
}

function Select({
  value,
  defaultValue,
  onValueChange,
  disabled,
  searchable,
  searchPlaceholder,
  children,
}: {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  disabled?: boolean;
  searchable?: boolean;
  searchPlaceholder?: string;
  children: React.ReactNode;
}) {
  const parsed: ParsedSelect = { items: [] };
  parseSelect(children, parsed);

  const widthClasses = (parsed.triggerClassName ?? "")
    .split(/\s+/)
    .filter((token) => /^(w-|min-w-|max-w-)/.test(token))
    .join(" ");
  const size =
    parsed.size ??
    (parsed.triggerClassName?.includes("h-7") ? "sm" : "md");

  return (
    <GlideSelect
      options={parsed.items}
      value={value}
      defaultValue={defaultValue}
      onChange={(next) => onValueChange?.(next)}
      placeholder={parsed.placeholder ?? ""}
      disabled={disabled}
      ariaLabel={parsed.ariaLabel}
      ariaLabelledBy={parsed.ariaLabelledBy}
      id={parsed.triggerId}
      size={size}
      menuWidth={240}
      radius={12}
      surfaceColor="var(--surface-control)"
      className={widthClasses}
      leading={parsed.leading}
      searchable={searchable}
      searchPlaceholder={searchPlaceholder}
      variant={parsed.variant}
    />
  );
}

function SelectValue({ placeholder }: SelectValueElementProps) {
  void placeholder;
  return null;
}

function SelectTrigger({
  className,
  size,
  id,
  "aria-label": ariaLabel,
}: SelectTriggerElementProps) {
  void className;
  void size;
  void id;
  void ariaLabel;
  return null;
}

function SelectContent({ children }: { children?: React.ReactNode }) {
  return <>{children}</>;
}

function SelectItem({ value, children }: SelectItemElementProps) {
  void value;
  void children;
  return null;
}

function SelectGroup({ children }: { children?: React.ReactNode }) {
  return <>{children}</>;
}

function SelectLabel({ children }: { children?: React.ReactNode }) {
  return <>{children}</>;
}

function SelectSeparator() {
  return null;
}

function SelectScrollUpButton() {
  return null;
}

function SelectScrollDownButton() {
  return null;
}

export {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectScrollDownButton,
  SelectScrollUpButton,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
};
