import { Suspense, useMemo, useState } from "react";
import { Download, FileUp, Trash2 } from "lucide-react";
import type { AppConfig, Catalog, PatchBundle, PatchSourceConfig } from "../types";
import { ConfirmDialog, loadConfirmDialog, prefetchOnHover } from "../lib/lazyComponents";
import {
  findSourceForApp,
  getAppPatchSources,
  getIntersectedCompatibleVersions,
  getRecommendedVersion,
  normalizeRepoSlug,
  sourceHasAppPatches,
  sourceHasUniversalPatches,
} from "../lib/catalogHelpers";
import { useAppPatches } from "../lib/useAppPatches";
import { ApkSourcesSection } from "./ApkSourcesSection";
import { AppMetadataForm } from "./AppMetadataForm";
import { AppIcon } from "./Icons";
import { PatchesSection } from "./PatchesSection";
import { PatchSourcesSection } from "./PatchSourcesSection";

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
  const [confirmRemoveApp, setConfirmRemoveApp] = useState(false);

  const appSources = useMemo(
    () =>
      getAppPatchSources({
        patchesSource: app.patchesSource,
        patchesVersion: app.patchesVersion,
        prerelease: app.prerelease,
        patchesSources: app.patchesSources,
      }),
    [app.patchesSource, app.patchesVersion, app.prerelease, app.patchesSources],
  );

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

  const patches = useAppPatches(
    app,
    appSources,
    matchedSources,
    catalog,
    optionsBundles,
    onChangeOptions,
  );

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
    if (patches.sourceFilter !== "all" && Number(patches.sourceFilter) >= next.length) {
      patches.setSourceFilter("all");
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

  const handleUploadOptions = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      return;
    }
    const text = await file.text();
    onImportAppOptions(app.id, text);
    e.target.value = "";
  };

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
              {...prefetchOnHover(loadConfirmDialog)}
              onClick={() => setConfirmRemoveApp(true)}
              aria-label={`Remove ${app.appName || app.id}`}
              title={`Remove ${app.appName || app.id}`}
              className="inline-flex size-10 shrink-0 items-center justify-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 text-xs font-medium text-(--text-danger) hover:bg-rose-500/20 sm:size-auto sm:px-2.5 sm:py-1.5"
            >
              <Trash2 className="size-3.5" />
              <span className="hidden sm:inline">Remove</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-(--border-subtle) bg-(--bg-elevated) px-3 py-1.5 text-xs font-medium text-(--text-primary) focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-(--brand-teal-ink) hover:border-(--brand-teal)/60 sm:min-h-0">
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
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-(--border-subtle) bg-(--bg-elevated) px-3 py-1.5 text-xs font-medium text-(--text-primary) hover:border-(--brand-teal)/60 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-(--border-subtle) sm:min-h-0"
            >
              <Download className="size-3.5" />
              Export options
            </button>
          </div>
        </div>

        <AppMetadataForm
          app={app}
          compatibleVersions={compatibleVersions}
          recommendedVersion={recommendedVersion}
          fellBackToPrimary={fellBackToPrimary}
          onUpdateField={updateField}
        />

        <ApkSourcesSection apkSources={app.apkSources} onUpdateApkSource={updateApkSource} />
      </section>

      <section className="rounded-2xl border border-(--border-subtle) bg-(--bg-card) p-4 sm:p-6">
        <PatchSourcesSection
          appSources={appSources}
          sourceOptions={sourceOptions}
          canAddPatchSource={unusedSourceOptions.length > 0}
          onAddPatchSource={addPatchSource}
          onUpdateSourceAt={updateSourceAt}
          onRemovePatchSource={removePatchSource}
        />

        <PatchesSection
          optionsFile={app.optionsFile}
          appSources={appSources}
          matchedSources={matchedSources}
          allPatchRowsCount={patches.allPatchRows.length}
          enabledPatchCount={patches.enabledPatchCount}
          patchRows={patches.patchRows}
          patchQuery={patches.patchQuery}
          onPatchQueryChange={patches.setPatchQuery}
          statusFilter={patches.statusFilter}
          onStatusFilterChange={patches.setStatusFilter}
          effectiveSourceFilter={patches.effectiveSourceFilter}
          onSourceFilterChange={patches.setSourceFilter}
          sortMode={patches.sortMode}
          onSortModeChange={patches.setSortMode}
          onTogglePatch={patches.togglePatch}
          onApplyBulkToFiltered={patches.applyBulkToFiltered}
          onUpdatePatchOption={patches.updatePatchOption}
        />
      </section>

      {confirmRemoveApp && (
        <Suspense fallback={null}>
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
        </Suspense>
      )}
    </div>
  );
}
