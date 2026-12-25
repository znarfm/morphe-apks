import { useMemo, useState } from "react";
import { LayoutGrid, Package, Search } from "lucide-react";
import type { Catalog, CatalogApp, CatalogSource } from "../types";
import { aggregateCatalogApps } from "../lib/catalogHelpers";
import { CatalogAppsGrid } from "./CatalogAppsGrid";
import { CatalogBundlesView } from "./CatalogBundlesView";

export type CatalogView = "apps" | "bundles";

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
              ? "border-(--brand-teal)/50 bg-(--brand-teal)/15 text-(--brand-teal-ink)"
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
              ? "border-(--brand-teal)/50 bg-(--brand-teal)/15 text-(--brand-teal-ink)"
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

  const handleToggleSource = (key: string, defaultExpanded: boolean) => {
    setExpandedSources((prev) => ({
      ...prev,
      [key]: !(prev[key] ?? defaultExpanded),
    }));
  };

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

  const gridColsClass =
    columns === 3
      ? "grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3"
      : "grid grid-cols-1 gap-2.5 sm:grid-cols-2";

  if (!catalog || catalog.sources.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-(--border-subtle) bg-(--bg-surface) p-6 text-center text-sm text-(--text-tertiary)">
        {emptyCatalogMessage ?? (
          <>
            No catalog loaded yet. Import{" "}
            <code className="text-(--brand-teal-ink)">catalog.json</code> from the header.
          </>
        )}
      </div>
    );
  }

  if (view === "bundles") {
    return (
      <CatalogBundlesView
        sources={filteredSources}
        query={query}
        gridColsClass={gridColsClass}
        expandedSources={expandedSources}
        onToggleSource={handleToggleSource}
        onSelectApp={onSelectApp}
      />
    );
  }

  return (
    <CatalogAppsGrid
      apps={aggregatedApps}
      query={query}
      gridColsClass={gridColsClass}
      onSelectApp={onSelectApp}
    />
  );
}
