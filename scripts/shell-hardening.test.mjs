import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = dirname(__dirname);

function cleanEnv(overrides = {}) {
  const env = { ...process.env };
  for (const key of [
    "GH_TOKEN",
    "GITHUB_TOKEN",
    "GH_REPO",
    "GITHUB_REPOSITORY",
    "NEXT_VER_CODE",
    "FAKE_REL_FILE",
    "FAKE_DL_FILE",
    "STUB_HASH",
    "PTJAR",
  ]) {
    delete env[key];
  }
  return { ...env, ...overrides };
}

function runBash(script, { cwd, env = {} } = {}) {
  return spawnSync("bash", ["-c", script, "bash"], {
    cwd,
    env: cleanEnv(env),
    encoding: "utf8",
  });
}

function sha256(text) {
  return createHash("sha256").update(text).digest("hex");
}

test("build.sh fallback repository points at morphe-apks", () => {
  const buildSh = readFileSync(join(repoRoot, "build.sh"), "utf8");
  assert.match(buildSh, /GITHUB_REPOSITORY:-MorpheApp\/morphe-apks/);
  assert.doesNotMatch(buildSh, /GITHUB_REPOSITORY:-MorpheApp\/morphe-desktop/);
});

test("module version reports every patches jar without .mpp suffix", () => {
  const dir = mkdtempSync(join(tmpdir(), "morphe-patches-version-"));
  try {
    const script = `set -euo pipefail
. "${repoRoot}/utils.sh"
COMPRESSION_LEVEL=9
mkdir -p temp build module
printf 'x' > module/dummy
capture="$PWD/captured-version.txt"
patches_list() { :; }
check_sig() { return 0; }
patch_apk() { : > "$2"; return 0; }
module_prop() { printf '%s\\n' "$3" > "$capture"; }
zip() { return 0; }
declare -A args=(
  [id]="app"
  [app_name]="App"
  [brand]="Morphe"
  [version]="1.2.3"
  [pkg_name]="com.example"
  [packageName]="com.example"
  [cli]="$PWD/cli.jar"
  [ptjar]="$PTJAR"
  [prerelease]="false"
  [build_mode]="module"
  [options_file]=""
  [patcher_args]=""
  [arch]="arm64-v8a"
  [include_stock]="disable"
  [module_prop_name]="app-morphe"
  [dl_from]=""
  [github_dlurl]=""
  [archive_dlurl]=""
  [apkmirror_dlurl]=""
  [uptodown_dlurl]=""
  [dpi]=""
)
: > temp/com.example-1.2.3-arm64-v8a.apk
build_morphe "$(declare -p args)"
cat "$capture"
`;
    const cases = [
      ["temp/owner-morphe/patches-1.2.3.mpp", "1.2.3 (patches 1.2.3)"],
      [
        "temp/a-morphe/patches-1.2.3.mpp|temp/b-morphe/patches-2.0.0-beta.mpp",
        "1.2.3 (patches 1.2.3,2.0.0-beta)",
      ],
    ];
    for (const [ptjar, expected] of cases) {
      const result = runBash(script, { cwd: dir, env: { PTJAR: ptjar } });
      assert.equal(result.status, 0, result.stderr);
      const versionLine = result.stdout.trim().split("\n").pop();
      assert.equal(versionLine, expected);
      assert.doesNotMatch(versionLine, /\.mpp/);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("config validation rejects non-boolean enabled/prerelease and non-https apkSources", () => {
  const dir = mkdtempSync(join(tmpdir(), "morphe-config-validation-"));
  try {
    const validate = (config) => {
      writeFileSync(join(dir, "config.json"), JSON.stringify(config, null, 2) + "\n");
      return runBash(`bash "${repoRoot}/build.sh" --validate config.json`, { cwd: dir });
    };
    const app = (extra = {}) => ({ id: "app-a", packageName: "com.example.app", ...extra });

    const valid = validate({ apps: [app()] });
    assert.equal(valid.status, 0, valid.stderr);
    assert.match(valid.stdout, /1 apps total, 1 enabled/);

    for (const field of ["enabled", "prerelease"]) {
      for (const value of ["true", "false", 1, null]) {
        const result = validate({ apps: [app({ [field]: value })] });
        assert.notEqual(result.status, 0, `${field}=${JSON.stringify(value)} should fail`);
        assert.match(result.stderr, /must be a boolean/);
      }
    }

    for (const key of ["apkmirror", "uptodown", "archive", "github"]) {
      for (const url of ["http://example.com/app", "file:///etc/passwd", 123]) {
        const result = validate({
          apps: [app({ apkSources: { [key]: url } })],
        });
        assert.notEqual(result.status, 0, `${key}=${url} should fail`);
        assert.match(result.stderr, /https:\/\//);
      }
    }

    const validSources = validate({
      apps: [
        app({
          apkSources: {
            apkmirror: "https://www.apkmirror.com/apk/example",
            uptodown: "https://example.en.uptodown.com/android",
            archive: "https://archive.org/download/example",
            github: "https://github.com/example/repo/releases",
          },
        }),
      ],
    });
    assert.equal(validSources.status, 0, validSources.stderr);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("config.json in repository still validates", () => {
  const result = runBash(`bash "${repoRoot}/build.sh" --validate config.json`, {
    cwd: repoRoot,
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Config 'config\.json' is valid/);
});

test(".gitignore ignores build state and root indexer cache", () => {
  for (const path of ["build-state.json", ".cache/morphe-desktop/cached.jar"]) {
    const result = spawnSync("git", ["check-ignore", "-q", path], {
      cwd: repoRoot,
      encoding: "utf8",
    });
    assert.equal(result.status, 0, `${path}: ${result.stderr}`);
  }
});

function runEnsureApkget(dir, { content, digest, stubHash = false }) {
  writeFileSync(join(dir, "download.bin"), content);
  const asset = {
    name: "apkget_linux_amd64.zip",
    browser_download_url: "https://example.test/apkget_linux_amd64.zip",
  };
  if (digest !== undefined) asset.digest = digest;
  writeFileSync(join(dir, "release.json"), JSON.stringify({ assets: [asset] }));
  const script = `set -euo pipefail
. "${repoRoot}/utils.sh"
mkdir -p temp
uname() {
  if [ "\${1-}" = "-m" ]; then
    echo x86_64
  else
    echo Linux
  fi
}
if [ "\${STUB_HASH:-0}" = "1" ]; then
  sha256sum() { echo "sha256sum should not be called" >&2; return 1; }
  shasum() { echo "shasum should not be called" >&2; return 1; }
fi
gh_req() { cat "$FAKE_REL_FILE"; }
gh_dl() { cp "$FAKE_DL_FILE" "$1"; }
unzip() {
  local d="" prev="" arg
  for arg in "$@"; do
    if [ "$prev" = "-d" ]; then d="$arg"; fi
    prev="$arg"
  done
  mkdir -p "$d"
  printf '#!/bin/sh\\n' > "$d/apkget"
}
ensure_apkget
`;
  return runBash(script, {
    cwd: dir,
    env: {
      FAKE_REL_FILE: join(dir, "release.json"),
      FAKE_DL_FILE: join(dir, "download.bin"),
      STUB_HASH: stubHash ? "1" : "0",
    },
  });
}

test("ensure_apkget verifies GitHub asset digest and removes bad downloads", () => {
  const dir = mkdtempSync(join(tmpdir(), "morphe-apkget-digest-"));
  try {
    const content = "apkget-binary-payload\n";
    const matching = runEnsureApkget(dir, {
      content,
      digest: `sha256:${sha256(content)}`,
    });
    assert.equal(matching.status, 0, matching.stderr);
    assert.equal(existsSync(join(dir, "temp/apkget")), true);
    assert.equal(existsSync(join(dir, "temp/apkget.zip")), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("ensure_apkget rejects digest mismatch and cleans temp archive", () => {
  const dir = mkdtempSync(join(tmpdir(), "morphe-apkget-mismatch-"));
  try {
    const result = runEnsureApkget(dir, {
      content: "actual-payload\n",
      digest: `sha256:${sha256("expected-payload\n")}`,
    });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /digest mismatch/);
    assert.equal(existsSync(join(dir, "temp/apkget")), false);
    assert.equal(existsSync(join(dir, "temp/apkget.zip")), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("ensure_apkget skips verification when asset digest is absent", () => {
  const dir = mkdtempSync(join(tmpdir(), "morphe-apkget-nodigest-"));
  try {
    const result = runEnsureApkget(dir, {
      content: "apkget-binary-payload\n",
      stubHash: true,
    });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(existsSync(join(dir, "temp/apkget")), true);
    assert.equal(existsSync(join(dir, "temp/apkget.zip")), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
