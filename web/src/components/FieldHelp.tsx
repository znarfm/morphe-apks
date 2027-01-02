import { HelpCircle } from "lucide-react";
import { useCallback, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useDismissOnOutsideClick } from "../lib/useDismissOnOutsideClick";
import { useFloatingPosition } from "../lib/useFloatingPosition";

const TOOLTIP_OFFSET = 6;

interface FieldHelpProps {
  label: string;
  text: string;
}

export function FieldHelp({ label, text }: FieldHelpProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLSpanElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const tooltipRef = useRef<HTMLSpanElement>(null);
  const tooltipId = useId();

  const handleDismiss = useCallback(() => {
    setOpen(false);
  }, []);

  useDismissOnOutsideClick(open, rootRef, handleDismiss, tooltipRef);

  const { style: tooltipStyle, portalTarget } = useFloatingPosition({
    open,
    triggerRef: buttonRef,
    floatingRef: tooltipRef,
    offset: TOOLTIP_OFFSET,
    align: "center",
    placement: "top",
    defaultWidth: 240,
    defaultHeight: 64,
  });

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

      {open &&
        portalTarget &&
        createPortal(
          <span
            ref={tooltipRef}
            id={tooltipId}
            role="tooltip"
            style={tooltipStyle}
            className="select-menu-popover fixed z-30 w-60 rounded-lg border border-(--border-subtle) bg-(--bg-card) px-2.5 py-2 text-[11px] leading-relaxed font-normal tracking-normal text-(--text-secondary) normal-case shadow-xl"
          >
            {text}
          </span>,
          portalTarget,
        )}
    </span>
  );
}
