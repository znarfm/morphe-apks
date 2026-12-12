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

  for (const app of config.apps) {
    const cleanPath = resolveOptionsPath(app);
    const bundles = buildOptionsForApp(app, catalog, optionsByAppId[app.id]);
    zip.file(cleanPath, exportOptionsJson(bundles));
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
