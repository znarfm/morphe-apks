import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = dirname(__dirname);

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

function randomPick(rng, values) {
  return values[randomInt(rng, 0, values.length - 1)];
}

function cleanEnv(overrides = {}) {
  const env = { ...process.env };
  for (const key of [
    "GH_TOKEN",
    "GITHUB_TOKEN",
    "GH_REPO",
    "GITHUB_REPOSITORY",
    "NEXT_VER_CODE",
    "PLANNED_APP_IDS",
    "FAKE_CURL_LOG",
    "FAKE_CURL_FAIL",
  ]) {
    delete env[key];
  }
  return { ...env, ...overrides };
}

function runBash(script, { cwd, env = {}, args = [] } = {}) {
  return spawnSync("bash", ["-c", script, "bash", ...args], {
    cwd,
    env: cleanEnv(env),
    encoding: "utf8",
  });
}

test("property: GitHub token fallback prefers GH_TOKEN and accepts GITHUB_TOKEN", () => {
  const dir = mkdtempSync(join(tmpdir(), "morphe-token-property-"));
  try {
    const script = `. "${repoRoot}/utils.sh"; printf '%s' "\${GH_HEADER-}"`;
    const cases = [
      [{ GH_TOKEN: "gh-primary", GITHUB_TOKEN: "gh-fallback" }, "Authorization: token gh-primary"],
      [{ GH_TOKEN: "", GITHUB_TOKEN: "gh-fallback" }, "Authorization: token gh-fallback"],
      [{ GH_TOKEN: "gh-primary", GITHUB_TOKEN: "" }, "Authorization: token gh-primary"],
      [{}, ""],
    ];
    for (const [env, expected] of cases) {
      const result = runBash(script, { cwd: dir, env });
      assert.equal(result.status, 0, result.stderr);
      assert.equal(result.stdout, expected);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("property: get_app_patch_sources_json always emits normalized source entries", () => {
  const rng = createRng(0x51e11a01);
  const dir = mkdtempSync(join(tmpdir(), "morphe-sources-property-"));
  try {
    const script = `. "${repoRoot}/utils.sh"; get_app_patch_sources_json "$APP_JSON"`;
    for (let i = 0; i < 16; i += 1) {
      const useArray = rng() < 0.5;
      const app = useArray
        ? {
            patchesSources: Array.from({ length: randomInt(rng, 1, 3) }, () => ({
              ...(rng() < 0.5 ? { source: `Owner${randomInt(rng, 0, 3)}/Patches` } : {}),
              ...(rng() < 0.5 ? { version: randomPick(rng, ["latest", "dev", "v1.2.3"]) } : {}),
              ...(rng() < 0.7 ? { prerelease: rng() < 0.5 } : {}),
            })),
          }
        : {
            ...(rng() < 0.5 ? { patchesSource: `Owner${randomInt(rng, 0, 3)}/Patches` } : {}),
            ...(rng() < 0.5 ? { patchesVersion: randomPick(rng, ["latest", "dev", "v1.2.3"]) } : {}),
            ...(rng() < 0.7 ? { prerelease: rng() < 0.5 } : {}),
          };
      const result = runBash(script, { cwd: dir, env: { APP_JSON: JSON.stringify(app) } });
      assert.equal(result.status, 0, result.stderr);
      const parsed = JSON.parse(result.stdout.trim());
      assert.ok(Array.isArray(parsed));
      const expectedLength = useArray ? app.patchesSources.length : 1;
      assert.equal(parsed.length, expectedLength);
      for (const entry of parsed) {
        assert.equal(typeof entry.source, "string");
        assert.ok(entry.source.length > 0);
        assert.equal(typeof entry.version, "string");
        assert.ok(entry.version.length > 0);
        assert.equal(typeof entry.prerelease, "boolean");
      }
      if (!useArray) {
        assert.equal(parsed[0].source, app.patchesSource ?? "MorpheApp/morphe-patches");
        assert.equal(parsed[0].version, app.patchesVersion ?? "latest");
        assert.equal(parsed[0].prerelease, app.prerelease ?? false);
      }
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("property: build.sh --config-update keeps stdout as pure JSON for valid configs", () => {
  const rng = createRng(0x51e11a02);
  const dir = mkdtempSync(join(tmpdir(), "morphe-config-update-property-"));
  try {
    const archs = ["arm64-v8a", "armeabi-v7a", "arm-v7a", "x86_64", "x86", "all", "both"];
    const modes = ["apk", "module", "both"];
    const stockModes = ["merged", "split", "disable"];
    for (let i = 0; i < 10; i += 1) {
      const config = {
        enableModuleUpdate: rng() < 0.5,
        compressionLevel: randomInt(rng, 0, 9),
        cliSource: "MorpheApp/morphe-desktop",
        cliVersion: "latest",
        defaultPatchesSource: "MorpheApp/morphe-patches",
        defaultPatchesVersion: "latest",
        defaultBrand: `Brand${randomInt(rng, 0, 9)}`,
        apps: Array.from({ length: randomInt(rng, 0, 3) }, (_, idx) => ({
          id: `app-${idx}-${randomInt(rng, 0, 99)}`,
          ...(rng() < 0.5 ? { enabled: rng() < 0.5 } : {}),
          appName: `App ${idx}`,
          packageName: `com.example.app${idx}`,
          brand: `AppBrand${idx}`,
          arch: randomPick(rng, archs),
          buildMode: randomPick(rng, modes),
          includeStock: randomPick(rng, stockModes),
          patchesSource: "MorpheApp/morphe-patches",
          patchesVersion: "latest",
          prerelease: rng() < 0.5,
          version: randomPick(rng, ["auto", "latest", "experimental", "1.2.3"]),
        })),
      };
      writeFileSync(join(dir, "config.json"), JSON.stringify(config, null, 2) + "\n");
      const result = runBash(`bash "${repoRoot}/build.sh" --config-update config.json`, { cwd: dir });
      assert.equal(result.status, 0, result.stderr);
      assert.deepEqual(JSON.parse(result.stdout), config);
      assert.match(result.stderr, /Config 'config\.json' is valid/);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

function runGit(cwd, args) {
  const result = spawnSync("git", args, { cwd, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
}

function setupReleaseStateRepo(dir) {
  runGit(dir, ["init", "-q"]);
  runGit(dir, ["config", "user.email", "test@example.com"]);
  runGit(dir, ["config", "user.name", "Test"]);
  writeFileSync(
    join(dir, "config.json"),
    JSON.stringify({ apps: [{ id: "app-a", enabled: true }] }, null, 2) + "\n"
  );
  mkdirSync(join(dir, "artifacts"));
  writeFileSync(join(dir, "artifacts/test.apk"), "apk");
  writeFileSync(join(dir, "artifacts/build-app-a.md"), "CLI: test-cli\n");
  writeFileSync(
    join(dir, "state.json"),
    JSON.stringify({
      apps: {
        "app-a": {
          releaseTag: "41",
          appVersion: "1.0",
          patchesSource: "Org/patches",
          patchesTag: "v1",
          apkFile: "old.apk",
        },
      },
    })
  );
  runGit(dir, ["add", "."]);
  runGit(dir, ["commit", "-qm", "init"]);
  runGit(dir, ["update-ref", "refs/remotes/origin/update", "HEAD"]);
}

test("property: merge-release-state.sh renders every apkFiles/apkFile combination", () => {
  const dir = mkdtempSync(join(tmpdir(), "morphe-release-state-property-"));
  try {
    setupReleaseStateRepo(dir);
    const cases = [
      [{ apkFile: "new.apk" }, ["new.apk"]],
      [{ apkFiles: ["new.apk", "module.zip"] }, ["new.apk", "module.zip"]],
      [{ apkFiles: [], apkFile: "new.apk" }, ["new.apk"]],
      [{ apkFiles: [], apkFile: "" }, []],
      [{ apkFile: "" }, []],
      [{}, ["old.apk"]],
    ];
    for (const [filesField, expectedFiles] of cases) {
      const nextState = {
        apps: {
          "app-a": {
            appVersion: "2.0",
            patchesSource: "Org/patches",
            patchesTag: "v2",
            ...filesField,
          },
        },
      };
      writeFileSync(
        join(dir, "artifacts/state-app-a.json"),
        JSON.stringify(nextState, null, 2) + "\n"
      );
      const outputFile = join(dir, "github-output.txt");
      writeFileSync(outputFile, "");
      const result = spawnSync("bash", [join(repoRoot, "scripts/merge-release-state.sh")], {
        cwd: dir,
        env: cleanEnv({
          TAG: "42",
          RELEASE_REPO: "owner/repo",
          GITHUB_REPOSITORY: "owner/repo",
          GITHUB_OUTPUT: outputFile,
        }),
        encoding: "utf8",
      });
      assert.equal(result.status, 0, result.stderr);
      const buildLog = readFileSync(join(dir, "build.md"), "utf8");
      assert.match(buildLog, /\| (?:🆕 )?\*\*app-a\*\* \| `2\.0` \|/);
      if (expectedFiles.length === 0) {
        assert.match(buildLog, /\| (?:🆕 )?\*\*app-a\*\* \| `2\.0` \| - \|/);
      } else {
        for (const file of expectedFiles) {
          assert.ok(
            buildLog.includes(
              `https://github.com/owner/repo/releases/download/42/${file}`
            ),
            `missing link for ${file} in ${buildLog}`
          );
        }
      }
      assert.match(readFileSync(outputFile, "utf8"), /BUILD_LOG<</);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("property: merge-release-state.sh drops planned apps with no state artifact for retry", () => {
  const dir = mkdtempSync(join(tmpdir(), "morphe-release-retry-property-"));
  try {
    setupReleaseStateRepo(dir);
    writeFileSync(
      join(dir, "config.json"),
      JSON.stringify(
        { apps: [{ id: "app-a", enabled: true }, { id: "app-b", enabled: true }] },
        null,
        2
      ) + "\n"
    );
    writeFileSync(
      join(dir, "state.json"),
      JSON.stringify({
        apps: {
          "app-a": {
            releaseTag: "41",
            appVersion: "1.0",
            patchesSource: "Org/patches",
            patchesTag: "v1",
            apkFile: "old-a.apk",
          },
          "app-b": {
            releaseTag: "41",
            appVersion: "1.0",
            patchesSource: "Org/patches",
            patchesTag: "v1",
            apkFile: "old-b.apk",
          },
        },
      })
    );
    writeFileSync(
      join(dir, "artifacts/state-app-a.json"),
      JSON.stringify(
        {
          apps: {
            "app-a": {
              appVersion: "2.0",
              patchesSource: "Org/patches",
              patchesTag: "v2",
              apkFile: "new-a.apk",
            },
          },
        },
        null,
        2
      ) + "\n"
    );
    runGit(dir, ["add", "config.json", "state.json"]);
    runGit(dir, ["commit", "-qm", "add app-b"]);
    runGit(dir, ["update-ref", "refs/remotes/origin/update", "HEAD"]);

    const runMerge = (plannedAppIds) => {
      const outputFile = join(dir, "github-output.txt");
      writeFileSync(outputFile, "");
      const env = {
        TAG: "42",
        RELEASE_REPO: "owner/repo",
        GITHUB_REPOSITORY: "owner/repo",
        GITHUB_OUTPUT: outputFile,
      };
      if (plannedAppIds !== undefined) env.PLANNED_APP_IDS = plannedAppIds;
      const result = spawnSync("bash", [join(repoRoot, "scripts/merge-release-state.sh")], {
        cwd: dir,
        env: cleanEnv(env),
        encoding: "utf8",
      });
      assert.equal(result.status, 0, result.stderr);
      return JSON.parse(readFileSync(join(dir, "merged-state.tmp"), "utf8"));
    };

    const retried = runMerge(JSON.stringify(["app-a", "app-b"]));
    assert.deepEqual(Object.keys(retried.apps), ["app-a"]);
    assert.equal(retried.apps["app-a"].releaseTag, "42");
    assert.match(readFileSync(join(dir, "build.md"), "utf8"), /CLI: test-cli/);

    for (const invalid of [undefined, "", "not-json", '{"apps":[]}']) {
      const preserved = runMerge(invalid);
      assert.deepEqual(Object.keys(preserved.apps).sort(), ["app-a", "app-b"]);
      assert.equal(preserved.apps["app-b"].releaseTag, "41");
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("property: _req serializes concurrent downloads and always removes its lock", async () => {
  const dir = mkdtempSync(join(tmpdir(), "morphe-lock-property-"));
  try {
    const binDir = join(dir, "bin");
    mkdirSync(binDir);
    mkdirSync(join(dir, "temp"));
    mkdirSync(join(dir, "out"));
    const curlPath = join(binDir, "curl");
    writeFileSync(
      curlPath,
      `#!/usr/bin/env bash
set -u
out=""
while [ $# -gt 0 ]; do
  if [ "$1" = "-o" ]; then out="$2"; shift 2; else shift; fi
done
echo "CALL \$\$ -> $out" >> "$FAKE_CURL_LOG"
sleep 0.2
if [ "\${FAKE_CURL_FAIL:-0}" = "1" ]; then exit 22; fi
printf 'downloaded' > "$out"
`
    );
    chmodSync(curlPath, 0o755);
    const logPath = join(dir, "curl.log");
    writeFileSync(logPath, "");
    const env = cleanEnv({
      PATH: `${binDir}:${process.env.PATH}`,
      FAKE_CURL_LOG: logPath,
    });

    const runReq = (target, extraEnv = {}) =>
      new Promise((resolve, reject) => {
        const child = spawn(
          "bash",
          [
            "-c",
            `. "${repoRoot}/utils.sh"; _req "https://example.test/file" "$1"`,
            "bash",
            target,
          ],
          { cwd: dir, env: { ...env, ...extraEnv } }
        );
        let stderr = "";
        child.stderr.on("data", (chunk) => {
          stderr += chunk;
        });
        child.on("error", reject);
        child.on("close", (code) => resolve({ code, stderr }));
      });

    const target = "out/target file.bin";
    const [first, second] = await Promise.all([runReq(target), runReq(target)]);
    assert.equal(first.code, 0, first.stderr);
    assert.equal(second.code, 0, second.stderr);
    assert.equal(readFileSync(join(dir, target), "utf8"), "downloaded");
    assert.equal(readFileSync(logPath, "utf8").trim().split("\n").length, 1);
    assert.deepEqual(
      readdirSync(join(dir, "out")).sort(),
      ["target file.bin"]
    );

    writeFileSync(logPath, "");
    const failed = await runReq("out/failure.bin", { FAKE_CURL_FAIL: "1" });
    assert.notEqual(failed.code, 0);
    assert.equal(existsSync(join(dir, "out/failure.bin")), false);
    assert.equal(readFileSync(logPath, "utf8").trim().split("\n").length, 1);
    assert.deepEqual(readdirSync(join(dir, "out")).sort(), ["target file.bin"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("property: get_prebuilts reuses cached artifacts when latest metadata is unavailable", () => {
  const dir = mkdtempSync(join(tmpdir(), "morphe-prebuilt-property-"));
  try {
    const cacheDir = join(dir, "temp/owner-morphe");
    mkdirSync(cacheDir, { recursive: true });
    writeFileSync(join(cacheDir, "patches-1.2.3.mpp"), "patches");
    writeFileSync(join(cacheDir, "morphe-desktop-1.2.3-all.jar"), "cli");
    const result = runBash(
      `. "${repoRoot}/utils.sh"
gh_req() { return 1; }
get_prebuilts "Owner/CLI" "latest" "Owner/Patches" "latest" "false"`,
      { cwd: dir }
    );
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /patches-1\.2\.3\.mpp/);
    assert.match(result.stdout, /morphe-desktop-1\.2\.3-all\.jar/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("property: module ch_desc escapes arbitrary descriptions for sed replacement", () => {
  const rng = createRng(0x51e11a03);
  const dir = mkdtempSync(join(tmpdir(), "morphe-ch-desc-property-"));
  try {
    writeFileSync(join(dir, "config"), "PKG_NAME=com.example\nPKG_VER=1.0\nMODULE_ARCH=arm64\n");
    const moduleUtils = join(repoRoot, "module/utils.sh");
    const alphabet = ["a", " ", "&", "|", "\\", "[", "]", "^", "$", ".", "*", "1", "-", "'"];
    for (let i = 0; i < 24; i += 1) {
      writeFileSync(join(dir, "module.prop"), "id=test\nname=Test\ndescription=old\n");
      let description = "";
      const length = randomInt(rng, 1, 20);
      for (let j = 0; j < length; j += 1) {
        description += alphabet[randomInt(rng, 0, alphabet.length - 1)];
      }
      description = description.trim();
      if (!description) description = "x";
      const result = spawnSync(
        "/bin/sh",
        ["-c", `. "$1"; ch_desc "$2"`, "sh", moduleUtils, description],
        { cwd: dir, env: cleanEnv({ MODDIR: dir }), encoding: "utf8" }
      );
      assert.equal(result.status, 0, result.stderr);
      const prop = readFileSync(join(dir, "module.prop"), "utf8");
      assert.ok(
        prop.includes(`description=${description}\n`),
        `description mismatch for ${JSON.stringify(description)}: ${JSON.stringify(prop)}`
      );
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
