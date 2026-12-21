import { execFile } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { promisify } from "node:util";

import { buildSourceCatalog } from "./catalog.mjs";
import { findBundleFileForSource, readBundleManifest } from "./manifest.mjs";
import { extractOptionsMetaSource } from "./parsers.mjs";
import { compareVersionsDesc } from "./versioning.mjs";

const execFileAsync = promisify(execFile);

const MORPHE_JAR_RE = /^morphe-desktop-.*-all\.jar$/;
const FETCH_TIMEOUT_MS = 30_000;
const FETCH_RETRIES = 2;

async function fetchWithRetry(
  url,
  options = {},
  { retries = FETCH_RETRIES, timeoutMs = FETCH_TIMEOUT_MS, readBody } = {}
) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        ...options,
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.ok) {
        return readBody ? await readBody(res) : res;
      }
      if (res.status < 500 && res.status !== 429) {
        throw new Error(`HTTP ${res.status} for ${url}`);
      }
      lastError = new Error(`HTTP ${res.status} for ${url}`);
    } catch (err) {
      lastError = err;
      if (err instanceof SyntaxError) {
        throw err;
      }
      const isTimeoutOrAbort = err?.name === "TimeoutError" || err?.name === "AbortError";
      if (
        !isTimeoutOrAbort &&
        err instanceof Error &&
        /^HTTP [4]\d\d /.test(err.message) &&
        !err.message.startsWith("HTTP 429 ")
      ) {
        throw err;
      }
    }
    if (attempt < retries) {
      await new Promise((r) => setTimeout(r, 500 * 2 ** attempt));
    }
  }
  throw lastError;
}

export async function fetchJson(url) {
  const headers = {
    Accept: "application/vnd.github+json",
    "User-Agent": "morphe-apks-indexer",
  };
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return fetchWithRetry(url, { headers }, { readBody: (res) => res.json() });
}

export async function resolveLatestMorpheJar(cacheDir) {
  mkdirSync(cacheDir, { recursive: true });
  const release = await fetchJson("https://api.github.com/repos/MorpheApp/morphe-desktop/releases/latest");
  const asset = release.assets?.find((a) => MORPHE_JAR_RE.test(a.name));
  if (!asset) {
    throw new Error("Could not find morphe-desktop-*-all.jar in latest MorpheApp/morphe-desktop release");
  }
  const jarPath = join(cacheDir, asset.name);
  if (!existsSync(jarPath)) {
    console.error(`Downloading ${asset.name}...`);
    const buf = await fetchWithRetry(
      asset.browser_download_url,
      { headers: { "User-Agent": "morphe-apks-indexer" } },
      { readBody: async (res) => Buffer.from(await res.arrayBuffer()) }
    );
    writeFileSync(jarPath, buf);
  }
  return jarPath;
}

export async function findOrDownloadJar(explicitJar) {
  if (explicitJar) {
    const resolved = resolve(explicitJar);
    if (!existsSync(resolved)) throw new Error(`JAR not found: ${resolved}`);
    return resolved;
  }
  if (process.env.MORPHE_JAR && existsSync(process.env.MORPHE_JAR)) {
    return resolve(process.env.MORPHE_JAR);
  }
  const cwdFiles = readdirSync(process.cwd()).filter((f) => MORPHE_JAR_RE.test(f));
  if (cwdFiles.length > 0) {
    return resolve(cwdFiles.sort(compareVersionsDesc)[0]);
  }
  const cacheDir = join(process.cwd(), ".cache", "morphe-desktop");
  try {
    return await resolveLatestMorpheJar(cacheDir);
  } catch (err) {
    if (existsSync(cacheDir)) {
      const cached = readdirSync(cacheDir).filter((f) => MORPHE_JAR_RE.test(f));
      if (cached.length > 0) {
        const fallback = join(cacheDir, cached.sort(compareVersionsDesc)[0]);
        console.error(`Warning: failed to check latest morphe-desktop JAR (${err.message}); using cached ${basename(fallback)}`);
        return fallback;
      }
    }
    throw err;
  }
}

export async function resolveSourceVersion(url, prerelease) {
  try {
    const parsed = new URL(url);
    if (parsed.hostname === "github.com") {
      const parts = parsed.pathname.split("/").filter(Boolean);
      if (parts.length >= 2) {
        const [owner, repo] = parts;
        if (prerelease) {
          const releases = await fetchJson(`https://api.github.com/repos/${owner}/${repo}/releases?per_page=10`);
          const published = (Array.isArray(releases) ? releases : []).filter(
            (r) => r && !r.draft && typeof r.tag_name === "string" && r.tag_name
          );
          const prereleaseTags = published.filter((r) => r.prerelease).map((r) => r.tag_name);
          const candidates = prereleaseTags.length > 0 ? prereleaseTags : published.map((r) => r.tag_name);
          if (candidates.length === 0) return null;
          try {
            return [...candidates].sort(compareVersionsDesc)[0] ?? null;
          } catch {
            return candidates[0] ?? null;
          }
        }
        const latest = await fetchJson(`https://api.github.com/repos/${owner}/${repo}/releases/latest`);
        return latest?.tag_name ?? null;
      }
    }
  } catch (err) {
    console.error(`Warning: could not resolve release tag for ${url}: ${err.message}`);
  }
  return null;
}

export async function runJar(jarPath, args, envOverrides = {}) {
  const { stdout } = await execFileAsync("java", ["-jar", jarPath, ...args], {
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
    env: { ...process.env, ...envOverrides },
  });
  return stdout;
}

export async function mapWithConcurrency(items, concurrency, fn) {
  const results = new Array(items.length);
  let nextIndex = 0;
  const workerCount = Math.min(concurrency, items.length);
  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (nextIndex < items.length) {
        const currentIndex = nextIndex++;
        results[currentIndex] = await fn(items[currentIndex], currentIndex);
      }
    })
  );
  return results;
}

export async function indexSingleSource({ source, jarPath, workDir, forcePrerelease }) {
  const usePrerelease = Boolean(forcePrerelease || source.defaultPrerelease);
  const prereleaseFlag = usePrerelease ? ["--prerelease"] : [];
  const patchesOut = join(workDir, `${source.id}-patches.txt`);
  const optionsOut = join(workDir, `${source.id}-options.json`);
  const dataDir = join(workDir, "data", source.id);
  mkdirSync(dataDir, { recursive: true });
  const jarEnv = { MORPHE_DATA_DIR: dataDir };

  console.error(`Indexing ${source.name} (${source.url})...`);
  await runJar(jarPath, [
    "list-patches",
    "--patches",
    source.url,
    "-p",
    "-v",
    "-o",
    "-d",
    "--out",
    patchesOut,
    ...prereleaseFlag,
  ], jarEnv);

  const [cliResult, tagResult] = await Promise.allSettled([
    (async () => {
      const versionsText = await runJar(jarPath, [
        "list-versions",
        "--patches",
        source.url,
        ...prereleaseFlag,
      ], jarEnv);
      await runJar(jarPath, [
        "options-create",
        "--patches",
        source.url,
        "-o",
        optionsOut,
        ...prereleaseFlag,
      ], jarEnv);
      return versionsText;
    })(),
    resolveSourceVersion(source.url, usePrerelease),
  ]);

  if (cliResult.status === "rejected") {
    throw cliResult.reason;
  }
  const versionsText = cliResult.value;
  const resolvedTag = tagResult.status === "fulfilled" ? tagResult.value : null;

  const patchesText = readFileSync(patchesOut, "utf8");
  const optionsJsonText = existsSync(optionsOut) ? readFileSync(optionsOut, "utf8") : null;
  const preferredFileName = extractOptionsMetaSource(optionsJsonText);
  const bundleFile = findBundleFileForSource(source.url, dataDir, preferredFileName);
  const manifest = bundleFile ? readBundleManifest(bundleFile) : null;
  const bundleName = manifest?.name?.trim() || null;

  const version = resolvedTag ?? manifest?.version ?? null;

  return {
    bundleName,
    entry: buildSourceCatalog({
      source,
      bundleName,
      prerelease: usePrerelease,
      version,
      patchesText,
      versionsText,
      optionsJsonText,
    }),
  };
}
