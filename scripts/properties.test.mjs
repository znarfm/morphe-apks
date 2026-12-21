import assert from "node:assert/strict";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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
  parseOptionsJson,
  parsePossibleValue,
  readBundleManifest,
  validateCatalogSchema,
} from "./index-patches.mjs";
import { fetchJson, indexSingleSource, resolveSourceVersion } from "./indexer/runner.mjs";
import { applySourceMutations } from "./indexer/sources.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const fixturesDir = join(__dirname, "fixtures");

function createRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function randomInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

function randomString(rng, alphabet, min = 0, max = 12) {
  const length = randomInt(rng, min, max);
  let result = "";
  for (let i = 0; i < length; i += 1) {
    result += alphabet[randomInt(rng, 0, alphabet.length - 1)];
  }
  return result;
}

function randomJson(rng, depth = 0) {
  const kinds = depth >= 2 ? 4 : 6;
  switch (randomInt(rng, 0, kinds)) {
    case 0:
      return null;
    case 1:
      return randomInt(rng, 0, 3) === 0;
    case 2:
      return randomInt(rng, -10, 10);
    case 3:
      return randomString(rng, ["a", "b", " ", "(", ")", "1"], 0, 8);
    case 4:
      return Array.from({ length: randomInt(rng, 0, 3) }, () => randomJson(rng, depth + 1));
    default: {
      const obj = {};
      for (let i = 0; i < randomInt(rng, 0, 3); i += 1) {
        obj[randomString(rng, ["id", "name", "apps", "sources", "patches", "x"], 1, 6)] =
          randomJson(rng, depth + 1);
      }
      return obj;
    }
  }
}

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

test("property: parsePossibleValue round-trips every split value (Label)", () => {
  const rng = createRng(0x5eed0001);
  const alphabet = ["a", "b", "1", "-", "_", ".", " ", "(", ")"];
  for (let i = 0; i < 500; i += 1) {
    const raw = randomString(rng, alphabet, 0, 18);
    const parsed = parsePossibleValue(raw);
    assert.equal(parsed.value, parsed.value.trim());
    assert.equal(parsed.label, parsed.label.trim());
    if (parsed.value !== parsed.label) {
      assert.ok(parsed.value.length > 0);
      assert.ok(parsed.label.length > 0);
      const reparsed = parsePossibleValue(`${parsed.value} (${parsed.label})`);
      assert.deepEqual(reparsed, parsed);
    }
  }
});

test("property: compareVersionsDesc is a total preorder with stable releases first", () => {
  const rng = createRng(0x5eed0002);
  const fixed = [
    "1.0.0",
    "1.0.0-alpha",
    "1.0.0-alpha.1",
    "1.0.0-beta.2",
    "1.0.0-beta.11",
    "v1.2",
    "1.2.3+build.1",
    "2024.17.0",
    "",
  ];
  const versions = [...fixed];
  for (let i = 0; i < 40; i += 1) {
    const core = Array.from({ length: randomInt(rng, 1, 3) }, () => String(randomInt(rng, 0, 20))).join(
      "."
    );
    const pre =
      rng() < 0.5
        ? ""
        : `-${Array.from({ length: randomInt(rng, 1, 3) }, () =>
            ["alpha", "beta", "rc", "1", "2", "10"][randomInt(rng, 0, 5)]
          ).join(".")}`;
    const prefix = rng() < 0.2 ? "v" : "";
    const build = rng() < 0.2 ? "+meta" : "";
    versions.push(`${prefix}${core}${pre}${build}`);
  }

  const sign = (value) => Math.sign(value);
  for (const a of versions) {
    assert.equal(compareVersionsDesc(a, a), 0);
    for (const b of versions) {
      assert.equal(sign(compareVersionsDesc(a, b)) + sign(compareVersionsDesc(b, a)), 0);
    }
  }
  for (let i = 0; i < 5000; i += 1) {
    const a = versions[randomInt(rng, 0, versions.length - 1)];
    const b = versions[randomInt(rng, 0, versions.length - 1)];
    const c = versions[randomInt(rng, 0, versions.length - 1)];
    if (compareVersionsDesc(a, b) <= 0 && compareVersionsDesc(b, c) <= 0) {
      assert.ok(compareVersionsDesc(a, c) <= 0, `transitivity failed: ${a} ${b} ${c}`);
    }
  }
  assert.ok(compareVersionsDesc("2.5.0", "2.5.0-dev.1") < 0);
  assert.ok(compareVersionsDesc("2.5.0-dev.2", "2.5.0-dev.1") < 0);
});

test("property: validateCatalogSchema never throws and reports arbitrary malformed JSON", () => {
  const rng = createRng(0x5eed0003);
  for (let i = 0; i < 400; i += 1) {
    const errors = validateCatalogSchema(randomJson(rng));
    assert.ok(Array.isArray(errors));
    assert.ok(errors.every((err) => typeof err === "string" && err.length > 0));
  }

  for (const malformed of [
    { sources: [null] },
    { sources: [{ id: "a", name: "a", url: "u", prerelease: false, apps: [null], patches: [null] }] },
  ]) {
    const errors = validateCatalogSchema(malformed);
    assert.ok(errors.length > 0);
    assert.ok(errors.some((err) => /must be an object/.test(err)));
  }

  assert.deepEqual(
    validateCatalogSchema({
      generatedAt: "2026-01-01T00:00:00.000Z",
      cliVersion: "1.0.0",
      sources: [
        {
          id: "a",
          name: "A",
          url: "https://github.com/o/a",
          prerelease: false,
          apps: [
            {
              packageName: "com.example",
              appName: "Example",
              compatibleVersions: [],
              recommendedVersion: null,
            },
          ],
          patches: [
            {
              name: "P",
              description: "",
              compatiblePackages: [],
              universal: false,
              enabledByDefault: true,
              options: [],
            },
          ],
        },
      ],
    }),
    []
  );
});

test("property: truncated or corrupt ZIPs never return a manifest", () => {
  const dir = mkdtempSync(join(tmpdir(), "morphe-zip-property-"));
  try {
    const validZip = createMinimalZip(
      "META-INF/MANIFEST.MF",
      "Manifest-Version: 1.0\r\nName: Property Bundle\r\nVersion: 9.9.9\r\n"
    );
    const archivePath = join(dir, "archive.mpp");
    writeFileSync(archivePath, validZip);
    assert.deepEqual(readBundleManifest(archivePath), {
      name: "Property Bundle",
      version: "9.9.9",
      description: null,
    });

    for (let length = 0; length < validZip.length; length += 1) {
      writeFileSync(archivePath, validZip.subarray(0, length));
      let result = null;
      try {
        result = readBundleManifest(archivePath);
      } catch (err) {
        assert.ok(err instanceof Error);
      }
      assert.equal(result, null, `truncated archive at ${length} bytes returned a manifest`);
    }

    const cdSig = validZip.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
    for (const [offset, errorPattern] of [
      [42, /Corrupt ZIP local header offset/],
      [20, /Corrupt ZIP entry data bounds/],
    ]) {
      const corrupted = Buffer.from(validZip);
      corrupted.writeUInt32LE(0x00ffffff, cdSig + offset);
      writeFileSync(archivePath, corrupted);
      assert.throws(() => readBundleManifest(archivePath), errorPattern);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("property: parseOptionsJson handles any valid JSON shape and rejects malformed JSON", () => {
  const rng = createRng(0x5eed0004);
  for (let i = 0; i < 300; i += 1) {
    const text = JSON.stringify(randomJson(rng));
    if (!text) continue;
    const map = parseOptionsJson(text);
    assert.ok(map instanceof Map);
    for (const entry of map.values()) {
      assert.equal(typeof entry.enabled, "boolean");
      assert.equal(typeof entry.options, "object");
      assert.notEqual(entry.options, null);
    }
  }
  for (const text of [null, "", "   "]) {
    assert.equal(parseOptionsJson(text).size, 0);
  }
  for (const text of ["{", "[", "{not json", '{"patches":}', "nope"]) {
    assert.throws(() => parseOptionsJson(text), /Malformed options JSON/);
  }
});

test("property: parser output always builds a schema-valid source catalog", () => {
  const rng = createRng(0x5eed0005);
  const lines = [
    "Index: 0",
    "Name: Patch",
    "Description: Desc",
    "Enabled: true",
    "Enabled: false",
    "Options:",
    "Compatible packages:",
    "\tTitle: Option",
    "\t\tKey: key",
    "\t\tType: Boolean",
    "\t\tDefault: true",
    "\t\tPossible values:",
    "\t\t\tvalue (Label (Nested))",
    "\tPackage name: com.example.app",
    "\t\tCompatible versions:",
    "\t\t\t1.2.3",
    "\t\t\tAny",
    "\t\tVersion codes:",
    "Most common compatible versions:",
    "Package name: com.other.app",
    "",
  ];
  const [fixPatches, fixVersions, fixOptions] = [
    readFileSync(join(fixturesDir, "list-patches-sample.txt"), "utf8"),
    readFileSync(join(fixturesDir, "list-versions-sample.txt"), "utf8"),
    readFileSync(join(fixturesDir, "options-sample.json"), "utf8"),
  ];

  for (let i = 0; i < 80; i += 1) {
    const patchesText =
      i % 3 === 0
        ? fixPatches
        : Array.from({ length: randomInt(rng, 0, 25) }, () =>
            lines[randomInt(rng, 0, lines.length - 1)]
          ).join("\n");
    const versionsText =
      i % 3 === 0
        ? fixVersions
        : Array.from({ length: randomInt(rng, 0, 15) }, () =>
            lines[randomInt(rng, 0, lines.length - 1)]
          ).join("\n");
    parseListPatches(patchesText);
    parseListVersions(versionsText);

    const source = normalizeSourceInput(
      `Owner${randomInt(rng, 0, 5)}/Repo${randomInt(rng, 0, 5)}`
    );
    const entry = buildSourceCatalog({
      source,
      prerelease: rng() < 0.5,
      version: rng() < 0.5 ? "v1.0.0" : null,
      patchesText,
      versionsText,
      optionsJsonText: i % 3 === 0 ? fixOptions : null,
    });
    assert.deepEqual(
      validateCatalogSchema({ generatedAt: "2026-01-01T00:00:00.000Z", cliVersion: null, sources: [entry] }),
      []
    );
    for (const patch of entry.patches) {
      assert.equal(new Set(patch.compatiblePackages).size, patch.compatiblePackages.length);
      for (const opt of patch.options) assert.ok(opt.key.length > 0 && opt.title.length > 0);
    }
  }
});

test("property: normalizeSourceInput is stable for owner/repo and URL forms", () => {
  const rng = createRng(0x5eed0006);
  const alphabet = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-";
  for (let i = 0; i < 200; i += 1) {
    const owner = randomString(rng, alphabet, 1, 10);
    const repo = randomString(rng, alphabet, 1, 10);
    const shorthand = normalizeSourceInput(`${owner}/${repo}`);
    const withSlash = normalizeSourceInput(`${owner}/${repo}///`);
    const url = normalizeSourceInput(`https://github.com/${owner}/${repo}/`);
    assert.equal(shorthand.repo, `${owner}/${repo}`);
    assert.equal(shorthand.url, `https://github.com/${owner}/${repo}`);
    assert.ok(shorthand.id.length > 0 && shorthand.name.length > 0);
    assert.deepEqual(withSlash, shorthand);
    assert.deepEqual(url, shorthand);
    assert.deepEqual(normalizeSourceInput(shorthand.url), shorthand);
  }
});

test("property: applySourceMutations keeps ids/urls unique and is idempotent", () => {
  const rng = createRng(0x5eed0007);
  for (let i = 0; i < 250; i += 1) {
    const existing = Array.from({ length: randomInt(rng, 0, 5) }, (_, idx) =>
      normalizeSourceInput(`Owner${idx}/Repo${idx}`)
    );
    const addSources = Array.from({ length: randomInt(rng, 0, 4) }, () =>
      `New${randomInt(rng, 0, 7)}/Repo${randomInt(rng, 0, 7)}`
    );
    const removeSources = Array.from({ length: randomInt(rng, 0, 3) }, (_, idx) =>
      rng() < 0.5 ? `owner${idx}` : `owner${idx}/repo${idx}`
    );
    const mutations = { addSources, removeSources };
    const result = applySourceMutations(existing, mutations);
    const ids = result.sourcesList.map((s) => s.id);
    const urls = result.sourcesList.map((s) => s.url);
    assert.equal(new Set(ids).size, ids.length);
    assert.equal(new Set(urls).size, urls.length);
    const again = applySourceMutations(result.sourcesList, mutations);
    assert.equal(again.dirty, false);
    assert.deepEqual(again.sourcesList, result.sourcesList);
    const removedById = applySourceMutations(existing, {
      removeSources: existing.map((source) => source.id),
    });
    assert.equal(removedById.sourcesList.length, 0);
  }

  const collision = [
    {
      id: "repo2",
      name: "New",
      url: "https://github.com/New/Repo2",
      defaultPrerelease: false,
    },
  ];
  const unrelatedRemoval = applySourceMutations(collision, {
    removeSources: ["owner2/repo2"],
  });
  assert.equal(unrelatedRemoval.dirty, false);
  assert.deepEqual(unrelatedRemoval.sourcesList, collision);
});

test("property: mapWithConcurrency preserves order and concurrency bounds", async () => {
  const rng = createRng(0x5eed0008);
  for (let round = 0; round < 20; round += 1) {
    const length = randomInt(rng, 0, 16);
    const concurrency = randomInt(rng, 1, 5);
    const delays = Array.from({ length }, () => randomInt(rng, 0, 3));
    let active = 0;
    let maxActive = 0;
    const output = await mapWithConcurrency(delays, concurrency, async (delay, index) => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      await new Promise((resolve) => setTimeout(resolve, delay));
      active -= 1;
      return `${index}:${delay}`;
    });
    assert.deepEqual(
      output,
      delays.map((delay, index) => `${index}:${delay}`)
    );
    assert.ok(maxActive <= concurrency);
  }
});

test("property: fetchJson does not retry malformed JSON or non-retryable 4xx", async () => {
  const originalFetch = globalThis.fetch;
  try {
    let calls = 0;
    globalThis.fetch = async () => {
      calls += 1;
      return new Response("{not json", { status: 200, headers: { "content-type": "application/json" } });
    };
    await assert.rejects(() => fetchJson("https://example.test/malformed"), SyntaxError);
    assert.equal(calls, 1);

    calls = 0;
    globalThis.fetch = async () => {
      calls += 1;
      return new Response("missing", { status: 404 });
    };
    await assert.rejects(() => fetchJson("https://example.test/404"), /HTTP 404/);
    assert.equal(calls, 1);

    calls = 0;
    globalThis.fetch = async () => {
      calls += 1;
      if (calls === 1) {
        return new Response("server error", { status: 500 });
      }
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    };
    assert.deepEqual(await fetchJson("https://example.test/retry"), { ok: true });
    assert.equal(calls, 2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("property: fetchJson accepts GITHUB_TOKEN or GH_TOKEN fallback", async () => {
  const originalFetch = globalThis.fetch;
  const oldGithubToken = process.env.GITHUB_TOKEN;
  const oldGhToken = process.env.GH_TOKEN;
  try {
    let auth;
    globalThis.fetch = async (_url, options) => {
      auth = options.headers.Authorization;
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    };
    const cases = [
      [{ GITHUB_TOKEN: "primary", GH_TOKEN: "fallback" }, "Bearer primary"],
      [{ GITHUB_TOKEN: "", GH_TOKEN: "fallback" }, "Bearer fallback"],
      [{ GH_TOKEN: "fallback" }, "Bearer fallback"],
      [{}, undefined],
    ];
    for (const [env, expected] of cases) {
      delete process.env.GITHUB_TOKEN;
      delete process.env.GH_TOKEN;
      if ("GITHUB_TOKEN" in env) process.env.GITHUB_TOKEN = env.GITHUB_TOKEN;
      if ("GH_TOKEN" in env) process.env.GH_TOKEN = env.GH_TOKEN;
      await fetchJson("https://example.test/token");
      assert.equal(auth, expected);
    }
  } finally {
    globalThis.fetch = originalFetch;
    if (oldGithubToken === undefined) delete process.env.GITHUB_TOKEN;
    else process.env.GITHUB_TOKEN = oldGithubToken;
    if (oldGhToken === undefined) delete process.env.GH_TOKEN;
    else process.env.GH_TOKEN = oldGhToken;
  }
});

test("property: resolveSourceVersion picks highest semver and prefers prereleases in prerelease mode", async () => {
  const originalFetch = globalThis.fetch;
  try {
    const requests = [];
    const responses = new Map([
      [
        "https://api.github.com/repos/Org/Repo/releases?per_page=10",
        [
          { tag_name: "v9.0.0", draft: true, prerelease: false },
          { tag_name: "v2.0.0-beta.2", draft: false, prerelease: true },
          { tag_name: "v3.0.0", draft: false, prerelease: false },
          { tag_name: "v2.0.0-beta.10", draft: false, prerelease: true },
          { tag_name: "v1.9.0", draft: false, prerelease: false },
        ],
      ],
      [
        "https://api.github.com/repos/Org/StableOnly/releases?per_page=10",
        [
          { tag_name: "v1.9.0", draft: false, prerelease: false },
          { tag_name: "v1.10.0", draft: false, prerelease: false },
          { tag_name: "v5.0.0", draft: true, prerelease: false },
        ],
      ],
      [
        "https://api.github.com/repos/Org/Stable/releases/latest",
        { tag_name: "v4.5.6", draft: false, prerelease: false },
      ],
    ]);
    globalThis.fetch = async (url) => {
      requests.push(url);
      const body = responses.get(url);
      return new Response(JSON.stringify(body ?? { message: "Not Found" }), {
        status: body === undefined ? 404 : 200,
        headers: { "content-type": "application/json" },
      });
    };

    assert.equal(await resolveSourceVersion("https://github.com/Org/Repo", true), "v2.0.0-beta.10");
    assert.equal(
      await resolveSourceVersion("https://github.com/Org/StableOnly", true),
      "v1.10.0"
    );
    assert.equal(await resolveSourceVersion("https://github.com/Org/Stable", false), "v4.5.6");
    assert.ok(
      requests.includes("https://api.github.com/repos/Org/Stable/releases/latest")
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("property: validateCatalogSchema validates patch options and compatiblePackages entries", () => {
  const makeCatalog = (patchOverrides = {}) => ({
    generatedAt: "2026-01-01T00:00:00.000Z",
    cliVersion: null,
    sources: [
      {
        id: "a",
        name: "A",
        url: "https://github.com/o/a",
        prerelease: false,
        apps: [],
        patches: [
          {
            name: "P",
            description: "",
            compatiblePackages: ["com.example"],
            universal: false,
            enabledByDefault: true,
            options: [],
            ...patchOverrides,
          },
        ],
      },
    ],
  });

  const validOption = {
    key: "k",
    title: "Title",
    description: "Desc",
    type: "String",
    default: "x",
    values: [{ label: "Label", value: "x" }],
  };
  assert.deepEqual(
    validateCatalogSchema(
      makeCatalog({
        compatiblePackages: ["com.example", { packageName: "com.other" }],
        options: [validOption],
      })
    ),
    []
  );
  assert.deepEqual(
    validateCatalogSchema(
      makeCatalog({
        options: [{ key: "k", title: "Title", description: null, type: "Boolean", values: [] }],
      })
    ),
    []
  );

  for (const option of [null, "x", [], {}, { key: "k", title: "T", description: 1, type: "String" }, { key: "k", title: "T", description: "D", type: "String", values: "x" }]) {
    const errors = validateCatalogSchema(makeCatalog({ options: [option] }));
    assert.ok(errors.length > 0, `expected errors for option ${JSON.stringify(option)}`);
    assert.ok(errors.every((err) => err.startsWith("sources[0].patches[0].options[0]")));
  }
  for (const pkg of [null, 42, {}, { packageName: 42 }]) {
    const errors = validateCatalogSchema(makeCatalog({ compatiblePackages: [pkg] }));
    assert.ok(errors.length > 0, `expected errors for package ${JSON.stringify(pkg)}`);
    assert.match(errors[0], /compatiblePackages\[0\]/);
  }
});

test("property: indexSingleSource serializes CLI steps that share a patches data dir", async () => {
  const dir = mkdtempSync(join(tmpdir(), "morphe-indexer-property-"));
  const oldPath = process.env.PATH;
  const envKeys = [
    "FAKE_JAVA_LOG",
    "FAKE_CLI_LOCK",
    "FAKE_PATCHES_FIXTURE",
    "FAKE_VERSIONS_FIXTURE",
    "FAKE_OPTIONS_FIXTURE",
  ];
  const oldEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
  try {
    const binDir = join(dir, "bin");
    mkdirSync(binDir);
    const javaPath = join(binDir, "java");
    writeFileSync(
      javaPath,
      `#!/usr/bin/env bash
set -u
cmd=""
for arg in "$@"; do
  case "$arg" in
    list-patches|list-versions|options-create) cmd="$arg"; break ;;
  esac
done
held=false
if [ "$cmd" != "list-patches" ]; then
  if ! mkdir "$FAKE_CLI_LOCK" 2>/dev/null; then
    echo "OVERLAP:$cmd" >> "$FAKE_JAVA_LOG"
  else
    held=true
  fi
fi
echo "START:$cmd" >> "$FAKE_JAVA_LOG"
sleep 0.15
case "$cmd" in
  list-patches)
    while [ $# -gt 0 ]; do
      if [ "$1" = "--out" ]; then cp "$FAKE_PATCHES_FIXTURE" "$2"; shift 2; else shift; fi
    done
    ;;
  list-versions) cat "$FAKE_VERSIONS_FIXTURE" ;;
  options-create)
    while [ $# -gt 0 ]; do
      if [ "$1" = "-o" ]; then cp "$FAKE_OPTIONS_FIXTURE" "$2"; shift 2; else shift; fi
    done
    ;;
  *) echo "unexpected command: $cmd" >&2; exit 2 ;;
esac
echo "END:$cmd" >> "$FAKE_JAVA_LOG"
if [ "$held" = true ]; then rmdir "$FAKE_CLI_LOCK"; fi
`
    );
    chmodSync(javaPath, 0o755);

    const logPath = join(dir, "java.log");
    Object.assign(process.env, {
      PATH: `${binDir}:${oldPath}`,
      FAKE_JAVA_LOG: logPath,
      FAKE_CLI_LOCK: join(dir, "cli.lock"),
      FAKE_PATCHES_FIXTURE: join(fixturesDir, "list-patches-sample.txt"),
      FAKE_VERSIONS_FIXTURE: join(fixturesDir, "list-versions-sample.txt"),
      FAKE_OPTIONS_FIXTURE: join(fixturesDir, "options-sample.json"),
    });

    const workDir = join(dir, "work");
    mkdirSync(workDir);
    const { entry } = await indexSingleSource({
      source: {
        id: "example-patches",
        name: "Example Patches",
        url: "https://example.com/ExampleOrg/ExamplePatches",
        defaultPrerelease: false,
      },
      jarPath: join(dir, "fake.jar"),
      workDir,
      forcePrerelease: false,
    });

    assert.equal(entry.patches.length, 3);
    assert.equal(entry.apps.length, 2);
    const log = readFileSync(logPath, "utf8").trim().split("\n");
    assert.deepEqual(log, [
      "START:list-patches",
      "END:list-patches",
      "START:list-versions",
      "END:list-versions",
      "START:options-create",
      "END:options-create",
    ]);
    assert.ok(!log.some((line) => line.startsWith("OVERLAP")));
  } finally {
    process.env.PATH = oldPath;
    for (const key of envKeys) {
      if (oldEnv[key] === undefined) delete process.env[key];
      else process.env[key] = oldEnv[key];
    }
    rmSync(dir, { recursive: true, force: true });
  }
});
