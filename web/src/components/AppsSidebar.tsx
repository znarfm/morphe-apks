import { useCallback, useEffect, useRef, useState } from "react";
import { Plus } from "lucide-react";
import type { AppConfig } from "../types";
import { loadAddAppModal, prefetchOnHover } from "../lib/lazyComponents";
import { AppIcon } from "./Icons";

interface AppsSidebarProps {
  apps: Array<AppConfig>;
  selectedAppId: string | undefined;
  onSelectApp: (appId: string) => void;
  onOpenAddModal: () => void;
}

export function AppsSidebar({
  apps,
  selectedAppId,
  onSelectApp,
  onOpenAddModal,
}: AppsSidebarProps) {
  const listRef = useRef<HTMLUListElement>(null);
  const [scrollFade, setScrollFade] = useState({ left: false, right: false });

  const updateScrollFade = useCallback(() => {
    const el = listRef.current;
    if (!el) {
      return;
    }
    const left = el.scrollLeft > 2;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
    setScrollFade((prev) => (prev.left === left && prev.right === right ? prev : { left, right }));
  }, []);

  useEffect(() => {
    const el = listRef.current;
    if (!el) {
      return;
    }
    updateScrollFade();
    el.addEventListener("scroll", updateScrollFade, { passive: true });
    let observer: ResizeObserver | undefined;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(updateScrollFade);
      observer.observe(el);
    }
    window.addEventListener("resize", updateScrollFade);
    return () => {
      el.removeEventListener("scroll", updateScrollFade);
      observer?.disconnect();
      window.removeEventListener("resize", updateScrollFade);
    };
  }, [apps.length, updateScrollFade]);

  return (
    <aside
      aria-label="Configured apps"
      className="min-w-0 space-y-3 lg:sticky lg:top-20 lg:col-span-3 lg:max-h-[calc(100dvh-6rem)] lg:self-start lg:overflow-y-auto lg:overscroll-contain"
    >
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-semibold tracking-wider text-(--text-tertiary) uppercase">
          Configured Apps
        </h2>
        <button
          id="add-app-btn"
          type="button"
          {...prefetchOnHover(loadAddAppModal)}
          onClick={onOpenAddModal}
          className="inline-flex min-h-8 items-center gap-1 rounded-full bg-(--brand-teal)/15 px-3 py-1.5 text-xs font-medium text-(--brand-teal-ink) transition hover:bg-(--brand-teal)/25 sm:min-h-0 sm:px-2.5 sm:py-1"
        >
          <Plus className="size-3.5" />
          Add App
        </button>
      </div>

      {apps.length === 0 ? (
        <div className="rounded-xl border border-dashed border-(--border-subtle) bg-(--bg-card) p-4 text-xs text-(--text-tertiary)">
          No apps configured yet. Click <strong className="text-(--text-primary)">Add App</strong>{" "}
          or pick one from <strong className="text-(--text-primary)">Sources &amp; Catalog</strong>.
        </div>
      ) : (
        <div className="relative overflow-hidden">
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-y-0 left-0 z-10 w-8 bg-linear-to-r from-(--bg-page) to-transparent transition-opacity duration-150 lg:hidden ${
              scrollFade.left ? "opacity-100" : "opacity-0"
            }`}
          />
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-y-0 right-0 z-10 w-8 bg-linear-to-l from-(--bg-page) to-transparent transition-opacity duration-150 lg:hidden ${
              scrollFade.right ? "opacity-100" : "opacity-0"
            }`}
          />
          <ul
            ref={listRef}
            className="no-scrollbar flex snap-x snap-mandatory gap-2 overflow-x-auto pb-1 lg:block lg:space-y-2 lg:overflow-visible lg:pb-0"
          >
            {apps.map((app) => {
              const isSelected = selectedAppId === app.id;
              return (
                <li key={app.id} className="w-44 shrink-0 snap-start sm:w-48 lg:w-full">
                  <button
                    type="button"
                    aria-current={isSelected ? "true" : undefined}
                    onClick={() => onSelectApp(app.id)}
                    className={`relative flex w-full items-center justify-between gap-2.5 rounded-xl border px-3 py-2.5 text-left text-sm transition ${
                      isSelected
                        ? "border-(--brand-teal)/60 bg-(--brand-teal)/10 text-(--text-primary)"
                        : "border-(--border-subtle) bg-(--bg-card) text-(--text-secondary) hover:border-(--border-hover)"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <AppIcon
                        packageName={app.packageName}
                        appName={app.appName || app.id}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="truncate font-medium">{app.appName || app.id}</div>
                        <div className="truncate font-mono text-[11px] text-(--text-tertiary)">
                          {app.packageName || "no package"}
                        </div>
                      </div>
                    </div>
                    <span
                      aria-hidden="true"
                      className={`ml-1 size-2 shrink-0 rounded-full ${
                        app.enabled ? "bg-(--brand-teal)" : "bg-(--text-tertiary)"
                      }`}
                      title={app.enabled ? "Enabled" : "Disabled"}
                    />
                    <span className="sr-only">{app.enabled ? "Enabled" : "Disabled"}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </aside>
  );
}
