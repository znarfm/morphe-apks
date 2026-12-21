import { ARCH_OPTIONS, BUILD_MODES, INCLUDE_STOCK_MODES } from "../types";
import type {
  AppConfig,
  ArchOption,
  BuildMode,
  IncludeStockMode,
  MorpheConfig,
  PatchSourceConfig,
} from "../types";

type JsonValue =
  | string
  | number
  | boolean
  | null
  | undefined
  | Array<JsonValue>
  | { [key: string]: JsonValue };

type RawObject = { [key: string]: JsonValue };

export function isRecord(value: unknown): value is RawObject {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isArchOption(value: unknown): value is ArchOption {
  return typeof value === "string" && ARCH_OPTIONS.some((opt) => opt === value);
}

function isBuildMode(value: unknown): value is BuildMode {
  return typeof value === "string" && BUILD_MODES.some((mode) => mode === value);
}

function isIncludeStockMode(value: unknown): value is IncludeStockMode {
  return typeof value === "string" && INCLUDE_STOCK_MODES.some((mode) => mode === value);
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
  if (partial.includeStock !== undefined) {
    config.includeStock = partial.includeStock;
  }
  if (typeof partial.apkmirrorDpi === "string" && partial.apkmirrorDpi) {
    config.apkmirrorDpi = partial.apkmirrorDpi;
  }
  if (typeof partial.modulePropName === "string" && partial.modulePropName) {
    config.modulePropName = partial.modulePropName;
  }
  if (typeof partial.patcherArgs === "string" && partial.patcherArgs) {
    config.patcherArgs = partial.patcherArgs;
  }
  if (partial.cliSource) {
    config.cliSource = partial.cliSource;
  }
  if (partial.cliVersion) {
    config.cliVersion = partial.cliVersion;
  }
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
  const apps: Array<AppConfig> = appsRaw.filter(isRecord).map((item) => {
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
        ? item.patchesSources.filter(isRecord).map((entry) => ({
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
    if (isIncludeStockMode(item.includeStock)) {
      appConfig.includeStock = item.includeStock;
    }
    if (typeof item.apkmirrorDpi === "string" && item.apkmirrorDpi) {
      appConfig.apkmirrorDpi = item.apkmirrorDpi;
    }
    if (typeof item.modulePropName === "string" && item.modulePropName) {
      appConfig.modulePropName = item.modulePropName;
    }
    if (typeof item.patcherArgs === "string" && item.patcherArgs) {
      appConfig.patcherArgs = item.patcherArgs;
    }
    if (typeof item.cliSource === "string" && item.cliSource.trim()) {
      appConfig.cliSource = item.cliSource.trim();
    }
    if (typeof item.cliVersion === "string" && item.cliVersion.trim()) {
      appConfig.cliVersion = item.cliVersion.trim();
    }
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
