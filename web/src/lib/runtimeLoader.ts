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
  createDefaultAppConfig,
  createUniqueAppId,
  importConfigZip,
  normalizeConfig,
  normalizeOptionsFile,
  resolveOptionsPath,
} from "./configIO";

export function buildCatalogAppConfig(
  config: MorpheConfig,
  source: CatalogSource,
  app: CatalogApp,
  reservedApps: ReadonlyArray<Pick<AppConfig, "id">>,
): AppConfig {
  const repoSlug = normalizeRepoSlug(source.url);
  const patchName = repoSlug.includes("/") ? repoSlug.split("/")[1] : source.id || source.name;
  const candidateId = createUniqueAppId(
    `${app.appName || app.packageName}-${patchName}`,
    reservedApps,
  );
  return createDefaultAppConfig({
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
}

export function isCatalog(value: unknown): value is Catalog {
  return Boolean(
    value && typeof value === "object" && "sources" in value && Array.isArray(value.sources),
  );
}

export async function parseCatalogFile(file: File): Promise<Catalog> {
  const parsed: unknown = JSON.parse(await file.text());
  if (!isCatalog(parsed)) {
    throw new Error("Invalid catalog.json: missing sources array");
  }
  return parsed;
}

export async function parseConfigOrZipFile(file: File): Promise<{
  config: MorpheConfig;
  optionsByAppId?: Record<string, Array<PatchBundle>>;
}> {
  if (file.name.toLowerCase().endsWith(".zip")) {
    const { config, optionsByPath } = await importConfigZip(await file.arrayBuffer());
    const optionsByAppId: Record<string, Array<PatchBundle>> = {};
    for (const app of config.apps) {
      const cleanPath = resolveOptionsPath(app);
      if (optionsByPath[cleanPath]) {
        optionsByAppId[app.id] = optionsByPath[cleanPath];
      }
    }
    return { config, optionsByAppId };
  }
  return { config: normalizeConfig(JSON.parse(await file.text())) };
}

export async function fetchRuntimeCatalog(): Promise<Catalog | null> {
  try {
    const res = await fetch("./catalog.json");
    if (res.ok) {
      const data: unknown = await res.json();
      if (isCatalog(data)) {
        return data;
      }
    }
  } catch {
    // Optional at runtime
  }
  return null;
}

export async function fetchRuntimeConfig(): Promise<MorpheConfig | null> {
  try {
    const res = await fetch("./config.json");
    if (!res.ok) {
      return null;
    }
    const rawConfig: unknown = await res.json();
    return normalizeConfig(rawConfig);
  } catch {
    // Optional at runtime
  }
  return null;
}

export async function fetchRuntimeOptions(
  config: MorpheConfig,
): Promise<Record<string, Array<PatchBundle>>> {
  const loadedOptions: Record<string, Array<PatchBundle>> = {};
  await Promise.all(
    config.apps.map(async (app) => {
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
  return loadedOptions;
}
