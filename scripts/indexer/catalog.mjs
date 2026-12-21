import { existsSync, readFileSync } from "node:fs";

import { parseListPatches, parseListVersions, parseOptionsJson } from "./parsers.mjs";
import { normalizeUrlKey } from "./sources.mjs";
import { compareVersionsDesc, resolveAppName } from "./versioning.mjs";

/**
 * Combine parsed list-patches, list-versions, and options-create outputs into a source catalog entry.
 */
export function buildSourceCatalog({
  source,
  bundleName = null,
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

  const resolvedName = (bundleName && bundleName.trim()) || source.name;

  return {
    id: source.id,
    name: resolvedName,
    url: source.url,
    prerelease: Boolean(prerelease),
    version: version ?? null,
    apps,
    patches: cleanPatches,
  };
}

/**
 * Validate catalog.json structure against required schema.
 */
function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function validateCatalogSchema(catalog) {
  const errors = [];
  if (!isPlainObject(catalog)) {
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
    if (!isPlainObject(src)) {
      errors.push(`${prefix} must be an object`);
      continue;
    }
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
        const appPrefix = `${prefix}.apps[${j}]`;
        if (!isPlainObject(app)) {
          errors.push(`${appPrefix} must be an object`);
          continue;
        }
        if (typeof app.packageName !== "string") errors.push(`${appPrefix}.packageName must be string`);
        if (typeof app.appName !== "string") errors.push(`${appPrefix}.appName must be string`);
        if (!Array.isArray(app.compatibleVersions)) {
          errors.push(`${appPrefix}.compatibleVersions must be array`);
        }
        if (app.recommendedVersion !== null && typeof app.recommendedVersion !== "string") {
          errors.push(`${appPrefix}.recommendedVersion must be string or null`);
        }
      }
    }
    if (!Array.isArray(src.patches)) {
      errors.push(`${prefix}.patches must be an array`);
    } else {
      for (const [j, patch] of src.patches.entries()) {
        const patchPrefix = `${prefix}.patches[${j}]`;
        if (!isPlainObject(patch)) {
          errors.push(`${patchPrefix} must be an object`);
          continue;
        }
        if (typeof patch.name !== "string") errors.push(`${patchPrefix}.name must be string`);
        if (typeof patch.description !== "string") {
          errors.push(`${patchPrefix}.description must be string`);
        }
        if (!Array.isArray(patch.compatiblePackages)) {
          errors.push(`${patchPrefix}.compatiblePackages must be array`);
        } else {
          for (const [k, pkg] of patch.compatiblePackages.entries()) {
            const pkgPrefix = `${patchPrefix}.compatiblePackages[${k}]`;
            if (typeof pkg === "string") continue;
            if (isPlainObject(pkg) && typeof pkg.packageName === "string") continue;
            errors.push(`${pkgPrefix} must be string or object with string packageName`);
          }
        }
        if (typeof patch.universal !== "boolean") {
          errors.push(`${patchPrefix}.universal must be boolean`);
        }
        if (typeof patch.enabledByDefault !== "boolean") {
          errors.push(`${patchPrefix}.enabledByDefault must be boolean`);
        }
        if (!Array.isArray(patch.options)) {
          errors.push(`${patchPrefix}.options must be array`);
        } else {
          for (const [k, opt] of patch.options.entries()) {
            const optPrefix = `${patchPrefix}.options[${k}]`;
            if (!isPlainObject(opt)) {
              errors.push(`${optPrefix} must be an object`);
              continue;
            }
            for (const field of ["key", "title", "type"]) {
              if (typeof opt[field] !== "string") {
                errors.push(`${optPrefix}.${field} must be string`);
              }
            }
            if (opt.description !== null && typeof opt.description !== "string") {
              errors.push(`${optPrefix}.description must be string or null`);
            }
            if (opt.values !== undefined && !Array.isArray(opt.values)) {
              errors.push(`${optPrefix}.values must be array`);
            }
          }
        }
      }
    }
  }

  return errors;
}

export function loadPreviousCatalogMap(outFile) {
  const byId = new Map();
  const byUrl = new Map();
  if (!existsSync(outFile)) return { byId, byUrl };
  try {
    const existing = JSON.parse(readFileSync(outFile, "utf8"));
    for (const src of existing?.sources ?? []) {
      if (src?.id) byId.set(src.id, src);
      if (src?.url) byUrl.set(normalizeUrlKey(src.url), src);
    }
  } catch (err) {
    console.error(`Warning: could not read existing catalog at ${outFile}: ${err.message}`);
  }
  return { byId, byUrl };
}
