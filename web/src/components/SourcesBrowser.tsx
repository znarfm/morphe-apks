import { useState } from 'react';
import { ExternalLink, FileUp, Plus, Sparkles } from 'lucide-react';
import type {
  AppConfig,
  Catalog,
  CatalogApp,
  CatalogSource,
  CustomSource,
} from '../types';
import { buildForkDispatchUrl } from '../lib/catalogHelpers';

interface SourcesBrowserProps {
  catalog: Catalog | null;
  customSources: CustomSource[];
  apps: AppConfig[];
  onAddCustomSource: (url: string, name?: string) => void;
  onAddAppFromCatalog: (source: CatalogSource, app: CatalogApp) => void;
  onImportOptionsJson: (
    rawText: string,
    targetAppId: string | 'new',
    newAppName?: string,
    newPackageName?: string,
  ) => void;
}

export function SourcesBrowser({
  catalog,
  customSources,
  apps,
  onAddCustomSource,
  onAddAppFromCatalog,
  onImportOptionsJson,
}: SourcesBrowserProps) {
  const [sourceUrl, setSourceUrl] = useState('');
  const [sourceName, setSourceName] = useState('');
  const [forkRepo, setForkRepo] = useState('MorpheApp/morphe-apks');
  const [optionsText, setOptionsText] = useState('');
  const [targetAppId, setTargetAppId] = useState<string>(apps[0]?.id ?? 'new');
  const [newAppName, setNewAppName] = useState('');
  const [newPackageName, setNewPackageName] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleAddSource = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = sourceUrl.trim();
    if (!trimmed) return;
    onAddCustomSource(trimmed, sourceName.trim() || undefined);
    setSourceUrl('');
    setSourceName('');
    setFeedback(`Added custom source "${trimmed}".`);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setOptionsText(text);
    e.target.value = '';
  };

  const handleApplyOptions = (e: React.FormEvent) => {
    e.preventDefault();
    if (!optionsText.trim()) return;
    try {
      onImportOptionsJson(
        optionsText,
        targetAppId,
        newAppName.trim() || undefined,
        newPackageName.trim() || undefined,
      );
      setOptionsText('');
      setFeedback('Imported options.json successfully.');
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : 'Failed to parse options.json',
      );
    }
  };

  const dispatchUrl = buildForkDispatchUrl(forkRepo);

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold text-slate-100">
              Community Patch Sources
            </h2>
            <p className="text-sm text-slate-400">
              {catalog
                ? `Indexed ${catalog.sources.length} source(s) • CLI ${catalog.cliVersion}`
                : 'No catalog.json loaded yet. Import catalog.json or run the Indexer workflow.'}
            </p>
          </div>
        </div>

        {catalog && catalog.sources.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {catalog.sources.map((source) => (
              <div
                key={`${source.id}-${source.prerelease}`}
                className="flex flex-col justify-between rounded-lg border border-slate-800 bg-slate-950/70 p-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-semibold text-slate-100">
                        {source.name}
                      </h3>
                      <p className="text-xs text-slate-400">{source.url}</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-xs text-slate-300">
                        {source.version || 'latest'}
                      </span>
                      {source.prerelease && (
                        <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 text-xs text-amber-300">
                          prerelease
                        </span>
                      )}
                    </div>
                  </div>

                  <p className="mt-2 text-xs text-slate-400">
                    {source.apps.length} supported app(s) • {source.patches.length} patch(es)
                  </p>

                  {source.apps.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {source.apps.map((app) => (
                        <button
                          key={app.packageName}
                          type="button"
                          onClick={() => onAddAppFromCatalog(source, app)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs font-medium text-slate-200 transition hover:border-indigo-500 hover:text-indigo-300"
                          title={`Add ${app.appName} (${app.packageName})`}
                        >
                          <Plus className="h-3.5 w-3.5" />
                          {app.appName}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-lg border border-dashed border-slate-700 bg-slate-950/40 p-6 text-center text-sm text-slate-400">
            No indexed sources available. Use the custom source or local{' '}
            <code className="text-indigo-300">options.json</code> tools below, or import{' '}
            <code className="text-indigo-300">catalog.json</code> from the header.
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-6">
          <h3 className="flex items-center gap-2 text-base font-semibold text-slate-100">
            <Sparkles className="h-4 w-4 text-indigo-400" />
            Add Custom Patch Source
          </h3>
          <p className="mt-1 text-sm text-slate-400">
            Add a third-party GitHub repo or patch bundle URL, and trigger your fork&apos;s{' '}
            <code className="text-indigo-300">index.yml</code> workflow to index its patches.
          </p>

          <form onSubmit={handleAddSource} className="mt-4 space-y-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-300">
                Source Repo or Bundle URL
              </span>
              <input
                type="text"
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                placeholder="https://github.com/owner/custom-patches"
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-300">
                Display Name (optional)
              </span>
              <input
                type="text"
                value={sourceName}
                onChange={(e) => setSourceName(e.target.value)}
                placeholder="Custom Patches"
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
            </label>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white transition hover:bg-indigo-500"
            >
              <Plus className="h-4 w-4" />
              Add Custom Source
            </button>
          </form>

          {customSources.length > 0 && (
            <div className="mt-4 space-y-2 border-t border-slate-800 pt-3">
              <div className="text-xs font-medium uppercase tracking-wider text-slate-400">
                Added Custom Sources
              </div>
              {customSources.map((cs) => (
                <div
                  key={cs.id}
                  className="flex items-center justify-between rounded-md border border-slate-800 bg-slate-950 px-3 py-2 text-xs"
                >
                  <span className="font-medium text-slate-200">{cs.name}</span>
                  <span className="text-slate-400">{cs.url}</span>
                </div>
              ))}
            </div>
          )}

          <div className="mt-5 rounded-lg border border-slate-800 bg-slate-950/70 p-3.5 text-xs text-slate-300">
            <div className="font-medium text-slate-200">
              Index via GitHub Actions (workflow_dispatch)
            </div>
            <p className="mt-1 text-slate-400">
              Enter your fork (<code className="text-slate-300">owner/morphe-apks</code>) and run{' '}
              <strong>Index Patch Catalog</strong> with <code className="text-indigo-300">source_url</code>:
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <input
                type="text"
                aria-label="Fork repository"
                value={forkRepo}
                onChange={(e) => setForkRepo(e.target.value)}
                className="min-w-0 flex-1 rounded border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
              <a
                href={dispatchUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded bg-slate-800 px-2.5 py-1 text-xs font-medium text-indigo-300 hover:bg-slate-700"
              >
                Open index.yml
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-6">
          <h3 className="flex items-center gap-2 text-base font-semibold text-slate-100">
            <FileUp className="h-4 w-4 text-emerald-400" />
            Import Local options.json
          </h3>
          <p className="mt-1 text-sm text-slate-400">
            Upload or paste an <code className="text-indigo-300">options.json</code> generated by{' '}
            <code className="text-slate-300">morphe-desktop options-create</code>.
          </p>

          <form onSubmit={handleApplyOptions} className="mt-4 space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-indigo-500">
                <FileUp className="h-3.5 w-3.5" />
                Choose options.json file
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>

              <select
                aria-label="Target app for options.json"
                value={targetAppId}
                onChange={(e) => setTargetAppId(e.target.value)}
                className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
              >
                {apps.map((app) => (
                  <option key={app.id} value={app.id}>
                    Attach to: {app.appName} ({app.id})
                  </option>
                ))}
                <option value="new">+ Create new app entry</option>
              </select>
            </div>

            {targetAppId === 'new' && (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  value={newAppName}
                  onChange={(e) => setNewAppName(e.target.value)}
                  placeholder="App Name (e.g. YouTube)"
                  className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
                />
                <input
                  type="text"
                  value={newPackageName}
                  onChange={(e) => setNewPackageName(e.target.value)}
                  placeholder="Package (e.g. com.google.android.youtube)"
                  className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
                />
              </div>
            )}

            <textarea
              rows={6}
              value={optionsText}
              onChange={(e) => setOptionsText(e.target.value)}
              placeholder='Paste options.json content here: [{"meta": {...}, "patches": {...}}]'
              className="w-full rounded-lg border border-slate-700 bg-slate-950 p-3 font-mono text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
            />

            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-medium text-white transition hover:bg-emerald-500"
            >
              Apply options.json
            </button>
          </form>
        </section>
      </div>

      {feedback && (
        <div
          role="status"
          className="rounded-lg border border-indigo-500/40 bg-indigo-500/10 px-4 py-2.5 text-sm text-indigo-200"
        >
          {feedback}
        </div>
      )}
    </div>
  );
}
