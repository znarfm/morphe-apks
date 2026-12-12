import { useEffect, useState } from "react";

export type ColorScheme = "dark" | "light";
type ColorSchemeOverride = ColorScheme | null;

const COLOR_SCHEME_STORAGE_KEY = "color-scheme";

function getSystemScheme(): ColorScheme {
  if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  return "dark";
}

function getInitialOverride(): ColorSchemeOverride {
  try {
    const saved = localStorage.getItem(COLOR_SCHEME_STORAGE_KEY);
    if (saved === "light" || saved === "dark") {
      return saved;
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

function syncColorSchemeMeta(override: ColorSchemeOverride): void {
  if (typeof document === "undefined") {
    return;
  }
  let meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (!meta) {
    meta = document.createElement("meta");
    meta.name = "color-scheme";
    document.head.append(meta);
  }
  meta.content = override ?? "light dark";

  const themeMetas = document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]');
  for (const el of themeMetas) {
    if (override === "dark") {
      el.content = "#18181b";
    } else if (override === "light") {
      el.content = "#ffffff";
    } else {
      el.content = el.media.includes("dark") ? "#18181b" : "#ffffff";
    }
  }
}

export function useTheme() {
  const [schemeOverride, setSchemeOverride] = useState<ColorSchemeOverride>(getInitialOverride);
  const [systemScheme, setSystemScheme] = useState<ColorScheme>(getSystemScheme);
  const theme: ColorScheme = schemeOverride ?? systemScheme;

  useEffect(() => {
    syncColorSchemeMeta(schemeOverride);
  }, [schemeOverride]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }
    const mq =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-color-scheme: dark)")
        : null;
    const handleMediaChange = (e: MediaQueryListEvent) => {
      setSystemScheme(e.matches ? "dark" : "light");
    };
    const handleStorage = (e: StorageEvent) => {
      if (e.key === COLOR_SCHEME_STORAGE_KEY) {
        setSchemeOverride(e.newValue === "light" || e.newValue === "dark" ? e.newValue : null);
      }
    };
    mq?.addEventListener("change", handleMediaChange);
    window.addEventListener("storage", handleStorage);
    return () => {
      mq?.removeEventListener("change", handleMediaChange);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  const toggleTheme = () => {
    const target: ColorScheme = theme === "dark" ? "light" : "dark";
    const nextOverride: ColorSchemeOverride = target === systemScheme ? null : target;
    setSchemeOverride(nextOverride);
    try {
      if (nextOverride) {
        localStorage.setItem(COLOR_SCHEME_STORAGE_KEY, nextOverride);
      } else {
        localStorage.removeItem(COLOR_SCHEME_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  };

  return { theme, toggleTheme };
}
