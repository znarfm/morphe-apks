import { ChevronDown } from "lucide-react";
import { useCallback, useId, useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { useDismissOnOutsideClick } from "../lib/useDismissOnOutsideClick";

const VIEWPORT_PADDING = 12;
const MENU_OFFSET = 8;

interface DropdownMenuProps {
  trigger: React.ReactNode;
  triggerId?: string;
  menuId?: string;
  ariaLabel?: string;
  title?: string;
  showCaret?: boolean;
  align?: "left" | "right";
  className?: string;
  triggerClassName?: string;
  menuClassName?: string;
  children: (close: () => void) => React.ReactNode;
}

export function DropdownMenu({
  trigger,
  triggerId,
  menuId,
  ariaLabel,
  title,
  showCaret = true,
  align = "right",
  className = "",
  triggerClassName = "",
  menuClassName = "",
  children,
}: DropdownMenuProps) {
  const [open, setOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState<CSSProperties | undefined>(undefined);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const generatedId = useId();
  const resolvedMenuId = menuId ?? `${triggerId ?? generatedId}-menu`;

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    const menu = menuRef.current;
    if (!trigger) {
      return;
    }
    const rect = trigger.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const availableWidth = Math.max(160, viewportWidth - VIEWPORT_PADDING * 2);
    const measuredWidth = menu ? Math.min(menu.offsetWidth, availableWidth) : availableWidth;
    const preferredLeft = align === "right" ? rect.right - measuredWidth : rect.left;
    const maxLeft = viewportWidth - VIEWPORT_PADDING - measuredWidth;
    const maxHeight = Math.max(120, viewportHeight - rect.bottom - MENU_OFFSET - VIEWPORT_PADDING);

    setMenuStyle({
      top: `${Math.max(VIEWPORT_PADDING, rect.bottom + MENU_OFFSET)}px`,
      left: `${Math.max(VIEWPORT_PADDING, Math.min(preferredLeft, maxLeft))}px`,
      maxWidth: `${availableWidth}px`,
      maxHeight: `${maxHeight}px`,
    });
  }, [align]);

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
  }, [open, updatePosition]);

  const closeMenu = useCallback((restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) {
      triggerRef.current?.focus();
    }
  }, []);

  const dismissMenu = useCallback(() => {
    setOpen(false);
  }, []);

  useDismissOnOutsideClick(open, rootRef, closeMenu);

  const originClass = align === "right" ? "origin-top-right" : "origin-top-left";

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        aria-label={ariaLabel}
        title={title}
        aria-expanded={open}
        aria-controls={open ? resolvedMenuId : undefined}
        onClick={() => setOpen((prev) => !prev)}
        className={triggerClassName}
      >
        {trigger}
        {showCaret && (
          <ChevronDown
            className={`size-3.5 shrink-0 transition-transform duration-150 ${
              open ? "rotate-180 text-(--brand-teal-ink)" : ""
            }`}
          />
        )}
      </button>

      {open && (
        <div
          ref={menuRef}
          id={resolvedMenuId}
          style={menuStyle}
          className={`select-menu-popover fixed z-30 overflow-y-auto overscroll-contain rounded-xl border border-(--border-subtle) bg-(--bg-card) p-1.5 text-(--text-primary) shadow-xl ${originClass} ${menuClassName}`}
        >
          {children(dismissMenu)}
        </div>
      )}
    </div>
  );
}
