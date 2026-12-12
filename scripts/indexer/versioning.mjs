export const KNOWN_APP_NAMES = {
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

export function slugify(value) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

/**
 * Resolve a human-readable app name from a package name.
 * Mirrors SupportedApp.getDisplayName in morphe-desktop.
 */
export function resolveAppName(packageName) {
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

function compareSegmentsDesc(partsA, partsB) {
  const len = Math.max(partsA.length, partsB.length);
  for (let i = 0; i < len; i++) {
    const segA = partsA[i] ?? "0";
    const segB = partsB[i] ?? "0";
    const numA = Number(segA);
    const numB = Number(segB);
    const isNumA = Number.isFinite(numA) && /^\d+$/.test(segA);
    const isNumB = Number.isFinite(numB) && /^\d+$/.test(segB);
    if (isNumA && isNumB) {
      if (numA !== numB) return numB - numA;
    } else if (isNumA !== isNumB) {
      // Semver: numeric identifiers have lower precedence than non-numeric identifiers
      return isNumA ? 1 : -1;
    } else if (segA !== segB) {
      return segB.localeCompare(segA);
    }
  }
  return 0;
}

function splitVersionParts(raw) {
  const withoutBuild = String(raw).replace(/^v/i, "").split("+")[0];
  const dashIdx = withoutBuild.indexOf("-");
  if (dashIdx === -1) {
    return { core: withoutBuild.split(/[._]/), pre: null };
  }
  return {
    core: withoutBuild.slice(0, dashIdx).split(/[._]/),
    pre: withoutBuild.slice(dashIdx + 1).split(/[._-]/),
  };
}

/**
 * Compare two version strings descending (newest first).
 * Treats stable releases as newer than prereleases of the same core version.
 */
export function compareVersionsDesc(a, b) {
  const verA = splitVersionParts(a);
  const verB = splitVersionParts(b);
  const coreCmp = compareSegmentsDesc(verA.core, verB.core);
  if (coreCmp !== 0) return coreCmp;
  if (verA.pre === null && verB.pre === null) return 0;
  if (verA.pre === null) return -1;
  if (verB.pre === null) return 1;
  return compareSegmentsDesc(verA.pre, verB.pre);
}
