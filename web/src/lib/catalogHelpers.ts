import type {
  AppConfig,
  Catalog,
  CatalogApp,
  CatalogPatch,
  CatalogSource,
  CompatiblePackageEntry,
  PatchSourceConfig,
} from "../types";

export function normalizeRepoSlug(value: string): string {
  return value
    .trim()
    .replace(/^https?:\/\/github\.com\//i, "")
    .replace(/\.git$/i, "")
    .replace(/\/+$/, "");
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

function entryMatchesPackage(entry: CompatiblePackageEntry, packageName: string): boolean {
  if (typeof entry === "string") {
    return entry === packageName;
  }
  return entry.packageName === packageName;
}

export function sourceHasAppPatches(source: CatalogSource, packageName: string): boolean {
  const pkg = packageName.trim();
  if (!pkg) {
    return false;
  }
  return (
    source.apps.some((a) => a.packageName === pkg) ||
    source.patches.some(
      (patch) =>
        !patch.universal &&
        patch.compatiblePackages.some((entry) => entryMatchesPackage(entry, pkg)),
    )
  );
}

export function sourceHasUniversalPatches(source: CatalogSource): boolean {
  return source.patches.some((patch) => patch.universal);
}

export function getCompatiblePatches(
  source: CatalogSource | undefined,
  packageName: string,
): Array<CatalogPatch> {
  if (!source) {
    return [];
  }
  const pkg = packageName.trim();
  if (!pkg) {
    return source.patches;
  }

  return source.patches.filter(
    (patch) =>
      patch.universal || patch.compatiblePackages.some((entry) => entryMatchesPackage(entry, pkg)),
  );
}

export function getCompatibleVersions(
  source: CatalogSource | undefined,
  packageName: string,
): Array<string> {
  if (!source || !packageName.trim()) {
    return [];
  }
  const app = source.apps.find((a) => a.packageName === packageName.trim());
  return app?.compatibleVersions ?? [];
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
  if (!source || !packageName.trim()) {
    return null;
  }
  const app = source.apps.find((a) => a.packageName === packageName.trim());
  return app?.recommendedVersion ?? null;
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

export function aggregateCatalogApps(
  catalog: Catalog | null,
  query = "",
): Array<AggregatedCatalogApp> {
  if (!catalog) {
    return [];
  }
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

  const all = Array.from(byPkg.values()).sort((a, b) => a.appName.localeCompare(b.appName));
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
