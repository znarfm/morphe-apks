import { Check, ChevronDown } from "lucide-react";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { useDismissOnOutsideClick } from "../lib/useDismissOnOutsideClick";

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  icon?: React.ReactNode;
  disabled?: boolean;
}

const VIEWPORT_PADDING = 12;
const MENU_OFFSET = 6;
const MENU_MAX_HEIGHT = 240;

interface SelectMenuProps<T extends string = string> {
  value: T;
  options: Array<SelectOption<T>>;
  onChange: (value: T) => void;
  ariaLabel?: string;
  id?: string;
  size?: "sm" | "md";
  className?: string;
  menuAlign?: "left" | "right";
  menuMinWidth?: "trigger" | "auto";
}

export function SelectMenu<T extends string = string>({
  value,
  options,
  onChange,
  ariaLabel,
  id,
  size = "md",
  className = "",
  menuAlign = "left",
  menuMinWidth = "trigger",
}: SelectMenuProps<T>) {
  const [open, setOpen] = useState(false);
  const [openUpward, setOpenUpward] = useState(false);
  const [menuStyle, setMenuStyle] = useState<CSSProperties | undefined>(undefined);
  const [activeIndex, setActiveIndex] = useState(-1);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const generatedId = useId();
  const listboxId = `${id ?? generatedId}-listbox`;

  const selectedOption = options.find((opt) => opt.value === value);

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    const list = listRef.current;
    if (!trigger) {
      return;
    }

    const rect = trigger.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const availableWidth = Math.max(120, viewportWidth - VIEWPORT_PADDING * 2);

    const spaceBelow = viewportHeight - rect.bottom - VIEWPORT_PADDING;
    const spaceAbove = rect.top - VIEWPORT_PADDING;
    const upward = spaceBelow < MENU_MAX_HEIGHT && spaceAbove > spaceBelow;
    setOpenUpward(upward);

    const maxHeight = Math.max(
      120,
      Math.min(MENU_MAX_HEIGHT, (upward ? spaceAbove : spaceBelow) - MENU_OFFSET),
    );

    const style: CSSProperties = {
      maxWidth: `${availableWidth}px`,
      maxHeight: `${maxHeight}px`,
    };

    if (upward) {
      style.bottom = `${Math.max(VIEWPORT_PADDING, viewportHeight - rect.top + MENU_OFFSET)}px`;
    } else {
      style.top = `${Math.max(VIEWPORT_PADDING, rect.bottom + MENU_OFFSET)}px`;
    }

    if (menuMinWidth === "trigger") {
      const targetWidth = Math.min(rect.width, availableWidth);
      const maxLeft = viewportWidth - VIEWPORT_PADDING - targetWidth;
      style.width = `${targetWidth}px`;
      style.left = `${Math.max(VIEWPORT_PADDING, Math.min(rect.left, maxLeft))}px`;
    } else {
      const minWidth = Math.min(Math.max(rect.width, 176), availableWidth);
      const measuredWidth = list
        ? Math.min(Math.max(list.offsetWidth, minWidth), availableWidth)
        : minWidth;
      const preferredLeft = menuAlign === "right" ? rect.right - measuredWidth : rect.left;
      const maxLeft = viewportWidth - VIEWPORT_PADDING - measuredWidth;
      style.minWidth = `${minWidth}px`;
      style.left = `${Math.max(VIEWPORT_PADDING, Math.min(preferredLeft, maxLeft))}px`;
    }

    setMenuStyle(style);
  }, [menuAlign, menuMinWidth]);

  const openMenu = (initialIndex?: number) => {
    if (triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom - VIEWPORT_PADDING;
      const spaceAbove = rect.top - VIEWPORT_PADDING;
      setOpenUpward(spaceBelow < MENU_MAX_HEIGHT && spaceAbove > spaceBelow);
    }
    if (initialIndex !== undefined) {
      setActiveIndex(initialIndex);
    } else {
      const idx = options.findIndex((opt) => opt.value === value && !opt.disabled);
      setActiveIndex(idx >= 0 ? idx : options.findIndex((opt) => !opt.disabled));
    }
    setOpen(true);
  };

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
  }, [open, updatePosition, options.length]);

  const closeMenu = useCallback((restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) {
      triggerRef.current?.focus();
    }
  }, []);

  useDismissOnOutsideClick(open, rootRef, closeMenu);

  const resolvedActiveIndex = (() => {
    if (activeIndex >= 0 && activeIndex < options.length && !options[activeIndex]?.disabled) {
      return activeIndex;
    }
    if (options.length === 0) {
      return -1;
    }
    if (activeIndex >= 0) {
      const clamped = Math.min(activeIndex, options.length - 1);
      if (!options[clamped]?.disabled) {
        return clamped;
      }
    }
    return options.findIndex((opt) => !opt.disabled);
  })();

  useEffect(() => {
    if (!open || resolvedActiveIndex < 0) {
      return;
    }
    const item = listRef.current?.children[resolvedActiveIndex];
    item?.scrollIntoView?.({ block: "nearest" });
  }, [open, resolvedActiveIndex]);

  const moveActive = (delta: number) => {
    if (options.length === 0) {
      return;
    }
    let next = resolvedActiveIndex;
    for (let step = 0; step < options.length; step++) {
      next = (next + delta + options.length) % options.length;
      if (!options[next]?.disabled) {
        setActiveIndex(next);
        return;
      }
    }
  };

  const findEdgeIndex = (fromEnd: boolean): number => {
    if (fromEnd) {
      for (let i = options.length - 1; i >= 0; i -= 1) {
        if (!options[i]?.disabled) {
          return i;
        }
      }
      return -1;
    }
    return options.findIndex((opt) => !opt.disabled);
  };

  const handleTriggerKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!open) {
        openMenu();
      } else {
        moveActive(1);
      }
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        openMenu();
      } else {
        moveActive(-1);
      }
    } else if (event.key === "Home") {
      event.preventDefault();
      const first = findEdgeIndex(false);
      if (!open) {
        openMenu(first);
      } else if (first >= 0) {
        setActiveIndex(first);
      }
    } else if (event.key === "End") {
      event.preventDefault();
      const last = findEdgeIndex(true);
      if (!open) {
        openMenu(last);
      } else if (last >= 0) {
        setActiveIndex(last);
      }
    } else if (event.key === "Tab" && open) {
      closeMenu(false);
    } else if (event.key === "Enter" || event.key === " ") {
      if (
        open &&
        resolvedActiveIndex >= 0 &&
        options[resolvedActiveIndex] &&
        !options[resolvedActiveIndex].disabled
      ) {
        event.preventDefault();
        onChange(options[resolvedActiveIndex].value);
        closeMenu(true);
      }
    }
  };

  const sizeClasses =
    size === "sm"
      ? "rounded-md px-2.5 py-1.5 text-xs gap-1.5"
      : "rounded-lg px-3 py-2 text-sm gap-2";

  const activeDescendantId =
    open && resolvedActiveIndex >= 0 && resolvedActiveIndex < options.length
      ? `${listboxId}-opt-${resolvedActiveIndex}`
      : undefined;

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={open ? listboxId : undefined}
        aria-activedescendant={activeDescendantId}
        onClick={() => (open ? closeMenu() : openMenu())}
        onKeyDown={handleTriggerKeyDown}
        className={`flex w-full items-center justify-between border border-(--border-subtle) bg-(--bg-elevated) text-left text-(--text-primary) transition hover:border-(--border-hover) focus:border-(--brand-teal-ink) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-teal-ink) ${sizeClasses}`}
      >
        <span className="flex min-w-0 items-center gap-2">
          {selectedOption?.icon}
          <span className="min-w-0 truncate">{selectedOption?.label ?? "Select…"}</span>
        </span>
        <ChevronDown
          className={`size-3.5 shrink-0 text-(--text-tertiary) transition-transform duration-150 ${
            open ? "rotate-180 text-(--brand-teal-ink)" : ""
          }`}
        />
      </button>

      {open && (
        <div
          ref={listRef}
          id={listboxId}
          role="listbox"
          aria-label={ariaLabel}
          style={menuStyle}
          className={`select-menu-popover fixed z-30 overflow-y-auto overscroll-contain rounded-xl border border-(--border-subtle) bg-(--bg-card) p-1.5 text-(--text-primary) shadow-xl ${
            openUpward ? "origin-bottom" : "origin-top"
          }`}
        >
          {options.map((opt, idx) => {
            const isSelected = opt.value === value;
            const isActive = idx === resolvedActiveIndex;
            return (
              <button
                key={opt.value}
                id={`${listboxId}-opt-${idx}`}
                type="button"
                role="option"
                tabIndex={-1}
                aria-selected={isSelected}
                disabled={opt.disabled}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => {
                  if (opt.disabled) {
                    return;
                  }
                  onChange(opt.value);
                  closeMenu(true);
                }}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left transition ${
                  size === "sm" ? "text-xs" : "text-sm"
                } ${
                  isSelected
                    ? "bg-(--brand-teal)/10 font-medium text-(--brand-teal-ink)"
                    : isActive
                      ? "bg-(--bg-hover) text-(--text-primary)"
                      : "text-(--text-primary) hover:bg-(--bg-hover)"
                } disabled:cursor-not-allowed disabled:opacity-40`}
              >
                <span className="flex min-w-0 flex-1 items-center gap-2">
                  {opt.icon}
                  <span className="min-w-0 flex-1 truncate">{opt.label}</span>
                </span>
                {isSelected && <Check className="size-3.5 shrink-0 text-(--brand-teal-ink)" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
