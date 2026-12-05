import type { MorpheConfig } from '../types';

interface GlobalSettingsFormProps {
  config: MorpheConfig;
  onChange: (updated: MorpheConfig) => void;
}

export function GlobalSettingsForm({ config, onChange }: GlobalSettingsFormProps) {
  const update = <K extends keyof MorpheConfig>(key: K, value: MorpheConfig[K]) => {
    onChange({ ...config, [key]: value });
  };

  return (
    <section
      aria-label="Global settings"
      className="rounded-xl border border-slate-800 bg-slate-900/70 p-6 shadow-sm"
    >
      <div className="mb-6">
        <h2 className="text-lg font-semibold text-slate-100">Global Settings</h2>
        <p className="mt-1 text-sm text-slate-400">
          Defaults applied across builds and apps in <code className="text-indigo-300">config.json</code>.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-slate-300">CLI Source</span>
          <input
            type="text"
            value={config.cliSource}
            onChange={(e) => update('cliSource', e.target.value)}
            placeholder="MorpheApp/morphe-desktop"
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-slate-300">CLI Version</span>
          <input
            type="text"
            value={config.cliVersion}
            onChange={(e) => update('cliVersion', e.target.value)}
            placeholder="latest"
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-slate-300">Default Patches Source</span>
          <input
            type="text"
            value={config.defaultPatchesSource}
            onChange={(e) => update('defaultPatchesSource', e.target.value)}
            placeholder="MorpheApp/morphe-patches"
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-slate-300">Default Patches Version</span>
          <input
            type="text"
            value={config.defaultPatchesVersion}
            onChange={(e) => update('defaultPatchesVersion', e.target.value)}
            placeholder="latest"
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-slate-300">Default Brand</span>
          <input
            type="text"
            value={config.defaultBrand}
            onChange={(e) => update('defaultBrand', e.target.value)}
            placeholder="Morphe"
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-slate-300">
            Compression Level (1–9)
          </span>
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
              update('compressionLevel', clamped);
            }}
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
          />
        </label>
      </div>

      <div className="mt-6 border-t border-slate-800 pt-5">
        <label className="inline-flex cursor-pointer items-center gap-3">
          <input
            type="checkbox"
            checked={config.enableModuleUpdate}
            onChange={(e) => update('enableModuleUpdate', e.target.checked)}
            className="h-4 w-4 rounded border-slate-600 bg-slate-950 text-indigo-500 focus:ring-indigo-500"
          />
          <span className="text-sm font-medium text-slate-200">
            Enable Magisk/KernelSU module update JSON generation
          </span>
        </label>
      </div>
    </section>
  );
}
