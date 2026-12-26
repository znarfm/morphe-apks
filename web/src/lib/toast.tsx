import { useEffect, useState } from "react";
import type { ComponentType } from "react";
import type { ToasterProps, toast as sonnerToast } from "sonner";
import type { ColorScheme } from "./useTheme";

type ToastApi = typeof sonnerToast;
type ToasterComponent = ComponentType<ToasterProps>;

let toastApi: ToastApi | null = null;
let ToasterComponent: ToasterComponent | null = null;
let sonnerPromise: Promise<void> | null = null;
let hostMounted = false;
const pending: Array<(api: ToastApi) => void> = [];
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) {
    listener();
  }
}

function loadSonner(): Promise<void> {
  if (toastApi && ToasterComponent) {
    return Promise.resolve();
  }
  if (!sonnerPromise) {
    sonnerPromise = import("sonner")
      .then((mod) => {
        toastApi = mod.toast;
        ToasterComponent = mod.Toaster;
        notify();
      })
      .catch((error: unknown) => {
        sonnerPromise = null;
        throw error;
      });
  }
  return sonnerPromise;
}

function flushPending(api: ToastApi) {
  while (pending.length > 0) {
    const call = pending.shift();
    call?.(api);
  }
}

function dispatch(call: (api: ToastApi) => void) {
  if (toastApi && hostMounted) {
    call(toastApi);
    return;
  }
  pending.push(call);
  void loadSonner().catch(() => {
    pending.length = 0;
  });
}

export const toast = {
  success: (...args: Parameters<ToastApi["success"]>) => {
    dispatch((api) => {
      api.success(...args);
    });
  },
  error: (...args: Parameters<ToastApi["error"]>) => {
    dispatch((api) => {
      api.error(...args);
    });
  },
};

export function ToastHost({ theme }: { theme: ColorScheme }) {
  const [ready, setReady] = useState(() => Boolean(toastApi && ToasterComponent));

  useEffect(() => {
    const onChange = () => {
      setReady(Boolean(toastApi && ToasterComponent));
    };
    listeners.add(onChange);
    onChange();
    return () => {
      listeners.delete(onChange);
      hostMounted = false;
    };
  }, []);

  useEffect(() => {
    if (!ready || !toastApi) {
      return;
    }
    hostMounted = true;
    flushPending(toastApi);
  }, [ready]);

  if (!ready || !ToasterComponent) {
    return null;
  }
  const Toaster = ToasterComponent;
  return (
    <Toaster
      theme={theme}
      position="bottom-right"
      mobileOffset={{ bottom: "calc(4.5rem + env(safe-area-inset-bottom, 0px))" }}
      richColors
      closeButton
    />
  );
}
