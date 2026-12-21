import { describe, expect, it, vi } from "vite-plus/test";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CatalogBundlesView } from "../components/CatalogBundlesView";
import { OptionValueInput } from "../components/OptionValueInput";
import {
  aggregateCatalogApps,
  buildForkDispatchUrl,
  detectRepoFromLocation,
  getCompatiblePatches,
  getCompatibleVersions,
  getIntersectedCompatibleVersions,
  normalizeRepoSlug,
  sourceHasAppPatches,
  sourceHasUniversalPatches,
} from "../lib/catalogHelpers";
import { exportConfigZip, importConfigZip } from "../lib/configArchive";
import {
  createDefaultAppConfig,
  createUniqueAppId,
  exportConfigJson,
  normalizeConfig,
  resolveOptionsPath,
  slugifyAppId,
} from "../lib/configNormalize";
import { buildOptionsForApp, normalizeOptionsFile } from "../lib/optionsNormalize";
import {
  areOptionsBaselinesEqual,
  serializeOptionsByApp,
  updateAppBaseline,
} from "../lib/optionsBaseline";
import { ARCH_OPTIONS, BUILD_MODES, INCLUDE_STOCK_MODES } from "../types";
import type {
  Catalog,
  CatalogApp,
  CatalogPatch,
  CatalogPatchOption,
  CatalogSource,
  MorpheConfig,
  PatchBundle,
  PatchEntry,
} from "../types";

function createRng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1_664_525 + 1_013_904_223) >>> 0;
    return state / 0x1_00_00_00_00;
  };
}

function randomInt(rng: () => number, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

function randomPick<T>(rng: () => number, values: ReadonlyArray<T>): T {
  return values[randomInt(rng, 0, values.length - 1)];
}

function randomString(rng: () => number, alphabet: string, min = 0, max = 12): string {
  const length = randomInt(rng, min, max);
  let result = "";
  for (let i = 0; i < length; i += 1) {
    result += alphabet[randomInt(rng, 0, alphabet.length - 1)];
  }
  return result;
}

function randomRawConfig(rng: () => number) {
  const appCount = randomInt(rng, 0, 4);
  return {
    enableModuleUpdate: randomPick(rng, [true, false, "yes", 1, null]),
    compressionLevel: randomPick(rng, [0, 9, -1, "5", null]),
    cliSource: randomPick(rng, ["MorpheApp/morphe-desktop", "", 3, null]),
    cliVersion: randomPick(rng, ["latest", "v1.0.0", "", null]),
    defaultPatchesSource: randomPick(rng, ["MorpheApp/morphe-patches", "", 2, null]),
    defaultPatchesVersion: randomPick(rng, ["latest", "dev", "", null]),
    defaultBrand: randomPick(rng, ["Morphe", "", 7, null]),
    apps:
      rng() < 0.1
        ? "not-an-array"
        : Array.from({ length: appCount }, (_, index) => ({
            id: randomPick(rng, [`App-${index}`, `  App ${index}  `, "", 42, undefined]),
            enabled: randomPick(rng, [true, false, "false", undefined]),
            appName: randomPick(rng, [`App Name ${index}`, "  Foo Bar  ", 7, undefined]),
            packageName: randomPick(rng, [`com.example.app${index}`, "", 5, undefined]),
            brand: randomPick(rng, ["Brand", "", null]),
            arch: randomPick(rng, [...ARCH_OPTIONS, "bad-arch", undefined]),
            buildMode: randomPick(rng, [...BUILD_MODES, "weird", undefined]),
            includeStock: randomPick(rng, [...INCLUDE_STOCK_MODES, "bogus", undefined]),
            cliSource: randomPick(rng, ["Org/cli", "", undefined]),
            cliVersion: randomPick(rng, ["latest", "", undefined]),
            patchesSource: randomPick(rng, ["Org/patches", "", undefined]),
            patchesVersion: randomPick(rng, ["latest", "", undefined]),
            prerelease: randomPick(rng, [true, false, "true", undefined]),
            patchesSources:
              rng() < 0.4
                ? Array.from({ length: randomInt(rng, 0, 3) }, () => ({
                    source: randomPick(rng, ["Org/a", "", 4, undefined]),
                    version: randomPick(rng, ["latest", "", 4, undefined]),
                    prerelease: randomPick(rng, [true, false, "false", undefined]),
                  }))
                : undefined,
            optionsFile: randomPick(rng, [`options/app-${index}.json`, "  ./custom.json  ", "", 9]),
            version: randomPick(rng, ["auto", "latest", "1.2.3", "", undefined]),
            apkSources:
              rng() < 0.2
                ? "bad"
                : {
                    apkmirror: randomPick(rng, ["https://a", "", 4]),
                    uptodown: randomPick(rng, ["https://u", "", null]),
                    archive: randomPick(rng, ["https://ar", undefined]),
                    github: randomPick(rng, ["https://g", 3]),
                    evil: "ignored",
                  },
          })),
  };
}

function randomValidConfig(rng: () => number, appCount = randomInt(rng, 0, 3)): MorpheConfig {
  return normalizeConfig({
    enableModuleUpdate: rng() < 0.5,
    compressionLevel: randomInt(rng, 0, 9),
    cliSource: "MorpheApp/morphe-desktop",
    cliVersion: "latest",
    defaultPatchesSource: "MorpheApp/morphe-patches",
    defaultPatchesVersion: "latest",
    defaultBrand: `Brand${randomInt(rng, 0, 9)}`,
    apps: Array.from({ length: appCount }, (_, index) => ({
      id: `app-${index}-${randomInt(rng, 0, 9999)}`,
      enabled: rng() < 0.5,
      appName: `App ${index}`,
      packageName: `com.example.app${index}`,
      brand: `AppBrand${index}`,
      arch: randomPick(rng, ARCH_OPTIONS),
      buildMode: randomPick(rng, BUILD_MODES),
      includeStock: randomPick(rng, INCLUDE_STOCK_MODES),
      patchesSource: "Org/patches",
      patchesVersion: "latest",
      prerelease: rng() < 0.5,
      optionsFile: `options/app-${index}.json`,
      version: randomPick(rng, ["auto", "latest", "1.2.3"]),
      apkSources: {},
    })),
  });
}

function randomCatalogApp(rng: () => number, index: number): CatalogApp {
  return {
    packageName: `com.example.pkg${index}`,
    appName: `Catalog App ${index}`,
    compatibleVersions: Array.from(
      { length: randomInt(rng, 0, 3) },
      () => `${randomInt(rng, 1, 5)}.${randomInt(rng, 0, 9)}.${randomInt(rng, 0, 9)}`,
    ),
    recommendedVersion: randomPick(rng, ["1.0.0", null]),
  };
}

function randomPatch(rng: () => number, name: string, packageName: string): CatalogPatch {
  const options = Array.from({ length: randomInt(rng, 0, 2) }, (_, index) => ({
    key: `option-${index}`,
    title: `Option ${index}`,
    type: randomPick(rng, ["String", "Boolean", "Int"]),
    default: randomPick(rng, [true, false, 1, 2, "default", null]),
    values: null,
  }));
  return {
    name,
    description: "Description",
    compatiblePackages: rng() < 0.25 ? [] : [packageName],
    universal: rng() < 0.2,
    enabledByDefault: rng() < 0.6,
    options,
  };
}

function randomSource(rng: () => number, id = `source-${randomInt(rng, 0, 999)}`): CatalogSource {
  const apps = Array.from({ length: randomInt(rng, 0, 3) }, (_, index) =>
    randomCatalogApp(rng, index),
  );
  const packageName = apps[0]?.packageName ?? "com.example.fallback";
  return {
    id,
    name: `Source ${id}`,
    url: `Org/${id}`,
    prerelease: false,
    version: "v1.0.0",
    apps,
    patches: Array.from({ length: randomInt(rng, 0, 5) }, (_, index) =>
      randomPatch(rng, `Patch ${index}`, packageName),
    ),
  };
}

function randomBundle(rng: () => number, source = "Org/patches"): Array<PatchBundle> {
  const patches: PatchBundle["patches"] = {};
  for (let i = 0; i < randomInt(rng, 1, 3); i += 1) {
    patches[`Patch ${i}`] = {
      enabled: rng() < 0.5,
      options: { value: randomPick(rng, [true, 1, "text", null]) },
    };
  }
  return [
    {
      meta: { created_at: "2026-01-01T00:00:00.000Z", source },
      patches,
    },
  ];
}

function blobToArrayBuffer(blob: Blob): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result && typeof reader.result !== "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Expected ArrayBuffer from FileReader"));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error("FileReader failed"));
    reader.readAsArrayBuffer(blob);
  });
}

describe("property tests", () => {
  it("property: normalizeConfig is idempotent and never emits invalid enum values", () => {
    const rng = createRng(0x5e_ed_10_01);
    for (let i = 0; i < 300; i += 1) {
      const first = normalizeConfig(randomRawConfig(rng));
      const second = normalizeConfig(first);
      expect(second).toEqual(first);
      for (const app of first.apps) {
        expect(typeof app.id).toBe("string");
        expect(app.id.length).toBeGreaterThan(0);
        expect(ARCH_OPTIONS).toContain(app.arch);
        expect(BUILD_MODES).toContain(app.buildMode);
        if (app.includeStock !== undefined) {
          expect(INCLUDE_STOCK_MODES).toContain(app.includeStock);
        }
        expect(Object.keys(app.apkSources)).toEqual(expect.arrayContaining([]));
        expect(
          Object.keys(app.apkSources).every((key) =>
            ["apkmirror", "uptodown", "archive", "github"].includes(key),
          ),
        ).toBe(true);
      }
    }
    for (const invalid of [null, [], "text", 42, true]) {
      expect(() => normalizeConfig(invalid)).toThrow(/Invalid config\.json/);
    }
  });

  it("preserves documented app fields through normalize/export round-trip", () => {
    const normalized = normalizeConfig({
      apps: [
        {
          id: "youtube",
          appName: "YouTube",
          packageName: "com.google.android.youtube",
          apkmirrorDpi: "nodpi anydpi 120-640dpi",
          modulePropName: "youtube-morphe-custom",
          patcherArgs: "--verbose --force",
        },
      ],
    });
    expect(normalized.apps[0]).toMatchObject({
      apkmirrorDpi: "nodpi anydpi 120-640dpi",
      modulePropName: "youtube-morphe-custom",
      patcherArgs: "--verbose --force",
    });
    expect(normalizeConfig(JSON.parse(exportConfigJson(normalized)))).toEqual(normalized);

    const partial = createDefaultAppConfig({
      id: "custom",
      apkmirrorDpi: "nodpi",
      modulePropName: "custom-prop",
      patcherArgs: "--flag",
    });
    expect(partial).toMatchObject({
      apkmirrorDpi: "nodpi",
      modulePropName: "custom-prop",
      patcherArgs: "--flag",
    });

    const dropped = normalizeConfig({
      apps: [
        {
          id: "empty",
          apkmirrorDpi: "",
          modulePropName: 42,
          patcherArgs: null,
        },
      ],
    });
    expect(dropped.apps[0]).not.toHaveProperty("apkmirrorDpi");
    expect(dropped.apps[0]).not.toHaveProperty("modulePropName");
    expect(dropped.apps[0]).not.toHaveProperty("patcherArgs");
  });

  it("property: slugifyAppId is idempotent and createUniqueAppId never collides", () => {
    const rng = createRng(0x5e_ed_10_02);
    const alphabet = "abcXYZ0123 -_./!";
    for (let i = 0; i < 300; i += 1) {
      const name = randomString(rng, alphabet, 0, 16);
      const slug = slugifyAppId(name);
      expect(slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      expect(slugifyAppId(slug)).toBe(slug);
      const existing = Array.from({ length: randomInt(rng, 0, 5) }, (_, index) => ({
        id: index === 0 ? slug : `${slug}-${index + 2}`,
      }));
      const unique = createUniqueAppId(name, existing);
      expect(existing.some((app) => app.id === unique)).toBe(false);
      expect(unique.startsWith(slug)).toBe(true);
    }
  });

  it("property: normalizeOptionsFile is idempotent and rejects invalid documents", () => {
    const rng = createRng(0x5e_ed_10_03);
    for (let i = 0; i < 200; i += 1) {
      const bundles = randomBundle(rng);
      const raw = rng() < 0.5 ? bundles : bundles[0];
      const first = normalizeOptionsFile(raw, "options/test.json");
      const second = normalizeOptionsFile(first, "options/test.json");
      expect(second).toEqual(first);
      for (const bundle of first) {
        expect(Array.isArray(first)).toBe(true);
        for (const entry of Object.values(bundle.patches)) {
          expect(typeof entry.enabled).toBe("boolean");
          expect(typeof entry.options).toBe("object");
          expect(entry.options).not.toBeNull();
        }
      }
    }
    for (const invalid of [null, "text", 42, [null], {}]) {
      expect(() => normalizeOptionsFile(invalid)).toThrow(/Invalid/);
    }
  });

  it("property: buildOptionsForApp preserves catalog defaults, existing overrides, and extra patches", () => {
    const rng = createRng(0x5e_ed_10_04);
    for (let i = 0; i < 150; i += 1) {
      const source = randomSource(rng, "build-source");
      const packageName = source.apps[0]?.packageName ?? "com.example.fallback";
      const catalog: Catalog = {
        generatedAt: "2026-01-01T00:00:00.000Z",
        cliVersion: "1.0.0",
        sources: [source],
      };
      const compatible = getCompatiblePatches(source, packageName);
      const existingPatches: PatchBundle["patches"] = {};
      for (const patch of compatible) {
        if (rng() < 0.4) {
          const options: PatchEntry["options"] = { extraKey: "kept" };
          if (patch.options[0]) {
            options[patch.options[0].key] = "override";
          }
          existingPatches[patch.name] = { enabled: rng() < 0.5, options };
        }
      }
      existingPatches["Extra Patch"] = { enabled: false, options: { x: 1 } };
      const existing: Array<PatchBundle> = [
        {
          meta: { created_at: "2026-01-01T00:00:00.000Z", source: source.url },
          patches: existingPatches,
        },
      ];
      const app = {
        packageName,
        patchesSource: source.url,
        patchesVersion: "latest",
        prerelease: false,
      };
      const result = buildOptionsForApp(app, catalog, existing);
      expect(result).toHaveLength(1);
      const bundle = result[0];
      for (const patch of compatible) {
        const entry = bundle.patches[patch.name];
        expect(entry).toBeDefined();
        const existingEntry = existingPatches[patch.name];
        expect(entry.enabled).toBe(existingEntry ? existingEntry.enabled : patch.enabledByDefault);
        for (const option of patch.options) {
          const expected =
            existingEntry && option.key in existingEntry.options
              ? existingEntry.options[option.key]
              : option.default !== undefined
                ? option.default
                : null;
          expect(entry.options[option.key]).toEqual(expected);
        }
        if (existingEntry) {
          for (const [key, value] of Object.entries(existingEntry.options)) {
            if (!(key in entry.options)) {
              expect(entry.options[key]).toEqual(value);
            }
          }
        }
      }
      expect(bundle.patches["Extra Patch"]).toEqual({ enabled: false, options: { x: 1 } });
      const revalidated = buildOptionsForApp(app, catalog, result);
      expect(revalidated[0].patches).toEqual(bundle.patches);
    }
  });

  it("property: getIntersectedCompatibleVersions matches intersection and fallback rules", () => {
    const rng = createRng(0x5e_ed_10_05);
    for (let i = 0; i < 250; i += 1) {
      const packageName = "com.example.pkg";
      const sources: Array<CatalogSource | undefined> = Array.from(
        { length: randomInt(rng, 0, 4) },
        (_, index) => {
          if (rng() < 0.15) {
            return undefined;
          }
          const versions = Array.from(
            { length: randomInt(rng, 0, 4) },
            (_, versionIndex) => `${randomInt(rng, 1, 3)}.${versionIndex}`,
          );
          return {
            id: `s${index}`,
            name: `S${index}`,
            url: `Org/s${index}`,
            prerelease: false,
            version: "v1",
            apps: [
              {
                packageName,
                appName: "Example",
                compatibleVersions: versions,
                recommendedVersion: versions[0] ?? null,
              },
            ],
            patches: [],
          };
        },
      );
      const result = getIntersectedCompatibleVersions(sources, packageName);
      const perSource = sources.flatMap((source) => {
        const versions = getCompatibleVersions(source, packageName);
        return versions.length > 0 ? [versions] : [];
      });
      if (perSource.length === 0) {
        expect(result).toEqual({ versions: [], fellBackToPrimary: false });
      } else if (perSource.length === 1) {
        expect(result).toEqual({ versions: perSource[0], fellBackToPrimary: false });
      } else {
        let intersection = perSource[0];
        for (let j = 1; j < perSource.length; j += 1) {
          const next = new Set(perSource[j]);
          intersection = intersection.filter((version) => next.has(version));
        }
        if (intersection.length === 0) {
          expect(result).toEqual({ versions: perSource[0], fellBackToPrimary: true });
        } else {
          expect(result).toEqual({ versions: intersection, fellBackToPrimary: false });
        }
      }
    }
  });

  it("property: compatible patch lookups dedupe names and remain cache-consistent", () => {
    const rng = createRng(0x5e_ed_10_06);
    for (let i = 0; i < 100; i += 1) {
      const packageName = "com.example.pkg";
      const specific = randomPatch(rng, "Shared patch", packageName);
      specific.universal = false;
      specific.compatiblePackages = [packageName];
      const universal = randomPatch(rng, "Shared patch", packageName);
      universal.universal = true;
      universal.compatiblePackages = [];
      const other = randomPatch(rng, "Other app patch", "com.other.pkg");
      other.universal = false;
      other.compatiblePackages = ["com.other.pkg"];
      const source: CatalogSource = {
        id: "dedupe",
        name: "Dedupe",
        url: "Org/dedupe",
        prerelease: false,
        version: "v1",
        apps: [
          {
            packageName,
            appName: "Example",
            compatibleVersions: ["1.0.0"],
            recommendedVersion: "1.0.0",
          },
        ],
        patches: [universal, other, specific],
      };
      const first = getCompatiblePatches(source, packageName);
      const second = getCompatiblePatches(source, packageName);
      expect(second).toEqual(first);
      expect(first.map((patch) => patch.name)).toEqual(
        Array.from(new Set(first.map((patch) => patch.name))),
      );
      expect(first).toContain(specific);
      expect(first).not.toContain(other);
      expect(getCompatiblePatches(source, ` ${packageName} `)).toEqual(first);
      expect(getCompatiblePatches(source, ` ${packageName} `)).toBe(
        getCompatiblePatches(source, packageName),
      );
      expect(getCompatiblePatches(source, "").map((patch) => patch.name)).toEqual(
        Array.from(new Set(getCompatiblePatches(source, "").map((patch) => patch.name))),
      );
      expect(getCompatiblePatches(source, "   ")).toBe(getCompatiblePatches(source, ""));
      expect(sourceHasAppPatches(source, packageName)).toBe(true);
      expect(sourceHasAppPatches(source, "com.none")).toBe(false);
      expect(sourceHasUniversalPatches(source)).toBe(true);
    }
  });

  it("property: aggregateCatalogApps groups, sorts, filters, and caches consistently", () => {
    const rng = createRng(0x5e_ed_10_07);
    for (let i = 0; i < 80; i += 1) {
      const sources = Array.from({ length: randomInt(rng, 0, 4) }, (_, index) => {
        const apps = Array.from({ length: randomInt(rng, 0, 4) }, (_, appIndex) => ({
          packageName: `com.example.${randomInt(rng, 0, 5)}`,
          appName: `App ${randomInt(rng, 0, 5)}${appIndex}`,
          compatibleVersions: [],
          recommendedVersion: null,
        }));
        return {
          id: `s${index}`,
          name: `Source ${index}`,
          url: `Org/s${index}`,
          prerelease: false,
          version: "v1",
          apps,
          patches: [],
        };
      });
      const catalog: Catalog = {
        generatedAt: "2026-01-01T00:00:00.000Z",
        cliVersion: "1.0.0",
        sources,
      };
      const all = aggregateCatalogApps(catalog);
      const expectedByPackage = new Map<string, { appName: string; count: number }>();
      for (const source of sources) {
        for (const app of source.apps) {
          const existing = expectedByPackage.get(app.packageName);
          if (existing) {
            existing.count += 1;
          } else {
            expectedByPackage.set(app.packageName, { appName: app.appName, count: 1 });
          }
        }
      }
      expect(all).toHaveLength(expectedByPackage.size);
      expect(all.map((item) => item.packageName)).toEqual(
        Array.from(new Set(all.map((item) => item.packageName))),
      );
      for (let j = 1; j < all.length; j += 1) {
        expect(all[j - 1].appName.localeCompare(all[j].appName)).toBeLessThanOrEqual(0);
      }
      for (const item of all) {
        const expected = expectedByPackage.get(item.packageName);
        expect(expected).toBeDefined();
        expect(item.appName).toBe(expected?.appName);
        expect(item.entries).toHaveLength(expected?.count ?? 0);
      }
      expect(aggregateCatalogApps(catalog)).toEqual(all);
      const query = randomPick(rng, ["", "app", "COM", "source 1", "none"]);
      const filtered = aggregateCatalogApps(catalog, query);
      const q = query.trim().toLowerCase();
      expect(filtered).toEqual(
        all.filter(
          (item) =>
            !q ||
            item.appName.toLowerCase().includes(q) ||
            item.packageName.toLowerCase().includes(q) ||
            item.entries.some((entry) => entry.source.name.toLowerCase().includes(q)),
        ),
      );
    }
    expect(aggregateCatalogApps(null)).toEqual([]);
  });

  it("property: repo slug, fork URL, and Pages location helpers obey normalization rules", () => {
    const rng = createRng(0x5e_ed_10_08);
    const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789-";
    for (let i = 0; i < 200; i += 1) {
      const owner = randomString(rng, alphabet, 1, 10);
      const repo = randomString(rng, alphabet, 1, 10);
      const slug = `${owner}/${repo}`;
      expect(normalizeRepoSlug(`https://github.com/${slug}`)).toBe(slug);
      expect(normalizeRepoSlug(` https://github.com/${slug}/ `)).toBe(slug);
      expect(normalizeRepoSlug(`https://github.com/${slug}.git/`)).toBe(slug);
      expect(normalizeRepoSlug(slug)).toBe(slug);
      expect(normalizeRepoSlug(normalizeRepoSlug(slug))).toBe(slug);
      expect(buildForkDispatchUrl(slug)).toBe(
        `https://github.com/${slug}/actions/workflows/index.yml`,
      );
      expect(buildForkDispatchUrl(`https://github.com/${slug}.git/`)).toBe(
        `https://github.com/${slug}/actions/workflows/index.yml`,
      );
      expect(detectRepoFromLocation(`${owner}.github.io`, `/${repo}/path`)).toBe(slug);
      expect(detectRepoFromLocation(`${owner}.github.io`, "/")).toBe(`${owner}/${owner}.github.io`);
      expect(detectRepoFromLocation(`${owner}.example.com`, `/${repo}`)).toBeNull();
    }
    expect(buildForkDispatchUrl("not-a-repo")).toBe(
      "https://github.com/MorpheApp/morphe-apks/actions/workflows/index.yml",
    );
  });

  it("property: options baselines compare and update consistently", () => {
    const rng = createRng(0x5e_ed_10_09);
    for (let i = 0; i < 150; i += 1) {
      const optionsByAppId: { [key: string]: Array<PatchBundle> } = {};
      for (let j = 0; j < randomInt(rng, 0, 4); j += 1) {
        optionsByAppId[`app-${j}`] = randomBundle(rng);
      }
      const baseline = serializeOptionsByApp(optionsByAppId);
      expect(areOptionsBaselinesEqual(baseline, serializeOptionsByApp(optionsByAppId))).toBe(true);
      const appIds = Object.keys(optionsByAppId);
      for (const appId of appIds) {
        const original = baseline.get(appId);
        const updated = updateAppBaseline(baseline, appId, `${original}-changed`);
        expect(updated.get(appId)).toBe(`${original}-changed`);
        expect(baseline.get(appId)).toBe(original);
        expect(areOptionsBaselinesEqual(updated, baseline)).toBe(false);
        const removed = updateAppBaseline(baseline, appId, undefined);
        expect(removed.has(appId)).toBe(false);
      }
    }
  });

  it("property: exportConfigZip rejects conflicting options paths and round-trips options", async () => {
    const rng = createRng(0x5e_ed_10_10);
    for (let i = 0; i < 20; i += 1) {
      const config = randomValidConfig(rng, randomInt(rng, 1, 3));
      const optionsByAppId: { [key: string]: Array<PatchBundle> } = {};
      for (const app of config.apps) {
        optionsByAppId[app.id] = randomBundle(rng, app.patchesSource);
      }
      const blob = await exportConfigZip(config, optionsByAppId, null);
      const imported = await importConfigZip(await blobToArrayBuffer(blob));
      expect(imported.config).toEqual(normalizeConfig(config));
      for (const app of config.apps) {
        const path = resolveOptionsPath(app);
        expect(imported.optionsByPath[path]).toBeDefined();
        const expectedPatch = optionsByAppId[app.id][0].patches["Patch 0"];
        expect(imported.optionsByPath[path][0].patches["Patch 0"]).toEqual(expectedPatch);
      }
    }

    const conflicting = normalizeConfig({
      apps: [
        { id: "a", appName: "A", packageName: "com.a", optionsFile: "options/shared.json" },
        { id: "b", appName: "B", packageName: "com.b", optionsFile: "options/shared.json" },
      ],
    });
    const optionsA = randomBundle(createRng(1), "Org/patches");
    const optionsB = randomBundle(createRng(2), "Org/patches");
    await expect(exportConfigZip(conflicting, { a: optionsA, b: optionsB }, null)).rejects.toThrow(
      /Conflicting options files/,
    );
    await expect(
      exportConfigZip(conflicting, { a: optionsA, b: optionsA }, null),
    ).resolves.toBeInstanceOf(Blob);
  });

  it("property: OptionValueInput unwraps catalog { label, value } option values", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    const option: CatalogPatchOption = {
      key: "adBlockMode",
      title: "Ad block mode",
      type: "String",
      values: [
        { label: "Standard", value: "standard" },
        { label: "Nested", value: 42 },
      ],
    };
    render(
      <OptionValueInput
        patchName="Hide ads"
        option={option}
        value="standard"
        onChange={onChange}
      />,
    );
    const trigger = screen.getByRole("combobox", { name: "Ad block mode" });
    expect(trigger).toHaveTextContent("Standard");
    expect(screen.queryByText(/\[object Object\]/)).not.toBeInTheDocument();
    await user.click(trigger);
    await user.click(screen.getByRole("option", { name: "Nested" }));
    expect(onChange).toHaveBeenCalledWith(42);
  });

  it("property: catalog source URLs only become links for http(s) or owner/repo", () => {
    const baseSource = {
      id: "source",
      name: "Source",
      prerelease: false,
      version: "v1",
      apps: [],
      patches: [],
    };
    const { rerender } = render(
      <CatalogBundlesView
        sources={[{ ...baseSource, url: "javascript:alert(1)" }]}
        query=""
        gridColsClass=""
        expandedSources={{}}
        onToggleSource={() => {}}
        onSelectApp={() => {}}
      />,
    );
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    rerender(
      <CatalogBundlesView
        sources={[{ ...baseSource, url: "https://github.com/Owner/Repo" }]}
        query=""
        gridColsClass=""
        expandedSources={{}}
        onToggleSource={() => {}}
        onSelectApp={() => {}}
      />,
    );
    expect(screen.getByRole("link")).toHaveAttribute("href", "https://github.com/Owner/Repo");
  });
});
