import { slugify } from "./versioning.mjs";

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

  const id = slugify(rawName) || "custom-source";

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

export function splitSourceInputs(raw) {
  if (!raw) return [];
  const items = Array.isArray(raw) ? raw : [raw];
  return items
    .flatMap((item) => String(item).split(/[\s,]+/))
    .map((s) => s.trim())
    .filter(Boolean);
}

export function normalizeUrlKey(url) {
  return String(url ?? "").trim().replace(/\/+$/, "").toLowerCase();
}

export function applySourceMutations(sourcesList, { addSources = [], removeSources = [] } = {}) {
  let dirty = false;
  const addedUrls = new Set();
  const removedIds = [];
  let nextList = [...sourcesList];

  const toRemove = splitSourceInputs(removeSources);
  if (toRemove.length > 0) {
    const removeKeys = new Set();
    for (const raw of toRemove) {
      const rawKey = normalizeUrlKey(raw);
      removeKeys.add(rawKey);
      try {
        const normalized = normalizeSourceInput(raw);
        if (raw.includes("/")) {
          removeKeys.add(normalizeUrlKey(normalized.url));
          if (normalized.repo) removeKeys.add(normalizeUrlKey(normalized.repo));
        } else if (normalized.id) {
          removeKeys.add(normalizeUrlKey(normalized.id));
        }
      } catch {
        // Treat as raw id/slug
      }
    }

    nextList = nextList.filter((s) => {
      const matches =
        removeKeys.has(normalizeUrlKey(s.id)) ||
        removeKeys.has(normalizeUrlKey(s.repo)) ||
        removeKeys.has(normalizeUrlKey(s.url));
      if (matches) {
        removedIds.push(s.id);
        dirty = true;
        return false;
      }
      return true;
    });
  }

  const toAdd = splitSourceInputs(addSources);
  for (const raw of toAdd) {
    const newEntry = normalizeSourceInput(raw);
    const key = normalizeUrlKey(newEntry.url);
    const exists = nextList.some((s) => normalizeUrlKey(s.url) === key);
    if (!exists) {
      const existingIds = new Set(nextList.map((s) => s.id));
      if (existingIds.has(newEntry.id)) {
        const baseId = newEntry.repo ? slugify(newEntry.repo) : newEntry.id;
        let candidate = baseId;
        let counter = 2;
        while (existingIds.has(candidate)) {
          candidate = `${baseId}-${counter++}`;
        }
        newEntry.id = candidate;
      }
      nextList.push(newEntry);
      dirty = true;
      addedUrls.add(key);
    }
  }

  return { sourcesList: nextList, dirty, addedUrls, removedIds };
}
