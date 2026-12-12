import type { AppConfig, Catalog, PatchBundle, PatchEntry } from "../types";
import {
  findSourceForApp,
  getAppPatchSources,
  getCompatiblePatches,
  normalizeSourceSlug,
} from "./catalogHelpers";
import { isRecord } from "./configNormalize";

function normalizePatchBundle(raw: unknown, fallbackSource?: string): PatchBundle {
  if (!isRecord(raw)) {
    throw new Error("Invalid patch bundle in options.json");
  }
  const obj = raw;
  const patchesRaw = isRecord(obj.patches) ? obj.patches : {};
  const patches: Record<string, PatchEntry> = {};

  for (const [name, entryRaw] of Object.entries(patchesRaw)) {
    if (!isRecord(entryRaw)) {
      continue;
    }
    const entry = entryRaw;
    const optionsRaw = isRecord(entry.options) ? entry.options : {};
    patches[name] = {
      enabled: typeof entry.enabled === "boolean" ? entry.enabled : true,
      options: { ...optionsRaw },
    };
  }

  const metaRaw = isRecord(obj.meta) ? obj.meta : {};

  const meta: PatchBundle["meta"] = {
    created_at:
      typeof metaRaw.created_at === "string" ? metaRaw.created_at : new Date().toISOString(),
    source: typeof metaRaw.source === "string" ? metaRaw.source : (fallbackSource ?? null),
  };
  if (typeof metaRaw.updated_at === "string") {
    meta.updated_at = metaRaw.updated_at;
  }
  if (typeof metaRaw.sha256 === "string") {
    meta.sha256 = metaRaw.sha256;
  }

  return {
    meta,
    patches,
  };
}

export function normalizeOptionsFile(raw: unknown, fallbackSource?: string): Array<PatchBundle> {
  if (Array.isArray(raw)) {
    if (raw.length === 0) {
      return [
        {
          meta: {
            created_at: new Date().toISOString(),
            source: fallbackSource ?? null,
          },
          patches: {},
        },
      ];
    }
    return raw.map((item) => normalizePatchBundle(item, fallbackSource));
  }

  if (isRecord(raw)) {
    const obj = raw;
    if ("patches" in obj) {
      return [normalizePatchBundle(obj, fallbackSource)];
    }
  }

  throw new Error(
    "Invalid options.json: expected an array of patch bundles or an object with a patches map",
  );
}

export function buildOptionsForApp(
  app: Pick<
    AppConfig,
    "packageName" | "patchesSource" | "patchesVersion" | "prerelease" | "patchesSources"
  >,
  catalog: Catalog | null,
  existingBundles?: Array<PatchBundle>,
): Array<PatchBundle> {
  const appSources = getAppPatchSources(app);
  const usedExistingIndices = new Set<number>();

  const findExistingBundle = (
    sourceSlug: string,
    catalogUrl: string | undefined,
    fallbackIndex: number,
  ): PatchBundle | undefined => {
    if (!existingBundles || existingBundles.length === 0) {
      return undefined;
    }
    const targets = new Set(
      [sourceSlug, catalogUrl].flatMap((v) => (v ? [normalizeSourceSlug(v)] : [])),
    );
    const matchedIdx = existingBundles.findIndex(
      (b, idx) =>
        !usedExistingIndices.has(idx) &&
        typeof b.meta?.source === "string" &&
        targets.has(normalizeSourceSlug(b.meta.source)),
    );
    if (matchedIdx !== -1) {
      usedExistingIndices.add(matchedIdx);
      return existingBundles[matchedIdx];
    }
    if (fallbackIndex < existingBundles.length && !usedExistingIndices.has(fallbackIndex)) {
      usedExistingIndices.add(fallbackIndex);
      return existingBundles[fallbackIndex];
    }
    return undefined;
  };

  return appSources.map((srcCfg, idx) => {
    const source = findSourceForApp(catalog, srcCfg.source, srcCfg.prerelease);
    const compatiblePatches = getCompatiblePatches(source, app.packageName);
    const existingBundle = findExistingBundle(srcCfg.source, source?.url, idx);
    const existingPatches = existingBundle?.patches ?? {};

    const mergedPatches: Record<string, PatchEntry> = {};

    for (const patch of compatiblePatches) {
      const existingEntry = existingPatches[patch.name];
      const options: PatchEntry["options"] = {};
      for (const opt of patch.options) {
        if (existingEntry && opt.key in existingEntry.options) {
          options[opt.key] = existingEntry.options[opt.key];
        } else if (opt.default !== undefined) {
          options[opt.key] = opt.default;
        } else {
          options[opt.key] = null;
        }
      }
      if (existingEntry) {
        for (const [k, v] of Object.entries(existingEntry.options)) {
          if (!(k in options)) {
            options[k] = v;
          }
        }
      }

      mergedPatches[patch.name] = {
        enabled: existingEntry ? existingEntry.enabled : patch.enabledByDefault,
        options,
      };
    }

    for (const [patchName, entry] of Object.entries(existingPatches)) {
      if (!(patchName in mergedPatches)) {
        mergedPatches[patchName] = {
          enabled: entry.enabled,
          options: { ...entry.options },
        };
      }
    }

    const meta: PatchBundle["meta"] = {
      created_at: existingBundle?.meta?.created_at ?? new Date().toISOString(),
      updated_at: new Date().toISOString(),
      source: existingBundle?.meta?.source ?? (source?.url || srcCfg.source || null),
    };
    if (existingBundle?.meta?.sha256) {
      meta.sha256 = existingBundle.meta.sha256;
    }

    return {
      meta,
      patches: mergedPatches,
    };
  });
}

export function exportOptionsJson(bundles: Array<PatchBundle>): string {
  return JSON.stringify(bundles, null, 2) + "\n";
}
