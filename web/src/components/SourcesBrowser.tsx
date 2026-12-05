import { useMemo, useState } from "react";
import {
  BadgeCheck,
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
import { aggregateCatalogApps, buildForkDispatchUrl } from "../lib/catalogHelpers";
import { getBundleAvatarInfo } from "../lib/icons";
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

function toClickableUrl(raw: string): string | null {
  const trimmed = raw.trim();
  const candidate = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(trimmed)
    ? `https://github.com/${trimmed}`
    : trimmed;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.href;
    }
  } catch {
    // Invalid URL
  }
  return null;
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

  const aggregatedApps = useMemo(
    () => aggregateCatalogApps(catalog, normalizedQuery),
    [catalog, normalizedQuery],
  );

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
      <section className="rounded-2xl border border-(--border-subtle) bg-(--bg-card) p-6">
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
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-(--text-tertiary)" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search apps or bundles..."
                  aria-label="Search apps or bundles"
                  className="w-52 rounded-full border border-(--border-subtle) bg-(--bg-elevated) py-1.5 pr-3 pl-8 text-xs text-(--text-primary) placeholder:text-(--text-tertiary) focus:border-(--brand-teal) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-teal) sm:w-64"
                />
              </div>

              <div
                className="inline-flex items-center gap-1.5"
                role="group"
                aria-label="Catalog view"
              >
                <button
                  type="button"
                  aria-pressed={view === "apps"}
                  onClick={() => setView("apps")}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                    view === "apps"
                      ? "border-(--brand-teal)/50 bg-(--brand-teal)/15 text-(--brand-teal)"
                      : "border-(--border-subtle) bg-(--bg-page) text-(--text-tertiary) hover:border-(--border-hover) hover:text-(--text-primary)"
                  }`}
                >
                  <LayoutGrid className="size-3.5" />
                  Apps
                </button>
                <button
                  type="button"
                  aria-pressed={view === "bundles"}
                  onClick={() => setView("bundles")}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                    view === "bundles"
                      ? "border-(--brand-teal)/50 bg-(--brand-teal)/15 text-(--brand-teal)"
                      : "border-(--border-subtle) bg-(--bg-page) text-(--text-tertiary) hover:border-(--border-hover) hover:text-(--text-primary)"
                  }`}
                >
                  <Package className="size-3.5" />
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
                      className="overflow-hidden rounded-xl border border-(--border-subtle) bg-(--bg-page) transition hover:border-(--border-hover)"
                    >
                      <div className="flex w-full items-center justify-between gap-3 px-4 py-3.5">
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          <BundleIcon
                            sourceUrl={source.url}
                            name={source.name}
                            className="size-10"
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="inline-flex items-center gap-1.5 truncate font-semibold text-(--text-primary)">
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
                              <span className="rounded-full bg-(--bg-surface) px-2.5 py-0.5 text-xs font-medium text-(--text-secondary)">
                                {source.version || "latest"}
                              </span>
                              {source.prerelease && (
                                <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-medium text-(--text-warning)">
                                  prerelease
                                </span>
                              )}
                            </div>

                            {source.description && (
                              <p className="mt-0.5 line-clamp-2 text-xs text-(--text-secondary)">
                                {source.description}
                              </p>
                            )}

                            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-(--text-tertiary)">
                              {href ? (
                                <a
                                  href={href}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 text-(--brand-teal) hover:underline"
                                >
                                  <span className="truncate">{source.url}</span>
                                  <ExternalLink className="size-3 shrink-0" />
                                </a>
                              ) : (
                                <span className="truncate">{source.url}</span>
                              )}
                              <span>•</span>
                              <span>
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
                        <div className="border-t border-(--border-subtle) bg-(--bg-surface) p-4">
                          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                            {source.apps.map((app) => (
                              <button
                                key={app.packageName}
                                type="button"
                                onClick={() => onAddAppFromCatalog(source, app)}
                                className="group flex items-center justify-between gap-3 rounded-xl border border-(--border-subtle) bg-(--bg-card) p-3 text-left transition hover:border-(--brand-teal)/60 hover:bg-(--bg-surface)"
                                title={`Add ${app.appName} (${app.packageName})`}
                              >
                                <div className="flex min-w-0 items-center gap-3">
                                  <AppIcon
                                    packageName={app.packageName}
                                    appName={app.appName}
                                    size="md"
                                  />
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
            ) : (
              <div className="rounded-xl border border-dashed border-(--border-subtle) bg-(--bg-surface) p-6 text-center text-sm text-(--text-tertiary)">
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
                    className="flex flex-col justify-between gap-3 rounded-xl border border-(--border-subtle) bg-(--bg-page) p-3.5 transition hover:border-(--brand-teal)/50"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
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
                        onClick={() => onAddAppFromCatalog(primary.source, primary.app)}
                        title={`Add ${item.appName} from ${primary.source.name}`}
                        aria-label={`Add ${item.appName} from ${primary.source.name}`}
                        className="inline-flex size-8 shrink-0 items-center justify-center rounded-full border border-(--border-subtle) bg-(--bg-card) text-(--text-tertiary) transition hover:border-(--brand-teal)/60 hover:text-(--brand-teal)"
                      >
                        <Plus className="size-4" />
                      </button>
                    </div>

                    {item.entries.length > 1 && (
                      <div className="flex flex-wrap gap-1.5 border-t border-(--border-subtle) pt-2.5">
                        {item.entries.map(({ source, app }) => (
                          <button
                            key={`${source.id}-${source.prerelease}`}
                            type="button"
                            onClick={() => onAddAppFromCatalog(source, app)}
                            className="inline-flex items-center gap-1 rounded-full border border-(--border-subtle) bg-(--bg-card) px-2 py-0.5 text-[11px] text-(--text-secondary) transition hover:border-(--brand-teal)/60 hover:text-(--brand-teal)"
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
          ) : (
            <div className="rounded-xl border border-dashed border-(--border-subtle) bg-(--bg-surface) p-6 text-center text-sm text-(--text-tertiary)">
              No apps match &ldquo;{query}&rdquo;.
            </div>
          )
        ) : (
          <div className="rounded-xl border border-dashed border-(--border-subtle) bg-(--bg-surface) p-6 text-center text-sm text-(--text-tertiary)">
            No indexed sources available. Use the instructions or local{" "}
            <code className="text-(--brand-teal)">options.json</code> tool below, or import{" "}
            <code className="text-(--brand-teal)">catalog.json</code> from the header.
          </div>
        )}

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
