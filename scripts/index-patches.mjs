#!/usr/bin/env node

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const KNOWN_APP_NAMES = {
  "com.google.android.youtube": "YouTube",
  "com.google.android.apps.youtube.music": "YouTube Music",
  "com.reddit.frontpage": "Reddit",
  "com.twitter.android": "X (Twitter)",
  "com.instagram.android": "Instagram",
  "com.spotify.music": "Spotify",
  "com.zhiliaoapp.musically": "TikTok",
  "com.ss.android.ugc.trill": "TikTok",
  "tv.twitch.android.app": "Twitch",
  "com.duolingo": "Duolingo",
  "com.adobe.lrmobile": "Lightroom",
};

const SKIP_PACKAGE_PARTS = new Set(["com", "org", "net", "io", "me", "app", "android", "apps", "free"]);

/**
 * Resolve a human-readable app name from a package name.
 * Mirrors SupportedApp.getDisplayName in morphe-desktop.
 */
export function resolveAppName(packageName, providedName = null) {
  if (providedName && providedName.trim()) {
    return providedName.trim();
  }
  if (KNOWN_APP_NAMES[packageName]) {
    return KNOWN_APP_NAMES[packageName];
  }
  const parts = packageName.split(".");
  const meaningful = parts.filter((p) => !SKIP_PACKAGE_PARTS.has(p.toLowerCase()) && p.length > 1);
  const raw = meaningful.length > 0 ? meaningful[meaningful.length - 1] : parts[parts.length - 1];
  return raw
    .replace(/_/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

/**
 * Compare two version strings descending (newest first).
 */
export function compareVersionsDesc(a, b) {
  const partsA = String(a).replace(/^v/i, "").split(/[.\-_+]/);
  const partsB = String(b).replace(/^v/i, "").split(/[.\-_+]/);
  const len = Math.max(partsA.length, partsB.length);
  for (let i = 0; i < len; i++) {
    const segA = partsA[i] ?? "0";
    const segB = partsB[i] ?? "0";
    const numA = Number(segA);
    const numB = Number(segB);
    const bothNumeric = Number.isFinite(numA) && Number.isFinite(numB) && /^\d+$/.test(segA) && /^\d+$/.test(segB);
    if (bothNumeric) {
      if (numA !== numB) return numB - numA;
    } else if (segA !== segB) {
      return segB.localeCompare(segA);
    }
  }
  return 0;
}

function stripLoggerPrefix(line) {
  return line
    .replace(/^\[\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d{3}\]\s+\[(?:INFO|WARN|ERROR|DEBUG)\]\s+/, "")
    .replace(/^(?:INFO|WARN|ERROR|DEBUG):\s+/, "");
}

/**
 * Parse a "Label (key)" line from Possible values in list-patches output.
 */
export function parsePossibleValue(rawLine) {
  const trimmed = rawLine.trim();
  const match = trimmed.match(/^(.*)\s+\(([^()]+)\)$/);
  if (match) {
    return {
      label: match[1].trim(),
      value: match[2].trim(),
    };
  }
  return {
    label: trimmed,
    value: trimmed,
  };
}

function coerceOptionDefault(rawValue, type) {
  if (rawValue === undefined || rawValue === null) return null;
  const trimmed = String(rawValue).trim();
  if (trimmed === "" || trimmed === "null") return null;

  switch ((type || "").toLowerCase()) {
    case "boolean":
      if (trimmed === "true") return true;
      if (trimmed === "false") return false;
      return trimmed;
    case "int":
    case "long": {
      const n = Number.parseInt(trimmed, 10);
      return Number.isNaN(n) ? trimmed : n;
    }
    case "float": {
      const f = Number.parseFloat(trimmed);
      return Number.isNaN(f) ? trimmed : f;
    }
    case "list":
      if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
        try {
          return JSON.parse(trimmed);
        } catch {
          const inner = trimmed.slice(1, -1).trim();
          return inner ? inner.split(",").map((s) => s.trim()) : [];
        }
      }
      return [trimmed];
    default:
      return trimmed;
  }
}

/**
 * Parse `morphe-desktop list-patches --patches <src> -p -v -o -d` output.
 */
export function parseListPatches(text) {
  if (!text || !text.trim()) return [];

  const lines = text.replace(/\r\n/g, "\n").split("\n");
  if (lines.length > 0) {
    lines[0] = stripLoggerPrefix(lines[0]);
  }

  const patches = [];
  let current = null;
  let section = null; // null | "options" | "packages"
  let currentOption = null;
  let optionSubSection = null; // null | "values"
  let currentPkg = null;
  let pkgSubSection = null; // null | "versions" | "codes"

  function flushOption() {
    if (currentOption && current) {
      current.options.push({
        key: currentOption.key || currentOption.title,
        title: currentOption.title || currentOption.key,
        description: currentOption.description ?? "",
        type: currentOption.type || "String",
        default: coerceOptionDefault(currentOption.rawDefault, currentOption.type),
        values: currentOption.values,
      });
    }
    currentOption = null;
    optionSubSection = null;
  }

  function flushPkg() {
    if (currentPkg && current) {
      current.packages.push(currentPkg);
    }
    currentPkg = null;
    pkgSubSection = null;
  }

  function flushPatch() {
    flushOption();
    flushPkg();
    if (current) {
      const isUniversal =
        current.packages.length === 0 ||
        current.packages.some((p) => p.packageName === "(universal)");
      const compatiblePackages = current.packages
        .map((p) => p.packageName)
        .filter((name) => name !== "(universal)");

      patches.push({
        name: current.name,
        description: current.description ?? "",
        compatiblePackages: [...new Set(compatiblePackages)],
        universal: isUniversal,
        enabledByDefault: current.enabledByDefault,
        options: current.options,
        _packageVersions: current.packages
          .filter((p) => p.packageName !== "(universal)")
          .map((p) => ({
            packageName: p.packageName,
            versions: p.versions,
          })),
      });
    }
    current = null;
    section = null;
  }

  for (const rawLine of lines) {
    if (!rawLine.trim()) continue;

    // Top-level (no leading tab/spaces)
    if (!rawLine.startsWith("\t") && !rawLine.startsWith("  ")) {
      const line = rawLine.trim();

      if (line.startsWith("Index:")) {
        flushPatch();
        current = {
          name: "",
          description: "",
          enabledByDefault: true,
          options: [],
          packages: [],
        };
        section = null;
        continue;
      }

      if (line.startsWith("Name:")) {
        if (!current || current.name !== "") {
          flushPatch();
          current = {
            name: "",
            description: "",
            enabledByDefault: true,
            options: [],
            packages: [],
          };
        }
        current.name = line.slice("Name:".length).trim();
        section = null;
        continue;
      }

      if (!current) continue;

      if (line.startsWith("Description:")) {
        current.description = line.slice("Description:".length).trim();
        section = null;
      } else if (line.startsWith("Enabled:")) {
        current.enabledByDefault = line.slice("Enabled:".length).trim().toLowerCase() === "true";
        section = null;
      } else if (line === "Options:") {
        flushOption();
        flushPkg();
        section = "options";
      } else if (line === "Compatible packages:") {
        flushOption();
        flushPkg();
        section = "packages";
      }
      continue;
    }

    if (!current) continue;

    // Indented lines
    const isDoubleIndented = rawLine.startsWith("\t\t") || rawLine.startsWith("        ");
    const trimmed = rawLine.trim();

    if (section === "options") {
      if (!isDoubleIndented && trimmed.startsWith("Title:")) {
        flushOption();
        currentOption = {
          title: trimmed.slice("Title:".length).trim(),
          key: "",
          description: "",
          type: "String",
          rawDefault: null,
          values: [],
        };
        optionSubSection = null;
      } else if (currentOption) {
        if (isDoubleIndented && optionSubSection === "values") {
          currentOption.values.push(parsePossibleValue(trimmed));
        } else if (trimmed.startsWith("Description:")) {
          currentOption.description = trimmed.slice("Description:".length).trim();
          optionSubSection = null;
        } else if (trimmed.startsWith("Required:")) {
          optionSubSection = null;
        } else if (trimmed.startsWith("Key:")) {
          currentOption.key = trimmed.slice("Key:".length).trim();
          optionSubSection = null;
        } else if (trimmed.startsWith("Default:")) {
          currentOption.rawDefault = trimmed.slice("Default:".length).trim();
          optionSubSection = null;
        } else if (trimmed === "Possible values:") {
          optionSubSection = "values";
        } else if (trimmed.startsWith("Type:")) {
          currentOption.type = trimmed.slice("Type:".length).trim();
          optionSubSection = null;
        }
      }
    } else if (section === "packages") {
      if (!isDoubleIndented && trimmed.startsWith("Package name:")) {
        flushPkg();
        currentPkg = {
          packageName: trimmed.slice("Package name:".length).trim(),
          versions: [],
        };
        pkgSubSection = null;
      } else if (currentPkg) {
        if (isDoubleIndented && pkgSubSection === "versions") {
          if (trimmed && trimmed !== "Any") {
            currentPkg.versions.push(trimmed);
          }
        } else if (trimmed === "Compatible versions:") {
          pkgSubSection = "versions";
        } else if (trimmed === "Version codes:") {
          pkgSubSection = "codes";
        } else if (trimmed.startsWith("Form factor:")) {
          pkgSubSection = null;
        }
      }
    }
  }

  flushPatch();
  return patches;
}

/**
 * Parse `morphe-desktop list-versions --patches <src>` output.
 * Returns Map<packageName, string[]> ordered by most common compatible versions first.
 */
export function parseListVersions(text) {
  const result = new Map();
  if (!text || !text.trim()) return result;

  const lines = text.replace(/\r\n/g, "\n").split("\n");
  let currentPkg = null;
  let inVersions = false;

  for (let i = 0; i < lines.length; i++) {
    const rawLine = i === 0 ? stripLoggerPrefix(lines[i]) : lines[i];
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    if (!rawLine.startsWith("\t") && !rawLine.startsWith("  ")) {
      if (trimmed.startsWith("Package name:")) {
        currentPkg = trimmed.slice("Package name:".length).trim();
        if (!result.has(currentPkg)) {
          result.set(currentPkg, []);
        }
        inVersions = false;
      } else if (trimmed === "Most common compatible versions:") {
        inVersions = true;
      } else {
        inVersions = false;
      }
      continue;
    }

    if (currentPkg && inVersions) {
      if (trimmed === "Any") continue;
      const versionMatch = trimmed.match(/^([^\s\[]+)(?:\s+\[versionCodes:.*?\])?(?:\s+\(\d+\s+patch(?:es)?\))?$/);
      if (versionMatch) {
        result.get(currentPkg).push(versionMatch[1]);
      }
    }
  }

  return result;
}

/**
 * Parse `morphe-desktop options-create` JSON file content.
 * Returns Map<patchName, { enabled: boolean, options: Record<string, unknown> }>.
 */
export function parseOptionsJson(jsonText) {
  const map = new Map();
  if (!jsonText || !jsonText.trim()) return map;

  const parsed = JSON.parse(jsonText);
  const bundles = Array.isArray(parsed) ? parsed : [parsed];
  for (const bundle of bundles) {
    if (!bundle || typeof bundle !== "object" || !bundle.patches) continue;
    for (const [patchName, entry] of Object.entries(bundle.patches)) {
      if (!entry || typeof entry !== "object") continue;
      map.set(patchName, {
        enabled: typeof entry.enabled === "boolean" ? entry.enabled : true,
        options: entry.options && typeof entry.options === "object" ? entry.options : {},
      });
    }
  }
  return map;
}

/**
 * Combine parsed list-patches, list-versions, and options-create outputs into a source catalog entry.
 */
export function buildSourceCatalog({
  source,
  prerelease,
  version,
  patchesText,
  versionsText,
  optionsJsonText = null,
}) {
  const parsedPatches = parseListPatches(patchesText);
  const versionsMap = parseListVersions(versionsText);
  const optionsMap = optionsJsonText ? parseOptionsJson(optionsJsonText) : new Map();

  const appVersions = new Map();

  // Seed apps from list-versions
  for (const [pkg, versions] of versionsMap.entries()) {
    if (!appVersions.has(pkg)) {
      appVersions.set(pkg, new Set());
    }
    for (const v of versions) {
      appVersions.get(pkg).add(v);
    }
  }

  // Merge versions & packages from list-patches
  const cleanPatches = parsedPatches.map((patch) => {
    for (const pv of patch._packageVersions) {
      if (!appVersions.has(pv.packageName)) {
        appVersions.set(pv.packageName, new Set());
      }
      for (const v of pv.versions) {
        appVersions.get(pv.packageName).add(v);
      }
    }

    const optOverride = optionsMap.get(patch.name);
    const mergedOptions = patch.options.map((opt) => {
      let defaultVal = opt.default;
      if (optOverride && Object.prototype.hasOwnProperty.call(optOverride.options, opt.key)) {
        defaultVal = optOverride.options[opt.key];
      } else if (optOverride && Object.prototype.hasOwnProperty.call(optOverride.options, opt.title)) {
        defaultVal = optOverride.options[opt.title];
      }
      return {
        key: opt.key,
        title: opt.title,
        description: opt.description,
        type: opt.type,
        default: defaultVal,
        values: opt.values,
      };
    });

    return {
      name: patch.name,
      description: patch.description,
      compatiblePackages: patch.compatiblePackages,
      universal: patch.universal,
      enabledByDefault: optOverride ? optOverride.enabled : patch.enabledByDefault,
      options: mergedOptions,
    };
  });

  const apps = Array.from(appVersions.entries())
    .map(([packageName, versionSet]) => {
      const compatibleVersions = Array.from(versionSet).sort(compareVersionsDesc);
      const listVersionsOrder = versionsMap.get(packageName) ?? [];
      const recommendedVersion = listVersionsOrder[0] ?? compatibleVersions[0] ?? null;
      return {
        packageName,
        appName: resolveAppName(packageName),
        compatibleVersions,
        recommendedVersion,
      };
    })
    .sort((a, b) => a.appName.localeCompare(b.appName));

  return {
    id: source.id,
    name: source.name,
    url: source.url,
    prerelease: Boolean(prerelease),
    version: version ?? null,
    apps,
    patches: cleanPatches,
  };
}

/**
 * Normalize a source URL or owner/repo shorthand into a sources.json entry.
 */
export function normalizeSourceInput(input) {
  const trimmed = input.trim().replace(/\/+$/, "");
  let url = trimmed;
  let repo = null;
  let rawName = trimmed;

  if (/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(trimmed)) {
    repo = trimmed;
    url = `https://github.com/${trimmed}`;
    rawName = trimmed.split("/")[1];
  } else {
    try {
      const parsed = new URL(trimmed);
      const parts = parsed.pathname.split("/").filter(Boolean);
      if (parts.length >= 2) {
        repo = `${parts[0]}/${parts[1]}`;
        rawName = parts[1];
      } else if (parts.length === 1) {
        rawName = parts[0];
      }
      url = parsed.toString().replace(/\/+$/, "");
    } catch {
      throw new Error(`Invalid source URL or repo: ${input}`);
    }
  }

  const id = rawName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "custom-source";

  const name = rawName
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());

  return {
    id,
    name,
    ...(repo ? { repo } : {}),
    url,
    defaultPrerelease: false,
  };
}

/**
 * Validate catalog.json structure against required schema.
 */
export function validateCatalogSchema(catalog) {
  const errors = [];
  if (!catalog || typeof catalog !== "object") {
    return ["Catalog must be a JSON object"];
  }
  if (typeof catalog.generatedAt !== "string" || !catalog.generatedAt) {
    errors.push("Missing generatedAt string");
  }
  if (catalog.cliVersion !== null && typeof catalog.cliVersion !== "string") {
    errors.push("cliVersion must be string or null");
  }
  if (!Array.isArray(catalog.sources)) {
    errors.push("sources must be an array");
    return errors;
  }

  for (const [i, src] of catalog.sources.entries()) {
    const prefix = `sources[${i}]`;
    for (const field of ["id", "name", "url"]) {
      if (typeof src[field] !== "string" || !src[field]) {
        errors.push(`${prefix}.${field} must be a non-empty string`);
      }
    }
    if (typeof src.prerelease !== "boolean") {
      errors.push(`${prefix}.prerelease must be boolean`);
    }
    if (!Array.isArray(src.apps)) {
      errors.push(`${prefix}.apps must be an array`);
    } else {
      for (const [j, app] of src.apps.entries()) {
        if (typeof app.packageName !== "string") errors.push(`${prefix}.apps[${j}].packageName must be string`);
        if (typeof app.appName !== "string") errors.push(`${prefix}.apps[${j}].appName must be string`);
        if (!Array.isArray(app.compatibleVersions)) errors.push(`${prefix}.apps[${j}].compatibleVersions must be array`);
        if (app.recommendedVersion !== null && typeof app.recommendedVersion !== "string") {
          errors.push(`${prefix}.apps[${j}].recommendedVersion must be string or null`);
        }
      }
    }
    if (!Array.isArray(src.patches)) {
      errors.push(`${prefix}.patches must be an array`);
    } else {
      for (const [j, patch] of src.patches.entries()) {
        if (typeof patch.name !== "string") errors.push(`${prefix}.patches[${j}].name must be string`);
        if (typeof patch.description !== "string") errors.push(`${prefix}.patches[${j}].description must be string`);
        if (!Array.isArray(patch.compatiblePackages)) errors.push(`${prefix}.patches[${j}].compatiblePackages must be array`);
        if (typeof patch.universal !== "boolean") errors.push(`${prefix}.patches[${j}].universal must be boolean`);
        if (typeof patch.enabledByDefault !== "boolean") errors.push(`${prefix}.patches[${j}].enabledByDefault must be boolean`);
        if (!Array.isArray(patch.options)) errors.push(`${prefix}.patches[${j}].options must be array`);
      }
    }
  }

  return errors;
}

async function fetchJson(url) {
  const headers = {
    Accept: "application/vnd.github+json",
    "User-Agent": "morphe-apks-indexer",
  };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }
  const res = await fetch(url, { headers });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for ${url}`);
  }
  return res.json();
}

async function resolveLatestMorpheJar(cacheDir) {
  mkdirSync(cacheDir, { recursive: true });
  const release = await fetchJson("https://api.github.com/repos/MorpheApp/morphe-desktop/releases/latest");
  const asset = release.assets?.find((a) => /^morphe-desktop-.*-all\.jar$/.test(a.name));
  if (!asset) {
    throw new Error("Could not find morphe-desktop-*-all.jar in latest MorpheApp/morphe-desktop release");
  }
  const jarPath = join(cacheDir, asset.name);
  if (!existsSync(jarPath)) {
    console.error(`Downloading ${asset.name}...`);
    const res = await fetch(asset.browser_download_url, {
      headers: { "User-Agent": "morphe-apks-indexer" },
    });
    if (!res.ok) {
      throw new Error(`Failed to download ${asset.browser_download_url}: HTTP ${res.status}`);
    }
    const buf = Buffer.from(await res.arrayBuffer());
    writeFileSync(jarPath, buf);
  }
  return jarPath;
}

async function findOrDownloadJar(explicitJar) {
  if (explicitJar) {
    const resolved = resolve(explicitJar);
    if (!existsSync(resolved)) throw new Error(`JAR not found: ${resolved}`);
    return resolved;
  }
  if (process.env.MORPHE_JAR && existsSync(process.env.MORPHE_JAR)) {
    return resolve(process.env.MORPHE_JAR);
  }
  const cwdFiles = readdirSync(process.cwd()).filter((f) => /^morphe-desktop-.*-all\.jar$/.test(f));
  if (cwdFiles.length > 0) {
    return resolve(cwdFiles.sort().pop());
  }
  const cacheDir = join(process.cwd(), ".cache", "morphe-desktop");
  if (existsSync(cacheDir)) {
    const cached = readdirSync(cacheDir).filter((f) => /^morphe-desktop-.*-all\.jar$/.test(f));
    if (cached.length > 0) {
      return join(cacheDir, cached.sort().pop());
    }
  }
  return resolveLatestMorpheJar(cacheDir);
}

async function resolveSourceVersion(url, prerelease) {
  try {
    const parsed = new URL(url);
    if (parsed.hostname === "github.com") {
      const parts = parsed.pathname.split("/").filter(Boolean);
      if (parts.length >= 2) {
        const [owner, repo] = parts;
        if (prerelease) {
          const releases = await fetchJson(`https://api.github.com/repos/${owner}/${repo}/releases?per_page=10`);
          const found = releases.find((r) => !r.draft && r.prerelease) ?? releases.find((r) => !r.draft);
          return found?.tag_name ?? null;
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

function runJar(jarPath, args) {
  return execFileSync("java", ["-jar", jarPath, ...args], {
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  });
}

function parseCliArgs(argv) {
  const opts = {
    sourcesPath: "sources.json",
    outPath: "catalog.json",
    jarPath: null,
    addSource: null,
    prerelease: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--sources" && argv[i + 1]) opts.sourcesPath = argv[++i];
    else if (arg === "--out" && argv[i + 1]) opts.outPath = argv[++i];
    else if (arg === "--jar" && argv[i + 1]) opts.jarPath = argv[++i];
    else if (arg === "--add-source" && argv[i + 1]) opts.addSource = argv[++i];
    else if (arg === "--prerelease") opts.prerelease = true;
    else if (arg === "-h" || arg === "--help") opts.help = true;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return opts;
}

async function main() {
  const opts = parseCliArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(
      "Usage: index-patches.mjs [--sources sources.json] [--out catalog.json] [--jar path.jar] [--add-source url] [--prerelease]"
    );
    return;
  }

  const sourcesFile = resolve(opts.sourcesPath);
  const rawSources = JSON.parse(readFileSync(sourcesFile, "utf8"));
  const sourcesList = Array.isArray(rawSources) ? rawSources : rawSources.sources ?? [];

  if (opts.addSource) {
    const newEntry = normalizeSourceInput(opts.addSource);
    const exists = sourcesList.some(
      (s) => s.url.replace(/\/+$/, "").toLowerCase() === newEntry.url.toLowerCase() || s.id === newEntry.id
    );
    if (!exists) {
      sourcesList.push(newEntry);
      const updated = Array.isArray(rawSources) ? sourcesList : { ...rawSources, sources: sourcesList };
      writeFileSync(sourcesFile, JSON.stringify(updated, null, 2) + "\n");
      console.error(`Added source ${newEntry.id} (${newEntry.url}) to ${opts.sourcesPath}`);
    } else {
      console.error(`Source already exists in ${opts.sourcesPath}: ${newEntry.url}`);
    }
  }

  const jarPath = await findOrDownloadJar(opts.jarPath);
  const versionOutput = runJar(jarPath, ["--version"]).trim();
  const cliVersionMatch = versionOutput.match(/v?(\d+\.\d+\.\d+(?:[-+][^\s]+)?)/);
  const cliVersion = cliVersionMatch ? cliVersionMatch[1] : versionOutput || null;

  const workDir = mkdtempSync(join(tmpdir(), "morphe-index-"));
  try {
    const indexedSources = [];
    for (const source of sourcesList) {
      const usePrerelease = Boolean(opts.prerelease || source.defaultPrerelease);
      const prereleaseFlag = usePrerelease ? ["--prerelease"] : [];
      const patchesOut = join(workDir, `${source.id}-patches.txt`);
      const optionsOut = join(workDir, `${source.id}-options.json`);

      console.error(`Indexing ${source.name} (${source.url})...`);
      runJar(jarPath, [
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
      ]);

      const versionsText = runJar(jarPath, [
        "list-versions",
        "--patches",
        source.url,
        ...prereleaseFlag,
      ]);

      runJar(jarPath, [
        "options-create",
        "--patches",
        source.url,
        "-o",
        optionsOut,
        ...prereleaseFlag,
      ]);

      const patchesText = readFileSync(patchesOut, "utf8");
      const optionsJsonText = existsSync(optionsOut) ? readFileSync(optionsOut, "utf8") : null;
      const version = await resolveSourceVersion(source.url, usePrerelease);

      indexedSources.push(
        buildSourceCatalog({
          source,
          prerelease: usePrerelease,
          version,
          patchesText,
          versionsText,
          optionsJsonText,
        })
      );
    }

    const catalog = {
      generatedAt: new Date().toISOString(),
      cliVersion,
      sources: indexedSources,
    };

    const errors = validateCatalogSchema(catalog);
    if (errors.length > 0) {
      throw new Error(`Generated catalog failed schema validation:\n${errors.join("\n")}`);
    }

    const outFile = resolve(opts.outPath);
    mkdirSync(dirname(outFile), { recursive: true });
    writeFileSync(outFile, JSON.stringify(catalog, null, 2) + "\n");
    console.error(`Wrote ${opts.outPath} (${indexedSources.length} sources).`);
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
