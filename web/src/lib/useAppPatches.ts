import { useDeferredValue, useMemo, useState } from "react";
import type { AppConfig, Catalog, CatalogSource, PatchBundle, PatchSourceConfig } from "../types";
import { getCompatiblePatches, normalizeRepoSlug } from "./catalogHelpers";
import { buildOptionsForApp } from "./configIO";
import type { PatchRowItem, PatchSortMode, PatchStatusFilter } from "../components/PatchesSection";

export function useAppPatches(
  app: Pick<
    AppConfig,
    "packageName" | "patchesSource" | "patchesVersion" | "prerelease" | "patchesSources"
  >,
  appSources: Array<PatchSourceConfig>,
  matchedSources: Array<CatalogSource | undefined>,
  catalog: Catalog | null,
  optionsBundles: Array<PatchBundle> | undefined,
  onChangeOptions: (bundles: Array<PatchBundle>) => void,
) {
  const [patchQuery, setPatchQuery] = useState("");
  const deferredPatchQuery = useDeferredValue(patchQuery);
  const [statusFilter, setStatusFilter] = useState<PatchStatusFilter>("all");
  const [sourceFilter, setSourceFilter] = useState<string>("all");
  const [sortMode, setSortMode] = useState<PatchSortMode>("default");

  const mergedBundles = useMemo(
    () =>
      buildOptionsForApp(
        {
          packageName: app.packageName,
          patchesSource: app.patchesSource,
          patchesVersion: app.patchesVersion,
          prerelease: app.prerelease,
          patchesSources: app.patchesSources,
        },
        catalog,
        optionsBundles,
      ),
    [
      app.packageName,
      app.patchesSource,
      app.patchesVersion,
      app.prerelease,
      app.patchesSources,
      catalog,
      optionsBundles,
    ],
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

  const patchSearchTextByKey = useMemo(() => {
    const map = new Map<string, string>();
    for (const row of allPatchRows) {
      map.set(
        row.key,
        `${row.name}\n${row.meta?.description ?? ""}\n${row.sourceLabel}`.toLowerCase(),
      );
    }
    return map;
  }, [allPatchRows]);

  const patchRows = useMemo(() => {
    const q = deferredPatchQuery.trim().toLowerCase();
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
      return (patchSearchTextByKey.get(row.key) ?? "").includes(q);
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
  }, [
    allPatchRows,
    patchSearchTextByKey,
    deferredPatchQuery,
    statusFilter,
    effectiveSourceFilter,
    sortMode,
  ]);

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

  return {
    patchQuery,
    setPatchQuery,
    statusFilter,
    setStatusFilter,
    sourceFilter,
    setSourceFilter,
    effectiveSourceFilter,
    sortMode,
    setSortMode,
    allPatchRows,
    enabledPatchCount,
    patchRows,
    togglePatch,
    applyBulkToFiltered,
    updatePatchOption,
  };
}
