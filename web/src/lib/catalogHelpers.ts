import type {
  AppConfig,
  Catalog,
  CatalogApp,
  CatalogPatch,
  CatalogSource,
  PatchSourceConfig,
} from "../types";

export function normalizeRepoSlug(value: string): string {
  return value
    .trim()
    .replace(/^https?:\/\/github\.com\//i, "")
    .replace(/\/+$/, "")
    .replace(/\.git$/i, "");
}

export function normalizeSourceSlug(value: string): string {
  return normalizeRepoSlug(value).toLowerCase();
}

export function findSourceForApp(
  catalog: Catalog | null,
  patchesSource: string,
  prerelease: boolean,
): CatalogSource | undefined {
  if (!catalog) {
    return undefined;
  }
  const target = normalizeSourceSlug(patchesSource);
  if (!target) {
    return catalog.sources[0];
  }

  const exactMatch = catalog.sources.find(
    (s) =>
      (normalizeSourceSlug(s.url) === target ||
        normalizeSourceSlug(s.id) === target ||
        normalizeSourceSlug(s.name) === target) &&
      s.prerelease === prerelease,
  );
  if (exactMatch) {
    return exactMatch;
  }

  return catalog.sources.find(
    (s) =>
      normalizeSourceSlug(s.url) === target ||
      normalizeSourceSlug(s.id) === target ||
      normalizeSourceSlug(s.name) === target,
  );
}

interface SourceIndex {
  appsByPackage: Map<string, CatalogApp>;
  patchesByPackage: Map<string, Array<CatalogPatch>>;
  patchOrder: Map<CatalogPatch, number>;
  dedupedPatches: Array<CatalogPatch>;
  universalPatches: Array<CatalogPatch>;
  hasUniversalPatches: boolean;
  compatibleCache: Map<string, Array<CatalogPatch>>;
}

const sourceIndexCache = new WeakMap<CatalogSource, SourceIndex>();

function getSourceIndex(source: CatalogSource): SourceIndex {
  const cached = sourceIndexCache.get(source);
  if (cached) {
    return cached;
  }

  const appsByPackage = new Map<string, CatalogApp>();
  for (const app of source.apps) {
    if (!appsByPackage.has(app.packageName)) {
      appsByPackage.set(app.packageName, app);
    }
  }

  const patchesByPackage = new Map<string, Array<CatalogPatch>>();
  const patchOrder = new Map<CatalogPatch, number>();
  const patchesByName = new Map<string, CatalogPatch>();
  const universalPatches: Array<CatalogPatch> = [];

  for (let i = 0; i < source.patches.length; i += 1) {
    const patch = source.patches[i];
    patchOrder.set(patch, i);
    patchesByName.set(patch.name, patch);
    if (patch.universal) {
      universalPatches.push(patch);
    }
    for (const entry of patch.compatiblePackages) {
      const pkg = typeof entry === "string" ? entry : entry.packageName;
      const list = patchesByPackage.get(pkg);
      if (list) {
        list.push(patch);
      } else {
        patchesByPackage.set(pkg, [patch]);
      }
    }
  }

  const index: SourceIndex = {
    appsByPackage,
    patchesByPackage,
    patchOrder,
    dedupedPatches: Array.from(patchesByName.values()),
    universalPatches,
    hasUniversalPatches: universalPatches.length > 0,
    compatibleCache: new Map(),
  };
  sourceIndexCache.set(source, index);
  return index;
}

export function sourceHasAppPatches(source: CatalogSource, packageName: string): boolean {
  const pkg = packageName.trim();
  if (!pkg) {
    return false;
  }
  const index = getSourceIndex(source);
  return (
    index.appsByPackage.has(pkg) ||
    (index.patchesByPackage.get(pkg)?.some((patch) => !patch.universal) ?? false)
  );
}

export function sourceHasUniversalPatches(source: CatalogSource): boolean {
  return getSourceIndex(source).hasUniversalPatches;
}

export function getCompatiblePatches(
  source: CatalogSource | undefined,
  packageName: string,
): Array<CatalogPatch> {
  if (!source) {
    return [];
  }
  const index = getSourceIndex(source);
  const pkg = packageName.trim();
  const cached = index.compatibleCache.get(pkg);
  if (cached) {
    return cached;
  }
  if (!pkg) {
    index.compatibleCache.set(pkg, index.dedupedPatches);
    return index.dedupedPatches;
  }

  const candidates = new Set<CatalogPatch>(index.universalPatches);
  for (const patch of index.patchesByPackage.get(pkg) ?? []) {
    candidates.add(patch);
  }
  const ordered = Array.from(candidates).sort(
    (a, b) => (index.patchOrder.get(a) ?? 0) - (index.patchOrder.get(b) ?? 0),
  );
  const patchesByName = new Map<string, CatalogPatch>();
  for (const patch of ordered) {
    patchesByName.set(patch.name, patch);
  }
  const compatible = Array.from(patchesByName.values());
  index.compatibleCache.set(pkg, compatible);
  return compatible;
}

export function getCompatibleVersions(
  source: CatalogSource | undefined,
  packageName: string,
): Array<string> {
  const pkg = packageName.trim();
  if (!source || !pkg) {
    return [];
  }
  return getSourceIndex(source).appsByPackage.get(pkg)?.compatibleVersions ?? [];
}

export function getAppPatchSources(
  app: Pick<AppConfig, "patchesSource" | "patchesVersion" | "prerelease" | "patchesSources">,
): Array<PatchSourceConfig> {
  if (app.patchesSources && app.patchesSources.length > 0) {
    return app.patchesSources;
  }
  return [
    {
      source: app.patchesSource,
      version: app.patchesVersion,
      prerelease: app.prerelease,
    },
  ];
}

interface IntersectedCompatibleVersions {
  versions: Array<string>;
  fellBackToPrimary: boolean;
}

export function getIntersectedCompatibleVersions(
  sources: Array<CatalogSource | undefined>,
  packageName: string,
): IntersectedCompatibleVersions {
  const perSource = sources.flatMap((src) => {
    const vers = getCompatibleVersions(src, packageName);
    return vers.length > 0 ? [vers] : [];
  });

  if (perSource.length === 0) {
    return { versions: [], fellBackToPrimary: false };
  }
  if (perSource.length === 1) {
    return { versions: perSource[0], fellBackToPrimary: false };
  }

  let intersected = perSource[0];
  for (let i = 1; i < perSource.length; i += 1) {
    const nextSet = new Set(perSource[i]);
    intersected = intersected.filter((v) => nextSet.has(v));
  }

  if (intersected.length === 0) {
    return { versions: perSource[0], fellBackToPrimary: true };
  }
  return { versions: intersected, fellBackToPrimary: false };
}

export function getRecommendedVersion(
  source: CatalogSource | undefined,
  packageName: string,
): string | null {
  const pkg = packageName.trim();
  if (!source || !pkg) {
    return null;
  }
  return getSourceIndex(source).appsByPackage.get(pkg)?.recommendedVersion ?? null;
}

/**
 * Infers "owner/repo" from a GitHub Pages location
 * (https://<owner>.github.io/<repo>/...). Returns null elsewhere (localhost, custom domains).
 */
export function detectRepoFromLocation(hostname: string, pathname: string): string | null {
  const m = /^([a-z\d-]+)\.github\.io$/i.exec(hostname);
  if (!m) {
    return null;
  }
  const repo = pathname.split("/").filter(Boolean)[0];
  return repo ? `${m[1]}/${repo}` : `${m[1]}/${m[1]}.github.io`;
}

export function buildForkDispatchUrl(repoOrUrl: string): string {
  const cleaned = normalizeRepoSlug(repoOrUrl);
  if (!cleaned || !cleaned.includes("/")) {
    return "https://github.com/MorpheApp/morphe-apks/actions/workflows/index.yml";
  }
  return `https://github.com/${cleaned}/actions/workflows/index.yml`;
}

interface AggregatedCatalogApp {
  packageName: string;
  appName: string;
  entries: Array<{ source: CatalogSource; app: CatalogApp }>;
}

const aggregatedCatalogCache = new WeakMap<Catalog, Array<AggregatedCatalogApp>>();

export function aggregateCatalogApps(
  catalog: Catalog | null,
  query = "",
): Array<AggregatedCatalogApp> {
  if (!catalog) {
    return [];
  }
  let all = aggregatedCatalogCache.get(catalog);
  if (!all) {
    const byPkg = new Map<string, AggregatedCatalogApp>();

    for (const source of catalog.sources) {
      for (const app of source.apps) {
        const existing = byPkg.get(app.packageName);
        if (existing) {
          existing.entries.push({ source, app });
        } else {
          byPkg.set(app.packageName, {
            packageName: app.packageName,
            appName: app.appName,
            entries: [{ source, app }],
          });
        }
      }
    }

    all = Array.from(byPkg.values()).sort((a, b) => a.appName.localeCompare(b.appName));
    aggregatedCatalogCache.set(catalog, all);
  }

  const q = query.trim().toLowerCase();
  if (!q) {
    return all;
  }

  return all.filter(
    (item) =>
      item.appName.toLowerCase().includes(q) ||
      item.packageName.toLowerCase().includes(q) ||
      item.entries.some((e) => e.source.name.toLowerCase().includes(q)),
  );
}
