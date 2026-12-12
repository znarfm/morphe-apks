#!/usr/bin/env node

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { buildSourceCatalog, loadPreviousCatalogMap, validateCatalogSchema } from "./indexer/catalog.mjs";
import { parseManifest, readBundleManifest } from "./indexer/manifest.mjs";
import { parseListPatches, parseListVersions, parseOptionsJson, parsePossibleValue } from "./indexer/parsers.mjs";
import { findOrDownloadJar, indexSingleSource, mapWithConcurrency, runJar } from "./indexer/runner.mjs";
import { applySourceMutations, normalizeSourceInput, normalizeUrlKey } from "./indexer/sources.mjs";
import { compareVersionsDesc, resolveAppName } from "./indexer/versioning.mjs";

export {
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
};

export function parseCliArgs(argv) {
  const opts = {
    sourcesPath: "sources.json",
    outPath: "catalog.json",
    jarPath: null,
    addSources: [],
    removeSources: [],
    prerelease: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (
      arg === "--sources" ||
      arg === "--out" ||
      arg === "--jar" ||
      arg === "--add-source" ||
      arg === "--remove-source"
    ) {
      const val = argv[i + 1];
      if (!val || val.startsWith("-")) {
        throw new Error(`Missing value for ${arg}`);
      }
      if (arg === "--sources") opts.sourcesPath = val;
      else if (arg === "--out") opts.outPath = val;
      else if (arg === "--jar") opts.jarPath = val;
      else if (arg === "--add-source") opts.addSources.push(val);
      else if (arg === "--remove-source") opts.removeSources.push(val);
      i++;
    } else if (arg === "--prerelease") opts.prerelease = true;
    else if (arg === "-h" || arg === "--help") opts.help = true;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return opts;
}

export async function main() {
  const opts = parseCliArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(
      "Usage: index-patches.mjs [--sources sources.json] [--out catalog.json] [--jar path.jar] [--add-source url[,url...]] [--remove-source id|url[,...]] [--prerelease]"
    );
    return;
  }

  const sourcesFile = resolve(opts.sourcesPath);
  const outFile = resolve(opts.outPath);
  const rawSources = JSON.parse(readFileSync(sourcesFile, "utf8"));
  const initialList = Array.isArray(rawSources) ? rawSources : rawSources.sources ?? [];

  const mutation = applySourceMutations(initialList, {
    addSources: opts.addSources,
    removeSources: opts.removeSources,
  });
  const sourcesList = mutation.sourcesList;
  let sourcesDirty = mutation.dirty;
  const addedUrls = mutation.addedUrls;

  for (const id of mutation.removedIds) {
    console.error(`Removed source ${id} from ${opts.sourcesPath}`);
  }
  for (const url of addedUrls) {
    console.error(`Added source ${url} to ${opts.sourcesPath}`);
  }

  const jarPath = await findOrDownloadJar(opts.jarPath);
  const versionOutput = (await runJar(jarPath, ["--version"])).trim();
  const cliVersionMatch = versionOutput.match(/v?(\d+\.\d+\.\d+(?:[-+][^\s]+)?)/);
  const cliVersion = cliVersionMatch ? cliVersionMatch[1] : versionOutput || null;

  const previousCatalog = loadPreviousCatalogMap(outFile);
  const workDir = mkdtempSync(join(tmpdir(), "morphe-index-"));
  try {
    const indexedSources = await mapWithConcurrency(sourcesList, 4, async (source) => {
      const normalizedUrl = normalizeUrlKey(source.url);
      const isNewlyAdded = addedUrls.has(normalizedUrl);
      try {
        const { bundleName, entry } = await indexSingleSource({
          source,
          jarPath,
          workDir,
          forcePrerelease: opts.prerelease,
        });
        if (bundleName && bundleName !== source.name) {
          console.error(`Resolved bundle name for ${source.id}: "${bundleName}" (was "${source.name}")`);
          source.name = bundleName;
          sourcesDirty = true;
        }
        return entry;
      } catch (err) {
        const fallback = previousCatalog.byId.get(source.id) ?? previousCatalog.byUrl.get(normalizedUrl);
        if (!isNewlyAdded && fallback) {
          console.error(`Warning: failed to index ${source.id} (${err.message}); keeping previous catalog entry.`);
          return fallback;
        }
        throw err;
      }
    });

    if (sourcesDirty) {
      const updated = Array.isArray(rawSources) ? sourcesList : { ...rawSources, sources: sourcesList };
      writeFileSync(sourcesFile, JSON.stringify(updated, null, 2) + "\n");
      console.error(`Updated ${opts.sourcesPath}`);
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
