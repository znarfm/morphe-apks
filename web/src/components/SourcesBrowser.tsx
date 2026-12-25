import { useState } from "react";
import { ExternalLink, FileUp, Sparkles } from "lucide-react";
import { toast } from "../lib/toast";
import type { AppConfig, Catalog, CatalogApp, CatalogSource } from "../types";
import { buildForkDispatchUrl, detectRepoFromLocation } from "../lib/catalogHelpers";
import { CatalogPickerControls, CatalogPickerList } from "./CatalogPicker";
import type { CatalogView } from "./CatalogPicker";
import { SelectMenu } from "./SelectMenu";

interface SourcesBrowserProps {
  catalog: Catalog | null;
  apps: Array<AppConfig>;
  onAddAppFromCatalog: (source: CatalogSource, app: CatalogApp) => void;
  onImportOptionsJson: (
    rawText: string,
    targetAppId: string,
    newAppName?: string,
    newPackageName?: string,
  ) => void;
}

export function SourcesBrowser({
  catalog,
  apps,
  onAddAppFromCatalog,
  onImportOptionsJson,
}: SourcesBrowserProps) {
  const [view, setView] = useState<CatalogView>("bundles");
  const [query, setQuery] = useState("");
  const [forkRepo, setForkRepo] = useState(
    () =>
      detectRepoFromLocation(window.location.hostname, window.location.pathname) ??
      "MorpheApp/morphe-apks",
  );
  const [optionsText, setOptionsText] = useState("");
  const [targetAppId, setTargetAppId] = useState<string>(apps[0]?.id ?? "new");
  const [newAppName, setNewAppName] = useState("");
  const [newPackageName, setNewPackageName] = useState("");

  const effectiveTargetAppId =
    targetAppId === "new" || apps.some((a) => a.id === targetAppId)
      ? targetAppId
      : (apps[0]?.id ?? "new");

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      return;
    }
    const text = await file.text();
    setOptionsText(text);
    e.target.value = "";
  };

  const handleApplyOptions = (e: React.FormEvent) => {
    e.preventDefault();
    if (!optionsText.trim()) {
      return;
    }
    try {
      onImportOptionsJson(
        optionsText,
        effectiveTargetAppId,
        newAppName.trim() || undefined,
        newPackageName.trim() || undefined,
      );
      setOptionsText("");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to parse options.json");
    }
  };

  const dispatchUrl = buildForkDispatchUrl(forkRepo);

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-(--border-subtle) bg-(--bg-card) p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-(--text-primary)">Community Patch Sources</h2>
            <p className="text-sm text-(--text-tertiary)">
              {catalog
                ? `Indexed ${catalog.sources.length} source(s) • CLI ${catalog.cliVersion}`
                : "No catalog.json loaded yet. Import catalog.json or run the Indexer workflow."}
            </p>
          </div>

          {catalog && catalog.sources.length > 0 && (
            <CatalogPickerControls
              query={query}
              onQueryChange={setQuery}
              view={view}
              onViewChange={setView}
            />
          )}
        </div>

        <CatalogPickerList
          catalog={catalog}
          query={query}
          view={view}
          columns={3}
          onSelectApp={onAddAppFromCatalog}
          emptyCatalogMessage={
            <>
              No indexed sources available. Use the instructions or local{" "}
              <code className="text-(--brand-teal-ink)">options.json</code> tool below, or import{" "}
              <code className="text-(--brand-teal-ink)">catalog.json</code> from the header.
            </>
          }
        />

        <a
          href="https://morphe-patches.software/"
          target="_blank"
          rel="noreferrer"
          className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-(--border-subtle) bg-(--bg-page) px-4 py-3.5 transition hover:border-(--brand-teal)/60 hover:bg-(--bg-hover)"
        >
          <div className="min-w-0">
            <div className="text-sm font-semibold text-(--text-primary)">
              Looking for more apps &amp; community bundles?
            </div>
            <p className="text-xs text-(--text-tertiary)">
              Browse the full Morphe community directory on morphe-patches.software
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-(--brand-teal)/15 px-3 py-1.5 text-xs font-medium text-(--brand-teal-ink)">
            Browse more apps
            <ExternalLink className="size-3.5" />
          </span>
        </a>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-(--border-subtle) bg-(--bg-card) p-6">
          <h3 className="flex items-center gap-2 text-base font-semibold text-(--text-primary)">
            <Sparkles className="size-4 text-(--brand-teal-ink)" />
            Add Custom Patch Source
          </h3>
          <p className="mt-1.5 text-sm text-(--text-tertiary)">
            To index a third-party GitHub repo or patch bundle URL, run the{" "}
            <strong className="text-(--text-primary)">Index Patch Catalog</strong> workflow in your
            fork:
          </p>

          <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm text-(--text-secondary)">
            <li>
              Open your fork&apos;s{" "}
              <code className="rounded-sm bg-(--bg-elevated) px-1.5 py-0.5 text-xs text-(--brand-teal-ink)">
                index.yml
              </code>{" "}
              workflow under <strong>Actions</strong>.
            </li>
            <li>
              Click <strong>Run workflow</strong> and pass your repository or bundle URL in{" "}
              <code className="rounded-sm bg-(--bg-elevated) px-1.5 py-0.5 text-xs text-(--brand-teal-ink)">
                source_url
              </code>{" "}
              (or add it to{" "}
              <code className="rounded-sm bg-(--bg-elevated) px-1.5 py-0.5 text-xs text-(--brand-teal-ink)">
                sources.json
              </code>{" "}
              in your repo).
            </li>
            <li>
              Wait for the workflow to publish the updated{" "}
              <code className="rounded-sm bg-(--bg-elevated) px-1.5 py-0.5 text-xs text-(--brand-teal-ink)">
                catalog.json
              </code>{" "}
              to GitHub Pages, then reload this page.
            </li>
          </ol>

          <div className="mt-5 rounded-xl border border-(--border-subtle) bg-(--bg-page) p-3.5 text-xs text-(--text-secondary)">
            <div className="font-medium text-(--text-primary)">
              Quick link to your fork&apos;s workflow
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <input
                type="text"
                aria-label="Fork repository"
                value={forkRepo}
                onChange={(e) => setForkRepo(e.target.value)}
                className="min-w-0 flex-1 rounded-lg border border-(--border-subtle) bg-(--bg-elevated) px-2.5 py-1.5 text-xs text-(--text-primary) focus:border-(--brand-teal) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-teal)"
              />
              <a
                href={dispatchUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-lg bg-(--brand-teal)/15 px-3 py-1.5 text-xs font-medium text-(--brand-teal-ink) transition hover:bg-(--brand-teal)/25"
              >
                Open index.yml
                <ExternalLink className="size-3" />
              </a>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-(--border-subtle) bg-(--bg-card) p-6">
          <h3 className="flex items-center gap-2 text-base font-semibold text-(--text-primary)">
            <FileUp className="size-4 text-(--brand-teal-ink)" />
            Import Local options.json
          </h3>
          <p className="mt-1.5 text-sm text-(--text-tertiary)">
            Upload or paste an <code className="text-(--brand-teal-ink)">options.json</code>{" "}
            generated by{" "}
            <code className="text-(--text-secondary)">morphe-desktop options-create</code>.
          </p>

          <form onSubmit={handleApplyOptions} className="mt-4 space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
              <label className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-(--border-subtle) bg-(--bg-page) px-3 py-2 text-xs font-medium text-(--text-secondary) transition focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-(--brand-teal) hover:border-(--brand-teal)/60 sm:w-auto sm:py-1.5">
                <FileUp className="size-3.5 shrink-0" />
                Choose options.json file
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={(e) => {
                    void handleFileUpload(e);
                  }}
                  className="sr-only"
                />
              </label>

              <SelectMenu
                ariaLabel="Target app for options.json"
                size="sm"
                className="w-full min-w-0 sm:w-auto sm:max-w-full"
                value={effectiveTargetAppId}
                onChange={setTargetAppId}
                options={[
                  ...apps.map((app) => ({
                    value: app.id,
                    label: `Attach to: ${app.appName} (${app.id})`,
                  })),
                  { value: "new", label: "+ Create new app entry" },
                ]}
              />
            </div>

            {effectiveTargetAppId === "new" && (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  aria-label="New app name"
                  value={newAppName}
                  onChange={(e) => setNewAppName(e.target.value)}
                  placeholder="App Name (e.g. YouTube)"
                  className="rounded-lg border border-(--border-subtle) bg-(--bg-page) px-3 py-1.5 text-xs text-(--text-primary) focus:border-(--brand-teal) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-teal)"
                />
                <input
                  type="text"
                  aria-label="New app package name"
                  value={newPackageName}
                  onChange={(e) => setNewPackageName(e.target.value)}
                  placeholder="Package (e.g. com.google.android.youtube)"
                  className="rounded-lg border border-(--border-subtle) bg-(--bg-page) px-3 py-1.5 text-xs text-(--text-primary) focus:border-(--brand-teal) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-teal)"
                />
              </div>
            )}

            <textarea
              rows={6}
              aria-label="options.json content"
              value={optionsText}
              onChange={(e) => setOptionsText(e.target.value)}
              placeholder='Paste options.json content here: [{"meta": {...}, "patches": {...}}]'
              className="w-full rounded-xl border border-(--border-subtle) bg-(--bg-elevated) p-3 font-mono text-xs text-(--text-secondary) focus:border-(--brand-teal) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-teal)"
            />

            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-linear-to-r from-(--brand-cobalt) to-(--brand-gradient-end) px-4 py-2 text-sm font-medium text-white transition hover:opacity-90 sm:w-auto"
            >
              Apply options.json
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
