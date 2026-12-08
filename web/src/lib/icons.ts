const PLAY_STORE_ICON_URL = "https://publicmetadata.co.uk";
const PACKAGE_NAME_RE = /^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z0-9_]+)+$/;

/**
 * Returns the Play Store icon URL for an Android package name, matching
 * morphe-manager's PlayStoreIcons.kt (`https://publicmetadata.co.uk/<packageName>`).
 */
export function getPlayStoreIconUrl(packageName?: string | null): string | null {
  if (!packageName) {
    return null;
  }
  const trimmed = packageName.trim();
  if (!PACKAGE_NAME_RE.test(trimmed)) {
    return null;
  }
  return `${PLAY_STORE_ICON_URL}/${trimmed}`;
}

export interface BundleAvatarInfo {
  isMorpheOfficial: boolean;
  primaryUrl: string | null;
  fallbackUrl: string | null;
}

/**
 * Resolves avatar URLs for a patch bundle source, mirroring morphe-manager's
 * PatchBundleSource.kt:
 *  1. MorpheApp org -> Morphe logo
 *  2. JSON endpoint -> sibling `.png` next to the `.json`
 *  3. Repo owner avatar (`https://github.com/<owner>.png?size=64`)
 */
export function getBundleAvatarInfo(sourceUrl?: string | null): BundleAvatarInfo {
  if (!sourceUrl) {
    return { isMorpheOfficial: false, primaryUrl: null, fallbackUrl: null };
  }
  const trimmed = sourceUrl.trim();

  // Check shorthand `owner/repo`
  const shorthandMatch = trimmed.match(/^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/);
  if (shorthandMatch) {
    const owner = shorthandMatch[1];
    if (owner.toLowerCase() === "morpheapp") {
      return { isMorpheOfficial: true, primaryUrl: null, fallbackUrl: null };
    }
    return {
      isMorpheOfficial: false,
      primaryUrl: `https://github.com/${owner}.png?size=64`,
      fallbackUrl: null,
    };
  }

  // Try parsing full URL
  let bundlePng: string | null = null;
  let ownerAvatar: string | null = null;
  let isMorpheOfficial = false;

  const pathOnly = trimmed.split(/[?#]/)[0];
  if (pathOnly.toLowerCase().endsWith(".json")) {
    const suffix = trimmed.slice(pathOnly.length);
    bundlePng = `${pathOnly.slice(0, -5)}.png${suffix}`;
  }

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    const segments = parsed.pathname.split("/").filter(Boolean);

    if ((host === "github.com" || host === "raw.githubusercontent.com") && segments.length >= 1) {
      const owner = segments[0];
      if (owner.toLowerCase() === "morpheapp") {
        isMorpheOfficial = true;
      } else {
        ownerAvatar = `https://github.com/${owner}.png?size=64`;
      }
    } else if (host === "codeberg.org" && segments.length >= 1) {
      ownerAvatar = `https://codeberg.org/${segments[0]}.png`;
    }
  } catch {
    // Not a valid URL
  }

  if (isMorpheOfficial) {
    return { isMorpheOfficial: true, primaryUrl: null, fallbackUrl: null };
  }

  return {
    isMorpheOfficial: false,
    primaryUrl: bundlePng ?? ownerAvatar,
    fallbackUrl: bundlePng ? ownerAvatar : null,
  };
}
