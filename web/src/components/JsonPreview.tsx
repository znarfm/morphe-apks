import { useState } from "react";
import { Check, Copy } from "lucide-react";
import type { AppConfig, Catalog, MorpheConfig, PatchBundle } from "../types";
import { buildOptionsForApp, exportConfigJson, exportOptionsJson } from "../lib/configIO";

interface JsonPreviewProps {
  config: MorpheConfig;
  selectedApp: AppConfig | undefined;
  optionsByAppId: Record<string, PatchBundle[]>;
  catalog: Catalog | null;
}

export function JsonPreview({ config, selectedApp, optionsByAppId, catalog }: JsonPreviewProps) {
  const [copiedTarget, setCopiedTarget] = useState<"config" | "options" | null>(null);

  const configText = exportConfigJson(config);
  const optionsText = selectedApp
    ? exportOptionsJson(buildOptionsForApp(selectedApp, catalog, optionsByAppId[selectedApp.id]))
    : null;

  const handleCopy = async (text: string, target: "config" | "options") => {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
    }
    setCopiedTarget(target);
    setTimeout(() => setCopiedTarget(null), 1500);
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-mono text-sm font-semibold text-[var(--text-primary)]">config.json</h3>
          <button
            type="button"
            onClick={() => handleCopy(configText, "config")}
            className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--brand-teal)]/60 hover:text-[var(--text-primary)]"
          >
            {copiedTarget === "config" ? (
              <Check className="h-3.5 w-3.5 text-[var(--brand-teal)]" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copiedTarget === "config" ? "Copied" : "Copy"}
          </button>
        </div>
        <pre className="max-h-[540px] overflow-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 font-mono text-xs text-[var(--text-secondary)]">
          {configText}
        </pre>
      </section>

      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-mono text-sm font-semibold text-[var(--text-primary)]">
            {selectedApp ? selectedApp.optionsFile : "options/<app>.json"}
          </h3>
          {optionsText && (
            <button
              type="button"
              onClick={() => handleCopy(optionsText, "options")}
              className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--brand-teal)]/60 hover:text-[var(--text-primary)]"
            >
              {copiedTarget === "options" ? (
                <Check className="h-3.5 w-3.5 text-[var(--brand-teal)]" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copiedTarget === "options" ? "Copied" : "Copy"}
            </button>
          )}
        </div>
        {optionsText ? (
          <pre className="max-h-[540px] overflow-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 font-mono text-xs text-[var(--text-secondary)]">
            {optionsText}
          </pre>
        ) : (
          <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center text-sm text-[var(--text-tertiary)]">
            Select or add an app to preview its options JSON.
          </div>
        )}
      </section>
    </div>
  );
}
