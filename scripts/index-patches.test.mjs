import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { deflateRawSync } from "node:zlib";

import {
  buildSourceCatalog,
  compareVersionsDesc,
  mapWithConcurrency,
  normalizeSourceInput,
  parseListPatches,
  parseListVersions,
  parseManifest,
  parseOptionsJson,
  parsePossibleValue,
  readBundleManifest,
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

test("parsePossibleValue splits value and label", () => {
  assert.deepEqual(parsePossibleValue("app.morphe.android.apps.photos (Morphe default)"), {
    label: "Morphe default",
    value: "app.morphe.android.apps.photos",
  });
  assert.deepEqual(
    parsePossibleValue("@android:color/system_neutral1_900 (Material You (Neutral))"),
    {
      label: "Material You (Neutral)",
      value: "@android:color/system_neutral1_900",
    },
  );
  assert.deepEqual(parsePossibleValue("plain"), {
    label: "plain",
    value: "plain",
  });
});

test("validateCatalogSchema reports missing required fields", () => {
  const errors = validateCatalogSchema({ sources: [{}] });
  assert.ok(errors.length > 0);
});

function createMinimalZip(entryName, content, compress = true) {
  const nameBuf = Buffer.from(entryName, "utf8");
  const rawBuf = Buffer.from(content, "utf8");
  const dataBuf = compress ? deflateRawSync(rawBuf) : rawBuf;
  const method = compress ? 8 : 0;

  const localHeader = Buffer.alloc(30 + nameBuf.length);
  localHeader.writeUInt32LE(0x04034b50, 0);
  localHeader.writeUInt16LE(20, 4);
  localHeader.writeUInt16LE(method, 8);
  localHeader.writeUInt32LE(dataBuf.length, 18);
  localHeader.writeUInt32LE(rawBuf.length, 22);
  localHeader.writeUInt16LE(nameBuf.length, 26);
  nameBuf.copy(localHeader, 30);

  const cdHeader = Buffer.alloc(46 + nameBuf.length);
  cdHeader.writeUInt32LE(0x02014b50, 0);
  cdHeader.writeUInt16LE(20, 4);
  cdHeader.writeUInt16LE(20, 6);
  cdHeader.writeUInt16LE(method, 10);
  cdHeader.writeUInt32LE(dataBuf.length, 20);
  cdHeader.writeUInt32LE(rawBuf.length, 24);
  cdHeader.writeUInt16LE(nameBuf.length, 28);
  cdHeader.writeUInt32LE(0, 42);
  nameBuf.copy(cdHeader, 46);

  const cdOffset = localHeader.length + dataBuf.length;
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(cdHeader.length, 12);
  eocd.writeUInt32LE(cdOffset, 16);

  return Buffer.concat([localHeader, dataBuf, cdHeader, eocd]);
}

test("parseManifest unfolds continuation lines and parses headers", () => {
  const manifest = parseManifest(
    "Manifest-Version: 1.0\r\nName: Rushi\r\n  Patches\r\nVersion: 1.2.3\r\nDescription: Test\r\n"
  );
  assert.equal(manifest.name, "Rushi Patches");
  assert.equal(manifest.version, "1.2.3");
  assert.equal(manifest.description, "Test");
});

test("readBundleManifest extracts Name and Version from .mpp zip archive", () => {
  const dir = mkdtempSync(join(tmpdir(), "morphe-manifest-test-"));
  try {
    const mppPath = join(dir, "test.mpp");
    const zipBuf = createMinimalZip(
      "META-INF/MANIFEST.MF",
      "Manifest-Version: 1.0\r\nName: Custom Bundle Name\r\nVersion: 3.1.4\r\n"
    );
    writeFileSync(mppPath, zipBuf);

    assert.deepEqual(readBundleManifest(mppPath), {
      name: "Custom Bundle Name",
      version: "3.1.4",
      description: null,
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("buildSourceCatalog prefers bundleName over source.name", () => {
  const source = {
    id: "morphe-patches",
    name: "Morphe Patches",
    url: "https://github.com/rushiranpise/morphe-patches",
  };
  const entry = buildSourceCatalog({
    source,
    bundleName: "Rushi's Morphe Patches",
    prerelease: false,
    version: "v1.0.0",
    patchesText: patchesSample,
    versionsText: versionsSample,
    optionsJsonText: optionsSample,
  });
  assert.equal(entry.name, "Rushi's Morphe Patches");
});

test("compareVersionsDesc orders stable releases ahead of prereleases", () => {
  const sorted = ["2.5.0-dev.1", "2.5.0", "2.5.0-dev.2", "2.4.9"].sort(compareVersionsDesc);
  assert.deepEqual(sorted, ["2.5.0", "2.5.0-dev.2", "2.5.0-dev.1", "2.4.9"]);
});

test("parseListVersions strips multiline logger prefixes", () => {
  const map = parseListVersions(
    "[2026-12-05 12:00:00.000] [INFO] Morphe data root: /tmp/data\n" +
      "[2026-12-05 12:00:00.100] [INFO] Loading patches...\n" +
      "[2026-12-05 12:00:00.200] [INFO] Package name: com.example.app\n" +
      "Most common compatible versions:\n" +
      "\t1.2.3\n"
  );
  assert.deepEqual(map.get("com.example.app"), ["1.2.3"]);
});

test("mapWithConcurrency preserves input order", async () => {
  const delays = [30, 5, 20, 1];
  const out = await mapWithConcurrency(delays, 2, async (ms, idx) => {
    await new Promise((r) => setTimeout(r, ms));
    return `${idx}:${ms}`;
  });
  assert.deepEqual(out, ["0:30", "1:5", "2:20", "3:1"]);
});

test("parseOptionsJson returns empty map on absent/empty input and throws on malformed JSON", () => {
  assert.equal(parseOptionsJson(null).size, 0);
  assert.equal(parseOptionsJson("   ").size, 0);
  assert.throws(() => parseOptionsJson("{not valid json"), /Malformed options JSON/);
});

test("readBundleManifest throws on corrupt ZIP archives and returns null when manifest is missing", () => {
  const dir = mkdtempSync(join(tmpdir(), "morphe-corrupt-zip-test-"));
  try {
    const validZip = createMinimalZip("META-INF/MANIFEST.MF", "Name: Test\r\n", false);
    // Corrupt localHeaderOffset in Central Directory to point past EOF
    const cdSigIdx = validZip.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
    const corruptOffsetZip = Buffer.from(validZip);
    corruptOffsetZip.writeUInt32LE(0x00ffffff, cdSigIdx + 42);
    const corruptPath = join(dir, "corrupt-offset.mpp");
    writeFileSync(corruptPath, corruptOffsetZip);
    assert.throws(() => readBundleManifest(corruptPath), /Corrupt ZIP local header offset/);

    // Corrupt compressedSize to exceed buffer length
    const corruptSizeZip = Buffer.from(validZip);
    corruptSizeZip.writeUInt32LE(0x00ffffff, cdSigIdx + 20);
    const corruptSizePath = join(dir, "corrupt-size.mpp");
    writeFileSync(corruptSizePath, corruptSizeZip);
    assert.throws(() => readBundleManifest(corruptSizePath), /Corrupt ZIP entry data bounds/);

    // Valid ZIP without META-INF/MANIFEST.MF returns null
    const noManifestZip = createMinimalZip("other.txt", "hello", false);
    const noManifestPath = join(dir, "no-manifest.mpp");
    writeFileSync(noManifestPath, noManifestZip);
    assert.equal(readBundleManifest(noManifestPath), null);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

