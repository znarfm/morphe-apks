import { useMemo, useState } from "react";
import { LayoutGrid, Package, Plus, Search, X } from "lucide-react";
import type { Catalog, CatalogApp, CatalogSource } from "../types";
import { AppIcon, BundleIcon } from "./Icons";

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
  const normalizedQuery = query.trim().toLowerCase();

  const aggregatedApps = useMemo(() => {
    if (!catalog) return [];
    const byPkg = new Map<
      string,
      { packageName: string; appName: string; entries: Array<{ source: CatalogSource; app: CatalogApp }> }
    >();
    for (const source of catalog.sources) {
      for (const app of source.apps) {
        const existing = byPkg.get(app.packageName);
        if (existing) {
          existing.entries.push({ source, app });
        } else {
          byPkg.set(app.packageName, {
            packageName: app.packageName,
            appName: app.appName,
            entries: [{ source, app }],
          });
        }
      }
    }
    const list = Array.from(byPkg.values()).sort((a, b) => a.appName.localeCompare(b.appName));
    if (!normalizedQuery) return list;
    return list.filter(
      (item) =>
        item.appName.toLowerCase().includes(normalizedQuery) ||
        item.packageName.toLowerCase().includes(normalizedQuery) ||
        item.entries.some((e) => e.source.name.toLowerCase().includes(normalizedQuery)),
    );
  }, [catalog, normalizedQuery]);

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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Add App"
      onClick={onClose}
    >
      <div
        className="flex max-h-[82vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">Add App</h2>
            <p className="text-xs text-[var(--text-tertiary)]">
              Pick an app from indexed patch bundles or create a blank custom entry.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-page)]/50 px-5 py-3">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-tertiary)]" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search apps, package names, or bundles..."
              className="w-full rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-1.5 pr-3 pl-8 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:border-[var(--brand-teal)] focus:outline-none"
            />
          </div>

          <div className="inline-flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setView("apps")}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                view === "apps"
                  ? "border-[var(--brand-teal)]/50 bg-[var(--brand-teal)]/15 text-[var(--brand-teal)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-tertiary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Apps
            </button>
            <button
              type="button"
              onClick={() => setView("bundles")}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                view === "bundles"
                  ? "border-[var(--brand-teal)]/50 bg-[var(--brand-teal)]/15 text-[var(--brand-teal)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-tertiary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Package className="h-3.5 w-3.5" />
              Bundles
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {!catalog || catalog.sources.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center text-sm text-[var(--text-tertiary)]">
              No catalog loaded yet. Create a blank custom app below or import{" "}
              <code className="text-[var(--brand-teal)]">catalog.json</code>.
            </div>
          ) : view === "apps" ? (
            aggregatedApps.length > 0 ? (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {aggregatedApps.map((item) => {
                  const primary = item.entries[0];
                  return (
                    <div
                      key={item.packageName}
                      className="flex flex-col justify-between gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3 transition hover:border-[var(--brand-teal)]/50"
                    >
                      <div className="flex items-center justify-between gap-2.5">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <AppIcon
                            packageName={item.packageName}
                            appName={item.appName}
                            size="md"
                          />
                          <div className="min-w-0">
                            <div className="truncate text-sm font-medium text-[var(--text-primary)]">
                              {item.appName}
                            </div>
                            <div className="truncate font-mono text-[11px] text-[var(--text-tertiary)]">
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
                          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-tertiary)] transition hover:border-[var(--brand-teal)]/60 hover:text-[var(--brand-teal)]"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      {item.entries.length > 1 && (
                        <div className="flex flex-wrap gap-1 border-t border-[var(--border-subtle)] pt-2">
                          {item.entries.map(({ source, app }) => (
                            <button
                              key={`${source.id}-${source.prerelease}`}
                              type="button"
                              onClick={() => {
                                onSelectFromCatalog(source, app);
                                onClose();
                              }}
                              className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)] transition hover:border-[var(--brand-teal)]/60 hover:text-[var(--brand-teal)]"
                            >
                              <Plus className="h-2.5 w-2.5" />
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
              <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-center text-sm text-[var(--text-tertiary)]">
                No apps match &ldquo;{query}&rdquo;.
              </div>
            )
          ) : filteredSources.length > 0 ? (
            <div className="space-y-4">
              {filteredSources.map((source) => (
                <div
                  key={`${source.id}-${source.prerelease}`}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5"
                >
                  <div className="mb-2.5 flex items-center gap-2.5">
                    <BundleIcon sourceUrl={source.url} name={source.name} className="h-7 w-7" />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-[var(--text-primary)]">
                        {source.name}
                      </div>
                      <div className="truncate text-[11px] text-[var(--text-tertiary)]">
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
                        className="group flex items-center justify-between gap-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2.5 text-left transition hover:border-[var(--brand-teal)]/60"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <AppIcon packageName={app.packageName} appName={app.appName} size="sm" />
                          <div className="min-w-0">
                            <div className="truncate text-xs font-medium text-[var(--text-primary)]">
                              {app.appName}
                            </div>
                            <div className="truncate font-mono text-[10px] text-[var(--text-tertiary)]">
                              {app.packageName}
                            </div>
                          </div>
                        </div>
                        <Plus className="h-3.5 w-3.5 shrink-0 text-[var(--text-tertiary)] group-hover:text-[var(--brand-teal)]" />
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-center text-sm text-[var(--text-tertiary)]">
              No bundles match &ldquo;{query}&rdquo;.
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-[var(--border-subtle)] bg-[var(--bg-page)]/60 px-5 py-3">
          <span className="text-xs text-[var(--text-tertiary)]">
            Don&apos;t see your app in the catalog?
          </span>
          <button
            type="button"
            onClick={() => {
              onAddBlankApp();
              onClose();
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--brand-teal)]/60 hover:text-[var(--brand-teal)]"
          >
            <Plus className="h-3.5 w-3.5" />
            Create blank custom app
          </button>
        </div>
      </div>
    </div>
  );
}
