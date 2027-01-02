import { useCallback, useLayoutEffect, useState } from "react";
import type { CSSProperties, RefObject } from "react";

const DEFAULT_VIEWPORT_PADDING = 12;

export interface FloatingPositionOptions {
  open: boolean;
  triggerRef: RefObject<HTMLElement | null>;
  floatingRef: RefObject<HTMLElement | null>;
  offset?: number;
  viewportPadding?: number;
  align?: "left" | "right" | "center";
  placement?: "bottom" | "top";
  matchTriggerWidth?: boolean;
  minWidth?: number;
  defaultWidth?: number;
  defaultHeight?: number;
  maxHeight?: number;
  repositionKey?: number | string;
}

export interface FloatingPositionResult {
  style: CSSProperties | undefined;
  placedAbove: boolean;
  portalTarget: HTMLElement | null;
}

export function getPortalTarget(trigger: HTMLElement | null): HTMLElement | null {
  if (typeof document === "undefined") {
    return null;
  }
  return trigger?.closest("dialog") ?? document.body;
}

export function useFloatingPosition({
  open,
  triggerRef,
  floatingRef,
  offset = 6,
  viewportPadding = DEFAULT_VIEWPORT_PADDING,
  align = "left",
  placement = "bottom",
  matchTriggerWidth = false,
  minWidth,
  defaultWidth = 160,
  defaultHeight = 64,
  maxHeight: maxHeightCap,
  repositionKey,
}: FloatingPositionOptions): FloatingPositionResult {
  const [style, setStyle] = useState<CSSProperties | undefined>(undefined);
  const [placedAbove, setPlacedAbove] = useState(placement === "top");
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    const floating = floatingRef.current;
    if (!trigger) {
      return;
    }

    const rect = trigger.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const availableWidth = Math.max(120, viewportWidth - viewportPadding * 2);
    const spaceBelow = viewportHeight - rect.bottom - viewportPadding;
    const spaceAbove = rect.top - viewportPadding;

    let upward: boolean;
    if (placement === "top") {
      const tipHeight = floating?.offsetHeight ?? defaultHeight;
      upward = spaceAbove - offset >= tipHeight || spaceAbove >= spaceBelow;
    } else if (maxHeightCap !== undefined) {
      upward = spaceBelow < maxHeightCap && spaceAbove > spaceBelow;
    } else {
      upward = false;
    }
    setPlacedAbove(upward);

    const nextStyle: CSSProperties = {
      maxWidth: `${availableWidth}px`,
    };

    if (maxHeightCap !== undefined) {
      nextStyle.maxHeight = `${Math.max(
        120,
        Math.min(maxHeightCap, (upward ? spaceAbove : spaceBelow) - offset),
      )}px`;
    } else if (!upward) {
      nextStyle.maxHeight = `${Math.max(120, spaceBelow - offset)}px`;
    }

    if (upward) {
      nextStyle.bottom = `${Math.max(viewportPadding, viewportHeight - rect.top + offset)}px`;
    } else {
      nextStyle.top = `${Math.max(viewportPadding, rect.bottom + offset)}px`;
    }

    if (matchTriggerWidth) {
      const targetWidth = Math.min(rect.width, availableWidth);
      const maxLeft = viewportWidth - viewportPadding - targetWidth;
      nextStyle.width = `${targetWidth}px`;
      nextStyle.left = `${Math.max(viewportPadding, Math.min(rect.left, maxLeft))}px`;
    } else {
      const resolvedMin =
        minWidth !== undefined ? Math.min(Math.max(rect.width, minWidth), availableWidth) : undefined;
      const fallbackWidth = resolvedMin ?? Math.min(defaultWidth, availableWidth);
      const measuredWidth = floating
        ? Math.min(Math.max(floating.offsetWidth, resolvedMin ?? 0), availableWidth)
        : fallbackWidth;
      const preferredLeft =
        align === "right"
          ? rect.right - measuredWidth
          : align === "center"
            ? rect.left + rect.width / 2 - measuredWidth / 2
            : rect.left;
      const maxLeft = viewportWidth - viewportPadding - measuredWidth;
      if (resolvedMin !== undefined) {
        nextStyle.minWidth = `${resolvedMin}px`;
      }
      nextStyle.left = `${Math.max(viewportPadding, Math.min(preferredLeft, maxLeft))}px`;
    }

    setStyle(nextStyle);
    setPortalTarget(getPortalTarget(trigger));
  }, [
    triggerRef,
    floatingRef,
    offset,
    viewportPadding,
    align,
    placement,
    matchTriggerWidth,
    minWidth,
    defaultWidth,
    defaultHeight,
    maxHeightCap,
  ]);

  useLayoutEffect(() => {
    if (!open) {
      return;
    }
    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, updatePosition, repositionKey]);

  return {
    style,
    placedAbove,
    portalTarget: open ? (portalTarget ?? getPortalTarget(triggerRef.current)) : null,
  };
}
