export const ARCH_OPTIONS = [
  "arm64-v8a",
  "arm-v7a",
  "armeabi-v7a",
  "x86_64",
  "x86",
  "both",
  "all",
] as const;
export type ArchOption = (typeof ARCH_OPTIONS)[number];

export const BUILD_MODES = ["apk", "module", "both"] as const;
export type BuildMode = (typeof BUILD_MODES)[number];

export const INCLUDE_STOCK_MODES = ["merged", "split", "disable"] as const;
export type IncludeStockMode = (typeof INCLUDE_STOCK_MODES)[number];

interface ApkSources {
  apkmirror?: string;
  uptodown?: string;
  archive?: string;
  github?: string;
}

export interface PatchSourceConfig {
  source: string;
  version: string;
  prerelease: boolean;
}

export interface AppConfig {
  id: string;
  enabled: boolean;
  appName: string;
  packageName: string;
  brand: string;
  arch: ArchOption;
  buildMode: BuildMode;
  includeStock?: IncludeStockMode;
  apkmirrorDpi?: string;
  modulePropName?: string;
  patcherArgs?: string;
  cliSource?: string;
  cliVersion?: string;
  patchesSource: string;
  patchesVersion: string;
  prerelease: boolean;
  patchesSources?: Array<PatchSourceConfig>;
  optionsFile: string;
  version: string;
  apkSources: ApkSources;
}

export interface MorpheConfig {
  enableModuleUpdate: boolean;
  compressionLevel: number;
  cliSource: string;
  cliVersion: string;
  defaultPatchesSource: string;
  defaultPatchesVersion: string;
  defaultBrand: string;
  apps: Array<AppConfig>;
}

interface PatchBundleMeta {
  created_at?: string | null;
  updated_at?: string | null;
  source?: string | null;
  sha256?: string | null;
}

export interface PatchEntry {
  enabled: boolean;
  options: Record<string, unknown>;
}

export interface PatchBundle {
  meta?: PatchBundleMeta;
  patches: Record<string, PatchEntry>;
}

interface CatalogPatchOptionValue {
  label: string;
  value: unknown;
}

export interface CatalogPatchOption {
  key: string;
  title?: string | null;
  description?: string | null;
  type: string;
  default?: unknown;
  values?:
    | Record<string, unknown>
    | Array<CatalogPatchOptionValue | string | number | boolean>
    | null;
}

export type CompatiblePackageEntry =
  | string
  | {
      packageName: string;
      versions?: Array<string>;
    };

export interface CatalogPatch {
  name: string;
  description?: string | null;
  compatiblePackages: Array<CompatiblePackageEntry>;
  universal: boolean;
  enabledByDefault: boolean;
  options: Array<CatalogPatchOption>;
}

export interface CatalogApp {
  packageName: string;
  appName: string;
  compatibleVersions: Array<string>;
  recommendedVersion?: string | null;
}

export interface CatalogSource {
  id: string;
  name: string;
  url: string;
  description?: string | null;
  prerelease: boolean;
  version: string;
  apps: Array<CatalogApp>;
  patches: Array<CatalogPatch>;
}

export interface Catalog {
  generatedAt: string;
  cliVersion: string;
  sources: Array<CatalogSource>;
}
