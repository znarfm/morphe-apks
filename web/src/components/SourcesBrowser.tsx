import { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FileUp,
  LayoutGrid,
  Package,
  Plus,
  Search,
  Sparkles,
} from "lucide-react";
import type { AppConfig, Catalog, CatalogApp, CatalogSource } from "../types";
import { buildForkDispatchUrl } from "../lib/catalogHelpers";
import { AppIcon, BundleIcon } from "./Icons";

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

type BrowseView = "bundles" | "apps";

function toClickableUrl(raw: string): string {
  const trimmed = raw.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(trimmed)) {
    return `https://github.com/${trimmed}`;
  }
  return trimmed;
}

interface AggregatedApp {
  packageName: string;
  appName: string;
  entries: Array<{ source: CatalogSource; app: CatalogApp }>;
}

export function SourcesBrowser({
  catalog,
  apps,
  onAddAppFromCatalog,
  onImportOptionsJson,
}: SourcesBrowserProps) {
  const [view, setView] = useState<BrowseView>("bundles");
  const [query, setQuery] = useState("");
  const [expandedSources, setExpandedSources] = useState<Record<string, boolean>>({});
  const [forkRepo, setForkRepo] = useState("MorpheApp/morphe-apks");
  const [optionsText, setOptionsText] = useState("");
  const [targetAppId, setTargetAppId] = useState<string>(apps[0]?.id ?? "new");
  const [newAppName, setNewAppName] = useState("");
  const [newPackageName, setNewPackageName] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);

  const normalizedQuery = query.trim().toLowerCase();

  const filteredSources = useMemo(() => {
    if (!catalog) return [];
    if (!normalizedQuery) return catalog.sources;
    return catalog.sources.filter(
      (s) =>
        s.name.toLowerCase().includes(normalizedQuery) ||
        s.url.toLowerCase().includes(normalizedQuery) ||
        (s.description?.toLowerCase().includes(normalizedQuery) ?? false) ||
        s.apps.some(
          (a) =>
            a.appName.toLowerCase().includes(normalizedQuery) ||
            a.packageName.toLowerCase().includes(normalizedQuery),
        ),
    );
  }, [catalog, normalizedQuery]);

  const aggregatedApps = useMemo<AggregatedApp[]>(() => {
    if (!catalog) return [];
    const byPkg = new Map<string, AggregatedApp>();
    for (const source of catalog.sources) {
      for (const app of source.apps) {
        const existing = byPkg.get(app.packageName);
        if (existing) {
          existing.entries.push({ source, app });
        } else {
          byPkg.set(app.packageName, {
            packageName: app.packageName,
            appName: app.appName,
            entries: [{ source, app }],
          });
        }
      }
    }
    const list = Array.from(byPkg.values()).sort((a, b) => a.appName.localeCompare(b.appName));
    if (!normalizedQuery) return list;
    return list.filter(
      (item) =>
        item.appName.toLowerCase().includes(normalizedQuery) ||
        item.packageName.toLowerCase().includes(normalizedQuery) ||
        item.entries.some((e) => e.source.name.toLowerCase().includes(normalizedQuery)),
    );
  }, [catalog, normalizedQuery]);

  const toggleSource = (key: string, defaultExpanded: boolean) => {
    setExpandedSources((prev) => ({
      ...prev,
      [key]: !(prev[key] ?? defaultExpanded),
    }));
  };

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
      <section className="rounded-2xl border border-[#303036] bg-[#1f1f23] p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-[#fafafa]">Community Patch Sources</h2>
            <p className="text-sm text-[#a1a1aa]">
              {catalog
                ? `Indexed ${catalog.sources.length} source(s) • CLI ${catalog.cliVersion}`
                : "No catalog.json loaded yet. Import catalog.json or run the Indexer workflow."}
            </p>
          </div>

          {catalog && catalog.sources.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#71717a]" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search apps or bundles..."
                  aria-label="Search apps or bundles"
                  className="w-52 rounded-full border border-[#303036] bg-[#141417] py-1.5 pr-3 pl-8 text-xs text-[#fafafa] placeholder:text-[#71717a] focus:border-[#20CFCE] focus:outline-none sm:w-64"
                />
              </div>

              <div className="inline-flex items-center gap-1.5" role="group" aria-label="Catalog view">
                <button
                  type="button"
                  onClick={() => setView("apps")}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                    view === "apps"
                      ? "border-[#20CFCE]/50 bg-[#20CFCE]/15 text-[#20CFCE]"
                      : "border-[#303036] bg-[#18181b] text-[#a1a1aa] hover:border-[#3f3f46] hover:text-[#fafafa]"
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  Apps
                </button>
                <button
                  type="button"
                  onClick={() => setView("bundles")}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                    view === "bundles"
                      ? "border-[#20CFCE]/50 bg-[#20CFCE]/15 text-[#20CFCE]"
                      : "border-[#303036] bg-[#18181b] text-[#a1a1aa] hover:border-[#3f3f46] hover:text-[#fafafa]"
                  }`}
                >
                  <Package className="h-3.5 w-3.5" />
                  Bundles
                </button>
              </div>
            </div>
          )}
        </div>

        {catalog && catalog.sources.length > 0 ? (
          view === "bundles" ? (
            filteredSources.length > 0 ? (
              <div className="space-y-3">
                {filteredSources.map((source) => {
                  const sourceKey = `${source.id}-${source.prerelease}`;
                  const defaultExpanded = source.apps.length <= 6;
                  const isExpanded = expandedSources[sourceKey] ?? defaultExpanded;
                  const href = toClickableUrl(source.url);

                  return (
                    <div
                      key={sourceKey}
                      className="overflow-hidden rounded-xl border border-[#303036] bg-[#18181b] transition hover:border-[#3f3f46]"
                    >
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => toggleSource(sourceKey, defaultExpanded)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            toggleSource(sourceKey, defaultExpanded);
                          }
                        }}
                        aria-expanded={isExpanded}
                        className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-white/[0.02]"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <BundleIcon
                            sourceUrl={source.url}
                            name={source.name}
                            className="h-10 w-10"
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="truncate font-semibold text-[#fafafa]">
                                {source.name}
                              </h3>
                              <span className="rounded-full bg-[#27272a] px-2.5 py-0.5 text-xs font-medium text-[#d4d4d8]">
                                {source.version || "latest"}
                              </span>
                              {source.prerelease && (
                                <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-medium text-amber-300">
                                  prerelease
                                </span>
                              )}
                            </div>

                            {source.description && (
                              <p className="mt-0.5 line-clamp-2 text-xs text-[#d4d4d8]">
                                {source.description}
                              </p>
                            )}

                            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#a1a1aa]">
                              <a
                                href={href}
                                target="_blank"
                                rel="noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex items-center gap-1 text-[#20CFCE] hover:underline"
                              >
                                <span className="truncate">{source.url}</span>
                                <ExternalLink className="h-3 w-3 shrink-0" />
                              </a>
                              <span>•</span>
                              <span>
                                {source.apps.length} app(s) • {source.patches.length} patch(es)
                              </span>
                            </div>
                          </div>
                        </div>

                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/[0.06] px-2.5 py-1 text-xs font-medium text-[#d4d4d8]">
                          {isExpanded ? (
                            <>
                              Hide
                              <ChevronDown className="h-3.5 w-3.5" />
                            </>
                          ) : (
                            <>
                              {source.apps.length} apps
                              <ChevronRight className="h-3.5 w-3.5" />
                            </>
                          )}
                        </span>
                      </div>

                      {isExpanded && source.apps.length > 0 && (
                        <div className="border-t border-[#303036] bg-[#141417]/60 p-4">
                          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                            {source.apps.map((app) => (
                              <button
                                key={app.packageName}
                                type="button"
                                onClick={() => onAddAppFromCatalog(source, app)}
                                className="group flex items-center justify-between gap-3 rounded-xl border border-[#303036] bg-[#1f1f23] p-3 text-left transition hover:border-[#20CFCE]/60 hover:bg-[#232329]"
                                title={`Add ${app.appName} (${app.packageName})`}
                              >
                                <div className="flex min-w-0 items-center gap-3">
                                  <AppIcon
                                    packageName={app.packageName}
                                    appName={app.appName}
                                    size="md"
                                  />
                                  <div className="min-w-0">
                                    <div className="truncate text-sm font-medium text-[#fafafa]">
                                      {app.appName}
                                    </div>
                                    <div className="truncate font-mono text-[11px] text-[#a1a1aa]">
                                      {app.packageName}
                                    </div>
                                  </div>
                                </div>
                                <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#303036] bg-[#18181b] text-[#a1a1aa] transition group-hover:border-[#20CFCE]/60 group-hover:text-[#20CFCE]">
                                  <Plus className="h-3.5 w-3.5" />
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
            ) : (
              <div className="rounded-xl border border-dashed border-[#303036] bg-[#18181b]/60 p-6 text-center text-sm text-[#a1a1aa]">
                No bundles match &ldquo;{query}&rdquo;.
              </div>
            )
          ) : aggregatedApps.length > 0 ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {aggregatedApps.map((item) => {
                const primary = item.entries[0];
                return (
                  <div
                    key={item.packageName}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-[#303036] bg-[#18181b] p-3.5 transition hover:border-[#20CFCE]/50"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <AppIcon
                          packageName={item.packageName}
                          appName={item.appName}
                          size="md"
                        />
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold text-[#fafafa]">
                            {item.appName}
                          </div>
                          <div className="truncate font-mono text-[11px] text-[#a1a1aa]">
                            {item.packageName}
                          </div>
                          <div className="mt-0.5 text-[11px] text-[#71717a]">
                            {item.entries.length} bundle{item.entries.length === 1 ? "" : "s"}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onAddAppFromCatalog(primary.source, primary.app)}
                        title={`Add ${item.appName} from ${primary.source.name}`}
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#303036] bg-[#1f1f23] text-[#a1a1aa] transition hover:border-[#20CFCE]/60 hover:text-[#20CFCE]"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>

                    {item.entries.length > 1 && (
                      <div className="flex flex-wrap gap-1.5 border-t border-[#303036] pt-2.5">
                        {item.entries.map(({ source, app }) => (
                          <button
                            key={`${source.id}-${source.prerelease}`}
                            type="button"
                            onClick={() => onAddAppFromCatalog(source, app)}
                            className="inline-flex items-center gap-1 rounded-full border border-[#303036] bg-[#1f1f23] px-2 py-0.5 text-[11px] text-[#d4d4d8] transition hover:border-[#20CFCE]/60 hover:text-[#20CFCE]"
                            title={`Add ${app.appName} using ${source.name}`}
                          >
                            <Plus className="h-2.5 w-2.5" />
                            {source.name}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-[#303036] bg-[#18181b]/60 p-6 text-center text-sm text-[#a1a1aa]">
              No apps match &ldquo;{query}&rdquo;.
            </div>
          )
        ) : (
          <div className="rounded-xl border border-dashed border-[#303036] bg-[#18181b]/60 p-6 text-center text-sm text-[#a1a1aa]">
            No indexed sources available. Use the instructions or local{" "}
            <code className="text-[#20CFCE]">options.json</code> tool below, or import{" "}
            <code className="text-[#20CFCE]">catalog.json</code> from the header.
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-[#303036] bg-[#1f1f23] p-6">
          <h3 className="flex items-center gap-2 text-base font-semibold text-[#fafafa]">
            <Sparkles className="h-4 w-4 text-[#20CFCE]" />
            Add Custom Patch Source
          </h3>
          <p className="mt-1.5 text-sm text-[#a1a1aa]">
            To index a third-party GitHub repo or patch bundle URL, run the{" "}
            <strong className="text-[#fafafa]">Index Patch Catalog</strong> workflow in your fork:
          </p>

          <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm text-[#d4d4d8]">
            <li>
              Open your fork&apos;s{" "}
              <code className="rounded bg-[#141417] px-1.5 py-0.5 text-xs text-[#20CFCE]">
                index.yml
              </code>{" "}
              workflow under <strong>Actions</strong>.
            </li>
            <li>
              Click <strong>Run workflow</strong> and pass your repository or bundle URL in{" "}
              <code className="rounded bg-[#141417] px-1.5 py-0.5 text-xs text-[#20CFCE]">
                source_url
              </code>{" "}
              (or add it to{" "}
              <code className="rounded bg-[#141417] px-1.5 py-0.5 text-xs text-[#20CFCE]">
                sources.json
              </code>{" "}
              in your repo).
            </li>
            <li>
              Wait for the workflow to publish the updated{" "}
              <code className="rounded bg-[#141417] px-1.5 py-0.5 text-xs text-[#20CFCE]">
                catalog.json
              </code>{" "}
              to GitHub Pages, then reload this page.
            </li>
          </ol>

          <div className="mt-5 rounded-xl border border-[#303036] bg-[#18181b] p-3.5 text-xs text-[#d4d4d8]">
            <div className="font-medium text-[#fafafa]">Quick link to your fork&apos;s workflow</div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <input
                type="text"
                aria-label="Fork repository"
                value={forkRepo}
                onChange={(e) => setForkRepo(e.target.value)}
                className="min-w-0 flex-1 rounded-lg border border-[#303036] bg-[#141417] px-2.5 py-1.5 text-xs text-[#fafafa] focus:border-[#20CFCE] focus:outline-none"
              />
              <a
                href={dispatchUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-lg bg-[#20CFCE]/15 px-3 py-1.5 text-xs font-medium text-[#20CFCE] transition hover:bg-[#20CFCE]/25"
              >
                Open index.yml
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-[#303036] bg-[#1f1f23] p-6">
          <h3 className="flex items-center gap-2 text-base font-semibold text-[#fafafa]">
            <FileUp className="h-4 w-4 text-[#20CFCE]" />
            Import Local options.json
          </h3>
          <p className="mt-1.5 text-sm text-[#a1a1aa]">
            Upload or paste an <code className="text-[#20CFCE]">options.json</code> generated by{" "}
            <code className="text-[#d4d4d8]">morphe-desktop options-create</code>.
          </p>

          <form onSubmit={handleApplyOptions} className="mt-4 space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#303036] bg-[#18181b] px-3 py-1.5 text-xs font-medium text-[#d4d4d8] transition hover:border-[#20CFCE]/60">
                <FileUp className="h-3.5 w-3.5" />
                Choose options.json file
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>

              <select
                aria-label="Target app for options.json"
                value={targetAppId}
                onChange={(e) => setTargetAppId(e.target.value)}
                className="rounded-lg border border-[#303036] bg-[#18181b] px-2.5 py-1.5 text-xs text-[#fafafa] focus:border-[#20CFCE] focus:outline-none"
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
                  value={newAppName}
                  onChange={(e) => setNewAppName(e.target.value)}
                  placeholder="App Name (e.g. YouTube)"
                  className="rounded-lg border border-[#303036] bg-[#18181b] px-3 py-1.5 text-xs text-[#fafafa] focus:border-[#20CFCE] focus:outline-none"
                />
                <input
                  type="text"
                  value={newPackageName}
                  onChange={(e) => setNewPackageName(e.target.value)}
                  placeholder="Package (e.g. com.google.android.youtube)"
                  className="rounded-lg border border-[#303036] bg-[#18181b] px-3 py-1.5 text-xs text-[#fafafa] focus:border-[#20CFCE] focus:outline-none"
                />
              </div>
            )}

            <textarea
              rows={6}
              value={optionsText}
              onChange={(e) => setOptionsText(e.target.value)}
              placeholder='Paste options.json content here: [{"meta": {...}, "patches": {...}}]'
              className="w-full rounded-xl border border-[#303036] bg-[#141417] p-3 font-mono text-xs text-[#d4d4d8] focus:border-[#20CFCE] focus:outline-none"
            />

            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#1E5AA8] to-[#00AFAE] px-4 py-2 text-sm font-medium text-white transition hover:opacity-90"
            >
              Apply options.json
            </button>
          </form>
        </section>
      </div>

      {feedback && (
        <div
          role="status"
          className="rounded-xl border border-[#20CFCE]/40 bg-[#20CFCE]/10 px-4 py-2.5 text-sm text-[#20CFCE]"
        >
          {feedback}
        </div>
      )}
    </div>
  );
}
