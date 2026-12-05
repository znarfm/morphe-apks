import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  buildSourceCatalog,
  compareVersionsDesc,
  normalizeSourceInput,
  parseListPatches,
  parseListVersions,
  parseOptionsJson,
  parsePossibleValue,
  resolveAppName,
  validateCatalogSchema,
} from "./index-patches.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const fixturesDir = join(__dirname, "fixtures");

const patchesSample = readFileSync(join(fixturesDir, "list-patches-sample.txt"), "utf8");
const versionsSample = readFileSync(join(fixturesDir, "list-versions-sample.txt"), "utf8");
const optionsSample = readFileSync(join(fixturesDir, "options-sample.json"), "utf8");

test("parseListPatches parses patches, multiple options, possible values, and universal patches", () => {
  const patches = parseListPatches(patchesSample);
  assert.equal(patches.length, 3);

  const hideAds = patches[0];
  assert.equal(hideAds.name, "Hide ads");
  assert.equal(hideAds.description, "Removes general ads from YouTube.");
  assert.equal(hideAds.enabledByDefault, true);
  assert.equal(hideAds.universal, false);
  assert.deepEqual(hideAds.compatiblePackages, ["com.google.android.youtube"]);
  assert.equal(hideAds.options.length, 2);

  assert.deepEqual(hideAds.options[0], {
    key: "hideGeneralAds",
    title: "Hide general ads",
    description: "Hide ads on home feed and search.",
    type: "Boolean",
    default: true,
    values: [],
  });

  assert.deepEqual(hideAds.options[1], {
    key: "adBlockMode",
    title: "Ad block mode",
    description: "Select ad blocking aggressiveness.",
    type: "String",
    default: "standard",
    values: [
      { label: "Standard", value: "standard" },
      { label: "Strict", value: "strict" },
    ],
  });

  const branding = patches[1];
  assert.equal(branding.name, "Custom branding");
  assert.equal(branding.enabledByDefault, false);
  assert.deepEqual(branding.compatiblePackages, [
    "com.google.android.youtube",
    "com.google.android.apps.youtube.music",
  ]);
  assert.equal(branding.options[1].default, 3);

  const spoof = patches[2];
  assert.equal(spoof.name, "Spoof client");
  assert.equal(spoof.universal, true);
  assert.deepEqual(spoof.compatiblePackages, []);
});

test("parseListVersions strips logger prefixes, versionCodes, and patch counts", () => {
  const map = parseListVersions(versionsSample);
  assert.deepEqual(map.get("com.google.android.youtube"), ["20.14.43", "20.13.41"]);
  assert.deepEqual(map.get("com.google.android.apps.youtube.music"), ["8.05.51"]);
});

test("parseListVersions ignores Any entries", () => {
  const map = parseListVersions(`Package name: com.example.app
Most common compatible versions:
\tAny
`);
  assert.deepEqual(map.get("com.example.app"), []);
});

test("parseOptionsJson parses options-create array output", () => {
  const map = parseOptionsJson(optionsSample);
  assert.equal(map.size, 3);
  assert.deepEqual(map.get("Hide ads"), {
    enabled: true,
    options: { hideGeneralAds: true, adBlockMode: "standard" },
  });
  assert.deepEqual(map.get("Custom branding"), {
    enabled: false,
    options: { customName: "YouTube Morphe", retryCount: 3 },
  });
});

test("buildSourceCatalog merges patches, versions, and options into catalog source schema", () => {
  const source = {
    id: "morphe-official",
    name: "Morphe Patches",
    url: "https://github.com/MorpheApp/morphe-patches",
  };
  const entry = buildSourceCatalog({
    source,
    prerelease: false,
    version: "v5.0.0",
    patchesText: patchesSample,
    versionsText: versionsSample,
    optionsJsonText: optionsSample,
  });

  assert.equal(entry.id, "morphe-official");
  assert.equal(entry.prerelease, false);
  assert.equal(entry.version, "v5.0.0");
  assert.equal(entry.apps.length, 2);

  assert.deepEqual(entry.apps[0], {
    packageName: "com.google.android.youtube",
    appName: "YouTube",
    compatibleVersions: ["20.14.43", "20.13.41"],
    recommendedVersion: "20.14.43",
  });
  assert.deepEqual(entry.apps[1], {
    packageName: "com.google.android.apps.youtube.music",
    appName: "YouTube Music",
    compatibleVersions: ["8.05.51"],
    recommendedVersion: "8.05.51",
  });

  const catalog = {
    generatedAt: "2026-12-05T00:00:00.000Z",
    cliVersion: "1.0.0",
    sources: [entry],
  };
  assert.deepEqual(validateCatalogSchema(catalog), []);
});

test("normalizeSourceInput handles owner/repo shorthand and URLs", () => {
  assert.deepEqual(normalizeSourceInput("MorpheApp/morphe-patches"), {
    id: "morphe-patches",
    name: "Morphe Patches",
    repo: "MorpheApp/morphe-patches",
    url: "https://github.com/MorpheApp/morphe-patches",
    defaultPrerelease: false,
  });

  assert.deepEqual(normalizeSourceInput("https://github.com/RookieEnough/De-ReVanced/"), {
    id: "de-revanced",
    name: "De ReVanced",
    repo: "RookieEnough/De-ReVanced",
    url: "https://github.com/RookieEnough/De-ReVanced",
    defaultPrerelease: false,
  });

  assert.throws(() => normalizeSourceInput("not a valid url"));
});

test("resolveAppName resolves known and fallback package names", () => {
  assert.equal(resolveAppName("com.google.android.youtube"), "YouTube");
  assert.equal(resolveAppName("com.reddit.frontpage"), "Reddit");
  assert.equal(resolveAppName("org.example.cool_player"), "Cool Player");
});

test("compareVersionsDesc sorts semantic versions newest first", () => {
  const sorted = ["20.13.41", "20.14.43", "20.14.5"].sort(compareVersionsDesc);
  assert.deepEqual(sorted, ["20.14.43", "20.14.5", "20.13.41"]);
});

test("parsePossibleValue splits label and key", () => {
  assert.deepEqual(parsePossibleValue("Dark Theme (dark)"), {
    label: "Dark Theme",
    value: "dark",
  });
  assert.deepEqual(parsePossibleValue("plain"), {
    label: "plain",
    value: "plain",
  });
});

test("validateCatalogSchema reports missing required fields", () => {
  const errors = validateCatalogSchema({ sources: [{}] });
  assert.ok(errors.length > 0);
});
