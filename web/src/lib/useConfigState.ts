import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "./toast";
import type {
  AppConfig,
  Catalog,
  CatalogApp,
  CatalogSource,
  MorpheConfig,
  PatchBundle,
} from "../types";
import {
  buildOptionsForApp,
  createDefaultAppConfig,
  createDefaultConfig,
  createUniqueAppId,
  downloadBlob,
  exportConfigJson,
  exportConfigZip,
  exportOptionsJson,
  normalizeOptionsFile,
} from "./configIO";
import {
  areOptionsBaselinesEqual,
  serializeOptionsByApp,
  updateAppBaseline,
} from "./optionsBaseline";
import {
  buildCatalogAppConfig,
  fetchRuntimeCatalog,
  fetchRuntimeConfig,
  fetchRuntimeOptions,
  parseCatalogFile,
  parseConfigOrZipFile,
} from "./runtimeLoader";

export function notifyError(err: unknown, fallback: string) {
  toast.error(err instanceof Error ? err.message : fallback);
}

export function useConfigState(onSwitchToApps: () => void) {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [config, setConfigState] = useState<MorpheConfig>(() => createDefaultConfig());
  const [baselineConfigJson, setBaselineConfigJson] = useState<string>(() =>
    exportConfigJson(createDefaultConfig()),
  );
  const [optionsByAppId, setOptionsByAppIdState] = useState<Record<string, Array<PatchBundle>>>({});
  const [baselineOptionsByApp, setBaselineOptionsByApp] = useState<Map<string, string>>(
    () => new Map(),
  );
  const [selection, setSelection] = useState<{ id: string | null; key: number }>({
    id: null,
    key: 0,
  });
  const pendingUndoIdsRef = useRef<Set<string>>(new Set());
  const latestConfigRef = useRef(config);
  const userTouchedRef = useRef(false);
  const catalogTouchedRef = useRef(false);

  const setConfig: React.Dispatch<React.SetStateAction<MorpheConfig>> = (value) => {
    userTouchedRef.current = true;
    setConfigState(value);
  };

  const setOptionsByAppId: React.Dispatch<
    React.SetStateAction<Record<string, Array<PatchBundle>>>
  > = (value) => {
    userTouchedRef.current = true;
    setOptionsByAppIdState(value);
  };

  const setSelectedAppId = (id: string | null) => {
    setSelection((prev) => (prev.id === id ? prev : { id, key: prev.key + 1 }));
  };

  const resetSelectedAppId = (id: string | null) => {
    setSelection((prev) => ({ id, key: prev.key + 1 }));
  };

  const getReservedApps = () => [
    ...config.apps,
    ...Array.from(pendingUndoIdsRef.current, (id) => ({ id })),
  ];

  useEffect(() => {
    let cancelled = false;

    async function loadRuntimeFiles() {
      const catalogPromise = fetchRuntimeCatalog();
      const configPromise = fetchRuntimeConfig();
      const loadedCatalog = await catalogPromise;
      if (!cancelled && loadedCatalog && !catalogTouchedRef.current) {
        setCatalog(loadedCatalog);
      }

      const loadedConfig = await configPromise;
      if (cancelled || !loadedConfig || userTouchedRef.current) {
        return;
      }
      setConfigState(loadedConfig);
      setBaselineConfigJson(exportConfigJson(loadedConfig));
      resetSelectedAppId(loadedConfig.apps[0]?.id ?? null);

      const loadedOptions = await fetchRuntimeOptions(loadedConfig);
      if (!cancelled && !userTouchedRef.current) {
        setOptionsByAppIdState(loadedOptions);
        setBaselineOptionsByApp(serializeOptionsByApp(loadedOptions));
      }
    }

    void loadRuntimeFiles();
    return () => {
      cancelled = true;
    };
  }, []);

  const selectedApp = config.apps.find((a) => a.id === selection.id) ?? config.apps[0];

  const handleImportCatalogFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) {
      return;
    }
    catalogTouchedRef.current = true;
    try {
      const parsed = await parseCatalogFile(file);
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
    userTouchedRef.current = true;
    try {
      const { config: nextConfig, optionsByAppId: mappedOptions } =
        await parseConfigOrZipFile(file);
      setConfigState(nextConfig);
      setBaselineConfigJson(exportConfigJson(nextConfig));
      if (mappedOptions) {
        setOptionsByAppIdState(mappedOptions);
        setBaselineOptionsByApp(serializeOptionsByApp(mappedOptions));
      } else {
        setOptionsByAppIdState({});
        setBaselineOptionsByApp(new Map());
      }
      resetSelectedAppId(nextConfig.apps[0]?.id ?? null);
      toast.success(`Imported ${file.name} (${nextConfig.apps.length} app(s)).`);
    } catch (error) {
      notifyError(error, "Failed to import config");
    }
  };

  const handleAddCustomApp = () => {
    const id = createUniqueAppId("app", getReservedApps());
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
    const newApp = buildCatalogAppConfig(config, source, app, getReservedApps());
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
      setSelection((prev) => ({ id: updated.id, key: prev.key }));
    }
  };

  const handleRemoveApp = (appId: string) => {
    const removedIndex = config.apps.findIndex((a) => a.id === appId);
    const removedApp = removedIndex >= 0 ? config.apps[removedIndex] : undefined;
    const removedOptions = optionsByAppId[appId];

    if (removedApp) {
      pendingUndoIdsRef.current.add(removedApp.id);
    }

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

    const releaseUndoId = () => {
      if (removedApp) {
        pendingUndoIdsRef.current.delete(removedApp.id);
      }
    };

    toast.success(`Removed ${removedApp?.appName || appId}.`, {
      onDismiss: releaseUndoId,
      onAutoClose: releaseUndoId,
      action: removedApp
        ? {
            label: "Undo",
            onClick: () => {
              releaseUndoId();
              if (latestConfigRef.current.apps.some((a) => a.id === removedApp.id)) {
                toast.error(
                  `Cannot restore ${removedApp.appName || removedApp.id}: an app with ID "${removedApp.id}" already exists.`,
                );
                return;
              }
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
      const candidateId = createUniqueAppId(name, getReservedApps());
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
  const currentOptionsByApp = useMemo(
    () => serializeOptionsByApp(optionsByAppId),
    [optionsByAppId],
  );
  const latestConfigJsonRef = useRef(currentConfigJson);
  const latestOptionsByAppRef = useRef(currentOptionsByApp);

  useEffect(() => {
    latestConfigRef.current = config;
    latestConfigJsonRef.current = currentConfigJson;
    latestOptionsByAppRef.current = currentOptionsByApp;
  }, [config, currentConfigJson, currentOptionsByApp]);

  const handleExportZip = async () => {
    const snapshotConfigJson = currentConfigJson;
    const snapshotOptionsByApp = currentOptionsByApp;
    try {
      const blob = await exportConfigZip(config, optionsByAppId, catalog);
      downloadBlob(blob, "morphe-config.zip");
      if (latestConfigJsonRef.current === snapshotConfigJson) {
        setBaselineConfigJson(snapshotConfigJson);
      }
      if (areOptionsBaselinesEqual(latestOptionsByAppRef.current, snapshotOptionsByApp)) {
        setBaselineOptionsByApp(snapshotOptionsByApp);
      }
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
    setBaselineOptionsByApp((prev) =>
      updateAppBaseline(prev, app.id, currentOptionsByApp.get(app.id)),
    );
    toast.success(`Exported ${app.id}.json.`);
  };

  const isConfigDirty = currentConfigJson !== baselineConfigJson;
  const hasUnsavedChanges =
    isConfigDirty || !areOptionsBaselinesEqual(currentOptionsByApp, baselineOptionsByApp);

  return {
    catalog,
    config,
    setConfig,
    optionsByAppId,
    setOptionsByAppId,
    selectedApp,
    selectedEditorKey: selection.key,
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
