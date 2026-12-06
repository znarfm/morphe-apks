import { useEffect, useId, useMemo, useRef, useState } from "react";
import { LayoutGrid, Package, Plus, Search, X } from "lucide-react";
import type { Catalog, CatalogApp, CatalogSource } from "../types";
import { aggregateCatalogApps } from "../lib/catalogHelpers";
import { AppIcon, BundleIcon } from "./Icons";
import { useSheetSwipe } from "../lib/useSheetSwipe";

interface AddAppModalProps {
  catalog: Catalog | null;
  onSelectFromCatalog: (source: CatalogSource, app: CatalogApp) => void;
  onAddBlankApp: () => void;
  onClose: () => void;
}

type PickerView = "apps" | "bundles";

export function AddAppModal({
  catalog,
  onSelectFromCatalog,
  onAddBlankApp,
  onClose,
}: AddAppModalProps) {
  const [view, setView] = useState<PickerView>("apps");
  const [query, setQuery] = useState("");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const normalizedQuery = query.trim().toLowerCase();
  const swipeHandlers = useSheetSwipe(dialogRef, onClose);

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
        const isDialogContent =
          rect.top <= event.clientY &&
          event.clientY <= rect.top + rect.height &&
          rect.left <= event.clientX &&
          event.clientX <= rect.left + rect.width;
        if (!isDialogContent) {
          dialog.close();
        }
      };
      dialog.addEventListener("click", handleBackdropClick);
      return () => dialog.removeEventListener("click", handleBackdropClick);
    }
  }, []);

  const aggregatedApps = useMemo(
    () => aggregateCatalogApps(catalog, normalizedQuery),
    [catalog, normalizedQuery],
  );

  const filteredSources = useMemo(() => {
    if (!catalog) return [];
    if (!normalizedQuery) return catalog.sources;
    return catalog.sources
      .map((s) => {
        const sourceMatches =
          s.name.toLowerCase().includes(normalizedQuery) ||
          s.url.toLowerCase().includes(normalizedQuery);
        const matchingApps = sourceMatches
          ? s.apps
          : s.apps.filter(
              (a) =>
                a.appName.toLowerCase().includes(normalizedQuery) ||
                a.packageName.toLowerCase().includes(normalizedQuery),
            );
        return { ...s, apps: matchingApps };
      })
      .filter((s) => s.apps.length > 0);
  }, [catalog, normalizedQuery]);

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby={titleId}
      onClose={onClose}
      className="app-modal m-auto max-h-[82dvh] w-[calc(100%-1rem)] max-w-3xl overflow-hidden rounded-2xl border border-(--border-subtle) bg-(--bg-card) p-0 text-(--text-primary) shadow-2xl sm:w-[calc(100%-2rem)]"
    >
      <div className="flex max-h-[82dvh] flex-col overflow-hidden">
        <div
          {...swipeHandlers}
          className="sheet-handle flex shrink-0 justify-center pt-3 pb-1 sm:hidden"
          aria-hidden="true"
        >
          <div className="h-1 w-10 rounded-full bg-(--border-hover)" />
        </div>
        <div
          {...swipeHandlers}
          className="sheet-handle flex items-center justify-between gap-3 border-b border-(--border-subtle) px-5 py-3 sm:py-4"
        >
          <div>
            <h2 id={titleId} className="text-base font-semibold text-(--text-primary)">
              Add App
            </h2>
            <p className="text-xs text-(--text-tertiary)">
              Pick an app from indexed patch bundles or create a blank custom entry.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex size-8 items-center justify-center rounded-full border border-(--border-subtle) bg-(--bg-page) text-(--text-secondary) transition hover:text-(--text-primary)"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-(--border-subtle) bg-(--bg-page)/50 px-5 py-3">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-(--text-tertiary)" />
            <input
              type="search"
              enterKeyHint="search"
              autoFocus
              aria-label="Search apps, package names, or bundles"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search apps, package names, or bundles..."
              className="w-full rounded-full border border-(--border-subtle) bg-(--bg-elevated) py-1.5 pr-3 pl-8 text-xs text-(--text-primary) placeholder:text-(--text-tertiary) focus:border-(--brand-teal) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-teal)"
            />
          </div>

          <div className="inline-flex items-center gap-1.5" role="group" aria-label="Catalog view">
            <button
              type="button"
              aria-pressed={view === "apps"}
              onClick={() => setView("apps")}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                view === "apps"
                  ? "border-(--brand-teal)/50 bg-(--brand-teal)/15 text-(--brand-teal)"
                  : "border-(--border-subtle) bg-(--bg-page) text-(--text-tertiary) hover:text-(--text-primary)"
              }`}
            >
              <LayoutGrid className="size-3.5" />
              Apps
            </button>
            <button
              type="button"
              aria-pressed={view === "bundles"}
              onClick={() => setView("bundles")}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                view === "bundles"
                  ? "border-(--brand-teal)/50 bg-(--brand-teal)/15 text-(--brand-teal)"
                  : "border-(--border-subtle) bg-(--bg-page) text-(--text-tertiary) hover:text-(--text-primary)"
              }`}
            >
              <Package className="size-3.5" />
              Bundles
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5">
          {!catalog || catalog.sources.length === 0 ? (
            <div className="rounded-xl border border-dashed border-(--border-subtle) bg-(--bg-surface) p-8 text-center text-sm text-(--text-tertiary)">
              No catalog loaded yet. Create a blank custom app below or import{" "}
              <code className="text-(--brand-teal)">catalog.json</code>.
            </div>
          ) : view === "apps" ? (
            aggregatedApps.length > 0 ? (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {aggregatedApps.map((item) => {
                  const primary = item.entries[0];
                  return (
                    <div
                      key={item.packageName}
                      className="flex flex-col justify-between gap-2.5 rounded-xl border border-(--border-subtle) bg-(--bg-page) p-3 transition hover:border-(--brand-teal)/50"
                    >
                      <div className="flex items-center justify-between gap-2.5">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <AppIcon
                            packageName={item.packageName}
                            appName={item.appName}
                            size="md"
                          />
                          <div className="min-w-0">
                            <div className="truncate text-sm font-medium text-(--text-primary)">
                              {item.appName}
                            </div>
                            <div className="truncate font-mono text-[11px] text-(--text-tertiary)">
                              {item.packageName}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            onSelectFromCatalog(primary.source, primary.app);
                            onClose();
                          }}
                          title={`Add ${item.appName} (${primary.source.name})`}
                          aria-label={`Add ${item.appName} (${primary.source.name})`}
                          className="inline-flex size-7 shrink-0 items-center justify-center rounded-full border border-(--border-subtle) bg-(--bg-card) text-(--text-tertiary) transition hover:border-(--brand-teal)/60 hover:text-(--brand-teal)"
                        >
                          <Plus className="size-3.5" />
                        </button>
                      </div>

                      {item.entries.length > 1 && (
                        <div className="flex flex-wrap gap-1 border-t border-(--border-subtle) pt-2">
                          {item.entries.map(({ source, app }) => (
                            <button
                              key={`${source.id}-${source.prerelease}`}
                              type="button"
                              onClick={() => {
                                onSelectFromCatalog(source, app);
                                onClose();
                              }}
                              className="inline-flex items-center gap-1 rounded-full border border-(--border-subtle) bg-(--bg-card) px-2 py-0.5 text-[11px] text-(--text-secondary) transition hover:border-(--brand-teal)/60 hover:text-(--brand-teal)"
                            >
                              <Plus className="size-2.5" />
                              {source.name}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-(--border-subtle) bg-(--bg-surface) p-6 text-center text-sm text-(--text-tertiary)">
                No apps match &ldquo;{query}&rdquo;.
              </div>
            )
          ) : filteredSources.length > 0 ? (
            <div className="space-y-4">
              {filteredSources.map((source) => (
                <div
                  key={`${source.id}-${source.prerelease}`}
                  className="rounded-xl border border-(--border-subtle) bg-(--bg-page) p-3.5"
                >
                  <div className="mb-2.5 flex items-center gap-2.5">
                    <BundleIcon sourceUrl={source.url} name={source.name} className="size-7" />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-(--text-primary)">
                        {source.name}
                      </div>
                      <div className="truncate text-[11px] text-(--text-tertiary)">
                        {source.url}
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {source.apps.map((app) => (
                      <button
                        key={app.packageName}
                        type="button"
                        onClick={() => {
                          onSelectFromCatalog(source, app);
                          onClose();
                        }}
                        className="group flex items-center justify-between gap-2.5 rounded-lg border border-(--border-subtle) bg-(--bg-card) p-2.5 text-left transition hover:border-(--brand-teal)/60"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <AppIcon packageName={app.packageName} appName={app.appName} size="sm" />
                          <div className="min-w-0">
                            <div className="truncate text-xs font-medium text-(--text-primary)">
                              {app.appName}
                            </div>
                            <div className="truncate font-mono text-[10px] text-(--text-tertiary)">
                              {app.packageName}
                            </div>
                          </div>
                        </div>
                        <Plus className="size-3.5 shrink-0 text-(--text-tertiary) group-hover:text-(--brand-teal)" />
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-(--border-subtle) bg-(--bg-surface) p-6 text-center text-sm text-(--text-tertiary)">
              No bundles match &ldquo;{query}&rdquo;.
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-(--border-subtle) bg-(--bg-page)/60 px-5 py-3">
          <span className="text-xs text-(--text-tertiary)">
            Don&apos;t see your app in the catalog?
          </span>
          <button
            type="button"
            onClick={() => {
              onAddBlankApp();
              onClose();
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-(--border-subtle) bg-(--bg-card) px-3.5 py-1.5 text-xs font-medium text-(--text-primary) transition hover:border-(--brand-teal)/60 hover:text-(--brand-teal)"
          >
            <Plus className="size-3.5" />
            Create blank custom app
          </button>
        </div>
      </div>
    </dialog>
  );
}
