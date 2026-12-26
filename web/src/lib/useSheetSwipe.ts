import { useEffect, useRef } from "react";
import type { PointerEvent, RefObject } from "react";

const DISMISS_DISTANCE = 80;
const DISMISS_VELOCITY = 0.11;

function resetSheet(el: HTMLElement) {
  el.style.transition = "transform 300ms var(--ease-drawer)";
  el.style.transform = "";
  const cleanup = () => {
    el.style.transition = "";
    el.removeEventListener("transitionend", cleanup);
  };
  el.addEventListener("transitionend", cleanup);
}

/**
 * Mobile bottom-sheet swipe-to-dismiss gesture following Emil Kowalski's drag rules:
 * - Pointer capture + multi-touch protection (ignores extra pointers mid-drag)
 * - Direct element.style.transform updates (never CSS variables on parent)
 * - Upward boundary damping instead of a hard stop
 * - Momentum-based dismissal (velocity > 0.11 px/ms or distance >= 80px)
 */
export function useSheetSwipe(sheetRef: RefObject<HTMLElement | null>, onDismiss: () => void) {
  const activePointerId = useRef<number | null>(null);
  const startY = useRef(0);
  const startTime = useRef(0);
  const currentDelta = useRef(0);
  const dismissTimer = useRef<number | null>(null);

  useEffect(() => {
    const handleBlur = () => {
      if (activePointerId.current === null) {
        return;
      }
      activePointerId.current = null;
      const sheet = sheetRef.current;
      if (sheet) {
        resetSheet(sheet);
      }
    };
    window.addEventListener("blur", handleBlur);
    return () => {
      window.removeEventListener("blur", handleBlur);
      if (dismissTimer.current !== null) {
        window.clearTimeout(dismissTimer.current);
      }
    };
  }, [sheetRef]);

  const onPointerDown = (e: PointerEvent<HTMLElement>) => {
    if (activePointerId.current !== null) {
      return;
    }
    if (e.button !== 0 && e.pointerType === "mouse") {
      return;
    }
    const sheet = sheetRef.current;
    if (!sheet) {
      return;
    }

    activePointerId.current = e.pointerId;
    startY.current = e.clientY;
    startTime.current = Date.now();
    currentDelta.current = 0;

    e.currentTarget.setPointerCapture?.(e.pointerId);
    sheet.style.transition = "none";
  };

  const onPointerMove = (e: PointerEvent<HTMLElement>) => {
    if (activePointerId.current !== e.pointerId) {
      return;
    }
    const sheet = sheetRef.current;
    if (!sheet) {
      return;
    }

    const rawDelta = e.clientY - startY.current;
    // Damping when dragging upward past natural top boundary
    const delta = rawDelta < 0 ? rawDelta * 0.25 : rawDelta;
    currentDelta.current = delta;
    sheet.style.transform = `translateY(${delta}px)`;
  };

  const finishDrag = (e: PointerEvent<HTMLElement>, cancelled: boolean) => {
    if (activePointerId.current !== e.pointerId) {
      return;
    }
    activePointerId.current = null;
    e.currentTarget.releasePointerCapture?.(e.pointerId);

    const sheet = sheetRef.current;
    if (!sheet) {
      return;
    }

    const delta = currentDelta.current;
    const elapsed = Math.max(1, Date.now() - startTime.current);
    const velocity = delta / elapsed;

    if (!cancelled && delta > 0 && (delta >= DISMISS_DISTANCE || velocity > DISMISS_VELOCITY)) {
      sheet.style.transition = "transform 220ms var(--ease-drawer)";
      sheet.style.transform = "translateY(100%)";
      if (dismissTimer.current !== null) {
        window.clearTimeout(dismissTimer.current);
      }
      dismissTimer.current = window.setTimeout(() => {
        dismissTimer.current = null;
        sheet.style.transition = "";
        sheet.style.transform = "";
        onDismiss();
      }, 200);
    } else {
      resetSheet(sheet);
    }
  };

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp: (e: PointerEvent<HTMLElement>) => finishDrag(e, false),
    onPointerCancel: (e: PointerEvent<HTMLElement>) => finishDrag(e, true),
    onLostPointerCapture: (e: PointerEvent<HTMLElement>) => finishDrag(e, true),
  };
}
