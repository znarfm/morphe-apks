import { useId, useState } from "react";
import { Plus, X } from "lucide-react";
import type { Catalog, CatalogApp, CatalogSource } from "../types";
import { CatalogPickerControls, CatalogPickerList } from "./CatalogPicker";
import type { CatalogView } from "./CatalogPicker";
import { ModalSheet } from "./ModalSheet";

interface AddAppModalProps {
  catalog: Catalog | null;
  onSelectFromCatalog: (source: CatalogSource, app: CatalogApp) => void;
  onAddBlankApp: () => void;
  onClose: () => void;
}

export function AddAppModal({
  catalog,
  onSelectFromCatalog,
  onAddBlankApp,
  onClose,
}: AddAppModalProps) {
  const [view, setView] = useState<CatalogView>("apps");
  const [query, setQuery] = useState("");
  const titleId = useId();

  return (
    <ModalSheet
      onClose={onClose}
      labelledBy={titleId}
      className="max-h-[82dvh] w-[calc(100%-1rem)] max-w-3xl sm:w-[calc(100%-2rem)]"
    >
      {(swipeHandlers) => (
        <div className="flex max-h-[calc(82dvh-1.25rem)] flex-col overflow-hidden sm:max-h-[82dvh]">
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
              className="inline-flex size-8 shrink-0 items-center justify-center rounded-full border border-(--border-subtle) bg-(--bg-page) text-(--text-secondary) transition hover:text-(--text-primary)"
            >
              <X className="size-4" />
            </button>
          </div>

          <div className="border-b border-(--border-subtle) bg-(--bg-page)/50 px-4 py-3 sm:px-5">
            <CatalogPickerControls
              query={query}
              onQueryChange={setQuery}
              view={view}
              onViewChange={setView}
              autoFocus
              fullWidthSearch
            />
          </div>

          <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5">
            <CatalogPickerList
              catalog={catalog}
              query={query}
              view={view}
              columns={2}
              onSelectApp={(source, app) => {
                onSelectFromCatalog(source, app);
                onClose();
              }}
              emptyCatalogMessage={
                <>
                  No catalog loaded yet. Create a blank custom app below or import{" "}
                  <code className="text-(--brand-teal-ink)">catalog.json</code>.
                </>
              }
            />
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-(--border-subtle) bg-(--bg-page)/60 px-4 py-3 sm:px-5">
            <span className="text-xs text-(--text-tertiary)">
              Don&apos;t see your app in the catalog?
            </span>
            <button
              type="button"
              onClick={() => {
                onAddBlankApp();
                onClose();
              }}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-(--border-subtle) bg-(--bg-elevated) px-3.5 py-1.5 text-xs font-medium text-(--text-primary) transition hover:border-(--brand-teal)/60 hover:text-(--brand-teal-ink)"
            >
              <Plus className="size-3.5" />
              Add Blank Custom App
            </button>
          </div>
        </div>
      )}
    </ModalSheet>
  );
}
