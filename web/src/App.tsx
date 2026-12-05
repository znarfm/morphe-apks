import { useEffect, useState } from "react";
import {
  Archive,
  Code2,
  Download,
  FileJson,
  FolderUp,
  Layers,
  Plus,
  Settings,
  Smartphone,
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
import { AppIcon, MorpheLogo } from "./components/Icons";

type TabId = "apps" | "sources" | "global" | "preview";

export function App() {
  const [activeTab, setActiveTab] = useState<TabId>("apps");
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [config, setConfig] = useState<MorpheConfig>(() => createDefaultConfig());
  const [optionsByAppId, setOptionsByAppId] = useState<Record<string, PatchBundle[]>>({});
  const [selectedAppId, setSelectedAppId] = useState<string | null>(null);
  const [customSources] = useState<CustomSource[]>([]);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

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
    let baseId = slugifyAppId(app.appName || app.packageName);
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
      patchesSource: source.url,
      patchesVersion: source.version || "latest",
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
    <div className="min-h-screen bg-[#18181b] text-[#fafafa]">
      <header className="sticky top-0 z-20 border-b border-[#303036] bg-[#18181b]/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <MorpheLogo className="h-8 w-8 shrink-0" />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold tracking-tight text-[#fafafa]">
                  Morphe
                </h1>
                <span className="rounded-full border border-[#303036] bg-[#1f1f23] px-2 py-0.5 text-[10px] font-semibold tracking-wider text-[#a1a1aa] uppercase">
                  APKs
                </span>
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#a1a1aa]">
                <span>
                  {catalog ? `Catalog: ${catalog.sources.length} source(s)` : "Catalog: not loaded"}
                </span>
                <span>•</span>
                <span>
                  Apps: {enabledAppsCount}/{config.apps.length} enabled
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#303036] bg-[#1f1f23] px-3 py-1.5 text-xs font-medium text-[#d4d4d8] transition hover:border-[#20CFCE]/60 hover:text-[#fafafa]">
              <FolderUp className="h-3.5 w-3.5" />
              Import catalog.json
              <input
                type="file"
                accept=".json,application/json"
                onChange={handleImportCatalogFile}
                className="hidden"
              />
            </label>

            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#303036] bg-[#1f1f23] px-3 py-1.5 text-xs font-medium text-[#d4d4d8] transition hover:border-[#20CFCE]/60 hover:text-[#fafafa]">
              <FileJson className="h-3.5 w-3.5" />
              Import config / zip
              <input
                type="file"
                accept=".json,.zip,application/json,application/zip"
                onChange={handleImportConfigOrZip}
                className="hidden"
              />
            </label>

            <button
              type="button"
              onClick={handleExportConfigOnly}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#303036] bg-[#1f1f23] px-3 py-1.5 text-xs font-medium text-[#d4d4d8] transition hover:border-[#20CFCE]/60 hover:text-[#fafafa]"
            >
              <Download className="h-3.5 w-3.5" />
              config.json
            </button>

            <button
              type="button"
              onClick={handleExportZip}
              className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#1E5AA8] to-[#00AFAE] px-4 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:opacity-90"
            >
              <Archive className="h-3.5 w-3.5" />
              Export morphe-config.zip
            </button>
          </div>
        </div>

        <nav
          aria-label="Configurator sections"
          className="mx-auto flex max-w-7xl flex-wrap gap-2 px-4 pb-3 sm:px-6"
        >
          {(
            [
              { id: "apps", label: "Apps & Patches", icon: Smartphone },
              { id: "sources", label: "Sources & Catalog", icon: Layers },
              { id: "global", label: "Global Settings", icon: Settings },
              { id: "preview", label: "JSON Preview", icon: Code2 },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                  isActive
                    ? "border-[#20CFCE]/50 bg-[#20CFCE]/15 text-[#20CFCE]"
                    : "border-[#303036] bg-[#1f1f23] text-[#a1a1aa] hover:border-[#3f3f46] hover:text-[#fafafa]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {statusMessage && (
          <div
            role="status"
            className="mb-4 rounded-xl border border-[#20CFCE]/40 bg-[#20CFCE]/10 px-4 py-2 text-sm text-[#20CFCE]"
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
                <h2 className="text-xs font-semibold tracking-wider text-[#a1a1aa] uppercase">
                  Configured Apps
                </h2>
                <button
                  type="button"
                  onClick={handleAddCustomApp}
                  className="inline-flex items-center gap-1 rounded-full bg-[#20CFCE]/15 px-2.5 py-1 text-xs font-medium text-[#20CFCE] transition hover:bg-[#20CFCE]/25"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add App
                </button>
              </div>

              {config.apps.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#303036] bg-[#1f1f23]/60 p-4 text-xs text-[#a1a1aa]">
                  No apps configured yet. Click <strong className="text-[#fafafa]">Add App</strong>{" "}
                  or pick one from <strong className="text-[#fafafa]">Sources &amp; Catalog</strong>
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
                              ? "border-[#20CFCE]/60 bg-[#20CFCE]/10 text-[#fafafa]"
                              : "border-[#303036] bg-[#1f1f23] text-[#d4d4d8] hover:border-[#3f3f46]"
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
                              <div className="truncate font-mono text-[11px] text-[#a1a1aa]">
                                {app.packageName || "no package"}
                              </div>
                            </div>
                          </div>
                          <span
                            className={`ml-1 h-2 w-2 shrink-0 rounded-full ${
                              app.enabled ? "bg-[#20CFCE]" : "bg-[#52525b]"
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
                <div className="rounded-2xl border border-dashed border-[#303036] bg-[#1f1f23]/60 p-10 text-center text-sm text-[#a1a1aa]">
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
    </div>
  );
}

export default App;
