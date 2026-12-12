import type { PatchBundle } from "../types";

export function serializeOptionsByApp(
  optionsByAppId: Record<string, Array<PatchBundle>>,
): Map<string, string> {
  const result = new Map<string, string>();
  for (const [appId, bundles] of Object.entries(optionsByAppId)) {
    result.set(appId, JSON.stringify(bundles));
  }
  return result;
}

export function areOptionsBaselinesEqual(
  current: Map<string, string>,
  baseline: Map<string, string>,
): boolean {
  if (current.size !== baseline.size) {
    return false;
  }
  for (const [key, value] of current) {
    if (baseline.get(key) !== value) {
      return false;
    }
  }
  return true;
}

export function updateAppBaseline(
  prev: Map<string, string>,
  appId: string,
  serialized: string | undefined,
): Map<string, string> {
  const next = new Map(prev);
  if (serialized === undefined) {
    next.delete(appId);
  } else {
    next.set(appId, serialized);
  }
  return next;
}
