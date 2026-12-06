import { useEffect, useId, useRef } from "react";
import { AlertTriangle, X } from "lucide-react";
import { useSheetSwipe } from "../lib/useSheetSwipe";

interface ConfirmDialogProps {
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  destructive = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();
  const swipeHandlers = useSheetSwipe(dialogRef, onCancel);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (!dialog.open) {
      if (typeof dialog.showModal === "function") {
        dialog.showModal();
      } else {
        dialog.setAttribute("open", "");
      }
    }

    if (typeof HTMLDialogElement !== "undefined" && !("closedBy" in HTMLDialogElement.prototype)) {
      const handleBackdropClick = (event: MouseEvent) => {
        if (event.target !== dialog) return;
        const rect = dialog.getBoundingClientRect();
        const inside =
          rect.top <= event.clientY &&
          event.clientY <= rect.top + rect.height &&
          rect.left <= event.clientX &&
          event.clientX <= rect.left + rect.width;
        if (!inside) {
          dialog.close();
        }
      };
      dialog.addEventListener("click", handleBackdropClick);
      return () => dialog.removeEventListener("click", handleBackdropClick);
    }
  }, []);

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby={titleId}
      aria-describedby={descId}
      onClose={onCancel}
      className="app-modal m-auto w-[calc(100%-2rem)] max-w-md overflow-hidden rounded-2xl border border-(--border-subtle) bg-(--bg-card) p-0 text-(--text-primary) shadow-2xl"
    >
      <div
        {...swipeHandlers}
        className="sheet-handle flex justify-center pt-3 pb-1 sm:hidden"
        aria-hidden="true"
      >
        <div className="h-1 w-10 rounded-full bg-(--border-hover)" />
      </div>
      <div className="p-5 pt-3 sm:pt-5">
        <div className="flex items-start gap-3">
          {destructive && (
            <div className="flex size-9 shrink-0 items-center justify-center rounded-full border border-rose-500/30 bg-rose-500/10 text-(--text-danger)">
              <AlertTriangle className="size-4" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-base font-semibold text-(--text-primary)">
              {title}
            </h2>
            <p id={descId} className="mt-1 text-sm text-(--text-secondary)">
              {description}
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close"
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-full border border-(--border-subtle) bg-(--bg-page) text-(--text-secondary) hover:text-(--text-primary)"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-(--border-subtle) bg-(--bg-elevated) px-4 py-2 text-sm font-medium text-(--text-primary) hover:border-(--border-hover)"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={
              destructive
                ? "rounded-lg border border-rose-500/40 bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-500"
                : "rounded-lg bg-(--brand-teal) px-4 py-2 text-sm font-semibold text-(--bg-page) hover:opacity-90"
            }
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}
