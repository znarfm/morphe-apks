import { ARCH_OPTIONS, BUILD_MODES, INCLUDE_STOCK_MODES } from "../types";
import type { AppConfig, IncludeStockMode } from "../types";
import { INPUT_CLASS } from "../lib/styles";
import { FieldHelp } from "./FieldHelp";
import { SelectMenu } from "./SelectMenu";

interface AppMetadataFormProps {
  app: AppConfig;
  compatibleVersions: Array<string>;
  recommendedVersion: string | null;
  fellBackToPrimary: boolean;
  onUpdateField: <K extends keyof AppConfig>(key: K, value: AppConfig[K]) => void;
}

export function AppMetadataForm({
  app,
  compatibleVersions,
  recommendedVersion,
  fellBackToPrimary,
  onUpdateField,
}: AppMetadataFormProps) {
  const isCustomVersion =
    app.version !== "auto" &&
    compatibleVersions.length > 0 &&
    !compatibleVersions.includes(app.version);

  return (
    <div className="grid grid-cols-1 gap-4 *:min-w-0 md:grid-cols-2 lg:grid-cols-3">
      <label className="flex flex-col gap-1">
        <span className="text-xs font-medium text-(--text-secondary)">App Name</span>
        <input
          type="text"
          value={app.appName}
          onChange={(e) => onUpdateField("appName", e.target.value)}
          className={INPUT_CLASS}
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className="inline-flex items-center gap-1 text-xs font-medium text-(--text-secondary)">
          App ID
          <FieldHelp
            label="App ID"
            text="Unique slug used for output filenames, release tags, and the default options file name."
          />
        </span>
        <input
          type="text"
          value={app.id}
          onChange={(e) => onUpdateField("id", e.target.value)}
          className={`font-mono ${INPUT_CLASS}`}
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className="inline-flex items-center gap-1 text-xs font-medium text-(--text-secondary)">
          Package Name
          <FieldHelp
            label="Package Name"
            text="Android package identifier used to match compatible patches and fetch stock APKs."
          />
        </span>
        <input
          type="text"
          value={app.packageName}
          onChange={(e) => onUpdateField("packageName", e.target.value)}
          placeholder="com.google.android.youtube"
          className={`font-mono ${INPUT_CLASS}`}
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className="inline-flex items-center gap-1 text-xs font-medium text-(--text-secondary)">
          Brand
          <FieldHelp
            label="Brand"
            text="Prefix added to built APK and Magisk module names (e.g. Morphe -> youtube-morphe.apk)."
          />
        </span>
        <input
          type="text"
          value={app.brand}
          onChange={(e) => onUpdateField("brand", e.target.value)}
          className={INPUT_CLASS}
        />
      </label>

      <div className="flex flex-col gap-1">
        <span className="inline-flex items-center gap-1 text-xs font-medium text-(--text-secondary)">
          Architecture
          <FieldHelp
            label="Architecture"
            text="Target CPU ABI: arm64-v8a for modern 64-bit phones, arm-v7a/armeabi-v7a for older 32-bit devices, or both/all."
          />
        </span>
        <SelectMenu
          ariaLabel="Architecture"
          value={app.arch}
          onChange={(val) => onUpdateField("arch", val)}
          options={ARCH_OPTIONS.map((arch) => ({ value: arch, label: arch }))}
        />
      </div>

      <div className="flex flex-col gap-1">
        <span className="inline-flex items-center gap-1 text-xs font-medium text-(--text-secondary)">
          Build Mode
          <FieldHelp
            label="Build Mode"
            text="apk for standard non-root install, module for Magisk/KernelSU root module, or both."
          />
        </span>
        <SelectMenu
          ariaLabel="Build Mode"
          value={app.buildMode}
          onChange={(val) => onUpdateField("buildMode", val)}
          options={BUILD_MODES.map((mode) => ({ value: mode, label: mode }))}
        />
      </div>

      <div className="flex flex-col gap-1">
        <span className="inline-flex items-center gap-1 text-xs font-medium text-(--text-secondary)">
          Include Stock
          <FieldHelp
            label="Include Stock"
            text="Optional root module setting: merged embeds stock APK, split keeps it separate, disable omits it."
          />
        </span>
        <SelectMenu<IncludeStockMode | "">
          ariaLabel="Include Stock"
          value={app.includeStock ?? ""}
          onChange={(val) => onUpdateField("includeStock", val === "" ? undefined : val)}
          options={[
            { value: "", label: "Default" },
            ...INCLUDE_STOCK_MODES.map((mode) => ({ value: mode, label: mode })),
          ]}
        />
      </div>

      <div className="flex flex-col gap-1">
        <span className="inline-flex flex-wrap items-center gap-1 text-xs font-medium text-(--text-secondary)">
          <span>
            Target App Version
            {recommendedVersion ? ` (recommended: ${recommendedVersion})` : ""}
            {fellBackToPrimary ? " — no common version, using primary" : ""}
          </span>
          <FieldHelp
            label="Target App Version"
            text="Stock app version to download and patch. Leave on auto to pick the latest version compatible with your patch sources."
          />
        </span>
        {compatibleVersions.length > 0 ? (
          <SelectMenu
            ariaLabel="Target App Version"
            value={isCustomVersion ? "__custom__" : app.version}
            onChange={(val) => {
              if (val === "__custom__") {
                return;
              }
              onUpdateField("version", val);
            }}
            options={[
              { value: "auto", label: "auto" },
              ...compatibleVersions.map((ver) => ({
                value: ver,
                label: ver === recommendedVersion ? `${ver} (recommended)` : ver,
              })),
              ...(isCustomVersion
                ? [{ value: "__custom__", label: `Custom (${app.version})` }]
                : []),
            ]}
          />
        ) : (
          <input
            type="text"
            aria-label="Target App Version"
            value={app.version}
            onChange={(e) => onUpdateField("version", e.target.value)}
            placeholder="auto"
            className={INPUT_CLASS}
          />
        )}
      </div>

      <label className="flex flex-col gap-1">
        <span className="inline-flex items-center gap-1 text-xs font-medium text-(--text-secondary)">
          Options File
          <FieldHelp
            label="Options File"
            text="JSON file inside options/ where this app's enabled patches and option values are saved."
          />
        </span>
        <div className="flex items-center overflow-hidden rounded-lg border border-(--border-subtle) bg-(--bg-elevated) focus-within:border-(--brand-teal-ink)">
          <span
            className="shrink-0 border-r border-(--border-subtle) bg-(--bg-surface) px-2.5 py-2 font-mono text-xs text-(--text-tertiary) select-none"
            aria-hidden="true"
          >
            options/
          </span>
          <input
            type="text"
            aria-label="Options File"
            value={app.optionsFile.replace(/^options\//, "")}
            onChange={(e) => {
              const clean = e.target.value.replace(/^options\//, "").replace(/^\/+/, "");
              onUpdateField("optionsFile", `options/${clean}`);
            }}
            placeholder="app-patches.json"
            className="min-w-0 flex-1 bg-transparent px-2.5 py-2 font-mono text-sm text-(--text-primary) placeholder:text-(--text-tertiary) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand-teal-ink)"
          />
        </div>
      </label>
    </div>
  );
}
