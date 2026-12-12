import { useEffect, useRef, useState } from "react";
import {
  Archive,
  ChevronDown,
  Download,
  FileJson,
  FolderUp,
  Menu,
  Moon,
  Plus,
  Sun,
} from "lucide-react";
import { Toaster, toast } from "sonner";
import type {
  AppConfig,
  Catalog,
  CatalogApp,
  CatalogSource,
  MorpheConfig,
  PatchBundle,
} from "./types";
import { normalizeRepoSlug } from "./lib/catalogHelpers";
import {
  buildOptionsForApp,
  createDefaultAppConfig,
  createDefaultConfig,
  createUniqueAppId,
  downloadBlob,
  exportConfigJson,
  exportConfigZip,
  exportOptionsJson,
  importConfigZip,
  normalizeConfig,
  normalizeOptionsFile,
  resolveOptionsPath,
} from "./lib/configIO";
import { GlobalSettingsForm } from "./components/GlobalSettingsForm";
import { SourcesBrowser } from "./components/SourcesBrowser";
import { AppEditor } from "./components/AppEditor";
import { AddAppModal } from "./components/AddAppModal";
import { Footer } from "./components/Footer";
import { AppIcon } from "./components/Icons";

type TabId = "apps" | "sources" | "global";
type ColorScheme = "dark" | "light";
type ColorSchemeOverride = ColorScheme | null;

const COLOR_SCHEME_STORAGE_KEY = "color-scheme";

function getSystemScheme(): ColorScheme {
  if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  return "dark";
}

function getInitialOverride(): ColorSchemeOverride {
  try {
    const saved = localStorage.getItem(COLOR_SCHEME_STORAGE_KEY);
    if (saved === "light" || saved === "dark") {
      return saved;
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

function syncColorSchemeMeta(override: ColorSchemeOverride): void {
  if (typeof document === "undefined") {
    return;
  }
  let meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (!meta) {
    meta = document.createElement("meta");
    meta.name = "color-scheme";
    document.head.append(meta);
  }
  meta.content = override ?? "light dark";

  const themeMetas = document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]');
  for (const el of themeMetas) {
    if (override === "dark") {
      el.content = "#18181b";
    } else if (override === "light") {
      el.content = "#ffffff";
    } else {
      el.content = el.media.includes("dark") ? "#18181b" : "#ffffff";
    }
  }
}

function notifyError(err: unknown, fallback: string) {
  toast.error(err instanceof Error ? err.message : fallback);
}

function isCatalog(value: unknown): value is Catalog {
  return (
    value !== null &&
    typeof value === "object" &&
    "sources" in value &&
    Array.isArray(value.sources)
  );
}

function App() {
  const [schemeOverride, setSchemeOverride] = useState<ColorSchemeOverride>(getInitialOverride);
  const [systemScheme, setSystemScheme] = useState<ColorScheme>(getSystemScheme);
  const theme: ColorScheme = schemeOverride ?? systemScheme;
  const [activeTab, setActiveTab] = useState<TabId>("apps");
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [config, setConfig] = useState<MorpheConfig>(() => createDefaultConfig());
  const [baselineConfigJson, setBaselineConfigJson] = useState<string>(() =>
    exportConfigJson(createDefaultConfig()),
  );
  const [optionsByAppId, setOptionsByAppId] = useState<Record<string, Array<PatchBundle>>>({});
  const [selectedAppId, setSelectedAppId] = useState<string | null>(null);
  const [showAddAppModal, setShowAddAppModal] = useState(false);
  const fileMenuPopoverRef = useRef<HTMLDivElement>(null);
  const navMenuPopoverRef = useRef<HTMLDivElement>(null);

  const hideFileMenu = () => {
    fileMenuPopoverRef.current?.hidePopover?.();
  };

  const hideNavMenu = () => {
    navMenuPopoverRef.current?.hidePopover?.();
  };

  useEffect(() => {
    syncColorSchemeMeta(schemeOverride);
  }, [schemeOverride]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }
    const mq =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-color-scheme: dark)")
        : null;
    const handleMediaChange = (e: MediaQueryListEvent) => {
      setSystemScheme(e.matches ? "dark" : "light");
    };
    const handleStorage = (e: StorageEvent) => {
      if (e.key === COLOR_SCHEME_STORAGE_KEY) {
        setSchemeOverride(e.newValue === "light" || e.newValue === "dark" ? e.newValue : null);
      }
    };
    mq?.addEventListener("change", handleMediaChange);
    window.addEventListener("storage", handleStorage);
    return () => {
      mq?.removeEventListener("change", handleMediaChange);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  const toggleTheme = () => {
    const target: ColorScheme = theme === "dark" ? "light" : "dark";
    const nextOverride: ColorSchemeOverride = target === systemScheme ? null : target;
    setSchemeOverride(nextOverride);
    try {
      if (nextOverride) {
        localStorage.setItem(COLOR_SCHEME_STORAGE_KEY, nextOverride);
      } else {
        localStorage.removeItem(COLOR_SCHEME_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  };

  useEffect(() => {
    let cancelled = false;

    async function loadRuntimeFiles() {
      // 1. Auto-load ./catalog.json
      try {
        const res = await fetch("./catalog.json");
        if (res.ok) {
          const data: unknown = await res.json();
          if (!cancelled && isCatalog(data)) {
            setCatalog(data);
          }
        }
      } catch {
        // Optional at runtime
      }

      // 2. Auto-load ./config.json + ./options/*.json
      try {
        const res = await fetch("./config.json");
        if (!res.ok) {
          return;
        }
        const rawConfig: unknown = await res.json();
        const loadedConfig = normalizeConfig(rawConfig);
        if (cancelled) {
          return;
        }
        setConfig(loadedConfig);
        setBaselineConfigJson(exportConfigJson(loadedConfig));
        setSelectedAppId(loadedConfig.apps[0]?.id ?? null);

        const loadedOptions: Record<string, Array<PatchBundle>> = {};
        await Promise.all(
          loadedConfig.apps.map(async (app) => {
            const relPath = resolveOptionsPath(app);
            try {
              const optRes = await fetch(`./${relPath}`);
              if (optRes.ok) {
                const rawOpt: unknown = await optRes.json();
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

  const handleImportCatalogFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) {
      return;
    }
    try {
      const parsed: unknown = JSON.parse(await file.text());
      if (!isCatalog(parsed)) {
        throw new Error("Invalid catalog.json: missing sources array");
      }
      setCatalog(parsed);
      toast.success(`Loaded catalog.json (${parsed.sources.length} source(s)).`);
    } catch (error) {
      notifyError(error, "Failed to import catalog.json");
    }
  };

  const handleImportConfigOrZip = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) {
      return;
    }

    try {
      if (file.name.toLowerCase().endsWith(".zip")) {
        const { config: nextConfig, optionsByPath } = await importConfigZip(
          await file.arrayBuffer(),
        );
        const mappedOptions: Record<string, Array<PatchBundle>> = {};
        for (const app of nextConfig.apps) {
          const cleanPath = resolveOptionsPath(app);
          if (optionsByPath[cleanPath]) {
            mappedOptions[app.id] = optionsByPath[cleanPath];
          }
        }
        setConfig(nextConfig);
        setBaselineConfigJson(exportConfigJson(nextConfig));
        setOptionsByAppId(mappedOptions);
        setSelectedAppId(nextConfig.apps[0]?.id ?? null);
        toast.success(`Imported ${file.name} (${nextConfig.apps.length} app(s)).`);
      } else {
        const nextConfig = normalizeConfig(JSON.parse(await file.text()));
        setConfig(nextConfig);
        setBaselineConfigJson(exportConfigJson(nextConfig));
        setSelectedAppId(nextConfig.apps[0]?.id ?? null);
        toast.success(`Imported ${file.name} (${nextConfig.apps.length} app(s)).`);
      }
    } catch (error) {
      notifyError(error, "Failed to import config");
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
    toast.success(`Added ${newApp.appName}.`);
  };

  const handleAddAppFromCatalog = (source: CatalogSource, app: CatalogApp) => {
    const repoSlug = normalizeRepoSlug(source.url);
    const patchName = repoSlug.includes("/") ? repoSlug.split("/")[1] : source.id || source.name;
    const candidateId = createUniqueAppId(
      `${app.appName || app.packageName}-${patchName}`,
      config.apps,
    );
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
    toast.success(`Added ${newApp.appName} from ${source.name}.`);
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
    const removedIndex = config.apps.findIndex((a) => a.id === appId);
    const removedApp = removedIndex >= 0 ? config.apps[removedIndex] : undefined;
    const removedOptions = optionsByAppId[appId];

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

    toast.success(`Removed ${removedApp?.appName || appId}.`, {
      action: removedApp
        ? {
            label: "Undo",
            onClick: () => {
              setConfig((prev) => {
                if (prev.apps.some((a) => a.id === removedApp.id)) {
                  return prev;
                }
                const nextApps = [...prev.apps];
                nextApps.splice(Math.min(removedIndex, nextApps.length), 0, removedApp);
                return { ...prev, apps: nextApps };
              });
              if (removedOptions) {
                setOptionsByAppId((prev) => ({ ...prev, [removedApp.id]: removedOptions }));
              }
              setSelectedAppId(removedApp.id);
              toast.success(`Restored ${removedApp.appName || removedApp.id}.`);
            },
          }
        : undefined,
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
      const candidateId = createUniqueAppId(name, config.apps);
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
      toast.success(`Created ${newApp.appName} with imported options.json.`);
    } else {
      setOptionsByAppId((prev) => ({ ...prev, [targetAppId]: bundles }));
      setSelectedAppId(targetAppId);
      setActiveTab("apps");
      toast.success(`Imported options.json into ${targetAppId}.`);
    }
  };

  const handleExportZip = async () => {
    try {
      const blob = await exportConfigZip(config, optionsByAppId, catalog);
      downloadBlob(blob, "morphe-config.zip");
      setBaselineConfigJson(exportConfigJson(config));
      toast.success("Exported morphe-config.zip.");
    } catch (error) {
      notifyError(error, "Failed to export morphe-config.zip");
    }
  };

  const handleExportConfigOnly = () => {
    const json = exportConfigJson(config);
    downloadBlob(new Blob([json], { type: "application/json" }), "config.json");
    setBaselineConfigJson(json);
    toast.success("Exported config.json.");
  };

  const handleDownloadAppOptions = (app: AppConfig) => {
    const bundles = buildOptionsForApp(app, catalog, optionsByAppId[app.id]);
    const json = exportOptionsJson(bundles);
    downloadBlob(new Blob([json], { type: "application/json" }), `${app.id}.json`);
    toast.success(`Exported ${app.id}.json.`);
  };

  const isConfigDirty = exportConfigJson(config) !== baselineConfigJson;
  const enabledAppsCount = config.apps.filter((a) => a.enabled).length;

  return (
    <div className="flex min-h-dvh flex-col bg-(--bg-page) text-(--text-primary)">
      <header className="sticky top-0 z-20 border-b border-(--border-subtle) bg-(--bg-glass) backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-2.5 sm:gap-x-4 sm:px-6 lg:py-3.5">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <div className="relative">
              <button
                id="nav-menu-trigger"
                type="button"
                popoverTarget="nav-menu-popover"
                aria-label="Open navigation menu"
                title="Navigation menu"
                className="inline-flex size-8 items-center justify-center rounded-full border border-(--border-subtle) bg-(--bg-card) text-(--text-secondary) transition hover:border-(--border-hover) hover:text-(--text-primary)"
              >
                <Menu className="size-4" />
              </button>

              <div
                id="nav-menu-popover"
                ref={navMenuPopoverRef}
                popover="auto"
                className="nav-menu-popover w-56 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-(--border-subtle) bg-(--bg-card) p-1.5 text-(--text-primary) shadow-xl"
              >
                <nav aria-label="Configurator sections" className="flex flex-col gap-0.5">
                  {(
                    [
                      { id: "apps", label: "Apps & Patches" },
                      { id: "sources", label: "Sources & Catalog" },
                      { id: "global", label: "Global Settings" },
                    ] as const
                  ).map(({ id, label }) => {
                    const isActive = activeTab === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        aria-current={isActive ? "page" : undefined}
                        onClick={() => {
                          setActiveTab(id);
                          hideNavMenu();
                        }}
                        className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-medium transition ${
                          isActive
                            ? "bg-(--brand-teal)/10 text-(--brand-teal)"
                            : "text-(--text-secondary) hover:bg-(--bg-hover) hover:text-(--text-primary)"
                        }`}
                      >
                        <span>{label}</span>
                        {isActive && <span className="size-1.5 rounded-full bg-(--brand-teal)" />}
                      </button>
                    );
                  })}
                </nav>
              </div>
            </div>

            <a
              href="https://morphe.software/"
              target="_blank"
              rel="noreferrer"
              title="Morphe official website"
              className="inline-flex shrink-0 items-center transition hover:opacity-85"
            >
              <img
                src={
                  theme === "dark" ? "./morphe_wordmark_dark.svg" : "./morphe_wordmark_light.svg"
                }
                alt="Morphe"
                className="h-6 w-auto shrink-0 sm:h-8"
              />
            </a>
            <span className="hidden rounded-full border border-(--border-subtle) bg-(--bg-control) px-2.5 py-0.5 text-[11px] font-semibold tracking-wider text-(--text-tertiary) uppercase sm:inline-block">
              APKS
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              id="theme-toggle"
              type="button"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
              title={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
              className="inline-flex size-8 items-center justify-center rounded-full border border-(--border-subtle) bg-(--bg-card) text-(--text-secondary) transition hover:border-(--border-hover) hover:text-(--text-primary)"
            >
              {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </button>

            <div className="relative">
              <button
                id="file-menu-trigger"
                type="button"
                popoverTarget="file-menu-popover"
                aria-label="Import or export files"
                className="inline-flex h-8 items-center gap-1 rounded-full border border-(--border-subtle) bg-(--bg-card) px-2.5 text-xs font-medium text-(--text-secondary) transition hover:border-(--border-hover) hover:text-(--text-primary) sm:h-auto sm:gap-1.5 sm:px-3.5 sm:py-1.5"
              >
                <FileJson className="size-3.5" />
                <span className="hidden sm:inline">Import / Export</span>
                <ChevronDown className="size-3.5" />
              </button>

              <div
                id="file-menu-popover"
                ref={fileMenuPopoverRef}
                popover="auto"
                className="file-menu-popover w-72 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-(--border-subtle) bg-(--bg-card) p-1.5 text-(--text-primary) shadow-xl"
              >
                <label className="flex cursor-pointer items-start gap-2.5 rounded-lg px-3 py-2 text-left transition focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-(--brand-teal) hover:bg-(--bg-hover)">
                  <FileJson className="mt-0.5 size-4 shrink-0 text-(--brand-teal)" />
                  <div>
                    <div className="text-xs font-medium text-(--text-primary)">
                      Import config / zip
                    </div>
                    <div className="text-[11px] text-(--text-tertiary)">
                      Load an existing config.json or morphe-config.zip
                    </div>
                  </div>
                  <input
                    type="file"
                    accept=".json,.zip,application/json,application/zip"
                    onChange={(e) => {
                      hideFileMenu();
                      void handleImportConfigOrZip(e);
                    }}
                    className="sr-only"
                  />
                </label>

                <label className="flex cursor-pointer items-start gap-2.5 rounded-lg px-3 py-2 text-left transition focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-(--brand-teal) hover:bg-(--bg-hover)">
                  <FolderUp className="mt-0.5 size-4 shrink-0 text-(--brand-teal)" />
                  <div>
                    <div className="text-xs font-medium text-(--text-primary)">
                      Import catalog.json
                    </div>
                    <div className="text-[11px] text-(--text-tertiary)">
                      Load a custom indexed patch catalog
                    </div>
                  </div>
                  <input
                    type="file"
                    accept=".json,application/json"
                    onChange={(e) => {
                      hideFileMenu();
                      void handleImportCatalogFile(e);
                    }}
                    className="sr-only"
                  />
                </label>

                <div className="my-1 border-t border-(--border-subtle)" />

                <button
                  type="button"
                  onClick={() => {
                    hideFileMenu();
                    handleExportConfigOnly();
                  }}
                  className="flex w-full items-start gap-2.5 rounded-lg px-3 py-2 text-left transition hover:bg-(--bg-hover)"
                >
                  <Download className="mt-0.5 size-4 shrink-0 text-(--text-secondary)" />
                  <div>
                    <div className="text-xs font-medium text-(--text-primary)">
                      Download config.json
                    </div>
                    <div className="text-[11px] text-(--text-tertiary)">
                      Export config.json without options/*.json
                    </div>
                  </div>
                </button>
              </div>
            </div>

            <button
              id="export-zip-btn"
              type="button"
              onClick={() => {
                void handleExportZip();
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-linear-to-r from-[#1E5AA8] to-[#00AFAE] px-3 py-1.5 text-xs font-semibold text-white transition hover:opacity-90 sm:px-4"
            >
              <Archive className="size-3.5" />
              <span className="hidden sm:inline">Export morphe-config.zip</span>
              <span className="sm:hidden">Export</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        <h1 className="sr-only">Morphe APKs Configurator</h1>
        <div className="mb-5 grid grid-cols-2 gap-2 text-xs text-(--text-tertiary) sm:flex sm:flex-wrap sm:items-center">
          <span className="truncate rounded-full border border-(--border-subtle) bg-(--bg-card) px-2.5 py-1 text-center text-(--text-secondary) sm:py-0.5 sm:text-left">
            {catalog ? `Catalog: ${catalog.sources.length} source(s)` : "Catalog: not loaded"}
          </span>
          <span className="truncate rounded-full border border-(--border-subtle) bg-(--bg-card) px-2.5 py-1 text-center text-(--text-secondary) sm:py-0.5 sm:text-left">
            Apps: {enabledAppsCount}/{config.apps.length} enabled
          </span>
          {isConfigDirty && (
            <span
              role="status"
              aria-live="polite"
              className="col-span-2 truncate rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-center font-medium text-(--text-warning) sm:col-span-1 sm:py-0.5 sm:text-left"
            >
              Unsaved config changes
            </span>
          )}
        </div>

        {activeTab === "apps" && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <aside
              aria-label="Configured apps"
              className="space-y-3 lg:sticky lg:top-20 lg:col-span-3 lg:max-h-[calc(100dvh-6rem)] lg:self-start lg:overflow-y-auto lg:overscroll-contain"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold tracking-wider text-(--text-tertiary) uppercase">
                  Configured Apps
                </h2>
                <button
                  id="add-app-btn"
                  type="button"
                  onClick={() => setShowAddAppModal(true)}
                  className="inline-flex items-center gap-1 rounded-full bg-(--brand-teal)/15 px-2.5 py-1 text-xs font-medium text-(--brand-teal) transition hover:bg-(--brand-teal)/25"
                >
                  <Plus className="size-3.5" />
                  Add App
                </button>
              </div>

              {config.apps.length === 0 ? (
                <div className="rounded-xl border border-dashed border-(--border-subtle) bg-(--bg-card) p-4 text-xs text-(--text-tertiary)">
                  No apps configured yet. Click{" "}
                  <strong className="text-(--text-primary)">Add App</strong> or pick one from{" "}
                  <strong className="text-(--text-primary)">Sources &amp; Catalog</strong>.
                </div>
              ) : (
                <ul className="no-scrollbar flex snap-x snap-mandatory gap-2 overflow-x-auto pb-1 lg:block lg:space-y-2 lg:overflow-visible lg:pb-0">
                  {config.apps.map((app) => {
                    const isSelected = selectedApp?.id === app.id;
                    return (
                      <li key={app.id} className="w-48 shrink-0 snap-start lg:w-full">
                        <button
                          type="button"
                          aria-current={isSelected ? "true" : undefined}
                          onClick={() => setSelectedAppId(app.id)}
                          className={`flex w-full items-center justify-between gap-2.5 rounded-xl border px-3 py-2.5 text-left text-sm transition ${
                            isSelected
                              ? "border-(--brand-teal)/60 bg-(--brand-teal)/10 text-(--text-primary)"
                              : "border-(--border-subtle) bg-(--bg-card) text-(--text-secondary) hover:border-(--border-hover)"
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
                              <div className="truncate font-mono text-[11px] text-(--text-tertiary)">
                                {app.packageName || "no package"}
                              </div>
                            </div>
                          </div>
                          <span
                            aria-hidden="true"
                            className={`ml-1 size-2 shrink-0 rounded-full ${
                              app.enabled ? "bg-(--brand-teal)" : "bg-[#52525b]"
                            }`}
                            title={app.enabled ? "Enabled" : "Disabled"}
                          />
                          <span className="sr-only">{app.enabled ? "Enabled" : "Disabled"}</span>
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
                  optionsBundles={optionsByAppId[selectedApp.id]}
                  onChangeApp={handleUpdateApp}
                  onChangeOptions={(bundles) =>
                    setOptionsByAppId((prev) => ({
                      ...prev,
                      [selectedApp.id]: bundles,
                    }))
                  }
                  onDownloadAppOptions={handleDownloadAppOptions}
                  onImportAppOptions={(appId, rawText) => {
                    try {
                      handleImportOptionsJson(rawText, appId);
                    } catch (error) {
                      notifyError(error, "Failed to import options.json");
                    }
                  }}
                  onRemoveApp={handleRemoveApp}
                  isConfigDirty={isConfigDirty}
                />
              ) : (
                <div className="rounded-2xl border border-dashed border-(--border-subtle) bg-(--bg-card) p-10 text-center text-sm text-(--text-tertiary)">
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
      </main>

      <Footer theme={theme} />

      <Toaster theme={theme} position="bottom-right" richColors closeButton />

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
