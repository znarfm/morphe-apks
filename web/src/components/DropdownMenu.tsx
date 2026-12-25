import { ChevronDown } from "lucide-react";
import { useCallback, useId, useRef, useState } from "react";
import { useDismissOnOutsideClick } from "../lib/useDismissOnOutsideClick";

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
  const generatedId = useId();
  const resolvedMenuId = menuId ?? `${triggerId ?? generatedId}-menu`;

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

  const alignClasses = align === "right" ? "right-0 origin-top-right" : "left-0 origin-top-left";

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        aria-label={ariaLabel}
        title={title}
        aria-expanded={open}
        aria-haspopup="menu"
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
          id={resolvedMenuId}
          className={`select-menu-popover absolute top-full z-30 mt-2 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-(--border-subtle) bg-(--bg-card) p-1.5 text-(--text-primary) shadow-xl ${alignClasses} ${menuClassName}`}
        >
          {children(dismissMenu)}
        </div>
      )}
    </div>
  );
}
