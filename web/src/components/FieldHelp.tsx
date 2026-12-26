import { HelpCircle } from "lucide-react";
import { useCallback, useId, useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { useDismissOnOutsideClick } from "../lib/useDismissOnOutsideClick";

const VIEWPORT_PADDING = 12;
const TOOLTIP_OFFSET = 6;

interface FieldHelpProps {
  label: string;
  text: string;
}

export function FieldHelp({ label, text }: FieldHelpProps) {
  const [open, setOpen] = useState(false);
  const [tooltipStyle, setTooltipStyle] = useState<CSSProperties | undefined>(undefined);
  const rootRef = useRef<HTMLSpanElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const tooltipRef = useRef<HTMLSpanElement>(null);
  const tooltipId = useId();

  const handleDismiss = useCallback(() => {
    setOpen(false);
  }, []);

  useDismissOnOutsideClick(open, rootRef, handleDismiss);

  const updatePosition = useCallback(() => {
    const trigger = buttonRef.current;
    const tip = tooltipRef.current;
    if (!trigger) {
      return;
    }
    const rect = trigger.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const availableWidth = Math.max(160, viewportWidth - VIEWPORT_PADDING * 2);
    const width = tip ? Math.min(tip.offsetWidth, availableWidth) : Math.min(240, availableWidth);
    const centeredLeft = rect.left + rect.width / 2 - width / 2;
    const maxLeft = viewportWidth - VIEWPORT_PADDING - width;
    const tipHeight = tip?.offsetHeight ?? 64;
    const placeBelow = rect.top - tipHeight - TOOLTIP_OFFSET < VIEWPORT_PADDING;

    const style: CSSProperties = {
      left: `${Math.max(VIEWPORT_PADDING, Math.min(centeredLeft, maxLeft))}px`,
      maxWidth: `${availableWidth}px`,
    };
    if (placeBelow) {
      style.top = `${Math.min(viewportHeight - VIEWPORT_PADDING, rect.bottom + TOOLTIP_OFFSET)}px`;
    } else {
      style.bottom = `${Math.max(VIEWPORT_PADDING, viewportHeight - rect.top + TOOLTIP_OFFSET)}px`;
    }
    setTooltipStyle(style);
  }, []);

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

  return (
    <span
      ref={rootRef}
      className="relative inline-flex items-center"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-label={`About ${label}`}
        aria-describedby={open ? tooltipId : undefined}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        onFocus={() => setOpen(true)}
        onBlur={(e) => {
          if (!rootRef.current?.contains(e.relatedTarget)) {
            setOpen(false);
          }
        }}
        className="inline-flex size-6 items-center justify-center rounded-full text-(--text-tertiary) transition hover:text-(--brand-teal-ink) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-teal-ink)"
      >
        <HelpCircle className="size-3.5" />
      </button>

      {open && (
        <span
          ref={tooltipRef}
          id={tooltipId}
          role="tooltip"
          style={tooltipStyle}
          className="select-menu-popover fixed z-30 w-60 rounded-lg border border-(--border-subtle) bg-(--bg-card) px-2.5 py-2 text-[11px] leading-relaxed font-normal tracking-normal text-(--text-secondary) normal-case shadow-xl"
        >
          {text}
        </span>
      )}
    </span>
  );
}
