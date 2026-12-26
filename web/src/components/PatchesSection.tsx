import { RotateCcw, Search } from "lucide-react";
import type {
  CatalogPatch,
  CatalogPatchOption,
  CatalogSource,
  PatchEntry,
  PatchSourceConfig,
} from "../types";
import { normalizeRepoSlug } from "../lib/catalogHelpers";
import { INPUT_COMPACT_CLASS } from "../lib/styles";
import { BundleIcon } from "./Icons";
import { OptionValueInput } from "./OptionValueInput";
import { SelectMenu } from "./SelectMenu";

export type PatchStatusFilter = "all" | "enabled" | "disabled" | "universal";
export type PatchSortMode = "default" | "name-asc" | "name-desc" | "enabled-first";

export interface PatchRowItem {
  key: string;
  bundleIndex: number;
  sourceLabel: string;
  name: string;
  meta: CatalogPatch | undefined;
  entry: PatchEntry;
}

interface PatchesSectionProps {
  optionsFile: string;
  appSources: Array<PatchSourceConfig>;
  matchedSources: Array<CatalogSource | undefined>;
  allPatchRowsCount: number;
  enabledPatchCount: number;
  patchRows: Array<PatchRowItem>;
  patchQuery: string;
  onPatchQueryChange: (query: string) => void;
  statusFilter: PatchStatusFilter;
  onStatusFilterChange: (filter: PatchStatusFilter) => void;
  effectiveSourceFilter: string;
  onSourceFilterChange: (filter: string) => void;
  sortMode: PatchSortMode;
  onSortModeChange: (mode: PatchSortMode) => void;
  onTogglePatch: (bundleIndex: number, patchName: string, enabled: boolean) => void;
  onApplyBulkToFiltered: (resolveEnabled: (row: PatchRowItem) => boolean) => void;
  onUpdatePatchOption: (
    bundleIndex: number,
    patchName: string,
    optionKey: string,
    value: unknown,
  ) => void;
}

export function PatchesSection({
  optionsFile,
  appSources,
  matchedSources,
  allPatchRowsCount,
  enabledPatchCount,
  patchRows,
  patchQuery,
  onPatchQueryChange,
  statusFilter,
  onStatusFilterChange,
  effectiveSourceFilter,
  onSourceFilterChange,
  sortMode,
  onSortModeChange,
  onTogglePatch,
  onApplyBulkToFiltered,
  onUpdatePatchOption,
}: PatchesSectionProps) {
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-base font-semibold text-(--text-primary) tabular-nums">
            Patches &amp; Options ({enabledPatchCount}/{allPatchRowsCount} enabled
            {patchRows.length !== allPatchRowsCount ? `, showing ${patchRows.length}` : ""})
          </h3>
          <p className="text-xs text-(--text-tertiary)">
            Toggle patches and customize option values exported to{" "}
            <code className="wrap-anywhere text-(--brand-teal-ink)">{optionsFile}</code>.
          </p>
        </div>

        <div className="relative w-full sm:w-auto">
          <Search className="pointer-events-none absolute top-2 left-2.5 size-4 text-(--text-tertiary)" />
          <input
            type="search"
            aria-label="Filter patches"
            value={patchQuery}
            onChange={(e) => onPatchQueryChange(e.target.value)}
            placeholder="Filter patches..."
            className={`w-full pr-3 pl-8 sm:w-auto ${INPUT_COMPACT_CLASS}`}
          />
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-(--border-subtle) bg-(--bg-page) p-2.5">
        <div className="flex max-w-full min-w-0 flex-wrap items-center gap-2">
          <div
            className="no-scrollbar inline-flex max-w-full divide-x divide-(--border-subtle) overflow-x-auto rounded-lg border border-(--border-subtle) bg-(--bg-elevated)"
            role="group"
            aria-label="Patch filter"
          >
            {(
              [
                ["all", "All"],
                ["enabled", "Enabled"],
                ["disabled", "Disabled"],
                ["universal", "Universal"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={statusFilter === value}
                onClick={() => onStatusFilterChange(value)}
                className={`min-h-8 shrink-0 px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors sm:min-h-0 sm:py-1 ${
                  statusFilter === value
                    ? "bg-(--brand-teal-ink) text-(--bg-page)"
                    : "text-(--text-secondary) hover:bg-(--bg-hover) hover:text-(--text-primary)"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {appSources.length > 1 && (
            <div
              className="no-scrollbar inline-flex max-w-full divide-x divide-(--border-subtle) overflow-x-auto rounded-lg border border-(--border-subtle) bg-(--bg-elevated)"
              role="group"
              aria-label="Filter by patch source"
            >
              <button
                type="button"
                aria-pressed={effectiveSourceFilter === "all"}
                onClick={() => onSourceFilterChange("all")}
                className={`min-h-8 shrink-0 px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors sm:min-h-0 sm:py-1 ${
                  effectiveSourceFilter === "all"
                    ? "bg-(--brand-teal-ink) text-(--bg-page)"
                    : "text-(--text-secondary) hover:bg-(--bg-hover) hover:text-(--text-primary)"
                }`}
              >
                All sources
              </button>
              {appSources.map((src, idx) => {
                const value = String(idx);
                const label = matchedSources[idx]?.name ?? normalizeRepoSlug(src.source);
                const isSelected = effectiveSourceFilter === value;
                return (
                  <button
                    key={`${idx}-${src.source}`}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => onSourceFilterChange(value)}
                    className={`inline-flex min-h-8 shrink-0 items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors sm:min-h-0 sm:py-1 ${
                      isSelected
                        ? "bg-(--brand-teal-ink) text-(--bg-page)"
                        : "text-(--text-secondary) hover:bg-(--bg-hover) hover:text-(--text-primary)"
                    }`}
                  >
                    <BundleIcon
                      sourceUrl={src.source}
                      name={label}
                      className="size-3.5 rounded-xs"
                    />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex max-w-full min-w-0 flex-wrap items-center gap-2">
          <SelectMenu
            ariaLabel="Sort patches"
            size="sm"
            menuAlign="right"
            menuMinWidth="auto"
            value={sortMode}
            onChange={onSortModeChange}
            options={[
              { value: "default", label: "Sort: Default" },
              { value: "name-asc", label: "Sort: A → Z" },
              { value: "name-desc", label: "Sort: Z → A" },
              { value: "enabled-first", label: "Sort: Enabled first" },
            ]}
          />

          <div
            className="no-scrollbar inline-flex max-w-full divide-x divide-(--border-subtle) overflow-x-auto rounded-lg border border-(--border-subtle) bg-(--bg-elevated)"
            role="group"
            aria-label="Bulk patch actions"
          >
            <button
              type="button"
              onClick={() => onApplyBulkToFiltered(() => true)}
              disabled={patchRows.length === 0}
              className="min-h-8 shrink-0 px-2.5 py-1.5 text-xs font-medium whitespace-nowrap text-(--text-primary) transition-colors hover:bg-(--bg-hover) disabled:opacity-40 sm:min-h-0 sm:py-1"
            >
              Select all
            </button>
            <button
              type="button"
              onClick={() => onApplyBulkToFiltered(() => false)}
              disabled={patchRows.length === 0}
              className="min-h-8 shrink-0 px-2.5 py-1.5 text-xs font-medium whitespace-nowrap text-(--text-primary) transition-colors hover:bg-(--bg-hover) disabled:opacity-40 sm:min-h-0 sm:py-1"
            >
              Unselect all
            </button>
            <button
              type="button"
              onClick={() => onApplyBulkToFiltered((row) => row.meta?.enabledByDefault ?? true)}
              disabled={patchRows.length === 0}
              className="inline-flex min-h-8 shrink-0 items-center gap-1 px-2.5 py-1.5 text-xs font-medium whitespace-nowrap text-(--text-primary) transition-colors hover:bg-(--bg-hover) disabled:opacity-40 sm:min-h-0 sm:py-1"
            >
              <RotateCcw className="size-3" />
              Recommended
            </button>
          </div>
        </div>
      </div>

      {patchRows.length === 0 ? (
        <div className="rounded-lg border border-dashed border-(--border-subtle) bg-(--bg-surface) p-6 text-center text-sm text-(--text-tertiary)">
          {allPatchRowsCount > 0 ? (
            "No patches match the current filter."
          ) : (
            <>
              No patches found for this source/package in{" "}
              <code className="text-(--brand-teal-ink)">catalog.json</code>. You can still import an{" "}
              <code className="text-(--brand-teal-ink)">options.json</code> file generated by{" "}
              <code className="text-(--text-secondary)">morphe-desktop</code>.
            </>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {patchRows.map(({ key: rowKey, bundleIndex, sourceLabel, name, meta, entry }) => {
            const optionKeys = Array.from(
              new Set([...(meta?.options.map((o) => o.key) ?? []), ...Object.keys(entry.options)]),
            );
            const catalogOptMap = new Map((meta?.options ?? []).map((o) => [o.key, o]));

            return (
              <div
                key={rowKey}
                className="rounded-lg border border-(--border-subtle) bg-(--bg-page) p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3">
                    <input
                      type="checkbox"
                      checked={entry.enabled}
                      onChange={(e) => onTogglePatch(bundleIndex, name, e.target.checked)}
                      className="mt-0.5 size-4 shrink-0 rounded-sm border-(--border-hover) bg-(--bg-elevated) accent-(--brand-teal)"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium wrap-anywhere text-(--text-primary)">
                          {name}
                        </span>
                        {appSources.length > 1 && (
                          <span className="shrink-0 rounded-sm bg-(--brand-teal)/15 px-1.5 py-0.5 text-[10px] font-medium whitespace-nowrap text-(--brand-teal-ink)">
                            {sourceLabel}
                          </span>
                        )}
                        {meta?.universal && (
                          <span className="shrink-0 rounded-sm bg-(--bg-surface) px-1.5 py-0.5 text-[10px] tracking-wider whitespace-nowrap text-(--text-secondary) uppercase">
                            universal
                          </span>
                        )}
                      </div>
                      {meta?.description && (
                        <p className="mt-0.5 text-xs wrap-anywhere text-(--text-tertiary)">
                          {meta.description}
                        </p>
                      )}
                    </div>
                  </label>
                </div>

                {entry.enabled && optionKeys.length > 0 && (
                  <div className="patch-options-enter mt-3 space-y-2.5 border-t border-(--border-subtle)/80 pt-3 pl-3 sm:pl-7">
                    {optionKeys.map((key) => {
                      const optDef: CatalogPatchOption = catalogOptMap.get(key) ?? {
                        key,
                        title: key,
                        type:
                          typeof entry.options[key] === "boolean"
                            ? "Boolean"
                            : typeof entry.options[key] === "number"
                              ? "Int"
                              : "String",
                      };
                      return (
                        <div
                          key={key}
                          className="grid grid-cols-1 gap-1 sm:grid-cols-3 sm:items-center"
                        >
                          <div className="min-w-0">
                            <label
                              htmlFor={`opt-${bundleIndex === 0 ? name : `${bundleIndex}-${name}`}-${key}`}
                              className="text-xs font-medium wrap-anywhere text-(--text-secondary)"
                            >
                              {optDef.title || optDef.key}
                            </label>
                            {optDef.description && (
                              <p className="text-[11px] wrap-anywhere text-(--text-tertiary)">
                                {optDef.description}
                              </p>
                            )}
                          </div>
                          <div className="min-w-0 sm:col-span-2">
                            <OptionValueInput
                              patchName={bundleIndex === 0 ? name : `${bundleIndex}-${name}`}
                              option={optDef}
                              value={entry.options[key]}
                              onChange={(nextVal) =>
                                onUpdatePatchOption(bundleIndex, name, key, nextVal)
                              }
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
