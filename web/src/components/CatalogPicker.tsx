import { useMemo, useState } from "react";
import {
  BadgeCheck,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  LayoutGrid,
  Package,
  Plus,
  Search,
} from "lucide-react";
import type { Catalog, CatalogApp, CatalogSource } from "../types";
import { aggregateCatalogApps } from "../lib/catalogHelpers";
import { getBundleAvatarInfo } from "../lib/icons";
import { AppIcon, BundleIcon } from "./Icons";

export type CatalogView = "apps" | "bundles";

function toClickableUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  if (/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(trimmed)) {
    return `https://github.com/${trimmed}`;
  }
  return null;
}

interface CatalogPickerControlsProps {
  query: string;
  onQueryChange: (query: string) => void;
  view: CatalogView;
  onViewChange: (view: CatalogView) => void;
  autoFocus?: boolean;
  fullWidthSearch?: boolean;
}

export function CatalogPickerControls({
  query,
  onQueryChange,
  view,
  onViewChange,
  autoFocus = false,
  fullWidthSearch = false,
}: CatalogPickerControlsProps) {
  return (
    <div
      className={`flex w-full flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center ${
        fullWidthSearch ? "" : "sm:w-auto"
      }`}
    >
      <div className={`relative w-full ${fullWidthSearch ? "sm:min-w-0 sm:flex-1" : "sm:w-64"}`}>
        <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-(--text-tertiary)" />
        <input
          type="search"
          enterKeyHint="search"
          autoFocus={autoFocus}
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="Search apps or bundles..."
          aria-label="Search apps or bundles"
          className="w-full rounded-full border border-(--border-subtle) bg-(--bg-elevated) py-1.5 pr-3 pl-8 text-xs text-(--text-primary) placeholder:text-(--text-tertiary) focus:border-(--brand-teal) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-teal)"
        />
      </div>

      <div
        className="grid w-full grid-cols-2 items-center gap-1.5 sm:inline-flex sm:w-auto"
        role="group"
        aria-label="Catalog view"
      >
        <button
          type="button"
          aria-pressed={view === "apps"}
          onClick={() => onViewChange("apps")}
          className={`inline-flex items-center justify-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
            view === "apps"
              ? "border-(--brand-teal)/50 bg-(--brand-teal)/15 text-(--brand-teal)"
              : "border-(--border-subtle) bg-(--bg-page) text-(--text-tertiary) hover:border-(--border-hover) hover:text-(--text-primary)"
          }`}
        >
          <LayoutGrid className="size-3.5" />
          Apps
        </button>
        <button
          type="button"
          aria-pressed={view === "bundles"}
          onClick={() => onViewChange("bundles")}
          className={`inline-flex items-center justify-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
            view === "bundles"
              ? "border-(--brand-teal)/50 bg-(--brand-teal)/15 text-(--brand-teal)"
              : "border-(--border-subtle) bg-(--bg-page) text-(--text-tertiary) hover:border-(--border-hover) hover:text-(--text-primary)"
          }`}
        >
          <Package className="size-3.5" />
          Bundles
        </button>
      </div>
    </div>
  );
}

interface CatalogPickerListProps {
  catalog: Catalog | null;
  query: string;
  view: CatalogView;
  columns?: 2 | 3;
  onSelectApp: (source: CatalogSource, app: CatalogApp) => void;
  emptyCatalogMessage?: React.ReactNode;
}

export function CatalogPickerList({
  catalog,
  query,
  view,
  columns = 3,
  onSelectApp,
  emptyCatalogMessage,
}: CatalogPickerListProps) {
  const [expandedSources, setExpandedSources] = useState<Record<string, boolean>>({});
  const normalizedQuery = query.trim().toLowerCase();

  const aggregatedApps = useMemo(
    () => aggregateCatalogApps(catalog, normalizedQuery),
    [catalog, normalizedQuery],
  );

  const filteredSources = useMemo(() => {
    if (!catalog) {
      return [];
    }
    if (!normalizedQuery) {
      return catalog.sources;
    }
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

  const toggleSource = (key: string, defaultExpanded: boolean) => {
    setExpandedSources((prev) => ({
      ...prev,
      [key]: !(prev[key] ?? defaultExpanded),
    }));
  };

  const gridColsClass =
    columns === 3
      ? "grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3"
      : "grid grid-cols-1 gap-2.5 sm:grid-cols-2";

  if (!catalog || catalog.sources.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-(--border-subtle) bg-(--bg-surface) p-6 text-center text-sm text-(--text-tertiary)">
        {emptyCatalogMessage ?? (
          <>
            No catalog loaded yet. Import <code className="text-(--brand-teal)">catalog.json</code>{" "}
            from the header.
          </>
        )}
      </div>
    );
  }

  if (view === "bundles") {
    if (filteredSources.length === 0) {
      return (
        <div className="rounded-xl border border-dashed border-(--border-subtle) bg-(--bg-surface) p-6 text-center text-sm text-(--text-tertiary)">
          No bundles match &ldquo;{query}&rdquo;.
        </div>
      );
    }

    return (
      <div className="space-y-3">
        {filteredSources.map((source) => {
          const sourceKey = `${source.id}-${source.prerelease}`;
          const defaultExpanded = source.apps.length <= 6;
          const isExpanded = expandedSources[sourceKey] ?? defaultExpanded;
          const href = toClickableUrl(source.url);

          return (
            <div
              key={sourceKey}
              className="overflow-hidden rounded-xl border border-(--border-subtle) bg-(--bg-page) transition hover:border-(--border-hover)"
            >
              <div className="flex w-full items-start justify-between gap-3 px-4 py-3.5 sm:items-center">
                <div className="flex min-w-0 flex-1 items-start gap-3 sm:items-center">
                  <BundleIcon
                    sourceUrl={source.url}
                    name={source.name}
                    className="size-10 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                      <h3 className="inline-flex max-w-full items-center gap-1.5 truncate font-semibold text-(--text-primary)">
                        <span className="truncate">{source.name}</span>
                        {getBundleAvatarInfo(source.url).isMorpheOfficial && (
                          <span
                            title="Official Morphe Patches"
                            aria-label="Official Morphe Patches"
                            className="inline-flex shrink-0 text-(--brand-teal)"
                          >
                            <BadgeCheck className="size-4" />
                          </span>
                        )}
                      </h3>
                      <span className="shrink-0 rounded-full bg-(--bg-surface) px-2.5 py-0.5 text-xs font-medium text-(--text-secondary)">
                        {source.version || "latest"}
                      </span>
                      {source.prerelease && (
                        <span className="shrink-0 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-medium text-(--text-warning)">
                          prerelease
                        </span>
                      )}
                    </div>

                    {source.description && (
                      <p className="mt-0.5 line-clamp-2 text-xs text-(--text-secondary)">
                        {source.description}
                      </p>
                    )}

                    <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-(--text-tertiary)">
                      {href ? (
                        <a
                          href={href}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex max-w-full min-w-0 items-center gap-1 text-(--brand-teal) hover:underline"
                        >
                          <span className="truncate">{source.url}</span>
                          <ExternalLink className="size-3 shrink-0" />
                        </a>
                      ) : (
                        <span className="max-w-full truncate">{source.url}</span>
                      )}
                      <span className="hidden sm:inline">•</span>
                      <span className="shrink-0">
                        {source.apps.length} app(s) • {source.patches.length} patch(es)
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => toggleSource(sourceKey, defaultExpanded)}
                  aria-expanded={isExpanded}
                  aria-label={`${isExpanded ? "Hide" : "Show"} apps in ${source.name}`}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full bg-(--bg-control) px-2.5 py-1 text-xs font-medium text-(--text-secondary) transition hover:bg-(--bg-hover) hover:text-(--text-primary)"
                >
                  {isExpanded ? (
                    <>
                      Hide
                      <ChevronDown className="size-3.5" />
                    </>
                  ) : (
                    <>
                      {source.apps.length} apps
                      <ChevronRight className="size-3.5" />
                    </>
                  )}
                </button>
              </div>

              {isExpanded && source.apps.length > 0 && (
                <div className="border-t border-(--border-subtle) bg-(--bg-surface) p-3.5 sm:p-4">
                  <div className={gridColsClass}>
                    {source.apps.map((app) => (
                      <button
                        key={app.packageName}
                        type="button"
                        onClick={() => onSelectApp(source, app)}
                        className="group flex items-center justify-between gap-3 rounded-xl border border-(--border-subtle) bg-(--bg-card) p-3 text-left transition hover:border-(--brand-teal)/60 hover:bg-(--bg-surface)"
                        title={`Add ${app.appName} (${app.packageName})`}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <AppIcon packageName={app.packageName} appName={app.appName} size="md" />
                          <div className="min-w-0">
                            <div className="truncate text-sm font-medium text-(--text-primary)">
                              {app.appName}
                            </div>
                            <div className="truncate font-mono text-[11px] text-(--text-tertiary)">
                              {app.packageName}
                            </div>
                          </div>
                        </div>
                        <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full border border-(--border-subtle) bg-(--bg-page) text-(--text-tertiary) transition group-hover:border-(--brand-teal)/60 group-hover:text-(--brand-teal)">
                          <Plus className="size-3.5" />
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  if (aggregatedApps.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-(--border-subtle) bg-(--bg-surface) p-6 text-center text-sm text-(--text-tertiary)">
        No apps match &ldquo;{query}&rdquo;.
      </div>
    );
  }

  return (
    <div className={gridColsClass}>
      {aggregatedApps.map((item) => {
        const primary = item.entries[0];
        return (
          <div
            key={item.packageName}
            className="flex flex-col justify-between gap-2.5 rounded-xl border border-(--border-subtle) bg-(--bg-page) p-3 transition hover:border-(--brand-teal)/50"
          >
            <div className="flex items-center justify-between gap-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <AppIcon packageName={item.packageName} appName={item.appName} size="md" />
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-(--text-primary)">
                    {item.appName}
                  </div>
                  <div className="truncate font-mono text-[11px] text-(--text-tertiary)">
                    {item.packageName}
                  </div>
                  <div className="mt-0.5 text-[11px] text-(--text-tertiary)">
                    {item.entries.length} bundle{item.entries.length === 1 ? "" : "s"}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onSelectApp(primary.source, primary.app)}
                title={`Add ${item.appName} from ${primary.source.name}`}
                aria-label={`Add ${item.appName} from ${primary.source.name}`}
                className="inline-flex size-8 shrink-0 items-center justify-center rounded-full border border-(--border-subtle) bg-(--bg-card) text-(--text-tertiary) transition hover:border-(--brand-teal)/60 hover:text-(--brand-teal)"
              >
                <Plus className="size-4" />
              </button>
            </div>

            {item.entries.length > 1 && (
              <div className="flex flex-wrap gap-1.5 border-t border-(--border-subtle) pt-2">
                {item.entries.map(({ source, app }) => (
                  <button
                    key={`${source.id}-${source.prerelease}`}
                    type="button"
                    onClick={() => onSelectApp(source, app)}
                    className="inline-flex items-center gap-1 rounded-full border border-(--border-subtle) bg-(--bg-card) px-2 py-0.5 text-[11px] text-(--text-secondary) transition hover:border-(--brand-teal)/60 hover:text-(--brand-teal)"
                    title={`Add ${app.appName} using ${source.name}`}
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
  );
}
