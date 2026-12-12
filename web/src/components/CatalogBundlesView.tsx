import { useState } from "react";
import { BadgeCheck, ChevronDown, ChevronRight, ExternalLink, Plus } from "lucide-react";
import type { CatalogApp, CatalogSource } from "../types";
import { getBundleAvatarInfo } from "../lib/icons";
import { AppIcon, BundleIcon } from "./Icons";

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

interface CatalogBundlesViewProps {
  sources: Array<CatalogSource>;
  query: string;
  gridColsClass: string;
  onSelectApp: (source: CatalogSource, app: CatalogApp) => void;
}

export function CatalogBundlesView({
  sources,
  query,
  gridColsClass,
  onSelectApp,
}: CatalogBundlesViewProps) {
  const [expandedSources, setExpandedSources] = useState<Record<string, boolean>>({});

  const toggleSource = (key: string, defaultExpanded: boolean) => {
    setExpandedSources((prev) => ({
      ...prev,
      [key]: !(prev[key] ?? defaultExpanded),
    }));
  };

  if (sources.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-(--border-subtle) bg-(--bg-surface) p-6 text-center text-sm text-(--text-tertiary)">
        No bundles match &ldquo;{query}&rdquo;.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {sources.map((source) => {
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
