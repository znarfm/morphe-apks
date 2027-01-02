import { Plus, X } from "lucide-react";
import { useRef } from "react";
import type { PatchSourceConfig } from "../types";
import { normalizeRepoSlug } from "../lib/catalogHelpers";
import { INPUT_COMPACT_CLASS } from "../lib/styles";
import { BundleIcon } from "./Icons";
import { SelectMenu } from "./SelectMenu";

interface PatchSourcesSectionProps {
  appSources: Array<PatchSourceConfig>;
  sourceOptions: Array<{ value: string; label: string }>;
  canAddPatchSource: boolean;
  onAddPatchSource: () => void;
  onUpdateSourceAt: (index: number, patch: Partial<PatchSourceConfig>) => void;
  onRemovePatchSource: (index: number) => void;
}

export function PatchSourcesSection({
  appSources,
  sourceOptions,
  canAddPatchSource,
  onAddPatchSource,
  onUpdateSourceAt,
  onRemovePatchSource,
}: PatchSourcesSectionProps) {
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const handleRemove = (idx: number) => {
    const nextLength = appSources.length - 1;
    onRemovePatchSource(idx);
    requestAnimationFrame(() => {
      if (nextLength <= 1) {
        addButtonRef.current?.focus();
        return;
      }
      const removeButtons = listRef.current?.querySelectorAll<HTMLButtonElement>(
        'button[aria-label^="Remove patch source "]',
      );
      if (removeButtons && removeButtons.length > 0) {
        const target = removeButtons[Math.min(idx, removeButtons.length - 1)];
        target?.focus();
      } else {
        addButtonRef.current?.focus();
      }
    });
  };

  return (
    <div className="mb-5 border-b border-(--border-subtle) pb-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold tracking-wider text-(--text-tertiary) uppercase">
          Patch Sources ({appSources.length})
        </h3>
        <button
          ref={addButtonRef}
          type="button"
          onClick={onAddPatchSource}
          disabled={!canAddPatchSource}
          title={
            canAddPatchSource
              ? "Add another patch source"
              : "No other patch sources available for this app"
          }
          className="inline-flex min-h-8 items-center gap-1 rounded-md border border-(--border-subtle) bg-(--bg-elevated) px-2.5 py-1.5 text-xs font-medium text-(--text-primary) hover:border-(--brand-teal)/60 disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-0 sm:py-1"
        >
          <Plus className="size-3.5" />
          Add source
        </button>
      </div>
      <div ref={listRef} className="space-y-2.5">
        {appSources.map((src, idx) => (
          <div
            key={idx}
            className="grid grid-cols-1 items-end gap-3 rounded-lg border border-(--border-subtle) bg-(--bg-page) p-3 *:min-w-0 md:grid-cols-[minmax(0,1fr)_10rem_auto_auto]"
          >
            <div className="flex min-w-0 flex-col gap-1">
              <span className="text-xs font-medium text-(--text-secondary)">
                {idx === 0 ? "Patches Source" : `Patches Source #${idx + 1}`}
              </span>
              <SelectMenu
                ariaLabel={idx === 0 ? "Patches Source" : `Patches Source ${idx + 1}`}
                value={src.source}
                onChange={(val) => onUpdateSourceAt(idx, { source: val })}
                options={sourceOptions
                  .filter(
                    (opt) =>
                      normalizeRepoSlug(opt.value).toLowerCase() ===
                        normalizeRepoSlug(src.source).toLowerCase() ||
                      !appSources.some(
                        (other, otherIdx) =>
                          otherIdx !== idx &&
                          normalizeRepoSlug(other.source).toLowerCase() ===
                            normalizeRepoSlug(opt.value).toLowerCase(),
                      ),
                  )
                  .map((opt) => ({
                    value: opt.value,
                    label: opt.label,
                    icon: (
                      <BundleIcon
                        sourceUrl={opt.value}
                        name={opt.label}
                        className="size-4 rounded-sm"
                      />
                    ),
                  }))}
              />
            </div>

            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-(--text-secondary)">Version</span>
              <input
                type="text"
                aria-label={idx === 0 ? "Patches Version" : `Patches Version ${idx + 1}`}
                value={src.version}
                onChange={(e) => onUpdateSourceAt(idx, { version: e.target.value })}
                placeholder="latest"
                className={INPUT_COMPACT_CLASS}
              />
            </label>

            <label className="inline-flex cursor-pointer items-center gap-2 pb-1.5">
              <input
                type="checkbox"
                checked={src.prerelease}
                onChange={(e) => onUpdateSourceAt(idx, { prerelease: e.target.checked })}
                className="size-4 rounded-sm border-(--border-hover) bg-(--bg-elevated) accent-(--brand-teal)"
              />
              <span className="text-xs text-(--text-primary)">Prerelease</span>
            </label>

            {appSources.length > 1 && (
              <button
                type="button"
                onClick={() => handleRemove(idx)}
                aria-label={`Remove patch source ${idx + 1}`}
                className="inline-flex size-9 items-center justify-center rounded-lg border border-rose-500/30 bg-rose-500/10 text-(--text-danger) hover:bg-rose-500/20 sm:size-auto sm:p-1.5"
              >
                <X className="size-4" />
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
