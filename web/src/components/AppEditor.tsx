import { useMemo, useState } from 'react';
import { Download, FileUp, Search, Trash2 } from 'lucide-react';
import type {
  AppConfig,
  ArchOption,
  BuildMode,
  Catalog,
  CatalogPatchOption,
  CustomSource,
  PatchBundle,
} from '../types';
import {
  findSourceForApp,
  getCompatiblePatches,
  getCompatibleVersions,
  getRecommendedVersion,
} from '../lib/catalogHelpers';
import { buildOptionsForApp } from '../lib/configIO';

interface AppEditorProps {
  app: AppConfig;
  catalog: Catalog | null;
  customSources: CustomSource[];
  optionsBundles: PatchBundle[] | undefined;
  onChangeApp: (updated: AppConfig) => void;
  onChangeOptions: (bundles: PatchBundle[]) => void;
  onDownloadAppOptions: (app: AppConfig) => void;
  onImportAppOptions: (appId: string, rawText: string) => void;
  onRemoveApp: (appId: string) => void;
}

const ARCH_OPTIONS: ArchOption[] = [
  'arm64-v8a',
  'armeabi-v7a',
  'x86_64',
  'x86',
  'all',
];

const BUILD_MODES: BuildMode[] = ['apk', 'module', 'both'];

function formatOptionValue(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'string') return val;
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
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
  const lowerType = (option.type || 'String').toLowerCase();

  if (lowerType.includes('boolean')) {
    return (
      <label
        htmlFor={inputId}
        className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-200"
      >
        <input
          id={inputId}
          type="checkbox"
          checked={Boolean(value)}
          onChange={(e) => onChange(e.target.checked)}
          className="h-4 w-4 rounded border-slate-600 bg-slate-950 text-indigo-500 focus:ring-indigo-500"
        />
        <span>{Boolean(value) ? 'true' : 'false'}</span>
      </label>
    );
  }

  if (
    option.values &&
    ((Array.isArray(option.values) && option.values.length > 0) ||
      (!Array.isArray(option.values) && Object.keys(option.values).length > 0))
  ) {
    const entries: Array<{ label: string; val: unknown }> = Array.isArray(
      option.values,
    )
      ? option.values.map((v) => ({ label: String(v), val: v }))
      : Object.entries(option.values).map(([k, v]) => ({
          label: `${k} (${String(v)})`,
          val: v,
        }));

    const currentStr = formatOptionValue(value);
    const hasMatch = entries.some((e) => formatOptionValue(e.val) === currentStr);

    return (
      <div className="flex flex-col gap-1.5 sm:flex-row">
        <select
          id={inputId}
          aria-label={option.title || option.key}
          value={hasMatch ? currentStr : '__custom__'}
          onChange={(e) => {
            if (e.target.value === '__custom__') return;
            const found = entries.find(
              (item) => formatOptionValue(item.val) === e.target.value,
            );
            onChange(found ? found.val : e.target.value);
          }}
          className="rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
        >
          {entries.map((entry) => (
            <option
              key={formatOptionValue(entry.val)}
              value={formatOptionValue(entry.val)}
            >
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
          className="flex-1 rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
        />
      </div>
    );
  }

  if (
    lowerType === 'int' ||
    lowerType === 'integer' ||
    lowerType === 'long' ||
    lowerType === 'float' ||
    lowerType === 'double'
  ) {
    return (
      <input
        id={inputId}
        type="number"
        step={lowerType === 'float' || lowerType === 'double' ? 'any' : '1'}
        value={typeof value === 'number' ? value : value === '' ? '' : Number(value ?? 0)}
        onChange={(e) => {
          const raw = e.target.value;
          if (raw === '') {
            onChange(null);
            return;
          }
          const num = Number(raw);
          onChange(Number.isFinite(num) ? num : raw);
        }}
        className="w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
      />
    );
  }

  if (lowerType.includes('list') || lowerType.includes('map')) {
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
        className="w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
      />
    );
  }

  return (
    <input
      id={inputId}
      type="text"
      value={formatOptionValue(value)}
      onChange={(e) => onChange(e.target.value)}
      className="w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
    />
  );
}

export function AppEditor({
  app,
  catalog,
  customSources,
  optionsBundles,
  onChangeApp,
  onChangeOptions,
  onDownloadAppOptions,
  onImportAppOptions,
  onRemoveApp,
}: AppEditorProps) {
  const [patchQuery, setPatchQuery] = useState('');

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
        const desc = catalogByName.get(name)?.description ?? '';
        return (
          name.toLowerCase().includes(q) || desc.toLowerCase().includes(q)
        );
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

  const updateApkSource = (
    provider: keyof AppConfig['apkSources'],
    value: string,
  ) => {
    const next = { ...app.apkSources };
    if (value.trim()) {
      next[provider] = value;
    } else {
      delete next[provider];
    }
    updateField('apkSources', next);
  };

  const togglePatch = (patchName: string, enabled: boolean) => {
    const nextPatches = {
      ...primaryBundle.patches,
      [patchName]: {
        enabled,
        options: { ...(primaryBundle.patches[patchName]?.options ?? {}) },
      },
    };
    onChangeOptions([
      { ...primaryBundle, patches: nextPatches },
      ...mergedBundles.slice(1),
    ]);
  };

  const updatePatchOption = (
    patchName: string,
    optionKey: string,
    value: unknown,
  ) => {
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
    onChangeOptions([
      { ...primaryBundle, patches: nextPatches },
      ...mergedBundles.slice(1),
    ]);
  };

  const handleUploadOptions = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    onImportAppOptions(app.id, text);
    e.target.value = '';
  };

  const sourceSuggestions = useMemo(() => {
    const set = new Set<string>();
    catalog?.sources.forEach((s) => set.add(s.url));
    customSources.forEach((s) => set.add(s.url));
    return Array.from(set);
  }, [catalog, customSources]);

  const isCustomVersion =
    app.version !== 'auto' &&
    compatibleVersions.length > 0 &&
    !compatibleVersions.includes(app.version);

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                aria-label="Enable app"
                checked={app.enabled}
                onChange={(e) => updateField('enabled', e.target.checked)}
                className="h-4 w-4 rounded border-slate-600 bg-slate-950 text-indigo-500 focus:ring-indigo-500"
              />
              <span className="text-lg font-semibold text-slate-100">
                {app.appName || app.id}
              </span>
            </label>
            {app.packageName && (
              <span className="rounded-md bg-slate-800 px-2 py-0.5 font-mono text-xs text-slate-300">
                {app.packageName}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-indigo-500">
              <FileUp className="h-3.5 w-3.5" />
              Import options.json
              <input
                type="file"
                accept=".json,application/json"
                onChange={handleUploadOptions}
                className="hidden"
              />
            </label>
            <button
              type="button"
              onClick={() => onDownloadAppOptions(app)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-indigo-500"
            >
              <Download className="h-3.5 w-3.5" />
              Download {app.id}.json
            </button>
            <button
              type="button"
              onClick={() => onRemoveApp(app.id)}
              aria-label={`Remove ${app.appName || app.id}`}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Remove
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-slate-300">App Name</span>
            <input
              type="text"
              value={app.appName}
              onChange={(e) => updateField('appName', e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-slate-300">App ID</span>
            <input
              type="text"
              value={app.id}
              onChange={(e) => updateField('id', e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-slate-300">Package Name</span>
            <input
              type="text"
              value={app.packageName}
              onChange={(e) => updateField('packageName', e.target.value)}
              placeholder="com.google.android.youtube"
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-slate-300">Brand</span>
            <input
              type="text"
              value={app.brand}
              onChange={(e) => updateField('brand', e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-slate-300">Architecture</span>
            <select
              value={app.arch}
              onChange={(e) => updateField('arch', e.target.value as ArchOption)}
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
            >
              {ARCH_OPTIONS.map((arch) => (
                <option key={arch} value={arch}>
                  {arch}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-slate-300">Build Mode</span>
            <select
              value={app.buildMode}
              onChange={(e) =>
                updateField('buildMode', e.target.value as BuildMode)
              }
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
            >
              {BUILD_MODES.map((mode) => (
                <option key={mode} value={mode}>
                  {mode}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-slate-300">
              Patches Source
            </span>
            <input
              type="text"
              list="patches-source-list"
              value={app.patchesSource}
              onChange={(e) => updateField('patchesSource', e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
            />
            <datalist id="patches-source-list">
              {sourceSuggestions.map((src) => (
                <option key={src} value={src} />
              ))}
            </datalist>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-slate-300">
              Patches Version
            </span>
            <input
              type="text"
              value={app.patchesVersion}
              onChange={(e) => updateField('patchesVersion', e.target.value)}
              placeholder="latest"
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-slate-300">
              Target App Version
              {recommendedVersion ? ` (recommended: ${recommendedVersion})` : ''}
            </span>
            {compatibleVersions.length > 0 ? (
              <div className="flex gap-2">
                <select
                  aria-label="Target App Version"
                  value={isCustomVersion ? '__custom__' : app.version}
                  onChange={(e) => {
                    if (e.target.value === '__custom__') return;
                    updateField('version', e.target.value);
                  }}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
                >
                  <option value="auto">auto</option>
                  {compatibleVersions.map((ver) => (
                    <option key={ver} value={ver}>
                      {ver}
                      {ver === recommendedVersion ? ' (recommended)' : ''}
                    </option>
                  ))}
                  {isCustomVersion && (
                    <option value="__custom__">Custom ({app.version})</option>
                  )}
                </select>
              </div>
            ) : (
              <input
                type="text"
                aria-label="Target App Version"
                value={app.version}
                onChange={(e) => updateField('version', e.target.value)}
                placeholder="auto"
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
            )}
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-slate-300">Options File</span>
            <input
              type="text"
              value={app.optionsFile}
              onChange={(e) => updateField('optionsFile', e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
            />
          </label>

          <div className="flex items-end pb-2">
            <label className="inline-flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={app.prerelease}
                onChange={(e) => updateField('prerelease', e.target.checked)}
                className="h-4 w-4 rounded border-slate-600 bg-slate-950 text-indigo-500 focus:ring-indigo-500"
              />
              <span className="text-sm text-slate-200">
                Use prerelease patches
              </span>
            </label>
          </div>
        </div>

        <div className="mt-5 border-t border-slate-800 pt-4">
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
            APK Download Sources
          </h3>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-slate-300">APKMirror URL</span>
              <input
                type="text"
                value={app.apkSources.apkmirror ?? ''}
                onChange={(e) => updateApkSource('apkmirror', e.target.value)}
                placeholder="https://www.apkmirror.com/apk/..."
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-slate-300">Uptodown URL</span>
              <input
                type="text"
                value={app.apkSources.uptodown ?? ''}
                onChange={(e) => updateApkSource('uptodown', e.target.value)}
                placeholder="https://youtube.en.uptodown.com/android"
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-slate-300">Archive.org URL</span>
              <input
                type="text"
                value={app.apkSources.archive ?? ''}
                onChange={(e) => updateApkSource('archive', e.target.value)}
                placeholder="https://archive.org/download/..."
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-slate-300">GitHub Repo / Asset</span>
              <input
                type="text"
                value={app.apkSources.github ?? ''}
                onChange={(e) => updateApkSource('github', e.target.value)}
                placeholder="owner/repo"
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
            </label>
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-100">
              Patches &amp; Options ({patchRows.length})
            </h3>
            <p className="text-xs text-slate-400">
              Toggle patches and customize option values exported to{' '}
              <code className="text-indigo-300">{app.optionsFile}</code>.
            </p>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-slate-500" />
            <input
              type="search"
              value={patchQuery}
              onChange={(e) => setPatchQuery(e.target.value)}
              placeholder="Filter patches..."
              className="rounded-lg border border-slate-700 bg-slate-950 py-1.5 pl-8 pr-3 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        {patchRows.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-700 bg-slate-950/40 p-6 text-center text-sm text-slate-400">
            No patches found for this source/package in{' '}
            <code className="text-indigo-300">catalog.json</code>. You can still
            import an <code className="text-indigo-300">options.json</code> file
            generated by <code className="text-slate-300">morphe-desktop</code>.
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
              const catalogOptMap = new Map(
                (meta?.options ?? []).map((o) => [o.key, o]),
              );

              return (
                <div
                  key={name}
                  className="rounded-lg border border-slate-800 bg-slate-950/70 p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <label className="flex cursor-pointer items-start gap-3">
                      <input
                        type="checkbox"
                        checked={entry.enabled}
                        onChange={(e) => togglePatch(name, e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-slate-600 bg-slate-950 text-indigo-500 focus:ring-indigo-500"
                      />
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-slate-100">
                            {name}
                          </span>
                          {meta?.universal && (
                            <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-slate-300">
                              universal
                            </span>
                          )}
                        </div>
                        {meta?.description && (
                          <p className="mt-0.5 text-xs text-slate-400">
                            {meta.description}
                          </p>
                        )}
                      </div>
                    </label>
                  </div>

                  {optionKeys.length > 0 && (
                    <div className="mt-3 space-y-2.5 border-t border-slate-800/80 pt-3 pl-7">
                      {optionKeys.map((key) => {
                        const optDef: CatalogPatchOption = catalogOptMap.get(
                          key,
                        ) ?? {
                          key,
                          title: key,
                          type:
                            typeof entry.options[key] === 'boolean'
                              ? 'Boolean'
                              : typeof entry.options[key] === 'number'
                                ? 'Int'
                                : 'String',
                        };
                        return (
                          <div key={key} className="grid grid-cols-1 gap-1 sm:grid-cols-3 sm:items-center">
                            <div>
                              <label
                                htmlFor={`opt-${name}-${key}`}
                                className="text-xs font-medium text-slate-300"
                              >
                                {optDef.title || optDef.key}
                              </label>
                              {optDef.description && (
                                <p className="text-[11px] text-slate-500">
                                  {optDef.description}
                                </p>
                              )}
                            </div>
                            <div className="sm:col-span-2">
                              <OptionValueInput
                                patchName={name}
                                option={optDef}
                                value={entry.options[key]}
                                onChange={(nextVal) =>
                                  updatePatchOption(name, key, nextVal)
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
    </div>
  );
}
