import type {
  Catalog,
  CatalogPatch,
  CatalogSource,
  CompatiblePackageEntry,
} from '../types';

export function normalizeSourceSlug(value: string): string {
  return value
    .trim()
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/\/+$/, '')
    .toLowerCase();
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

function entryMatchesPackage(
  entry: CompatiblePackageEntry,
  packageName: string,
): boolean {
  if (typeof entry === 'string') {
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
      patch.universal ||
      patch.compatiblePackages.some((entry) => entryMatchesPackage(entry, pkg)),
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
  const cleaned = repoOrUrl
    .trim()
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/\/+$/, '');
  if (!cleaned || !cleaned.includes('/')) {
    return 'https://github.com/MorpheApp/morphe-apks/actions/workflows/index.yml';
  }
  return `https://github.com/${cleaned}/actions/workflows/index.yml`;
}
