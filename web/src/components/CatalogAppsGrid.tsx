import { Plus } from "lucide-react";
import type { CatalogApp, CatalogSource } from "../types";
import { AppIcon } from "./Icons";

interface AggregatedAppItem {
  packageName: string;
  appName: string;
  entries: Array<{ source: CatalogSource; app: CatalogApp }>;
}

interface CatalogAppsGridProps {
  apps: Array<AggregatedAppItem>;
  query: string;
  gridColsClass: string;
  onSelectApp: (source: CatalogSource, app: CatalogApp) => void;
}

export function CatalogAppsGrid({ apps, query, gridColsClass, onSelectApp }: CatalogAppsGridProps) {
  if (apps.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-(--border-subtle) bg-(--bg-surface) p-6 text-center text-sm text-(--text-tertiary)">
        No apps match &ldquo;{query}&rdquo;.
      </div>
    );
  }

  return (
    <div className={gridColsClass}>
      {apps.map((item) => {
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
                className="inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-(--border-subtle) bg-(--bg-card) text-(--text-tertiary) transition hover:border-(--brand-teal)/60 hover:text-(--brand-teal-ink) sm:size-8"
              >
                <Plus className="size-4" />
              </button>
            </div>

            {item.entries.length > 1 && (
              <div className="flex flex-wrap gap-2 border-t border-(--border-subtle) pt-2">
                {item.entries.map(({ source, app }) => (
                  <button
                    key={`${source.id}-${source.prerelease}`}
                    type="button"
                    onClick={() => onSelectApp(source, app)}
                    className="inline-flex min-h-7 items-center gap-1 rounded-full border border-(--border-subtle) bg-(--bg-card) px-2.5 py-1 text-[11px] text-(--text-secondary) transition hover:border-(--brand-teal)/60 hover:text-(--brand-teal-ink)"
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
