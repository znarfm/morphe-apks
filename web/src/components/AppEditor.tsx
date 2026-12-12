import { useMemo, useState } from "react";
import { Download, FileUp, Plus, RotateCcw, Search, Trash2, X } from "lucide-react";
import { ARCH_OPTIONS, BUILD_MODES } from "../types";
import type {
  AppConfig,
  Catalog,
  CatalogPatch,
  CatalogPatchOption,
  PatchBundle,
  PatchEntry,
  PatchSourceConfig,
} from "../types";
import {
  findSourceForApp,
  getAppPatchSources,
  getCompatiblePatches,
  getIntersectedCompatibleVersions,
  getRecommendedVersion,
  normalizeRepoSlug,
  sourceHasAppPatches,
  sourceHasUniversalPatches,
} from "../lib/catalogHelpers";
import { buildOptionsForApp } from "../lib/configIO";
import { AppIcon } from "./Icons";
import { ConfirmDialog } from "./ConfirmDialog";
import { FieldHelp } from "./FieldHelp";
import { SelectMenu } from "./SelectMenu";

interface AppEditorProps {
  app: AppConfig;
  catalog: Catalog | null;
  optionsBundles: Array<PatchBundle> | undefined;
  onChangeApp: (updated: AppConfig) => void;
  onChangeOptions: (bundles: Array<PatchBundle>) => void;
  onDownloadAppOptions: (app: AppConfig) => void;
  onImportAppOptions: (appId: string, rawText: string) => void;
  onRemoveApp: (appId: string) => void;
  isConfigDirty?: boolean;
}

function formatOptionValue(val: unknown): string {
  if (val === null || val === undefined) {
    return "";
  }
  if (typeof val === "string") {
    return val;
  }
  if (typeof val === "number" || typeof val === "boolean") {
    return String(val);
  }
  return JSON.stringify(val);
}

function OptionValueInput({
  patchName,
  option,
  value,
  onChange,
}: {
  patchName: string;
  option: CatalogPatchOption;
  value: unknown;
  onChange: (nextValue: unknown) => void;
}) {
  const inputId = `opt-${patchName}-${option.key}`;
  const lowerType = (option.type || "String").toLowerCase();

  if (lowerType.includes("boolean")) {
    return (
      <label
        htmlFor={inputId}
        className="inline-flex cursor-pointer items-center gap-2 text-xs text-(--text-primary)"
      >
        <input
          id={inputId}
          type="checkbox"
          checked={Boolean(value)}
          onChange={(e) => onChange(e.target.checked)}
          className="size-4 rounded-sm border-(--border-hover) bg-(--bg-elevated) accent-(--brand-teal)"
        />
        <span>{value ? "true" : "false"}</span>
      </label>
    );
  }

  if (
    option.values &&
    ((Array.isArray(option.values) && option.values.length > 0) ||
      (!Array.isArray(option.values) && Object.keys(option.values).length > 0))
  ) {
    const entries: Array<{ label: string; val: unknown }> = Array.isArray(option.values)
      ? option.values.map((v) => {
          if (v && typeof v === "object" && "value" in v) {
            const item = v as { label?: unknown; value: unknown };
            return {
              label:
                typeof item.label === "string" && item.label
                  ? item.label
                  : formatOptionValue(item.value),
              val: item.value,
            };
          }
          return { label: formatOptionValue(v), val: v };
        })
      : Object.entries(option.values).map(([k, v]) => ({
          label: `${k} (${formatOptionValue(v)})`,
          val: v,
        }));

    const currentStr = formatOptionValue(value);
    const hasMatch = entries.some((e) => formatOptionValue(e.val) === currentStr);

    return (
      <div className="flex flex-col gap-1.5 sm:flex-row">
        <SelectMenu
          id={inputId}
          ariaLabel={option.title || option.key}
          size="sm"
          value={hasMatch ? currentStr : "__custom__"}
          onChange={(val) => {
            if (val === "__custom__") {
              return;
            }
            const found = entries.find((item) => formatOptionValue(item.val) === val);
            onChange(found ? found.val : val);
          }}
          options={[
            ...entries.map((entry) => ({
              value: formatOptionValue(entry.val),
              label: entry.label,
            })),
            ...(!hasMatch ? [{ value: "__custom__", label: `Custom (${currentStr})` }] : []),
          ]}
          className="sm:min-w-40"
        />
        <input
          type="text"
          aria-label={`${option.title || option.key} value`}
          value={currentStr}
          onChange={(e) => onChange(e.target.value)}
          className="flex-1 rounded-md border border-(--border-subtle) bg-(--bg-elevated) px-2.5 py-1.5 text-xs text-(--text-primary) focus:border-(--brand-teal) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-teal)"
        />
      </div>
    );
  }

  if (
    lowerType === "int" ||
    lowerType === "integer" ||
    lowerType === "long" ||
    lowerType === "float" ||
    lowerType === "double"
  ) {
    return (
      <input
        id={inputId}
        type="number"
        step={lowerType === "float" || lowerType === "double" ? "any" : "1"}
        value={typeof value === "number" ? value : value === "" ? "" : Number(value ?? 0)}
        onChange={(e) => {
          const raw = e.target.value;
          if (raw === "") {
            onChange(null);
            return;
          }
          const num = Number(raw);
          onChange(Number.isFinite(num) ? num : raw);
        }}
        className="w-full rounded-md border border-(--border-subtle) bg-(--bg-elevated) px-2.5 py-1.5 text-xs text-(--text-primary) focus:border-(--brand-teal) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-teal)"
      />
    );
  }

  if (lowerType.includes("list") || lowerType.includes("map")) {
    return (
      <input
        id={inputId}
        type="text"
        value={formatOptionValue(value)}
        onChange={(e) => {
          const text = e.target.value;
          try {
            onChange(JSON.parse(text));
          } catch {
            onChange(text);
          }
        }}
        placeholder='JSON value, e.g. ["a", "b"]'
        className="w-full rounded-md border border-(--border-subtle) bg-(--bg-elevated) px-2.5 py-1.5 font-mono text-xs text-(--text-primary) focus:border-(--brand-teal) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-teal)"
      />
    );
  }

  return (
    <input
      id={inputId}
      type="text"
      value={formatOptionValue(value)}
      onChange={(e) => onChange(e.target.value)}
      className="w-full rounded-md border border-(--border-subtle) bg-(--bg-elevated) px-2.5 py-1.5 text-xs text-(--text-primary) focus:border-(--brand-teal) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-teal)"
    />
  );
}

type PatchStatusFilter = "all" | "enabled" | "disabled" | "universal";
type PatchSortMode = "default" | "name-asc" | "name-desc" | "enabled-first";

interface PatchRowItem {
  key: string;
  bundleIndex: number;
  sourceLabel: string;
  name: string;
  meta: CatalogPatch | undefined;
  entry: PatchEntry;
}

export function AppEditor({
  app,
  catalog,
  optionsBundles,
  onChangeApp,
  onChangeOptions,
  onDownloadAppOptions,
  onImportAppOptions,
  onRemoveApp,
  isConfigDirty = false,
}: AppEditorProps) {
  const [patchQuery, setPatchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<PatchStatusFilter>("all");
  const [sourceFilter, setSourceFilter] = useState<string>("all");
  const [sortMode, setSortMode] = useState<PatchSortMode>("default");
  const [confirmRemoveApp, setConfirmRemoveApp] = useState(false);

  const appSources = useMemo(() => getAppPatchSources(app), [app]);

  const matchedSources = useMemo(
    () => appSources.map((src) => findSourceForApp(catalog, src.source, src.prerelease)),
    [catalog, appSources],
  );

  const primarySource = matchedSources[0];

  const { versions: compatibleVersions, fellBackToPrimary } = useMemo(
    () => getIntersectedCompatibleVersions(matchedSources, app.packageName),
    [matchedSources, app.packageName],
  );

  const recommendedVersion = useMemo(() => {
    const rec = getRecommendedVersion(primarySource, app.packageName);
    if (rec && (compatibleVersions.length === 0 || compatibleVersions.includes(rec))) {
      return rec;
    }
    return compatibleVersions[0] ?? rec;
  }, [primarySource, app.packageName, compatibleVersions]);

  const mergedBundles = useMemo(
    () => buildOptionsForApp(app, catalog, optionsBundles),
    [app, catalog, optionsBundles],
  );

  const allPatchRows = useMemo<Array<PatchRowItem>>(() => {
    const rows: Array<PatchRowItem> = [];
    appSources.forEach((srcCfg, bundleIndex) => {
      const catalogSrc = matchedSources[bundleIndex];
      const compatible = getCompatiblePatches(catalogSrc, app.packageName);
      const catalogByName = new Map(compatible.map((p) => [p.name, p]));
      const bundle = mergedBundles[bundleIndex];
      const patchEntries = bundle?.patches ?? {};
      const sourceLabel = catalogSrc?.name ?? normalizeRepoSlug(srcCfg.source);

      const allNames = Array.from(
        new Set([...compatible.map((p) => p.name), ...Object.keys(patchEntries)]),
      );

      for (const name of allNames) {
        rows.push({
          key: `${bundleIndex}::${name}`,
          bundleIndex,
          sourceLabel,
          name,
          meta: catalogByName.get(name),
          entry: patchEntries[name] ?? { enabled: true, options: {} },
        });
      }
    });
    return rows;
  }, [appSources, matchedSources, app.packageName, mergedBundles]);

  const enabledPatchCount = useMemo(
    () => allPatchRows.filter((row) => row.entry.enabled).length,
    [allPatchRows],
  );

  const effectiveSourceFilter =
    sourceFilter !== "all" && Number(sourceFilter) >= 0 && Number(sourceFilter) < appSources.length
      ? sourceFilter
      : "all";

  const patchRows = useMemo(() => {
    const q = patchQuery.trim().toLowerCase();
    const filtered = allPatchRows.filter((row) => {
      if (effectiveSourceFilter !== "all" && String(row.bundleIndex) !== effectiveSourceFilter) {
        return false;
      }
      if (statusFilter === "enabled" && !row.entry.enabled) {
        return false;
      }
      if (statusFilter === "disabled" && row.entry.enabled) {
        return false;
      }
      if (statusFilter === "universal" && !row.meta?.universal) {
        return false;
      }
      if (!q) {
        return true;
      }
      const desc = row.meta?.description ?? "";
      return (
        row.name.toLowerCase().includes(q) ||
        desc.toLowerCase().includes(q) ||
        row.sourceLabel.toLowerCase().includes(q)
      );
    });

    if (sortMode === "default") {
      return filtered;
    }
    const sorted = [...filtered];
    if (sortMode === "name-asc") {
      sorted.sort((a, b) => a.name.localeCompare(b.name));
    } else if (sortMode === "name-desc") {
      sorted.sort((a, b) => b.name.localeCompare(a.name));
    } else if (sortMode === "enabled-first") {
      sorted.sort((a, b) => {
        if (a.entry.enabled !== b.entry.enabled) {
          return a.entry.enabled ? -1 : 1;
        }
        return a.name.localeCompare(b.name);
      });
    }
    return sorted;
  }, [allPatchRows, patchQuery, statusFilter, effectiveSourceFilter, sortMode]);

  const updateField = <K extends keyof AppConfig>(key: K, value: AppConfig[K]) => {
    onChangeApp({ ...app, [key]: value });
  };

  const updatePatchSources = (nextSources: Array<PatchSourceConfig>) => {
    const primary = nextSources[0];
    const nextApp: AppConfig = {
      ...app,
      patchesSource: primary.source,
      patchesVersion: primary.version,
      prerelease: primary.prerelease,
    };
    if (nextSources.length > 1) {
      nextApp.patchesSources = nextSources;
    } else {
      delete nextApp.patchesSources;
    }
    onChangeApp(nextApp);
  };

  const updateSourceAt = (index: number, patch: Partial<PatchSourceConfig>) => {
    const next = appSources.map((src, i) => (i === index ? { ...src, ...patch } : src));
    updatePatchSources(next);
  };

  const sourceOptions = useMemo(() => {
    const bySlug = new Map<string, string>();
    const pkg = app.packageName.trim();
    const allSources = catalog?.sources ?? [];

    if (!pkg) {
      allSources.forEach((s) => {
        const slug = normalizeRepoSlug(s.url);
        if (!bySlug.has(slug)) {
          bySlug.set(slug, `${s.name} (${slug})`);
        }
      });
    } else {
      const appMatchingSources = allSources.filter((s) => sourceHasAppPatches(s, pkg));
      const universalOnlySources = allSources.filter(
        (s) => !sourceHasAppPatches(s, pkg) && sourceHasUniversalPatches(s),
      );

      if (appMatchingSources.length > 0 || universalOnlySources.length > 0) {
        appMatchingSources.forEach((s) => {
          const slug = normalizeRepoSlug(s.url);
          if (!bySlug.has(slug)) {
            bySlug.set(slug, `${s.name} (${slug})`);
          }
        });
        universalOnlySources.forEach((s) => {
          const slug = normalizeRepoSlug(s.url);
          if (!bySlug.has(slug)) {
            bySlug.set(slug, `${s.name} (${slug}) — universal only`);
          }
        });
      } else {
        allSources.forEach((s) => {
          const slug = normalizeRepoSlug(s.url);
          if (!bySlug.has(slug)) {
            bySlug.set(slug, `${s.name} (${slug})`);
          }
        });
      }
    }

    appSources.forEach((src) => {
      const currentSlug = normalizeRepoSlug(src.source);
      if (currentSlug && !bySlug.has(currentSlug)) {
        bySlug.set(currentSlug, currentSlug);
      }
    });
    return Array.from(bySlug.entries()).map(([value, label]) => ({ value, label }));
  }, [catalog, appSources, app.packageName]);

  const unusedSourceOptions = useMemo(() => {
    const usedSlugs = new Set(appSources.map((s) => normalizeRepoSlug(s.source).toLowerCase()));
    return sourceOptions.filter((opt) => !usedSlugs.has(opt.value.toLowerCase()));
  }, [appSources, sourceOptions]);

  const canAddPatchSource = unusedSourceOptions.length > 0;

  const addPatchSource = () => {
    const nextCandidate = unusedSourceOptions[0]?.value;
    if (!nextCandidate) {
      return;
    }
    updatePatchSources([
      ...appSources,
      { source: nextCandidate, version: "latest", prerelease: false },
    ]);
  };

  const removePatchSource = (index: number) => {
    if (appSources.length <= 1) {
      return;
    }
    const next = appSources.filter((_, i) => i !== index);
    if (sourceFilter !== "all" && Number(sourceFilter) >= next.length) {
      setSourceFilter("all");
    }
    updatePatchSources(next);
  };

  const updateApkSource = (provider: keyof AppConfig["apkSources"], value: string) => {
    const next = { ...app.apkSources };
    if (value.trim()) {
      next[provider] = value;
    } else {
      delete next[provider];
    }
    updateField("apkSources", next);
  };

  const togglePatch = (bundleIndex: number, patchName: string, enabled: boolean) => {
    const nextBundles = mergedBundles.map((bundle, idx) => {
      if (idx !== bundleIndex) {
        return bundle;
      }
      return {
        ...bundle,
        patches: {
          ...bundle.patches,
          [patchName]: {
            enabled,
            options: { ...bundle.patches[patchName]?.options },
          },
        },
      };
    });
    onChangeOptions(nextBundles);
  };

  const applyBulkToFiltered = (resolveEnabled: (row: PatchRowItem) => boolean) => {
    if (patchRows.length === 0) {
      return;
    }
    const updatesByBundle = new Map<number, Array<PatchRowItem>>();
    for (const row of patchRows) {
      const list = updatesByBundle.get(row.bundleIndex);
      if (list) {
        list.push(row);
      } else {
        updatesByBundle.set(row.bundleIndex, [row]);
      }
    }
    const nextBundles = mergedBundles.map((bundle, idx) => {
      const rows = updatesByBundle.get(idx);
      if (!rows) {
        return bundle;
      }
      const nextPatches = { ...bundle.patches };
      for (const row of rows) {
        nextPatches[row.name] = {
          enabled: resolveEnabled(row),
          options: { ...nextPatches[row.name]?.options },
        };
      }
      return { ...bundle, patches: nextPatches };
    });
    onChangeOptions(nextBundles);
  };

  const updatePatchOption = (
    bundleIndex: number,
    patchName: string,
    optionKey: string,
    value: unknown,
  ) => {
    const nextBundles = mergedBundles.map((bundle, idx) => {
      if (idx !== bundleIndex) {
        return bundle;
      }
      const prevEntry = bundle.patches[patchName] ?? {
        enabled: true,
        options: {},
      };
      return {
        ...bundle,
        patches: {
          ...bundle.patches,
          [patchName]: {
            ...prevEntry,
            options: {
              ...prevEntry.options,
              [optionKey]: value,
            },
          },
        },
      };
    });
    onChangeOptions(nextBundles);
  };

  const handleUploadOptions = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      return;
    }
    const text = await file.text();
    onImportAppOptions(app.id, text);
    e.target.value = "";
  };

  const isCustomVersion =
    app.version !== "auto" &&
    compatibleVersions.length > 0 &&
    !compatibleVersions.includes(app.version);

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-(--border-subtle) bg-(--bg-card) p-4 sm:p-6">
        <div className="mb-5 flex flex-col gap-3 border-b border-(--border-subtle) pb-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <AppIcon packageName={app.packageName} appName={app.appName || app.id} size="lg" />
              <div className="min-w-0 flex-1">
                <label className="inline-flex max-w-full cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    aria-label="Enable app"
                    checked={app.enabled}
                    onChange={(e) => updateField("enabled", e.target.checked)}
                    className="size-4 shrink-0 rounded-sm border-(--border-hover) bg-(--bg-elevated) accent-(--brand-teal)"
                  />
                  <span className="truncate text-lg/tight font-semibold text-(--text-primary)">
                    {app.appName || app.id}
                  </span>
                </label>
                <p
                  title={app.packageName || undefined}
                  className="mt-0.5 truncate font-mono text-xs text-(--text-tertiary)"
                >
                  {app.packageName || "\u00A0"}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setConfirmRemoveApp(true)}
              aria-label={`Remove ${app.appName || app.id}`}
              title={`Remove ${app.appName || app.id}`}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 p-2 text-xs font-medium text-(--text-danger) hover:bg-rose-500/20 sm:px-2.5 sm:py-1.5"
            >
              <Trash2 className="size-3.5" />
              <span className="hidden sm:inline">Remove</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-(--border-subtle) bg-(--bg-elevated) px-3 py-1.5 text-xs font-medium text-(--text-primary) focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-(--brand-teal) hover:border-(--brand-teal)/60">
              <FileUp className="size-3.5" />
              Import options
              <input
                type="file"
                accept=".json,application/json"
                onChange={(e) => {
                  void handleUploadOptions(e);
                }}
                className="sr-only"
              />
            </label>
            <button
              type="button"
              onClick={() => onDownloadAppOptions(app)}
              disabled={isConfigDirty}
              title={
                isConfigDirty
                  ? "config.json has unsaved changes — use Export ZIP (or export config.json first) to keep files in sync"
                  : `Download ${app.id}.json`
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-(--border-subtle) bg-(--bg-elevated) px-3 py-1.5 text-xs font-medium text-(--text-primary) hover:border-(--brand-teal)/60 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-(--border-subtle)"
            >
              <Download className="size-3.5" />
              Export options
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-(--text-secondary)">App Name</span>
            <input
              type="text"
              value={app.appName}
              onChange={(e) => updateField("appName", e.target.value)}
              className="rounded-lg border border-(--border-subtle) bg-(--bg-elevated) px-3 py-2 text-sm text-(--text-primary) focus:border-(--brand-teal) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-teal)"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="inline-flex items-center gap-1 text-xs font-medium text-(--text-secondary)">
              App ID
              <FieldHelp
                label="App ID"
                text="Unique slug used for output filenames, release tags, and the default options file name."
              />
            </span>
            <input
              type="text"
              value={app.id}
              onChange={(e) => updateField("id", e.target.value)}
              className="rounded-lg border border-(--border-subtle) bg-(--bg-elevated) px-3 py-2 font-mono text-sm text-(--text-primary) focus:border-(--brand-teal) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-teal)"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="inline-flex items-center gap-1 text-xs font-medium text-(--text-secondary)">
              Package Name
              <FieldHelp
                label="Package Name"
                text="Android package identifier used to match compatible patches and fetch stock APKs."
              />
            </span>
            <input
              type="text"
              value={app.packageName}
              onChange={(e) => updateField("packageName", e.target.value)}
              placeholder="com.google.android.youtube"
              className="rounded-lg border border-(--border-subtle) bg-(--bg-elevated) px-3 py-2 font-mono text-sm text-(--text-primary) focus:border-(--brand-teal) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-teal)"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="inline-flex items-center gap-1 text-xs font-medium text-(--text-secondary)">
              Brand
              <FieldHelp
                label="Brand"
                text="Prefix added to built APK and Magisk module names (e.g. Morphe -> youtube-morphe.apk)."
              />
            </span>
            <input
              type="text"
              value={app.brand}
              onChange={(e) => updateField("brand", e.target.value)}
              className="rounded-lg border border-(--border-subtle) bg-(--bg-elevated) px-3 py-2 text-sm text-(--text-primary) focus:border-(--brand-teal) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-teal)"
            />
          </label>

          <div className="flex flex-col gap-1">
            <span className="inline-flex items-center gap-1 text-xs font-medium text-(--text-secondary)">
              Architecture
              <FieldHelp
                label="Architecture"
                text="Target CPU ABI: arm64-v8a for modern 64-bit phones, armeabi-v7a for older 32-bit devices, or both/all."
              />
            </span>
            <SelectMenu
              ariaLabel="Architecture"
              value={app.arch}
              onChange={(val) => updateField("arch", val)}
              options={ARCH_OPTIONS.map((arch) => ({ value: arch, label: arch }))}
            />
          </div>

          <div className="flex flex-col gap-1">
            <span className="inline-flex items-center gap-1 text-xs font-medium text-(--text-secondary)">
              Build Mode
              <FieldHelp
                label="Build Mode"
                text="apk for standard non-root install, module for Magisk/KernelSU root module, or both."
              />
            </span>
            <SelectMenu
              ariaLabel="Build Mode"
              value={app.buildMode}
              onChange={(val) => updateField("buildMode", val)}
              options={BUILD_MODES.map((mode) => ({ value: mode, label: mode }))}
            />
          </div>

          <div className="flex flex-col gap-1">
            <span className="inline-flex flex-wrap items-center gap-1 text-xs font-medium text-(--text-secondary)">
              <span>
                Target App Version
                {recommendedVersion ? ` (recommended: ${recommendedVersion})` : ""}
                {fellBackToPrimary ? " — no common version, using primary" : ""}
              </span>
              <FieldHelp
                label="Target App Version"
                text="Stock app version to download and patch. Leave on auto to pick the latest version compatible with your patch sources."
              />
            </span>
            {compatibleVersions.length > 0 ? (
              <SelectMenu
                ariaLabel="Target App Version"
                value={isCustomVersion ? "__custom__" : app.version}
                onChange={(val) => {
                  if (val === "__custom__") {
                    return;
                  }
                  updateField("version", val);
                }}
                options={[
                  { value: "auto", label: "auto" },
                  ...compatibleVersions.map((ver) => ({
                    value: ver,
                    label: ver === recommendedVersion ? `${ver} (recommended)` : ver,
                  })),
                  ...(isCustomVersion
                    ? [{ value: "__custom__", label: `Custom (${app.version})` }]
                    : []),
                ]}
              />
            ) : (
              <input
                type="text"
                aria-label="Target App Version"
                value={app.version}
                onChange={(e) => updateField("version", e.target.value)}
                placeholder="auto"
                className="rounded-lg border border-(--border-subtle) bg-(--bg-elevated) px-3 py-2 text-sm text-(--text-primary) focus:border-(--brand-teal) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-teal)"
              />
            )}
          </div>

          <label className="flex flex-col gap-1">
            <span className="inline-flex items-center gap-1 text-xs font-medium text-(--text-secondary)">
              Options File
              <FieldHelp
                label="Options File"
                text="JSON file inside options/ where this app's enabled patches and option values are saved."
              />
            </span>
            <div className="flex items-center overflow-hidden rounded-lg border border-(--border-subtle) bg-(--bg-elevated) focus-within:border-(--brand-teal)">
              <span
                className="shrink-0 border-r border-(--border-subtle) bg-(--bg-surface) px-2.5 py-2 font-mono text-xs text-(--text-tertiary) select-none"
                aria-hidden="true"
              >
                options/
              </span>
              <input
                type="text"
                aria-label="Options File"
                value={app.optionsFile.replace(/^options\//, "")}
                onChange={(e) => {
                  const clean = e.target.value.replace(/^options\//, "").replace(/^\/+/, "");
                  updateField("optionsFile", `options/${clean}`);
                }}
                placeholder="app-patches.json"
                className="min-w-0 flex-1 bg-transparent px-2.5 py-2 font-mono text-sm text-(--text-primary) placeholder:text-(--text-tertiary) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-teal)"
              />
            </div>
          </label>
        </div>

        <div className="mt-5 border-t border-(--border-subtle) pt-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold tracking-wider text-(--text-tertiary) uppercase">
              Patch Sources ({appSources.length})
            </h3>
            <button
              type="button"
              onClick={addPatchSource}
              disabled={!canAddPatchSource}
              title={
                canAddPatchSource
                  ? "Add another patch source"
                  : "No other patch sources available for this app"
              }
              className="inline-flex items-center gap-1 rounded-md border border-(--border-subtle) bg-(--bg-elevated) px-2.5 py-1 text-xs font-medium text-(--text-primary) hover:border-(--brand-teal)/60 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Plus className="size-3.5" />
              Add source
            </button>
          </div>
          <div className="space-y-2.5">
            {appSources.map((src, idx) => (
              <div
                key={`${idx}-${src.source}`}
                className="grid grid-cols-1 items-end gap-3 rounded-lg border border-(--border-subtle) bg-(--bg-page) p-3 md:grid-cols-[minmax(0,1fr)_10rem_auto_auto]"
              >
                <div className="flex min-w-0 flex-col gap-1">
                  <span className="text-xs font-medium text-(--text-secondary)">
                    {idx === 0 ? "Patches Source" : `Patches Source #${idx + 1}`}
                  </span>
                  <SelectMenu
                    ariaLabel={idx === 0 ? "Patches Source" : `Patches Source ${idx + 1}`}
                    value={src.source}
                    onChange={(val) => updateSourceAt(idx, { source: val })}
                    options={sourceOptions
                      .filter(
                        (opt) =>
                          normalizeRepoSlug(opt.value).toLowerCase() ===
                            normalizeRepoSlug(src.source).toLowerCase() ||
                          !appSources.some(
                            (other, otherIdx) =>
                              otherIdx !== idx &&
                              normalizeRepoSlug(other.source).toLowerCase() ===
                                normalizeRepoSlug(opt.value).toLowerCase(),
                          ),
                      )
                      .map((opt) => ({ value: opt.value, label: opt.label }))}
                  />
                </div>

                <label className="flex flex-col gap-1">
                  <span className="text-xs font-medium text-(--text-secondary)">Version</span>
                  <input
                    type="text"
                    aria-label={idx === 0 ? "Patches Version" : `Patches Version ${idx + 1}`}
                    value={src.version}
                    onChange={(e) => updateSourceAt(idx, { version: e.target.value })}
                    placeholder="latest"
                    className="rounded-lg border border-(--border-subtle) bg-(--bg-elevated) px-3 py-1.5 text-sm text-(--text-primary) focus:border-(--brand-teal) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-teal)"
                  />
                </label>

                <label className="inline-flex cursor-pointer items-center gap-2 pb-1.5">
                  <input
                    type="checkbox"
                    checked={src.prerelease}
                    onChange={(e) => updateSourceAt(idx, { prerelease: e.target.checked })}
                    className="size-4 rounded-sm border-(--border-hover) bg-(--bg-elevated) accent-(--brand-teal)"
                  />
                  <span className="text-xs text-(--text-primary)">Prerelease</span>
                </label>

                {appSources.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removePatchSource(idx)}
                    aria-label={`Remove patch source ${idx + 1}`}
                    className="inline-flex items-center justify-center rounded-lg border border-rose-500/30 bg-rose-500/10 p-1.5 text-(--text-danger) hover:bg-rose-500/20"
                  >
                    <X className="size-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="mt-5 border-t border-(--border-subtle) pt-4">
          <div className="mb-3">
            <h3 className="text-xs font-semibold tracking-wider text-(--text-tertiary) uppercase">
              APK Download Sources
            </h3>
            <p className="mt-0.5 text-xs text-(--text-tertiary)">
              Optional — if left blank, the builder automatically falls back to{" "}
              <code className="text-(--brand-teal)">apkget</code>.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-(--text-secondary)">APKMirror URL</span>
              <input
                type="url"
                value={app.apkSources.apkmirror ?? ""}
                onChange={(e) => updateApkSource("apkmirror", e.target.value)}
                placeholder="https://www.apkmirror.com/apk/..."
                className="rounded-lg border border-(--border-subtle) bg-(--bg-elevated) px-3 py-1.5 text-sm text-(--text-primary) focus:border-(--brand-teal) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-teal)"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-(--text-secondary)">Uptodown URL</span>
              <input
                type="url"
                value={app.apkSources.uptodown ?? ""}
                onChange={(e) => updateApkSource("uptodown", e.target.value)}
                placeholder="https://youtube.en.uptodown.com/android"
                className="rounded-lg border border-(--border-subtle) bg-(--bg-elevated) px-3 py-1.5 text-sm text-(--text-primary) focus:border-(--brand-teal) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-teal)"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-(--text-secondary)">Archive.org URL</span>
              <input
                type="url"
                value={app.apkSources.archive ?? ""}
                onChange={(e) => updateApkSource("archive", e.target.value)}
                placeholder="https://archive.org/download/..."
                className="rounded-lg border border-(--border-subtle) bg-(--bg-elevated) px-3 py-1.5 text-sm text-(--text-primary) focus:border-(--brand-teal) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-teal)"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-(--text-secondary)">
                GitHub Repo / Asset
              </span>
              <input
                type="text"
                value={app.apkSources.github ?? ""}
                onChange={(e) => updateApkSource("github", e.target.value)}
                placeholder="owner/repo"
                className="rounded-lg border border-(--border-subtle) bg-(--bg-elevated) px-3 py-1.5 text-sm text-(--text-primary) focus:border-(--brand-teal) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-teal)"
              />
            </label>
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-(--border-subtle) bg-(--bg-card) p-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-(--text-primary) tabular-nums">
              Patches &amp; Options ({enabledPatchCount}/{allPatchRows.length} enabled
              {patchRows.length !== allPatchRows.length ? `, showing ${patchRows.length}` : ""})
            </h3>
            <p className="text-xs text-(--text-tertiary)">
              Toggle patches and customize option values exported to{" "}
              <code className="text-(--brand-teal)">{app.optionsFile}</code>.
            </p>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute top-2 left-2.5 size-4 text-(--text-tertiary)" />
            <input
              type="search"
              aria-label="Filter patches"
              value={patchQuery}
              onChange={(e) => setPatchQuery(e.target.value)}
              placeholder="Filter patches..."
              className="rounded-lg border border-(--border-subtle) bg-(--bg-elevated) py-1.5 pr-3 pl-8 text-sm text-(--text-primary) focus:border-(--brand-teal) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-teal)"
            />
          </div>
        </div>

        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-(--border-subtle) bg-(--bg-page) p-2.5">
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Patch filter"
          >
            {(
              [
                ["all", "All"],
                ["enabled", "Enabled"],
                ["disabled", "Disabled"],
                ["universal", "Universal"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={statusFilter === value}
                onClick={() => setStatusFilter(value)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  statusFilter === value
                    ? "bg-(--brand-teal) text-(--bg-page)"
                    : "border border-(--border-subtle) bg-(--bg-elevated) text-(--text-secondary) hover:border-(--brand-teal)/60 hover:text-(--text-primary)"
                }`}
              >
                {label}
              </button>
            ))}

            {appSources.length > 1 && (
              <SelectMenu
                ariaLabel="Filter by patch source"
                size="sm"
                menuMinWidth="auto"
                value={effectiveSourceFilter}
                onChange={setSourceFilter}
                options={[
                  { value: "all", label: "All sources" },
                  ...appSources.map((src, idx) => ({
                    value: String(idx),
                    label: matchedSources[idx]?.name ?? normalizeRepoSlug(src.source),
                  })),
                ]}
              />
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <SelectMenu
              ariaLabel="Sort patches"
              size="sm"
              menuAlign="right"
              menuMinWidth="auto"
              value={sortMode}
              onChange={(val) => setSortMode(val)}
              options={[
                { value: "default", label: "Sort: Default" },
                { value: "name-asc", label: "Sort: A → Z" },
                { value: "name-desc", label: "Sort: Z → A" },
                { value: "enabled-first", label: "Sort: Enabled first" },
              ]}
            />

            <button
              type="button"
              onClick={() => applyBulkToFiltered(() => true)}
              disabled={patchRows.length === 0}
              className="rounded-md border border-(--border-subtle) bg-(--bg-elevated) px-2.5 py-1 text-xs font-medium text-(--text-primary) hover:border-(--brand-teal)/60 disabled:opacity-40"
            >
              Select all
            </button>
            <button
              type="button"
              onClick={() => applyBulkToFiltered(() => false)}
              disabled={patchRows.length === 0}
              className="rounded-md border border-(--border-subtle) bg-(--bg-elevated) px-2.5 py-1 text-xs font-medium text-(--text-primary) hover:border-(--brand-teal)/60 disabled:opacity-40"
            >
              Unselect all
            </button>
            <button
              type="button"
              onClick={() => applyBulkToFiltered((row) => row.meta?.enabledByDefault ?? true)}
              disabled={patchRows.length === 0}
              className="inline-flex items-center gap-1 rounded-md border border-(--border-subtle) bg-(--bg-elevated) px-2.5 py-1 text-xs font-medium text-(--text-primary) hover:border-(--brand-teal)/60 disabled:opacity-40"
            >
              <RotateCcw className="size-3" />
              Recommended
            </button>
          </div>
        </div>

        {patchRows.length === 0 ? (
          <div className="rounded-lg border border-dashed border-(--border-subtle) bg-(--bg-surface) p-6 text-center text-sm text-(--text-tertiary)">
            {allPatchRows.length > 0 ? (
              "No patches match the current filter."
            ) : (
              <>
                No patches found for this source/package in{" "}
                <code className="text-(--brand-teal)">catalog.json</code>. You can still import an{" "}
                <code className="text-(--brand-teal)">options.json</code> file generated by{" "}
                <code className="text-(--text-secondary)">morphe-desktop</code>.
              </>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {patchRows.map(({ key: rowKey, bundleIndex, sourceLabel, name, meta, entry }) => {
              const optionKeys = Array.from(
                new Set([
                  ...(meta?.options.map((o) => o.key) ?? []),
                  ...Object.keys(entry.options),
                ]),
              );
              const catalogOptMap = new Map((meta?.options ?? []).map((o) => [o.key, o]));

              return (
                <div
                  key={rowKey}
                  className="rounded-lg border border-(--border-subtle) bg-(--bg-page) p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3">
                      <input
                        type="checkbox"
                        checked={entry.enabled}
                        onChange={(e) => togglePatch(bundleIndex, name, e.target.checked)}
                        className="mt-0.5 size-4 shrink-0 rounded-sm border-(--border-hover) bg-(--bg-elevated) accent-(--brand-teal)"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium wrap-anywhere text-(--text-primary)">
                            {name}
                          </span>
                          {appSources.length > 1 && (
                            <span className="shrink-0 rounded-sm bg-(--brand-teal)/15 px-1.5 py-0.5 text-[10px] font-medium whitespace-nowrap text-(--brand-teal)">
                              {sourceLabel}
                            </span>
                          )}
                          {meta?.universal && (
                            <span className="shrink-0 rounded-sm bg-(--bg-surface) px-1.5 py-0.5 text-[10px] tracking-wider whitespace-nowrap text-(--text-secondary) uppercase">
                              universal
                            </span>
                          )}
                        </div>
                        {meta?.description && (
                          <p className="mt-0.5 text-xs wrap-anywhere text-(--text-tertiary)">
                            {meta.description}
                          </p>
                        )}
                      </div>
                    </label>
                  </div>

                  {entry.enabled && optionKeys.length > 0 && (
                    <div className="patch-options-enter mt-3 space-y-2.5 border-t border-(--border-subtle)/80 pt-3 pl-7">
                      {optionKeys.map((key) => {
                        const optDef: CatalogPatchOption = catalogOptMap.get(key) ?? {
                          key,
                          title: key,
                          type:
                            typeof entry.options[key] === "boolean"
                              ? "Boolean"
                              : typeof entry.options[key] === "number"
                                ? "Int"
                                : "String",
                        };
                        return (
                          <div
                            key={key}
                            className="grid grid-cols-1 gap-1 sm:grid-cols-3 sm:items-center"
                          >
                            <div>
                              <label
                                htmlFor={`opt-${bundleIndex === 0 ? name : `${bundleIndex}-${name}`}-${key}`}
                                className="text-xs font-medium text-(--text-secondary)"
                              >
                                {optDef.title || optDef.key}
                              </label>
                              {optDef.description && (
                                <p className="text-[11px] text-(--text-tertiary)">
                                  {optDef.description}
                                </p>
                              )}
                            </div>
                            <div className="sm:col-span-2">
                              <OptionValueInput
                                patchName={bundleIndex === 0 ? name : `${bundleIndex}-${name}`}
                                option={optDef}
                                value={entry.options[key]}
                                onChange={(nextVal) =>
                                  updatePatchOption(bundleIndex, name, key, nextVal)
                                }
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
      {confirmRemoveApp && (
        <ConfirmDialog
          title={`Remove ${app.appName || app.id}?`}
          description="This removes the app and its saved patch options from your current configuration."
          confirmLabel="Remove app"
          destructive
          onConfirm={() => {
            setConfirmRemoveApp(false);
            onRemoveApp(app.id);
          }}
          onCancel={() => setConfirmRemoveApp(false)}
        />
      )}
    </div>
  );
}
