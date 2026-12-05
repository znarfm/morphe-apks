import type {
  Catalog,
  CatalogApp,
  CatalogPatch,
  CatalogSource,
  CompatiblePackageEntry,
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
  if (!catalog) return undefined;
  const target = normalizeSourceSlug(patchesSource);
  if (!target) return catalog.sources[0];

  const exactMatch = catalog.sources.find(
    (s) =>
      (normalizeSourceSlug(s.url) === target ||
        normalizeSourceSlug(s.id) === target ||
        normalizeSourceSlug(s.name) === target) &&
      s.prerelease === prerelease,
  );
  if (exactMatch) return exactMatch;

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

export function getCompatiblePatches(
  source: CatalogSource | undefined,
  packageName: string,
): CatalogPatch[] {
  if (!source) return [];
  const pkg = packageName.trim();
  if (!pkg) return source.patches;

  return source.patches.filter(
    (patch) =>
      patch.universal || patch.compatiblePackages.some((entry) => entryMatchesPackage(entry, pkg)),
  );
}

export function getCompatibleVersions(
  source: CatalogSource | undefined,
  packageName: string,
): string[] {
  if (!source || !packageName.trim()) return [];
  const app = source.apps.find((a) => a.packageName === packageName.trim());
  return app?.compatibleVersions ?? [];
}

export function getRecommendedVersion(
  source: CatalogSource | undefined,
  packageName: string,
): string | null {
  if (!source || !packageName.trim()) return null;
  const app = source.apps.find((a) => a.packageName === packageName.trim());
  return app?.recommendedVersion ?? null;
}

export function buildForkDispatchUrl(repoOrUrl: string): string {
  const cleaned = normalizeRepoSlug(repoOrUrl);
  if (!cleaned || !cleaned.includes("/")) {
    return "https://github.com/MorpheApp/morphe-apks/actions/workflows/index.yml";
  }
  return `https://github.com/${cleaned}/actions/workflows/index.yml`;
}

export interface AggregatedCatalogApp {
  packageName: string;
  appName: string;
  entries: Array<{ source: CatalogSource; app: CatalogApp }>;
}

export function aggregateCatalogApps(catalog: Catalog | null, query = ""): AggregatedCatalogApp[] {
  if (!catalog) return [];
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
  if (!q) return all;

  return all.filter(
    (item) =>
      item.appName.toLowerCase().includes(q) ||
      item.packageName.toLowerCase().includes(q) ||
      item.entries.some((e) => e.source.name.toLowerCase().includes(q)),
  );
}
