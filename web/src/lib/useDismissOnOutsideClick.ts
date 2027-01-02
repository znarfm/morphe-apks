import { useEffect } from "react";
import type { RefObject } from "react";

function isNode(target: EventTarget | null): target is Node {
  return target !== null && "nodeType" in target;
}

/**
 * Dismisses a popover/menu when clicking outside `rootRef` (and optional `floatingRef`) or pressing Escape.
 */
export function useDismissOnOutsideClick(
  open: boolean,
  rootRef: RefObject<HTMLElement | null>,
  onDismiss: (viaEscape: boolean) => void,
  floatingRef?: RefObject<HTMLElement | null>,
) {
  useEffect(() => {
    if (!open) {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      if (!isNode(event.target)) {
        onDismiss(false);
        return;
      }
      const insideRoot = rootRef.current?.contains(event.target) ?? false;
      const insideFloating = floatingRef?.current?.contains(event.target) ?? false;
      if (!insideRoot && !insideFloating) {
        onDismiss(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onDismiss(true);
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, rootRef, onDismiss, floatingRef]);
}
