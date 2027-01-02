import { ChevronDown } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useDismissOnOutsideClick } from "../lib/useDismissOnOutsideClick";
import { useFloatingPosition } from "../lib/useFloatingPosition";

const MENU_OFFSET = 8;
const FOCUSABLE_SELECTOR =
  'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function getMenuItems(container: HTMLElement | null): Array<HTMLElement> {
  if (!container) {
    return [];
  }
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
}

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
  const pendingFocusRef = useRef<"first" | "last" | null>(null);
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

  useEffect(() => {
    if (!open) {
      pendingFocusRef.current = null;
      return;
    }
    if (!portalTarget || !pendingFocusRef.current) {
      return;
    }
    const items = getMenuItems(menuRef.current);
    const target = pendingFocusRef.current === "last" ? items.at(-1) : items[0];
    pendingFocusRef.current = null;
    target?.focus();
  }, [open, portalTarget]);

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

  const handleTriggerKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!open) {
        pendingFocusRef.current = "first";
        setOpen(true);
      } else {
        getMenuItems(menuRef.current)[0]?.focus();
      }
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        pendingFocusRef.current = "last";
        setOpen(true);
      } else {
        const items = getMenuItems(menuRef.current);
        items.at(-1)?.focus();
      }
    } else if (event.key === "Tab" && open) {
      if (event.shiftKey) {
        closeMenu(false);
      } else {
        const first = getMenuItems(menuRef.current)[0];
        if (first) {
          event.preventDefault();
          first.focus();
        }
      }
    }
  };

  const handleMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const items = getMenuItems(menuRef.current);
    if (items.length === 0) {
      return;
    }
    let currentIndex = -1;
    for (let i = 0; i < items.length; i += 1) {
      if (items[i] === document.activeElement) {
        currentIndex = i;
        break;
      }
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      items[(currentIndex + 1) % items.length]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      items[(currentIndex - 1 + items.length) % items.length]?.focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      items[0]?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      items.at(-1)?.focus();
    } else if (event.key === "Tab") {
      closeMenu(true);
    }
  };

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
        onKeyDown={handleTriggerKeyDown}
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
            onKeyDown={handleMenuKeyDown}
            className={`select-menu-popover fixed z-30 overflow-y-auto overscroll-contain rounded-xl border border-(--border-subtle) bg-(--bg-card) p-1.5 text-(--text-primary) shadow-xl ${originClass} ${menuClassName}`}
          >
            {children(dismissMenu)}
          </div>,
          portalTarget,
        )}
    </div>
  );
}
