import type { Catalog, MorpheConfig, PatchBundle } from "../types";
import { exportConfigJson, normalizeConfig, resolveOptionsPath } from "./configNormalize";
import { buildOptionsForApp, exportOptionsJson, normalizeOptionsFile } from "./optionsNormalize";

export async function exportConfigZip(
  config: MorpheConfig,
  optionsByAppId: Record<string, Array<PatchBundle>>,
  catalog: Catalog | null,
): Promise<Blob> {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  zip.file("config.json", exportConfigJson(config));

  const filesByPath = new Map<string, { content: string; appIds: Array<string> }>();
  const conflicts = new Map<string, Array<string>>();

  for (const app of config.apps) {
    const cleanPath = resolveOptionsPath(app);
    const bundles = buildOptionsForApp(app, catalog, optionsByAppId[app.id]);
    const content = exportOptionsJson(bundles);
    const existing = filesByPath.get(cleanPath);
    if (!existing) {
      filesByPath.set(cleanPath, { content, appIds: [app.id] });
    } else {
      existing.appIds.push(app.id);
      if (existing.content !== content) {
        conflicts.set(cleanPath, existing.appIds);
      }
    }
  }

  if (conflicts.size > 0) {
    const details = Array.from(conflicts.entries())
      .map(([path, appIds]) => `${path} (${appIds.join(", ")})`)
      .join("; ");
    throw new Error(`Conflicting options files for the same archive path: ${details}`);
  }

  for (const [cleanPath, { content }] of filesByPath) {
    zip.file(cleanPath, content);
  }

  return zip.generateAsync({ type: "blob" });
}

export async function importConfigZip(data: ArrayBuffer | Blob | Uint8Array): Promise<{
  config: MorpheConfig;
  optionsByPath: Record<string, Array<PatchBundle>>;
}> {
  const { default: JSZip } = await import("jszip");
  const zip = await JSZip.loadAsync(data);
  const configEntry = zip.file("config.json");
  if (!configEntry) {
    throw new Error("Archive does not contain config.json");
  }
  const configText = await configEntry.async("string");
  const config = normalizeConfig(JSON.parse(configText));

  const optionsByPath: Record<string, Array<PatchBundle>> = {};
  const entries = Object.entries(zip.files);
  for (const [path, file] of entries) {
    if (file.dir) {
      continue;
    }
    if (path.startsWith("options/") && path.endsWith(".json")) {
      const content = await file.async("string");
      optionsByPath[path] = normalizeOptionsFile(JSON.parse(content), path);
    }
  }

  return { config, optionsByPath };
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
