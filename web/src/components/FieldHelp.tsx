import { HelpCircle } from "lucide-react";
import { useCallback, useId, useRef, useState } from "react";
import { useDismissOnOutsideClick } from "../lib/useDismissOnOutsideClick";

interface FieldHelpProps {
  label: string;
  text: string;
}

export function FieldHelp({ label, text }: FieldHelpProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLSpanElement>(null);
  const tooltipId = useId();

  const handleDismiss = useCallback(() => {
    setOpen(false);
  }, []);

  useDismissOnOutsideClick(open, rootRef, handleDismiss);

  return (
    <span
      ref={rootRef}
      className="relative inline-flex items-center"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-label={`About ${label}`}
        aria-expanded={open}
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
          id={tooltipId}
          role="tooltip"
          className="select-menu-popover pointer-events-none absolute bottom-full left-1/2 z-30 mb-1.5 w-60 max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-lg border border-(--border-subtle) bg-(--bg-card) px-2.5 py-2 text-[11px] leading-relaxed font-normal tracking-normal text-(--text-secondary) normal-case shadow-xl"
        >
          {text}
        </span>
      )}
    </span>
  );
}
