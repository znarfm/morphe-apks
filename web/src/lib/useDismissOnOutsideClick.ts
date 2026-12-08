import { useEffect } from "react";
import type { RefObject } from "react";

function isNode(target: EventTarget | null): target is Node {
  return target !== null && "nodeType" in target;
}

/**
 * Dismisses a popover/menu when clicking outside `rootRef` or pressing Escape.
 */
export function useDismissOnOutsideClick(
  open: boolean,
  rootRef: RefObject<HTMLElement | null>,
  onDismiss: (viaEscape: boolean) => void,
) {
  useEffect(() => {
    if (!open) {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      if (!isNode(event.target) || !rootRef.current?.contains(event.target)) {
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
  }, [open, rootRef, onDismiss]);
}
