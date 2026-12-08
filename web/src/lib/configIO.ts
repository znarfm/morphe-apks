import type {
  AppConfig,
  ArchOption,
  BuildMode,
  Catalog,
  MorpheConfig,
  PatchBundle,
  PatchEntry,
  PatchSourceConfig,
} from "../types";
import {
  findSourceForApp,
  getAppPatchSources,
  getCompatiblePatches,
  normalizeSourceSlug,
} from "./catalogHelpers";

const ARCH_OPTIONS: ReadonlyArray<ArchOption> = [
  "arm64-v8a",
  "armeabi-v7a",
  "x86_64",
  "x86",
  "all",
];
const BUILD_MODES: ReadonlyArray<BuildMode> = ["apk", "module", "both"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object";
}

function isArchOption(value: unknown): value is ArchOption {
  return typeof value === "string" && ARCH_OPTIONS.some((opt) => opt === value);
}

function isBuildMode(value: unknown): value is BuildMode {
  return typeof value === "string" && BUILD_MODES.some((mode) => mode === value);
}

export function slugifyAppId(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "-")
    .replaceAll(/^-+|-+$/g, "");
  return slug || "app";
}

export function createDefaultConfig(): MorpheConfig {
  return {
    enableModuleUpdate: true,
    compressionLevel: 9,
    cliSource: "MorpheApp/morphe-desktop",
    cliVersion: "latest",
    defaultPatchesSource: "MorpheApp/morphe-patches",
    defaultPatchesVersion: "latest",
    defaultBrand: "Morphe",
    apps: [],
  };
}

export function createDefaultAppConfig(partial: Partial<AppConfig> = {}): AppConfig {
  const appName = partial.appName ?? "New App";
  const id = partial.id ?? slugifyAppId(appName);
  const config: AppConfig = {
    id,
    enabled: partial.enabled ?? true,
    appName,
    packageName: partial.packageName ?? "",
    brand: partial.brand ?? "Morphe",
    arch: partial.arch ?? "arm64-v8a",
    buildMode: partial.buildMode ?? "apk",
    patchesSource: partial.patchesSource ?? "MorpheApp/morphe-patches",
    patchesVersion: partial.patchesVersion ?? "latest",
    prerelease: partial.prerelease ?? false,
    optionsFile: partial.optionsFile ?? `options/${id}.json`,
    version: partial.version ?? "auto",
    apkSources: partial.apkSources ?? {},
  };
  if (partial.patchesSources && partial.patchesSources.length > 1) {
    config.patchesSources = partial.patchesSources;
  }
  return config;
}

export function normalizeConfig(raw: unknown): MorpheConfig {
  const base = createDefaultConfig();
  if (!isRecord(raw)) {
    throw new Error("Invalid config.json: expected an object");
  }
  const obj = raw;
  const appsRaw = Array.isArray(obj.apps) ? obj.apps : [];
  const apps: Array<AppConfig> = appsRaw
    .filter((item): item is Record<string, unknown> => isRecord(item))
    .map((item) => {
      const appName = typeof item.appName === "string" ? item.appName : "App";
      const id =
        typeof item.id === "string" && item.id.trim() ? item.id.trim() : slugifyAppId(appName);
      const apkSourcesRaw = isRecord(item.apkSources) ? item.apkSources : {};
      const defaultSource =
        typeof obj.defaultPatchesSource === "string"
          ? obj.defaultPatchesSource
          : base.defaultPatchesSource;
      const defaultVersion =
        typeof obj.defaultPatchesVersion === "string"
          ? obj.defaultPatchesVersion
          : base.defaultPatchesVersion;

      const parsedSources: Array<PatchSourceConfig> | undefined =
        Array.isArray(item.patchesSources) && item.patchesSources.length > 0
          ? item.patchesSources
              .filter((entry): entry is Record<string, unknown> =>
                Boolean(entry && typeof entry === "object"),
              )
              .map((entry) => ({
                source:
                  typeof entry.source === "string" && entry.source.trim()
                    ? entry.source.trim()
                    : defaultSource,
                version:
                  typeof entry.version === "string" && entry.version.trim()
                    ? entry.version.trim()
                    : defaultVersion,
                prerelease: typeof entry.prerelease === "boolean" ? entry.prerelease : false,
              }))
          : undefined;

      const primarySource = parsedSources?.[0];

      const apkSources: AppConfig["apkSources"] = {};
      if (typeof apkSourcesRaw.apkmirror === "string" && apkSourcesRaw.apkmirror) {
        apkSources.apkmirror = apkSourcesRaw.apkmirror;
      }
      if (typeof apkSourcesRaw.uptodown === "string" && apkSourcesRaw.uptodown) {
        apkSources.uptodown = apkSourcesRaw.uptodown;
      }
      if (typeof apkSourcesRaw.archive === "string" && apkSourcesRaw.archive) {
        apkSources.archive = apkSourcesRaw.archive;
      }
      if (typeof apkSourcesRaw.github === "string" && apkSourcesRaw.github) {
        apkSources.github = apkSourcesRaw.github;
      }

      const appConfig: Partial<AppConfig> = {
        id,
        enabled: typeof item.enabled === "boolean" ? item.enabled : true,
        appName,
        packageName: typeof item.packageName === "string" ? item.packageName : "",
        brand:
          typeof item.brand === "string"
            ? item.brand
            : typeof obj.defaultBrand === "string"
              ? obj.defaultBrand
              : base.defaultBrand,
        arch: isArchOption(item.arch) ? item.arch : "arm64-v8a",
        buildMode: isBuildMode(item.buildMode) ? item.buildMode : "apk",
        patchesSource:
          primarySource?.source ??
          (typeof item.patchesSource === "string" ? item.patchesSource : defaultSource),
        patchesVersion:
          primarySource?.version ??
          (typeof item.patchesVersion === "string" ? item.patchesVersion : defaultVersion),
        prerelease:
          primarySource?.prerelease ??
          (typeof item.prerelease === "boolean" ? item.prerelease : false),
        optionsFile:
          typeof item.optionsFile === "string" && item.optionsFile.trim()
            ? item.optionsFile
            : `options/${id}.json`,
        version: typeof item.version === "string" ? item.version : "auto",
        apkSources,
      };
      if (parsedSources && parsedSources.length > 1) {
        appConfig.patchesSources = parsedSources;
      }

      return createDefaultAppConfig(appConfig);
    });

  return {
    enableModuleUpdate:
      typeof obj.enableModuleUpdate === "boolean"
        ? obj.enableModuleUpdate
        : base.enableModuleUpdate,
    compressionLevel:
      typeof obj.compressionLevel === "number" ? obj.compressionLevel : base.compressionLevel,
    cliSource: typeof obj.cliSource === "string" ? obj.cliSource : base.cliSource,
    cliVersion: typeof obj.cliVersion === "string" ? obj.cliVersion : base.cliVersion,
    defaultPatchesSource:
      typeof obj.defaultPatchesSource === "string"
        ? obj.defaultPatchesSource
        : base.defaultPatchesSource,
    defaultPatchesVersion:
      typeof obj.defaultPatchesVersion === "string"
        ? obj.defaultPatchesVersion
        : base.defaultPatchesVersion,
    defaultBrand: typeof obj.defaultBrand === "string" ? obj.defaultBrand : base.defaultBrand,
    apps,
  };
}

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
  app: AppConfig,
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
      const options: Record<string, unknown> = {};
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

export function resolveOptionsPath(app: Pick<AppConfig, "id" | "optionsFile">): string {
  return (app.optionsFile || `options/${app.id}.json`).replace(/^\.?\//, "");
}

export function createUniqueAppId(
  baseName: string,
  existingApps: ReadonlyArray<Pick<AppConfig, "id">>,
): string {
  const baseId = slugifyAppId(baseName);
  let candidateId = baseId;
  let counter = 2;
  while (existingApps.some((a) => a.id === candidateId)) {
    candidateId = `${baseId}-${counter}`;
    counter += 1;
  }
  return candidateId;
}

export function exportConfigJson(config: MorpheConfig): string {
  return JSON.stringify(config, null, 2) + "\n";
}

export function exportOptionsJson(bundles: Array<PatchBundle>): string {
  return JSON.stringify(bundles, null, 2) + "\n";
}

export async function exportConfigZip(
  config: MorpheConfig,
  optionsByAppId: Record<string, Array<PatchBundle>>,
  catalog: Catalog | null,
): Promise<Blob> {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  zip.file("config.json", exportConfigJson(config));

  for (const app of config.apps) {
    const cleanPath = resolveOptionsPath(app);
    const bundles = buildOptionsForApp(app, catalog, optionsByAppId[app.id]);
    zip.file(cleanPath, exportOptionsJson(bundles));
  }

  return zip.generateAsync({ type: "blob" });
}

export async function importConfigZip(data: ArrayBuffer | Blob | Uint8Array): Promise<{
  config: MorpheConfig;
  optionsByPath: Record<string, Array<PatchBundle>>;
}> {
  const { default: JSZip } = await import("jszip");
  const zip = await JSZip.loadAsync(data);
  const configEntry = zip.file("config.json");
  if (!configEntry) {
    throw new Error("Archive does not contain config.json");
  }
  const configText = await configEntry.async("string");
  const config = normalizeConfig(JSON.parse(configText));

  const optionsByPath: Record<string, Array<PatchBundle>> = {};
  const entries = Object.entries(zip.files);
  for (const [path, file] of entries) {
    if (file.dir) {
      continue;
    }
    if (path.startsWith("options/") && path.endsWith(".json")) {
      const content = await file.async("string");
      optionsByPath[path] = normalizeOptionsFile(JSON.parse(content), path);
    }
  }

  return { config, optionsByPath };
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
