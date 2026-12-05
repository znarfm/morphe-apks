import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import type { AppConfig, Catalog, MorpheConfig, PatchBundle } from '../types';
import {
  buildOptionsForApp,
  exportConfigJson,
  exportOptionsJson,
} from '../lib/configIO';

interface JsonPreviewProps {
  config: MorpheConfig;
  selectedApp: AppConfig | undefined;
  optionsByAppId: Record<string, PatchBundle[]>;
  catalog: Catalog | null;
}

export function JsonPreview({
  config,
  selectedApp,
  optionsByAppId,
  catalog,
}: JsonPreviewProps) {
  const [copiedTarget, setCopiedTarget] = useState<'config' | 'options' | null>(
    null,
  );

  const configText = exportConfigJson(config);
  const optionsText = selectedApp
    ? exportOptionsJson(
        buildOptionsForApp(selectedApp, catalog, optionsByAppId[selectedApp.id]),
      )
    : null;

  const handleCopy = async (text: string, target: 'config' | 'options') => {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
    }
    setCopiedTarget(target);
    setTimeout(() => setCopiedTarget(null), 1500);
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-mono text-sm font-semibold text-slate-200">
            config.json
          </h3>
          <button
            type="button"
            onClick={() => handleCopy(configText, 'config')}
            className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs text-slate-300 hover:border-indigo-500"
          >
            {copiedTarget === 'config' ? (
              <Check className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copiedTarget === 'config' ? 'Copied' : 'Copy'}
          </button>
        </div>
        <pre className="max-h-[540px] overflow-auto rounded-lg border border-slate-800 bg-slate-950 p-3 font-mono text-xs text-slate-300">
          {configText}
        </pre>
      </section>

      <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-mono text-sm font-semibold text-slate-200">
            {selectedApp ? selectedApp.optionsFile : 'options/<app>.json'}
          </h3>
          {optionsText && (
            <button
              type="button"
              onClick={() => handleCopy(optionsText, 'options')}
              className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs text-slate-300 hover:border-indigo-500"
            >
              {copiedTarget === 'options' ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copiedTarget === 'options' ? 'Copied' : 'Copy'}
            </button>
          )}
        </div>
        {optionsText ? (
          <pre className="max-h-[540px] overflow-auto rounded-lg border border-slate-800 bg-slate-950 p-3 font-mono text-xs text-slate-300">
            {optionsText}
          </pre>
        ) : (
          <div className="rounded-lg border border-dashed border-slate-700 bg-slate-950/50 p-8 text-center text-sm text-slate-400">
            Select or add an app to preview its options JSON.
          </div>
        )}
      </section>
    </div>
  );
}
