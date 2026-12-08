import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { useSheetSwipe } from "../lib/useSheetSwipe";

declare module "react" {
  interface DialogHTMLAttributes<T> {
    closedby?: "any" | "closerequest" | "none";
  }
}

interface ModalSheetProps {
  onClose: () => void;
  labelledBy?: string;
  describedBy?: string;
  className?: string;
  children: ReactNode | ((swipeHandlers: ReturnType<typeof useSheetSwipe>) => ReactNode);
}

export function ModalSheet({
  onClose,
  labelledBy,
  describedBy,
  className = "max-w-md",
  children,
}: ModalSheetProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const swipeHandlers = useSheetSwipe(dialogRef, onClose);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }

    if (!dialog.open) {
      if (typeof dialog.showModal === "function") {
        dialog.showModal();
      } else {
        dialog.setAttribute("open", "");
      }
    }

    if (typeof HTMLDialogElement !== "undefined" && !("closedBy" in HTMLDialogElement.prototype)) {
      const handleBackdropClick = (event: MouseEvent) => {
        if (event.target !== dialog) {
          return;
        }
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
      closedby="any"
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      onClose={onClose}
      className={`app-modal m-auto overflow-hidden rounded-2xl border border-(--border-subtle) bg-(--bg-card) p-0 text-(--text-primary) shadow-2xl ${className}`}
    >
      <div
        {...swipeHandlers}
        className="sheet-handle flex shrink-0 justify-center pt-3 pb-1 sm:hidden"
        aria-hidden="true"
      >
        <div className="h-1 w-10 rounded-full bg-(--border-hover)" />
      </div>
      {typeof children === "function" ? children(swipeHandlers) : children}
    </dialog>
  );
}
