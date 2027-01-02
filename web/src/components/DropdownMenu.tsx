import { ChevronDown } from "lucide-react";
import { useCallback, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useDismissOnOutsideClick } from "../lib/useDismissOnOutsideClick";
import { useFloatingPosition } from "../lib/useFloatingPosition";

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
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const generatedId = useId();
  const resolvedMenuId = menuId ?? `${triggerId ?? generatedId}-menu`;

  const { style: menuStyle, portalTarget } = useFloatingPosition({
    open,
    triggerRef,
    floatingRef: menuRef,
    offset: MENU_OFFSET,
    align,
    placement: "bottom",
    defaultWidth: 224,
  });

  const closeMenu = useCallback((restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) {
      triggerRef.current?.focus();
    }
  }, []);

  const dismissMenu = useCallback(() => {
    setOpen(false);
  }, []);

  useDismissOnOutsideClick(open, rootRef, closeMenu, menuRef);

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

      {open &&
        portalTarget &&
        createPortal(
          <div
            ref={menuRef}
            id={resolvedMenuId}
            style={menuStyle}
            className={`select-menu-popover fixed z-30 overflow-y-auto overscroll-contain rounded-xl border border-(--border-subtle) bg-(--bg-card) p-1.5 text-(--text-primary) shadow-xl ${originClass} ${menuClassName}`}
          >
            {children(dismissMenu)}
          </div>,
          portalTarget,
        )}
    </div>
  );
}
