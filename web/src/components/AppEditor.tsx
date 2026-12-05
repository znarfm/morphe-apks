import { useMemo, useState } from "react";
import { Download, FileUp, Search, Trash2 } from "lucide-react";
import type {
  AppConfig,
  ArchOption,
  BuildMode,
  Catalog,
  CatalogPatchOption,
  PatchBundle,
} from "../types";
import {
  findSourceForApp,
  getCompatiblePatches,
  getCompatibleVersions,
  getRecommendedVersion,
  normalizeRepoSlug,
} from "../lib/catalogHelpers";
import { buildOptionsForApp } from "../lib/configIO";
import { AppIcon } from "./Icons";

interface AppEditorProps {
  app: AppConfig;
  catalog: Catalog | null;
  optionsBundles: PatchBundle[] | undefined;
  onChangeApp: (updated: AppConfig) => void;
  onChangeOptions: (bundles: PatchBundle[]) => void;
  onDownloadAppOptions: (app: AppConfig) => void;
  onImportAppOptions: (appId: string, rawText: string) => void;
  onRemoveApp: (appId: string) => void;
}

const ARCH_OPTIONS: ArchOption[] = ["arm64-v8a", "armeabi-v7a", "x86_64", "x86", "all"];

const BUILD_MODES: BuildMode[] = ["apk", "module", "both"];

function formatOptionValue(val: unknown): string {
  if (val === null || val === undefined) return "";
  if (typeof val === "string") return val;
  if (typeof val === "number" || typeof val === "boolean") return String(val);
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
        <select
          id={inputId}
          aria-label={option.title || option.key}
          value={hasMatch ? currentStr : "__custom__"}
          onChange={(e) => {
            if (e.target.value === "__custom__") return;
            const found = entries.find((item) => formatOptionValue(item.val) === e.target.value);
            onChange(found ? found.val : e.target.value);
          }}
          className="rounded-md border border-(--border-subtle) bg-(--bg-elevated) px-2.5 py-1.5 text-xs text-(--text-primary) focus:border-(--brand-teal) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-teal)"
        >
          {entries.map((entry) => (
            <option key={formatOptionValue(entry.val)} value={formatOptionValue(entry.val)}>
              {entry.label}
            </option>
          ))}
          {!hasMatch && <option value="__custom__">Custom ({currentStr})</option>}
        </select>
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

export function AppEditor({
  app,
  catalog,
  optionsBundles,
  onChangeApp,
  onChangeOptions,
  onDownloadAppOptions,
  onImportAppOptions,
  onRemoveApp,
}: AppEditorProps) {
  const [patchQuery, setPatchQuery] = useState("");

  const matchedSource = useMemo(
    () => findSourceForApp(catalog, app.patchesSource, app.prerelease),
    [catalog, app.patchesSource, app.prerelease],
  );

  const compatibleVersions = useMemo(
    () => getCompatibleVersions(matchedSource, app.packageName),
    [matchedSource, app.packageName],
  );

  const recommendedVersion = useMemo(
    () => getRecommendedVersion(matchedSource, app.packageName),
    [matchedSource, app.packageName],
  );

  const catalogPatches = useMemo(
    () => getCompatiblePatches(matchedSource, app.packageName),
    [matchedSource, app.packageName],
  );

  const mergedBundles = useMemo(
    () => buildOptionsForApp(app, catalog, optionsBundles),
    [app, catalog, optionsBundles],
  );

  const primaryBundle = mergedBundles[0];
  const patchEntries = primaryBundle?.patches ?? {};

  const patchRows = useMemo(() => {
    const catalogByName = new Map(catalogPatches.map((p) => [p.name, p]));
    const allNames = Array.from(
      new Set([...catalogPatches.map((p) => p.name), ...Object.keys(patchEntries)]),
    );
    const q = patchQuery.trim().toLowerCase();

    return allNames
      .filter((name) => {
        if (!q) return true;
        const desc = catalogByName.get(name)?.description ?? "";
        return name.toLowerCase().includes(q) || desc.toLowerCase().includes(q);
      })
      .map((name) => ({
        name,
        meta: catalogByName.get(name),
        entry: patchEntries[name] ?? { enabled: true, options: {} },
      }));
  }, [catalogPatches, patchEntries, patchQuery]);

  const updateField = <K extends keyof AppConfig>(key: K, value: AppConfig[K]) => {
    onChangeApp({ ...app, [key]: value });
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

  const togglePatch = (patchName: string, enabled: boolean) => {
    const nextPatches = {
      ...primaryBundle.patches,
      [patchName]: {
        enabled,
        options: { ...primaryBundle.patches[patchName]?.options },
      },
    };
    onChangeOptions([{ ...primaryBundle, patches: nextPatches }, ...mergedBundles.slice(1)]);
  };

  const updatePatchOption = (patchName: string, optionKey: string, value: unknown) => {
    const prevEntry = primaryBundle.patches[patchName] ?? {
      enabled: true,
      options: {},
    };
    const nextPatches = {
      ...primaryBundle.patches,
      [patchName]: {
        ...prevEntry,
        options: {
          ...prevEntry.options,
          [optionKey]: value,
        },
      },
    };
    onChangeOptions([{ ...primaryBundle, patches: nextPatches }, ...mergedBundles.slice(1)]);
  };

  const handleUploadOptions = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    onImportAppOptions(app.id, text);
    e.target.value = "";
  };

  const sourceOptions = useMemo(() => {
    const bySlug = new Map<string, string>();
    const pkg = app.packageName.trim();
    const allSources = catalog?.sources ?? [];
    const matchingSources = pkg
      ? allSources.filter((s) => s.apps.some((a) => a.packageName === pkg))
      : allSources;
    const sourcesToShow = matchingSources.length > 0 ? matchingSources : allSources;

    sourcesToShow.forEach((s) => {
      const slug = normalizeRepoSlug(s.url);
      if (!bySlug.has(slug)) {
        bySlug.set(slug, `${s.name} (${slug})`);
      }
    });
    const currentSlug = normalizeRepoSlug(app.patchesSource);
    if (currentSlug && !bySlug.has(currentSlug)) {
      bySlug.set(currentSlug, currentSlug);
    }
    return Array.from(bySlug.entries()).map(([value, label]) => ({ value, label }));
  }, [catalog, app.patchesSource, app.packageName]);

  const isCustomVersion =
    app.version !== "auto" &&
    compatibleVersions.length > 0 &&
    !compatibleVersions.includes(app.version);

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-(--border-subtle) bg-(--bg-card) p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-(--border-subtle) pb-4">
          <div className="flex items-center gap-3">
            <AppIcon packageName={app.packageName} appName={app.appName || app.id} size="lg" />
            <label className="inline-flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                aria-label="Enable app"
                checked={app.enabled}
                onChange={(e) => updateField("enabled", e.target.checked)}
                className="size-4 rounded-sm border-(--border-hover) bg-(--bg-elevated) accent-(--brand-teal)"
              />
              <span className="text-lg font-semibold text-(--text-primary)">
                {app.appName || app.id}
              </span>
            </label>
            {app.packageName && (
              <span className="rounded-md bg-(--bg-surface) px-2 py-0.5 font-mono text-xs text-(--text-secondary)">
                {app.packageName}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-(--border-subtle) bg-(--bg-elevated) px-3 py-1.5 text-xs font-medium text-(--text-primary) focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-(--brand-teal) hover:border-(--brand-teal)/60">
              <FileUp className="size-3.5" />
              Import options.json
              <input
                type="file"
                accept=".json,application/json"
                onChange={handleUploadOptions}
                className="sr-only"
              />
            </label>
            <button
              type="button"
              onClick={() => onDownloadAppOptions(app)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-(--border-subtle) bg-(--bg-elevated) px-3 py-1.5 text-xs font-medium text-(--text-primary) hover:border-(--brand-teal)/60"
            >
              <Download className="size-3.5" />
              Download {app.id}.json
            </button>
            <button
              type="button"
              onClick={() => onRemoveApp(app.id)}
              aria-label={`Remove ${app.appName || app.id}`}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs font-medium text-(--text-danger) hover:bg-rose-500/20"
            >
              <Trash2 className="size-3.5" />
              Remove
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
            <span className="text-xs font-medium text-(--text-secondary)">App ID</span>
            <input
              type="text"
              value={app.id}
              onChange={(e) => updateField("id", e.target.value)}
              className="rounded-lg border border-(--border-subtle) bg-(--bg-elevated) px-3 py-2 font-mono text-sm text-(--text-primary) focus:border-(--brand-teal) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-teal)"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-(--text-secondary)">Package Name</span>
            <input
              type="text"
              value={app.packageName}
              onChange={(e) => updateField("packageName", e.target.value)}
              placeholder="com.google.android.youtube"
              className="rounded-lg border border-(--border-subtle) bg-(--bg-elevated) px-3 py-2 font-mono text-sm text-(--text-primary) focus:border-(--brand-teal) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-teal)"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-(--text-secondary)">Brand</span>
            <input
              type="text"
              value={app.brand}
              onChange={(e) => updateField("brand", e.target.value)}
              className="rounded-lg border border-(--border-subtle) bg-(--bg-elevated) px-3 py-2 text-sm text-(--text-primary) focus:border-(--brand-teal) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-teal)"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-(--text-secondary)">Architecture</span>
            <select
              value={app.arch}
              onChange={(e) => updateField("arch", e.target.value as ArchOption)}
              className="rounded-lg border border-(--border-subtle) bg-(--bg-elevated) px-3 py-2 text-sm text-(--text-primary) focus:border-(--brand-teal) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-teal)"
            >
              {ARCH_OPTIONS.map((arch) => (
                <option key={arch} value={arch}>
                  {arch}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-(--text-secondary)">Build Mode</span>
            <select
              value={app.buildMode}
              onChange={(e) => updateField("buildMode", e.target.value as BuildMode)}
              className="rounded-lg border border-(--border-subtle) bg-(--bg-elevated) px-3 py-2 text-sm text-(--text-primary) focus:border-(--brand-teal) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-teal)"
            >
              {BUILD_MODES.map((mode) => (
                <option key={mode} value={mode}>
                  {mode}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-(--text-secondary)">Patches Source</span>
            <select
              aria-label="Patches Source"
              value={app.patchesSource}
              onChange={(e) => updateField("patchesSource", e.target.value)}
              className="rounded-lg border border-(--border-subtle) bg-(--bg-elevated) px-3 py-2 text-sm text-(--text-primary) focus:border-(--brand-teal) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-teal)"
            >
              {sourceOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-(--text-secondary)">Patches Version</span>
            <input
              type="text"
              value={app.patchesVersion}
              onChange={(e) => updateField("patchesVersion", e.target.value)}
              placeholder="latest"
              className="rounded-lg border border-(--border-subtle) bg-(--bg-elevated) px-3 py-2 text-sm text-(--text-primary) focus:border-(--brand-teal) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-teal)"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-(--text-secondary)">
              Target App Version
              {recommendedVersion ? ` (recommended: ${recommendedVersion})` : ""}
            </span>
            {compatibleVersions.length > 0 ? (
              <div className="flex gap-2">
                <select
                  aria-label="Target App Version"
                  value={isCustomVersion ? "__custom__" : app.version}
                  onChange={(e) => {
                    if (e.target.value === "__custom__") return;
                    updateField("version", e.target.value);
                  }}
                  className="w-full rounded-lg border border-(--border-subtle) bg-(--bg-elevated) px-3 py-2 text-sm text-(--text-primary) focus:border-(--brand-teal) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-teal)"
                >
                  <option value="auto">auto</option>
                  {compatibleVersions.map((ver) => (
                    <option key={ver} value={ver}>
                      {ver}
                      {ver === recommendedVersion ? " (recommended)" : ""}
                    </option>
                  ))}
                  {isCustomVersion && <option value="__custom__">Custom ({app.version})</option>}
                </select>
              </div>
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
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-(--text-secondary)">Options File</span>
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

          <div className="flex items-end pb-2">
            <label className="inline-flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={app.prerelease}
                onChange={(e) => updateField("prerelease", e.target.checked)}
                className="size-4 rounded-sm border-(--border-hover) bg-(--bg-elevated) accent-(--brand-teal)"
              />
              <span className="text-sm text-(--text-primary)">Use prerelease patches</span>
            </label>
          </div>
        </div>

        <div className="mt-5 border-t border-(--border-subtle) pt-4">
          <h3 className="mb-3 text-xs font-semibold tracking-wider text-(--text-tertiary) uppercase">
            APK Download Sources
          </h3>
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
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-(--text-primary)">
              Patches &amp; Options ({patchRows.length})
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

        {patchRows.length === 0 ? (
          <div className="rounded-lg border border-dashed border-(--border-subtle) bg-(--bg-surface) p-6 text-center text-sm text-(--text-tertiary)">
            No patches found for this source/package in{" "}
            <code className="text-(--brand-teal)">catalog.json</code>. You can still import an{" "}
            <code className="text-(--brand-teal)">options.json</code> file generated by{" "}
            <code className="text-(--text-secondary)">morphe-desktop</code>.
          </div>
        ) : (
          <div className="space-y-3">
            {patchRows.map(({ name, meta, entry }) => {
              const optionKeys = Array.from(
                new Set([
                  ...(meta?.options.map((o) => o.key) ?? []),
                  ...Object.keys(entry.options),
                ]),
              );
              const catalogOptMap = new Map((meta?.options ?? []).map((o) => [o.key, o]));

              return (
                <div
                  key={name}
                  className="rounded-lg border border-(--border-subtle) bg-(--bg-page) p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <label className="flex cursor-pointer items-start gap-3">
                      <input
                        type="checkbox"
                        checked={entry.enabled}
                        onChange={(e) => togglePatch(name, e.target.checked)}
                        className="mt-0.5 size-4 rounded-sm border-(--border-hover) bg-(--bg-elevated) accent-(--brand-teal)"
                      />
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-(--text-primary)">{name}</span>
                          {meta?.universal && (
                            <span className="rounded-sm bg-(--bg-surface) px-1.5 py-0.5 text-[10px] tracking-wider text-(--text-secondary) uppercase">
                              universal
                            </span>
                          )}
                        </div>
                        {meta?.description && (
                          <p className="mt-0.5 text-xs text-(--text-tertiary)">
                            {meta.description}
                          </p>
                        )}
                      </div>
                    </label>
                  </div>

                  {optionKeys.length > 0 && (
                    <div className="mt-3 space-y-2.5 border-t border-(--border-subtle)/80 pt-3 pl-7">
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
                                htmlFor={`opt-${name}-${key}`}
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
                                patchName={name}
                                option={optDef}
                                value={entry.options[key]}
                                onChange={(nextVal) => updatePatchOption(name, key, nextVal)}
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
    </div>
  );
}
