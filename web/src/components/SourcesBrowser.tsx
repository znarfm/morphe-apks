import { useState } from "react";
import { ExternalLink, FileUp, Sparkles } from "lucide-react";
import type { AppConfig, Catalog, CatalogApp, CatalogSource } from "../types";
import { buildForkDispatchUrl } from "../lib/catalogHelpers";
import { CatalogPickerControls, CatalogPickerList } from "./CatalogPicker";
import type { CatalogView } from "./CatalogPicker";

interface SourcesBrowserProps {
  catalog: Catalog | null;
  apps: AppConfig[];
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
  const [forkRepo, setForkRepo] = useState("MorpheApp/morphe-apks");
  const [optionsText, setOptionsText] = useState("");
  const [targetAppId, setTargetAppId] = useState<string>(apps[0]?.id ?? "new");
  const [newAppName, setNewAppName] = useState("");
  const [newPackageName, setNewPackageName] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setOptionsText(text);
    e.target.value = "";
  };

  const handleApplyOptions = (e: React.FormEvent) => {
    e.preventDefault();
    if (!optionsText.trim()) return;
    try {
      onImportOptionsJson(
        optionsText,
        targetAppId,
        newAppName.trim() || undefined,
        newPackageName.trim() || undefined,
      );
      setOptionsText("");
      setFeedback("Imported options.json successfully.");
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Failed to parse options.json");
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
              <code className="text-(--brand-teal)">options.json</code> tool below, or import{" "}
              <code className="text-(--brand-teal)">catalog.json</code> from the header.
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
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-(--brand-teal)/15 px-3 py-1.5 text-xs font-medium text-(--brand-teal)">
            Browse more apps
            <ExternalLink className="size-3.5" />
          </span>
        </a>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-(--border-subtle) bg-(--bg-card) p-6">
          <h3 className="flex items-center gap-2 text-base font-semibold text-(--text-primary)">
            <Sparkles className="size-4 text-(--brand-teal)" />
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
              <code className="rounded-sm bg-(--bg-elevated) px-1.5 py-0.5 text-xs text-(--brand-teal)">
                index.yml
              </code>{" "}
              workflow under <strong>Actions</strong>.
            </li>
            <li>
              Click <strong>Run workflow</strong> and pass your repository or bundle URL in{" "}
              <code className="rounded-sm bg-(--bg-elevated) px-1.5 py-0.5 text-xs text-(--brand-teal)">
                source_url
              </code>{" "}
              (or add it to{" "}
              <code className="rounded-sm bg-(--bg-elevated) px-1.5 py-0.5 text-xs text-(--brand-teal)">
                sources.json
              </code>{" "}
              in your repo).
            </li>
            <li>
              Wait for the workflow to publish the updated{" "}
              <code className="rounded-sm bg-(--bg-elevated) px-1.5 py-0.5 text-xs text-(--brand-teal)">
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
                className="inline-flex items-center gap-1 rounded-lg bg-(--brand-teal)/15 px-3 py-1.5 text-xs font-medium text-(--brand-teal) transition hover:bg-(--brand-teal)/25"
              >
                Open index.yml
                <ExternalLink className="size-3" />
              </a>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-(--border-subtle) bg-(--bg-card) p-6">
          <h3 className="flex items-center gap-2 text-base font-semibold text-(--text-primary)">
            <FileUp className="size-4 text-(--brand-teal)" />
            Import Local options.json
          </h3>
          <p className="mt-1.5 text-sm text-(--text-tertiary)">
            Upload or paste an <code className="text-(--brand-teal)">options.json</code> generated
            by <code className="text-(--text-secondary)">morphe-desktop options-create</code>.
          </p>

          <form onSubmit={handleApplyOptions} className="mt-4 space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-(--border-subtle) bg-(--bg-page) px-3 py-1.5 text-xs font-medium text-(--text-secondary) transition focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-(--brand-teal) hover:border-(--brand-teal)/60">
                <FileUp className="size-3.5" />
                Choose options.json file
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={handleFileUpload}
                  className="sr-only"
                />
              </label>

              <select
                aria-label="Target app for options.json"
                value={targetAppId}
                onChange={(e) => setTargetAppId(e.target.value)}
                className="rounded-lg border border-(--border-subtle) bg-(--bg-page) px-2.5 py-1.5 text-xs text-(--text-primary) focus:border-(--brand-teal) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-teal)"
              >
                {apps.map((app) => (
                  <option key={app.id} value={app.id}>
                    Attach to: {app.appName} ({app.id})
                  </option>
                ))}
                <option value="new">+ Create new app entry</option>
              </select>
            </div>

            {targetAppId === "new" && (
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
              className="inline-flex items-center gap-1.5 rounded-full bg-linear-to-r from-[#1E5AA8] to-[#00AFAE] px-4 py-2 text-sm font-medium text-white transition hover:opacity-90"
            >
              Apply options.json
            </button>
          </form>
        </section>
      </div>

      {feedback && (
        <div
          role="status"
          className="rounded-xl border border-(--brand-teal)/40 bg-(--brand-teal)/10 px-4 py-2.5 text-sm text-(--brand-teal)"
        >
          {feedback}
        </div>
      )}
    </div>
  );
}
