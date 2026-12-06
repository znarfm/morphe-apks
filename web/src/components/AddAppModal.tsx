import { useEffect, useId, useRef, useState } from "react";
import { Plus, X } from "lucide-react";
import type { Catalog, CatalogApp, CatalogSource } from "../types";
import { CatalogPickerControls, CatalogPickerList } from "./CatalogPicker";
import type { CatalogView } from "./CatalogPicker";
import { useSheetSwipe } from "../lib/useSheetSwipe";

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
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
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
                <code className="text-(--brand-teal)">catalog.json</code>.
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
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-(--border-subtle) bg-(--bg-elevated) px-3.5 py-1.5 text-xs font-medium text-(--text-primary) transition hover:border-(--brand-teal)/60 hover:text-(--brand-teal)"
          >
            <Plus className="size-3.5" />
            Add Blank Custom App
          </button>
        </div>
      </div>
    </dialog>
  );
}
