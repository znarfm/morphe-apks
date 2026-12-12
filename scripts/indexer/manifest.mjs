import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { inflateRawSync } from "node:zlib";

/**
 * Parse a JAR/MPP META-INF/MANIFEST.MF string into a lowercase-keyed map.
 * Handles CRLF and RFC822-style continuation lines (leading single space).
 */
export function parseManifest(manifestText) {
  if (!manifestText || !manifestText.trim()) return {};
  const unfolded = manifestText
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/\n /g, "");
  const headers = {};
  for (const line of unfolded.split("\n")) {
    const colonIdx = line.indexOf(":");
    if (colonIdx <= 0) continue;
    const key = line.slice(0, colonIdx).trim().toLowerCase();
    const value = line.slice(colonIdx + 1).trim();
    if (key && !(key in headers)) {
      headers[key] = value;
    }
  }
  return headers;
}

/**
 * Read a UTF-8 text entry from a ZIP/JAR/MPP archive using Central Directory metadata.
 */
export function readZipEntryText(zipPath, entryName) {
  const buf = readFileSync(zipPath);
  if (buf.length < 22) {
    throw new Error(`Corrupt ZIP archive (too small): ${zipPath}`);
  }

  const minEocd = Math.max(0, buf.length - 65557);
  let eocdOffset = -1;
  for (let i = buf.length - 22; i >= minEocd; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error(`Corrupt ZIP archive (missing EOCD): ${zipPath}`);
  }

  const cdSize = buf.readUInt32LE(eocdOffset + 12);
  const cdOffset = buf.readUInt32LE(eocdOffset + 16);
  const cdEnd = cdOffset + cdSize;
  if (cdOffset > buf.length || cdEnd > buf.length) {
    throw new Error(`Corrupt ZIP central directory bounds in ${zipPath}`);
  }
  let offset = cdOffset;

  while (offset + 46 <= cdEnd && offset + 46 <= buf.length) {
    if (buf.readUInt32LE(offset) !== 0x02014b50) {
      throw new Error(`Corrupt ZIP central directory header in ${zipPath}`);
    }
    const method = buf.readUInt16LE(offset + 10);
    const compressedSize = buf.readUInt32LE(offset + 20);
    const fileNameLen = buf.readUInt16LE(offset + 28);
    const extraLen = buf.readUInt16LE(offset + 30);
    const commentLen = buf.readUInt16LE(offset + 32);
    const localHeaderOffset = buf.readUInt32LE(offset + 42);
    if (offset + 46 + fileNameLen > buf.length) {
      throw new Error(`Corrupt ZIP central directory entry in ${zipPath}`);
    }
    const fileName = buf.toString("utf8", offset + 46, offset + 46 + fileNameLen);

    if (fileName === entryName) {
      if (localHeaderOffset + 30 > buf.length) {
        throw new Error(`Corrupt ZIP local header offset for ${entryName} in ${zipPath}`);
      }
      if (buf.readUInt32LE(localHeaderOffset) !== 0x04034b50) {
        throw new Error(`Invalid ZIP local header signature for ${entryName} in ${zipPath}`);
      }
      const localNameLen = buf.readUInt16LE(localHeaderOffset + 26);
      const localExtraLen = buf.readUInt16LE(localHeaderOffset + 28);
      const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
      if (dataStart + compressedSize > buf.length) {
        throw new Error(`Corrupt ZIP entry data bounds for ${entryName} in ${zipPath}`);
      }
      const compressed = buf.subarray(dataStart, dataStart + compressedSize);
      if (method === 0) return compressed.toString("utf8");
      if (method === 8) return inflateRawSync(compressed).toString("utf8");
      throw new Error(`Unsupported ZIP compression method ${method} for ${entryName}`);
    }

    offset += 46 + fileNameLen + extraLen + commentLen;
  }

  return null;
}

/**
 * Extract bundle metadata (name, version, description) from a .mpp or .jar file's manifest.
 */
export function readBundleManifest(bundlePath) {
  if (!bundlePath || !existsSync(bundlePath)) return null;
  const manifestText = readZipEntryText(bundlePath, "META-INF/MANIFEST.MF");
  if (!manifestText) return null;
  const headers = parseManifest(manifestText);
  return {
    name: headers.name || null,
    version: headers.version || null,
    description: headers.description || null,
  };
}

export function collectBundleFiles(dir) {
  if (!existsSync(dir)) return [];
  const results = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectBundleFiles(fullPath));
    } else if (entry.isFile()) {
      const lower = entry.name.toLowerCase();
      if (
        (lower.endsWith(".mpp") || lower.endsWith(".jar")) &&
        !lower.endsWith("-sources.mpp") &&
        !lower.endsWith("-javadoc.mpp")
      ) {
        results.push(fullPath);
      }
    }
  }
  return results;
}

export function findBundleFileForSource(sourceUrl, dataDir, preferredFileName = null) {
  try {
    const resolvedLocal = resolve(sourceUrl);
    if (existsSync(resolvedLocal) && statSync(resolvedLocal).isFile()) {
      return resolvedLocal;
    }
  } catch {
    // Ignore invalid path errors for URLs
  }

  const candidates = collectBundleFiles(join(dataDir, "patches"));
  if (candidates.length === 0) return null;
  if (preferredFileName) {
    const exact = candidates.find((p) => basename(p) === preferredFileName);
    if (exact) return exact;
  }
  const withMtime = candidates.map((p) => ({ path: p, mtimeMs: statSync(p).mtimeMs }));
  withMtime.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return withMtime[0].path;
}
