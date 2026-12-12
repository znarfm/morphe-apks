import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import type {
  AppConfig,
  Catalog,
  CatalogApp,
  CatalogSource,
  MorpheConfig,
  PatchBundle,
} from "../types";
import { normalizeRepoSlug } from "./catalogHelpers";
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
} from "./configIO";

export function notifyError(err: unknown, fallback: string) {
  toast.error(err instanceof Error ? err.message : fallback);
}

function isCatalog(value: unknown): value is Catalog {
  return Boolean(
    value && typeof value === "object" && "sources" in value && Array.isArray(value.sources),
  );
}

export function useConfigState(onSwitchToApps: () => void) {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [config, setConfig] = useState<MorpheConfig>(() => createDefaultConfig());
  const [baselineConfigJson, setBaselineConfigJson] = useState<string>(() =>
    exportConfigJson(createDefaultConfig()),
  );
  const [optionsByAppId, setOptionsByAppId] = useState<Record<string, Array<PatchBundle>>>({});
  const [baselineOptionsJson, setBaselineOptionsJson] = useState<string>("{}");
  const [selectedAppId, setSelectedAppId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadRuntimeFiles() {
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
          setBaselineOptionsJson(JSON.stringify(loadedOptions));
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
        setBaselineOptionsJson(JSON.stringify(mappedOptions));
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
    const id = createUniqueAppId("app", config.apps);
    const newApp = createDefaultAppConfig({
      id,
      appName: `Custom App ${config.apps.length + 1}`,
      brand: config.defaultBrand,
      patchesSource: config.defaultPatchesSource,
      patchesVersion: config.defaultPatchesVersion,
    });
    setConfig((prev) => ({ ...prev, apps: [...prev.apps, newApp] }));
    setSelectedAppId(newApp.id);
    onSwitchToApps();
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
    onSwitchToApps();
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
      onSwitchToApps();
      toast.success(`Created ${newApp.appName} with imported options.json.`);
    } else {
      setOptionsByAppId((prev) => ({ ...prev, [targetAppId]: bundles }));
      setSelectedAppId(targetAppId);
      onSwitchToApps();
      toast.success(`Imported options.json into ${targetAppId}.`);
    }
  };

  const currentConfigJson = useMemo(() => exportConfigJson(config), [config]);
  const currentOptionsJson = useMemo(() => JSON.stringify(optionsByAppId), [optionsByAppId]);

  const handleExportZip = async () => {
    try {
      const blob = await exportConfigZip(config, optionsByAppId, catalog);
      downloadBlob(blob, "morphe-config.zip");
      setBaselineConfigJson(currentConfigJson);
      setBaselineOptionsJson(currentOptionsJson);
      toast.success("Exported morphe-config.zip.");
    } catch (error) {
      notifyError(error, "Failed to export morphe-config.zip");
    }
  };

  const handleExportConfigOnly = () => {
    downloadBlob(new Blob([currentConfigJson], { type: "application/json" }), "config.json");
    setBaselineConfigJson(currentConfigJson);
    toast.success("Exported config.json.");
  };

  const handleDownloadAppOptions = (app: AppConfig) => {
    const bundles = buildOptionsForApp(app, catalog, optionsByAppId[app.id]);
    const json = exportOptionsJson(bundles);
    downloadBlob(new Blob([json], { type: "application/json" }), `${app.id}.json`);
    toast.success(`Exported ${app.id}.json.`);
  };

  const isConfigDirty = currentConfigJson !== baselineConfigJson;
  const hasUnsavedChanges = isConfigDirty || currentOptionsJson !== baselineOptionsJson;

  return {
    catalog,
    config,
    setConfig,
    optionsByAppId,
    setOptionsByAppId,
    selectedApp,
    setSelectedAppId,
    isConfigDirty,
    hasUnsavedChanges,
    handleImportCatalogFile,
    handleImportConfigOrZip,
    handleAddCustomApp,
    handleAddAppFromCatalog,
    handleUpdateApp,
    handleRemoveApp,
    handleImportOptionsJson,
    handleExportZip,
    handleExportConfigOnly,
    handleDownloadAppOptions,
  };
}
