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
import { buildForkDispatchUrl } from "../lib/catalogHelpers";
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
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-[var(--text-primary)]">Community Patch Sources</h2>
            <p className="text-sm text-[var(--text-tertiary)]">
              {catalog
                ? `Indexed ${catalog.sources.length} source(s) • CLI ${catalog.cliVersion}`
                : "No catalog.json loaded yet. Import catalog.json or run the Indexer workflow."}
            </p>
          </div>

          {catalog && catalog.sources.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-tertiary)]" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search apps or bundles..."
                  aria-label="Search apps or bundles"
                  className="w-52 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-1.5 pr-3 pl-8 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:border-[var(--brand-teal)] focus:outline-none sm:w-64"
                />
              </div>

              <div className="inline-flex items-center gap-1.5" role="group" aria-label="Catalog view">
                <button
                  type="button"
                  onClick={() => setView("apps")}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                    view === "apps"
                      ? "border-[var(--brand-teal)]/50 bg-[var(--brand-teal)]/15 text-[var(--brand-teal)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-tertiary)] hover:border-[var(--border-hover)] hover:text-[var(--text-primary)]"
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
                      ? "border-[var(--brand-teal)]/50 bg-[var(--brand-teal)]/15 text-[var(--brand-teal)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-tertiary)] hover:border-[var(--border-hover)] hover:text-[var(--text-primary)]"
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
                      className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] transition hover:border-[var(--border-hover)]"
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
                        className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-[var(--bg-hover)]"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <BundleIcon
                            sourceUrl={source.url}
                            name={source.name}
                            className="h-10 w-10"
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="inline-flex items-center gap-1.5 truncate font-semibold text-[var(--text-primary)]">
                                <span className="truncate">{source.name}</span>
                                {getBundleAvatarInfo(source.url).isMorpheOfficial && (
                                  <span
                                    title="Official Morphe Patches"
                                    aria-label="Official Morphe Patches"
                                    className="inline-flex shrink-0 text-[var(--brand-teal)]"
                                  >
                                    <BadgeCheck className="h-4 w-4" />
                                  </span>
                                )}
                              </h3>
                              <span className="rounded-full bg-[var(--bg-surface)] px-2.5 py-0.5 text-xs font-medium text-[var(--text-secondary)]">
                                {source.version || "latest"}
                              </span>
                              {source.prerelease && (
                                <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-medium text-amber-300">
                                  prerelease
                                </span>
                              )}
                            </div>

                            {source.description && (
                              <p className="mt-0.5 line-clamp-2 text-xs text-[var(--text-secondary)]">
                                {source.description}
                              </p>
                            )}

                            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--text-tertiary)]">
                              <a
                                href={href}
                                target="_blank"
                                rel="noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex items-center gap-1 text-[var(--brand-teal)] hover:underline"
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

                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--bg-control)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)]">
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
                        <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
                          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                            {source.apps.map((app) => (
                              <button
                                key={app.packageName}
                                type="button"
                                onClick={() => onAddAppFromCatalog(source, app)}
                                className="group flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3 text-left transition hover:border-[var(--brand-teal)]/60 hover:bg-[var(--bg-surface)]"
                                title={`Add ${app.appName} (${app.packageName})`}
                              >
                                <div className="flex min-w-0 items-center gap-3">
                                  <AppIcon
                                    packageName={app.packageName}
                                    appName={app.appName}
                                    size="md"
                                  />
                                  <div className="min-w-0">
                                    <div className="truncate text-sm font-medium text-[var(--text-primary)]">
                                      {app.appName}
                                    </div>
                                    <div className="truncate font-mono text-[11px] text-[var(--text-tertiary)]">
                                      {app.packageName}
                                    </div>
                                  </div>
                                </div>
                                <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-tertiary)] transition group-hover:border-[var(--brand-teal)]/60 group-hover:text-[var(--brand-teal)]">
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
              <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-center text-sm text-[var(--text-tertiary)]">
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
                    className="flex flex-col justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5 transition hover:border-[var(--brand-teal)]/50"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <AppIcon
                          packageName={item.packageName}
                          appName={item.appName}
                          size="md"
                        />
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold text-[var(--text-primary)]">
                            {item.appName}
                          </div>
                          <div className="truncate font-mono text-[11px] text-[var(--text-tertiary)]">
                            {item.packageName}
                          </div>
                          <div className="mt-0.5 text-[11px] text-[var(--text-tertiary)]">
                            {item.entries.length} bundle{item.entries.length === 1 ? "" : "s"}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onAddAppFromCatalog(primary.source, primary.app)}
                        title={`Add ${item.appName} from ${primary.source.name}`}
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-tertiary)] transition hover:border-[var(--brand-teal)]/60 hover:text-[var(--brand-teal)]"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>

                    {item.entries.length > 1 && (
                      <div className="flex flex-wrap gap-1.5 border-t border-[var(--border-subtle)] pt-2.5">
                        {item.entries.map(({ source, app }) => (
                          <button
                            key={`${source.id}-${source.prerelease}`}
                            type="button"
                            onClick={() => onAddAppFromCatalog(source, app)}
                            className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)] transition hover:border-[var(--brand-teal)]/60 hover:text-[var(--brand-teal)]"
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
            <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-center text-sm text-[var(--text-tertiary)]">
              No apps match &ldquo;{query}&rdquo;.
            </div>
          )
        ) : (
          <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-center text-sm text-[var(--text-tertiary)]">
            No indexed sources available. Use the instructions or local{" "}
            <code className="text-[var(--brand-teal)]">options.json</code> tool below, or import{" "}
            <code className="text-[var(--brand-teal)]">catalog.json</code> from the header.
          </div>
        )}

        <a
          href="https://morphe-patches.software/"
          target="_blank"
          rel="noreferrer"
          className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-3.5 transition hover:border-[var(--brand-teal)]/60 hover:bg-[var(--bg-hover)]"
        >
          <div className="min-w-0">
            <div className="text-sm font-semibold text-[var(--text-primary)]">
              Looking for more apps &amp; community bundles?
            </div>
            <p className="text-xs text-[var(--text-tertiary)]">
              Browse the full Morphe community directory on morphe-patches.software
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--brand-teal)]/15 px-3 py-1.5 text-xs font-medium text-[var(--brand-teal)]">
            Browse more apps
            <ExternalLink className="h-3.5 w-3.5" />
          </span>
        </a>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6">
          <h3 className="flex items-center gap-2 text-base font-semibold text-[var(--text-primary)]">
            <Sparkles className="h-4 w-4 text-[var(--brand-teal)]" />
            Add Custom Patch Source
          </h3>
          <p className="mt-1.5 text-sm text-[var(--text-tertiary)]">
            To index a third-party GitHub repo or patch bundle URL, run the{" "}
            <strong className="text-[var(--text-primary)]">Index Patch Catalog</strong> workflow in your fork:
          </p>

          <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm text-[var(--text-secondary)]">
            <li>
              Open your fork&apos;s{" "}
              <code className="rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 text-xs text-[var(--brand-teal)]">
                index.yml
              </code>{" "}
              workflow under <strong>Actions</strong>.
            </li>
            <li>
              Click <strong>Run workflow</strong> and pass your repository or bundle URL in{" "}
              <code className="rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 text-xs text-[var(--brand-teal)]">
                source_url
              </code>{" "}
              (or add it to{" "}
              <code className="rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 text-xs text-[var(--brand-teal)]">
                sources.json
              </code>{" "}
              in your repo).
            </li>
            <li>
              Wait for the workflow to publish the updated{" "}
              <code className="rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 text-xs text-[var(--brand-teal)]">
                catalog.json
              </code>{" "}
              to GitHub Pages, then reload this page.
            </li>
          </ol>

          <div className="mt-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5 text-xs text-[var(--text-secondary)]">
            <div className="font-medium text-[var(--text-primary)]">Quick link to your fork&apos;s workflow</div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <input
                type="text"
                aria-label="Fork repository"
                value={forkRepo}
                onChange={(e) => setForkRepo(e.target.value)}
                className="min-w-0 flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--brand-teal)] focus:outline-none"
              />
              <a
                href={dispatchUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-lg bg-[var(--brand-teal)]/15 px-3 py-1.5 text-xs font-medium text-[var(--brand-teal)] transition hover:bg-[var(--brand-teal)]/25"
              >
                Open index.yml
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6">
          <h3 className="flex items-center gap-2 text-base font-semibold text-[var(--text-primary)]">
            <FileUp className="h-4 w-4 text-[var(--brand-teal)]" />
            Import Local options.json
          </h3>
          <p className="mt-1.5 text-sm text-[var(--text-tertiary)]">
            Upload or paste an <code className="text-[var(--brand-teal)]">options.json</code> generated by{" "}
            <code className="text-[var(--text-secondary)]">morphe-desktop options-create</code>.
          </p>

          <form onSubmit={handleApplyOptions} className="mt-4 space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--brand-teal)]/60">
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
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--brand-teal)] focus:outline-none"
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
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--brand-teal)] focus:outline-none"
                />
                <input
                  type="text"
                  value={newPackageName}
                  onChange={(e) => setNewPackageName(e.target.value)}
                  placeholder="Package (e.g. com.google.android.youtube)"
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--brand-teal)] focus:outline-none"
                />
              </div>
            )}

            <textarea
              rows={6}
              value={optionsText}
              onChange={(e) => setOptionsText(e.target.value)}
              placeholder='Paste options.json content here: [{"meta": {...}, "patches": {...}}]'
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 font-mono text-xs text-[var(--text-secondary)] focus:border-[var(--brand-teal)] focus:outline-none"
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
          className="rounded-xl border border-[var(--brand-teal)]/40 bg-[var(--brand-teal)]/10 px-4 py-2.5 text-sm text-[var(--brand-teal)]"
        >
          {feedback}
        </div>
      )}
    </div>
  );
}
