import { HelpCircle } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

interface FieldHelpProps {
  label: string;
  text: string;
}

function isNode(target: EventTarget | null): target is Node {
  return target !== null && "nodeType" in target;
}

export function FieldHelp({ label, text }: FieldHelpProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLSpanElement>(null);
  const tooltipId = useId();

  useEffect(() => {
    if (!open) {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      if (!isNode(event.target) || !rootRef.current?.contains(event.target)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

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
        className="inline-flex size-4 items-center justify-center rounded-full text-(--text-tertiary) transition hover:text-(--brand-teal) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-teal)"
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
