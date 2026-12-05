import type { MorpheConfig } from "../types";

interface GlobalSettingsFormProps {
  config: MorpheConfig;
  onChange: (updated: MorpheConfig) => void;
}

const INPUT_CLASS =
  "rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:border-[var(--brand-teal)] focus:outline-none";

export function GlobalSettingsForm({ config, onChange }: GlobalSettingsFormProps) {
  const update = <K extends keyof MorpheConfig>(key: K, value: MorpheConfig[K]) => {
    onChange({ ...config, [key]: value });
  };

  return (
    <section
      aria-label="Global settings"
      className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6"
    >
      <div className="mb-6">
        <h2 className="text-lg font-semibold text-[var(--text-primary)]">Global Settings</h2>
        <p className="mt-1 text-sm text-[var(--text-tertiary)]">
          Defaults applied across builds and apps in{" "}
          <code className="text-[var(--brand-teal)]">config.json</code>.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-[var(--text-secondary)]">CLI Source</span>
          <input
            type="text"
            value={config.cliSource}
            onChange={(e) => update("cliSource", e.target.value)}
            placeholder="MorpheApp/morphe-desktop"
            className={INPUT_CLASS}
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-[var(--text-secondary)]">CLI Version</span>
          <input
            type="text"
            value={config.cliVersion}
            onChange={(e) => update("cliVersion", e.target.value)}
            placeholder="latest"
            className={INPUT_CLASS}
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-[var(--text-secondary)]">Default Patches Source</span>
          <input
            type="text"
            value={config.defaultPatchesSource}
            onChange={(e) => update("defaultPatchesSource", e.target.value)}
            placeholder="MorpheApp/morphe-patches"
            className={INPUT_CLASS}
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-[var(--text-secondary)]">Default Patches Version</span>
          <input
            type="text"
            value={config.defaultPatchesVersion}
            onChange={(e) => update("defaultPatchesVersion", e.target.value)}
            placeholder="latest"
            className={INPUT_CLASS}
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-[var(--text-secondary)]">Default Brand</span>
          <input
            type="text"
            value={config.defaultBrand}
            onChange={(e) => update("defaultBrand", e.target.value)}
            placeholder="Morphe"
            className={INPUT_CLASS}
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-[var(--text-secondary)]">Compression Level (1–9)</span>
          <input
            type="number"
            min={1}
            max={9}
            value={config.compressionLevel}
            onChange={(e) => {
              const parsed = Number(e.target.value);
              const clamped = Number.isFinite(parsed)
                ? Math.min(9, Math.max(1, Math.round(parsed)))
                : 9;
              update("compressionLevel", clamped);
            }}
            className={INPUT_CLASS}
          />
        </label>
      </div>

      <div className="mt-6 border-t border-[var(--border-subtle)] pt-5">
        <label className="inline-flex cursor-pointer items-center gap-3">
          <input
            type="checkbox"
            checked={config.enableModuleUpdate}
            onChange={(e) => update("enableModuleUpdate", e.target.checked)}
            className="h-4 w-4 rounded border-[var(--border-subtle)] bg-[var(--bg-elevated)] accent-[var(--brand-teal)]"
          />
          <span className="text-sm font-medium text-[var(--text-secondary)]">
            Enable Magisk/KernelSU module update JSON generation
          </span>
        </label>
      </div>
    </section>
  );
}
