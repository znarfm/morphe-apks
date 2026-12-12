export function stripLoggerPrefix(line) {
  return line
    .replace(/^\[\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d{3}\]\s+\[(?:INFO|WARN|ERROR|DEBUG)\]\s+/, "")
    .replace(/^(?:INFO|WARN|ERROR|DEBUG):\s+/, "");
}

/**
 * Parse a "value (Label)" line from Possible values in list-patches output.
 * Handles nested parentheses inside the label (e.g. "@android:color/system_neutral1_900 (Material You (Neutral))").
 */
export function parsePossibleValue(rawLine) {
  const trimmed = rawLine.trim();
  if (trimmed.endsWith(")")) {
    let depth = 0;
    let openIdx = -1;
    for (let i = trimmed.length - 1; i >= 0; i--) {
      if (trimmed[i] === ")") depth++;
      else if (trimmed[i] === "(") {
        depth--;
        if (depth === 0) {
          openIdx = i;
          break;
        }
      }
    }
    if (openIdx > 0 && /\s/.test(trimmed[openIdx - 1])) {
      const value = trimmed.slice(0, openIdx).trim();
      const label = trimmed.slice(openIdx + 1, -1).trim();
      if (value && label) {
        return { label, value };
      }
    }
  }
  return {
    label: trimmed,
    value: trimmed,
  };
}

export function coerceOptionDefault(rawValue, type) {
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

  const lines = text.replace(/\r\n/g, "\n").split("\n").map(stripLoggerPrefix);

  const patches = [];
  let current = null;
  let section = null; // null | "options" | "packages"
  let currentOption = null;
  let optionSubSection = null; // null | "values"
  let currentPkg = null;
  let pkgSubSection = null; // null | "versions"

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
        } else if (trimmed === "Version codes:" || trimmed.startsWith("Form factor:")) {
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
    const rawLine = stripLoggerPrefix(lines[i]);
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

  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch (err) {
    throw new Error(`Malformed options JSON: ${err.message}`, { cause: err });
  }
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

export function extractOptionsMetaSource(optionsJsonText) {
  if (!optionsJsonText || !optionsJsonText.trim()) return null;
  try {
    const parsed = JSON.parse(optionsJsonText);
    const first = Array.isArray(parsed) ? parsed[0] : parsed;
    const src = first?.meta?.source;
    return typeof src === "string" && src.trim() ? src.trim() : null;
  } catch {
    return null;
  }
}
