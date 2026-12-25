import type { AppConfig } from "../types";
import { INPUT_COMPACT_CLASS } from "../lib/styles";

interface ApkSourcesSectionProps {
  apkSources: AppConfig["apkSources"];
  onUpdateApkSource: (provider: keyof AppConfig["apkSources"], value: string) => void;
}

export function ApkSourcesSection({ apkSources, onUpdateApkSource }: ApkSourcesSectionProps) {
  return (
    <div className="mt-5 border-t border-(--border-subtle) pt-4">
      <div className="mb-3">
        <h3 className="text-xs font-semibold tracking-wider text-(--text-tertiary) uppercase">
          APK Download Sources
        </h3>
        <p className="mt-0.5 text-xs text-(--text-tertiary)">
          Optional — if left blank, the builder automatically falls back to{" "}
          <code className="text-(--brand-teal-ink)">apkget</code>.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-3 *:min-w-0 md:grid-cols-2">
        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-(--text-secondary)">APKMirror URL</span>
          <input
            type="url"
            value={apkSources.apkmirror ?? ""}
            onChange={(e) => onUpdateApkSource("apkmirror", e.target.value)}
            placeholder="https://www.apkmirror.com/apk/..."
            className={INPUT_COMPACT_CLASS}
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-(--text-secondary)">Uptodown URL</span>
          <input
            type="url"
            value={apkSources.uptodown ?? ""}
            onChange={(e) => onUpdateApkSource("uptodown", e.target.value)}
            placeholder="https://youtube.en.uptodown.com/android"
            className={INPUT_COMPACT_CLASS}
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-(--text-secondary)">Archive.org URL</span>
          <input
            type="url"
            value={apkSources.archive ?? ""}
            onChange={(e) => onUpdateApkSource("archive", e.target.value)}
            placeholder="https://archive.org/download/..."
            className={INPUT_COMPACT_CLASS}
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-(--text-secondary)">GitHub Repo / Asset</span>
          <input
            type="text"
            value={apkSources.github ?? ""}
            onChange={(e) => onUpdateApkSource("github", e.target.value)}
            placeholder="owner/repo"
            className={INPUT_COMPACT_CLASS}
          />
        </label>
      </div>
    </div>
  );
}
