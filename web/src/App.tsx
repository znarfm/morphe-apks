import { useEffect, useRef, useState } from "react";
import {
  Archive,
  ChevronDown,
  Download,
  FileJson,
  FolderUp,
  Moon,
  Plus,
  Sun,
} from "lucide-react";
import type {
  AppConfig,
  Catalog,
  CatalogApp,
  CatalogSource,
  CustomSource,
  MorpheConfig,
  PatchBundle,
} from "./types";
import {
  buildOptionsForApp,
  createDefaultAppConfig,
  createDefaultConfig,
  downloadBlob,
  exportConfigJson,
  exportConfigZip,
  exportOptionsJson,
  importConfigZip,
  normalizeConfig,
  normalizeOptionsFile,
  slugifyAppId,
} from "./lib/configIO";
import { GlobalSettingsForm } from "./components/GlobalSettingsForm";
import { SourcesBrowser } from "./components/SourcesBrowser";
import { AppEditor } from "./components/AppEditor";
import { JsonPreview } from "./components/JsonPreview";
import { AddAppModal } from "./components/AddAppModal";
import { AppIcon } from "./components/Icons";

function normalizeRepoSlug(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, "");
  const ghMatch = trimmed.match(/^https?:\/\/github\.com\/([^/]+\/[^/]+?)(?:\.git)?$/i);
  return ghMatch ? ghMatch[1] : trimmed;
}

type TabId = "apps" | "sources" | "global" | "preview";
type ThemeMode = "dark" | "light";

function getInitialTheme(): ThemeMode {
  if (typeof document !== "undefined") {
    const attr = document.documentElement.dataset.theme;
    if (attr === "light" || attr === "dark") return attr;
  }
  return "dark";
}

export function App() {
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [activeTab, setActiveTab] = useState<TabId>("apps");
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [config, setConfig] = useState<MorpheConfig>(() => createDefaultConfig());
  const [optionsByAppId, setOptionsByAppId] = useState<Record<string, PatchBundle[]>>({});
  const [selectedAppId, setSelectedAppId] = useState<string | null>(null);
  const [customSources] = useState<CustomSource[]>([]);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showAddAppModal, setShowAddAppModal] = useState(false);
  const [showFileMenu, setShowFileMenu] = useState(false);
  const fileMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showFileMenu) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (fileMenuRef.current && !fileMenuRef.current.contains(e.target as Node)) {
        setShowFileMenu(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [showFileMenu]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem("morphe-theme", theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  const toggleTheme = () => setTheme((prev) => (prev === "dark" ? "light" : "dark"));

  useEffect(() => {
    let cancelled = false;

    async function loadRuntimeFiles() {
      // 1. Auto-load ./catalog.json
      try {
        const res = await fetch("./catalog.json");
        if (res.ok) {
          const data = (await res.json()) as Catalog;
          if (!cancelled && data && Array.isArray(data.sources)) {
            setCatalog(data);
          }
        }
      } catch {
        // Optional at runtime
      }

      // 2. Auto-load ./config.json + ./options/*.json
      try {
        const res = await fetch("./config.json");
        if (!res.ok) return;
        const rawConfig = await res.json();
        const loadedConfig = normalizeConfig(rawConfig);
        if (cancelled) return;
        setConfig(loadedConfig);
        setSelectedAppId(loadedConfig.apps[0]?.id ?? null);

        const loadedOptions: Record<string, PatchBundle[]> = {};
        await Promise.all(
          loadedConfig.apps.map(async (app) => {
            const relPath = (app.optionsFile || `options/${app.id}.json`).replace(/^\.?\//, "");
            try {
              const optRes = await fetch(`./${relPath}`);
              if (optRes.ok) {
                const rawOpt = await optRes.json();
                loadedOptions[app.id] = normalizeOptionsFile(rawOpt, relPath);
              }
            } catch {
              // Optional per-app options file
            }
          }),
        );
        if (!cancelled) {
          setOptionsByAppId(loadedOptions);
        }
      } catch {
        // Optional at runtime
      }
    }

    void loadRuntimeFiles();
    return () => {
      cancelled = true;
    };
  }, []);

  const selectedApp = config.apps.find((a) => a.id === selectedAppId) ?? config.apps[0];

  const notify = (msg: string) => {
    setErrorMessage(null);
    setStatusMessage(msg);
  };

  const notifyError = (err: unknown, fallback: string) => {
    setStatusMessage(null);
    setErrorMessage(err instanceof Error ? err.message : fallback);
  };

  const handleImportCatalogFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as Catalog;
      if (!parsed || !Array.isArray(parsed.sources)) {
        throw new Error("Invalid catalog.json: missing sources array");
      }
      setCatalog(parsed);
      notify(`Loaded catalog.json (${parsed.sources.length} source(s)).`);
    } catch (err) {
      notifyError(err, "Failed to import catalog.json");
    }
  };

  const handleImportConfigOrZip = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    try {
      if (file.name.toLowerCase().endsWith(".zip")) {
        const { config: nextConfig, optionsByPath } = await importConfigZip(
          await file.arrayBuffer(),
        );
        const mappedOptions: Record<string, PatchBundle[]> = {};
        for (const app of nextConfig.apps) {
          const cleanPath = (app.optionsFile || `options/${app.id}.json`).replace(/^\.?\//, "");
          if (optionsByPath[cleanPath]) {
            mappedOptions[app.id] = optionsByPath[cleanPath];
          }
        }
        setConfig(nextConfig);
        setOptionsByAppId(mappedOptions);
        setSelectedAppId(nextConfig.apps[0]?.id ?? null);
        notify(`Imported ${file.name} (${nextConfig.apps.length} app(s)).`);
      } else {
        const nextConfig = normalizeConfig(JSON.parse(await file.text()));
        setConfig(nextConfig);
        setSelectedAppId(nextConfig.apps[0]?.id ?? null);
        notify(`Imported ${file.name} (${nextConfig.apps.length} app(s)).`);
      }
    } catch (err) {
      notifyError(err, "Failed to import config");
    }
  };

  const handleAddCustomApp = () => {
    const index = config.apps.length + 1;
    const id = `app-${index}`;
    const newApp = createDefaultAppConfig({
      id,
      appName: `Custom App ${index}`,
      brand: config.defaultBrand,
      patchesSource: config.defaultPatchesSource,
      patchesVersion: config.defaultPatchesVersion,
    });
    setConfig((prev) => ({ ...prev, apps: [...prev.apps, newApp] }));
    setSelectedAppId(newApp.id);
    setActiveTab("apps");
  };

  const handleAddAppFromCatalog = (source: CatalogSource, app: CatalogApp) => {
    const repoSlug = normalizeRepoSlug(source.url);
    const patchName = repoSlug.includes("/") ? repoSlug.split("/")[1] : source.id || source.name;
    let baseId = slugifyAppId(`${app.appName || app.packageName}-${patchName}`);
    let candidateId = baseId;
    let counter = 2;
    while (config.apps.some((a) => a.id === candidateId)) {
      candidateId = `${baseId}-${counter++}`;
    }
    const newApp = createDefaultAppConfig({
      id: candidateId,
      appName: app.appName || candidateId,
      packageName: app.packageName,
      brand: config.defaultBrand,
      patchesSource: repoSlug,
      patchesVersion: "latest",
      prerelease: source.prerelease,
      version: app.recommendedVersion || "auto",
      optionsFile: `options/${candidateId}.json`,
    });
    setConfig((prev) => ({ ...prev, apps: [...prev.apps, newApp] }));
    setSelectedAppId(newApp.id);
    setActiveTab("apps");
    notify(`Added ${newApp.appName} from ${source.name}.`);
  };

  const handleUpdateApp = (updated: AppConfig) => {
    const targetId = selectedApp?.id ?? updated.id;
    setConfig((prev) => ({
      ...prev,
      apps: prev.apps.map((a) => (a.id === targetId ? updated : a)),
    }));
    if (targetId !== updated.id) {
      setOptionsByAppId((prev) => {
        const next = { ...prev };
        if (next[targetId]) {
          next[updated.id] = next[targetId];
          delete next[targetId];
        }
        return next;
      });
      setSelectedAppId(updated.id);
    }
  };

  const handleRemoveApp = (appId: string) => {
    setConfig((prev) => {
      const remaining = prev.apps.filter((a) => a.id !== appId);
      if (selectedApp?.id === appId) {
        setSelectedAppId(remaining[0]?.id ?? null);
      }
      return { ...prev, apps: remaining };
    });
    setOptionsByAppId((prev) => {
      const next = { ...prev };
      delete next[appId];
      return next;
    });
  };

  const handleImportOptionsJson = (
    rawText: string,
    targetAppId: string,
    newAppName?: string,
    newPackageName?: string,
  ) => {
    const bundles = normalizeOptionsFile(JSON.parse(rawText));
    if (targetAppId === "new") {
      const name = newAppName || "Imported App";
      let baseId = slugifyAppId(name);
      let candidateId = baseId;
      let counter = 2;
      while (config.apps.some((a) => a.id === candidateId)) {
        candidateId = `${baseId}-${counter++}`;
      }
      const newApp = createDefaultAppConfig({
        id: candidateId,
        appName: name,
        packageName: newPackageName || "",
        brand: config.defaultBrand,
        patchesSource: config.defaultPatchesSource,
        patchesVersion: config.defaultPatchesVersion,
        optionsFile: `options/${candidateId}.json`,
      });
      setConfig((prev) => ({ ...prev, apps: [...prev.apps, newApp] }));
      setOptionsByAppId((prev) => ({ ...prev, [newApp.id]: bundles }));
      setSelectedAppId(newApp.id);
      setActiveTab("apps");
      notify(`Created ${newApp.appName} with imported options.json.`);
    } else {
      setOptionsByAppId((prev) => ({ ...prev, [targetAppId]: bundles }));
      setSelectedAppId(targetAppId);
      setActiveTab("apps");
      notify(`Imported options.json into ${targetAppId}.`);
    }
  };

  const handleExportZip = async () => {
    try {
      const blob = await exportConfigZip(config, optionsByAppId, catalog);
      downloadBlob(blob, "morphe-config.zip");
      notify("Exported morphe-config.zip.");
    } catch (err) {
      notifyError(err, "Failed to export morphe-config.zip");
    }
  };

  const handleExportConfigOnly = () => {
    const json = exportConfigJson(config);
    downloadBlob(new Blob([json], { type: "application/json" }), "config.json");
    notify("Exported config.json.");
  };

  const handleDownloadAppOptions = (app: AppConfig) => {
    const bundles = buildOptionsForApp(app, catalog, optionsByAppId[app.id]);
    const json = exportOptionsJson(bundles);
    downloadBlob(new Blob([json], { type: "application/json" }), `${app.id}.json`);
    notify(`Exported ${app.id}.json.`);
  };

  const enabledAppsCount = config.apps.filter((a) => a.enabled).length;

  return (
    <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-primary)]">
      <header className="sticky top-0 z-20 border-b border-[var(--border-subtle)] bg-[var(--bg-glass)] backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <a
              href="https://morphe.software/"
              target="_blank"
              rel="noreferrer"
              title="Morphe official website"
              className="inline-flex items-center transition hover:opacity-85"
            >
              <img
                src={theme === "dark" ? "./morphe_wordmark_dark.svg" : "./morphe_wordmark_light.svg"}
                alt="Morphe"
                className="h-8 w-auto shrink-0"
              />
            </a>
            <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-control)] px-2.5 py-0.5 text-[11px] font-semibold tracking-wider text-[var(--text-tertiary)] uppercase">
              APKS
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            <nav
              aria-label="Configurator sections"
              className="flex flex-wrap items-center gap-5"
            >
              {(
                [
                  { id: "apps", label: "Apps & Patches" },
                  { id: "sources", label: "Sources & Catalog" },
                  { id: "global", label: "Global Settings" },
                  { id: "preview", label: "JSON Preview" },
                ] as const
              ).map(({ id, label }) => {
                const isActive = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveTab(id)}
                    className={`text-sm font-medium transition ${
                      isActive
                        ? "text-[var(--brand-teal)]"
                        : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </nav>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
              title={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] transition hover:border-[var(--border-hover)] hover:text-[var(--text-primary)]"
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <div className="flex items-center gap-2">
              <div className="relative" ref={fileMenuRef}>
                <button
                  type="button"
                  onClick={() => setShowFileMenu((prev) => !prev)}
                  aria-expanded={showFileMenu}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-hover)] hover:text-[var(--text-primary)]"
                >
                  <FileJson className="h-3.5 w-3.5" />
                  Import / Export
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>

                {showFileMenu && (
                  <div className="absolute right-0 mt-2 w-72 overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-1.5 shadow-xl">
                    <label className="flex cursor-pointer items-start gap-2.5 rounded-lg px-3 py-2 text-left transition hover:bg-[var(--bg-hover)]">
                      <FileJson className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-teal)]" />
                      <div>
                        <div className="text-xs font-medium text-[var(--text-primary)]">
                          Import config / zip
                        </div>
                        <div className="text-[11px] text-[var(--text-tertiary)]">
                          Load an existing config.json or morphe-config.zip
                        </div>
                      </div>
                      <input
                        type="file"
                        accept=".json,.zip,application/json,application/zip"
                        onChange={(e) => {
                          setShowFileMenu(false);
                          void handleImportConfigOrZip(e);
                        }}
                        className="hidden"
                      />
                    </label>

                    <label className="flex cursor-pointer items-start gap-2.5 rounded-lg px-3 py-2 text-left transition hover:bg-[var(--bg-hover)]">
                      <FolderUp className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-teal)]" />
                      <div>
                        <div className="text-xs font-medium text-[var(--text-primary)]">
                          Import catalog.json
                        </div>
                        <div className="text-[11px] text-[var(--text-tertiary)]">
                          Load a custom indexed patch catalog
                        </div>
                      </div>
                      <input
                        type="file"
                        accept=".json,application/json"
                        onChange={(e) => {
                          setShowFileMenu(false);
                          void handleImportCatalogFile(e);
                        }}
                        className="hidden"
                      />
                    </label>

                    <div className="my-1 border-t border-[var(--border-subtle)]" />

                    <button
                      type="button"
                      onClick={() => {
                        setShowFileMenu(false);
                        handleExportConfigOnly();
                      }}
                      className="flex w-full items-start gap-2.5 rounded-lg px-3 py-2 text-left transition hover:bg-[var(--bg-hover)]"
                    >
                      <Download className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
                      <div>
                        <div className="text-xs font-medium text-[var(--text-primary)]">
                          Download config.json
                        </div>
                        <div className="text-[11px] text-[var(--text-tertiary)]">
                          Export config.json without options/*.json
                        </div>
                      </div>
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={handleExportZip}
                className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#1E5AA8] to-[#00AFAE] px-4 py-1.5 text-xs font-semibold text-white transition hover:opacity-90"
              >
                <Archive className="h-3.5 w-3.5" />
                Export morphe-config.zip
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <div className="mb-5 flex flex-wrap items-center gap-2 text-xs text-[var(--text-tertiary)]">
          <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-0.5 text-[var(--text-secondary)]">
            {catalog ? `Catalog: ${catalog.sources.length} source(s)` : "Catalog: not loaded"}
          </span>
          <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-0.5 text-[var(--text-secondary)]">
            Apps: {enabledAppsCount}/{config.apps.length} enabled
          </span>
        </div>
        {statusMessage && (
          <div
            role="status"
            className="mb-4 rounded-xl border border-[var(--brand-teal)]/40 bg-[var(--brand-teal)]/10 px-4 py-2 text-sm text-[var(--brand-teal)]"
          >
            {statusMessage}
          </div>
        )}
        {errorMessage && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-sm text-rose-200"
          >
            {errorMessage}
          </div>
        )}

        {activeTab === "apps" && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <aside className="space-y-3 lg:col-span-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold tracking-wider text-[var(--text-tertiary)] uppercase">
                  Configured Apps
                </h2>
                <button
                  type="button"
                  onClick={() => setShowAddAppModal(true)}
                  className="inline-flex items-center gap-1 rounded-full bg-[var(--brand-teal)]/15 px-2.5 py-1 text-xs font-medium text-[var(--brand-teal)] transition hover:bg-[var(--brand-teal)]/25"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add App
                </button>
              </div>

              {config.apps.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 text-xs text-[var(--text-tertiary)]">
                  No apps configured yet. Click <strong className="text-[var(--text-primary)]">Add App</strong>{" "}
                  or pick one from <strong className="text-[var(--text-primary)]">Sources &amp; Catalog</strong>
                  .
                </div>
              ) : (
                <ul className="space-y-2">
                  {config.apps.map((app) => {
                    const isSelected = selectedApp?.id === app.id;
                    return (
                      <li key={app.id}>
                        <button
                          type="button"
                          onClick={() => setSelectedAppId(app.id)}
                          className={`flex w-full items-center justify-between gap-2.5 rounded-xl border px-3 py-2.5 text-left text-sm transition ${
                            isSelected
                              ? "border-[var(--brand-teal)]/60 bg-[var(--brand-teal)]/10 text-[var(--text-primary)]"
                              : "border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--border-hover)]"
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <AppIcon
                              packageName={app.packageName}
                              appName={app.appName || app.id}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="truncate font-medium">{app.appName || app.id}</div>
                              <div className="truncate font-mono text-[11px] text-[var(--text-tertiary)]">
                                {app.packageName || "no package"}
                              </div>
                            </div>
                          </div>
                          <span
                            className={`ml-1 h-2 w-2 shrink-0 rounded-full ${
                              app.enabled ? "bg-[var(--brand-teal)]" : "bg-[#52525b]"
                            }`}
                            title={app.enabled ? "Enabled" : "Disabled"}
                          />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </aside>

            <div className="lg:col-span-9">
              {selectedApp ? (
                <AppEditor
                  app={selectedApp}
                  catalog={catalog}
                  customSources={customSources}
                  optionsBundles={optionsByAppId[selectedApp.id]}
                  onChangeApp={handleUpdateApp}
                  onChangeOptions={(bundles) =>
                    setOptionsByAppId((prev) => ({
                      ...prev,
                      [selectedApp.id]: bundles,
                    }))
                  }
                  onDownloadAppOptions={handleDownloadAppOptions}
                  onImportAppOptions={(appId, rawText) => handleImportOptionsJson(rawText, appId)}
                  onRemoveApp={handleRemoveApp}
                />
              ) : (
                <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-card)] p-10 text-center text-sm text-[var(--text-tertiary)]">
                  Select an app from the sidebar or add a new app to configure patches and APK
                  sources.
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === "sources" && (
          <SourcesBrowser
            catalog={catalog}
            apps={config.apps}
            onAddAppFromCatalog={handleAddAppFromCatalog}
            onImportOptionsJson={handleImportOptionsJson}
          />
        )}

        {activeTab === "global" && <GlobalSettingsForm config={config} onChange={setConfig} />}

        {activeTab === "preview" && (
          <JsonPreview
            config={config}
            selectedApp={selectedApp}
            optionsByAppId={optionsByAppId}
            catalog={catalog}
          />
        )}
      </main>

      {showAddAppModal && (
        <AddAppModal
          catalog={catalog}
          onSelectFromCatalog={handleAddAppFromCatalog}
          onAddBlankApp={handleAddCustomApp}
          onClose={() => setShowAddAppModal(false)}
        />
      )}
    </div>
  );
}

export default App;
