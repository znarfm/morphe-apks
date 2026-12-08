import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import type { AppConfig, Catalog, MorpheConfig, PatchBundle } from "../types";
import { buildOptionsForApp, exportConfigJson, exportOptionsJson } from "../lib/configIO";

interface JsonPreviewProps {
  config: MorpheConfig;
  selectedApp: AppConfig | undefined;
  optionsByAppId: Record<string, Array<PatchBundle>>;
  catalog: Catalog | null;
}

export function JsonPreview({ config, selectedApp, optionsByAppId, catalog }: JsonPreviewProps) {
  const [copyState, setCopyState] = useState<{
    target: "config" | "options";
    status: "copied" | "failed";
  } | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const configText = exportConfigJson(config);
  const optionsText = selectedApp
    ? exportOptionsJson(buildOptionsForApp(selectedApp, catalog, optionsByAppId[selectedApp.id]))
    : null;

  const handleCopy = async (text: string, target: "config" | "options") => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard API unavailable");
      }
      await navigator.clipboard.writeText(text);
      setCopyState({ target, status: "copied" });
    } catch {
      setCopyState({ target, status: "failed" });
    }
    timerRef.current = window.setTimeout(() => setCopyState(null), 1500);
  };

  const renderCopyLabel = (target: "config" | "options") => {
    if (copyState?.target !== target) {
      return "Copy";
    }
    return copyState.status === "copied" ? "Copied" : "Copy failed";
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <div role="status" aria-live="polite" className="sr-only">
        {copyState
          ? `${copyState.target === "config" ? "config.json" : "options JSON"} ${
              copyState.status === "copied" ? "copied to clipboard" : "failed to copy"
            }`
          : ""}
      </div>

      <section className="rounded-2xl border border-(--border-subtle) bg-(--bg-card) p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-mono text-sm font-semibold text-(--text-primary)">config.json</h3>
          <button
            type="button"
            aria-label="Copy config.json"
            onClick={() => void handleCopy(configText, "config")}
            className="inline-flex items-center gap-1 rounded-full border border-(--border-subtle) bg-(--bg-page) px-3 py-1 text-xs font-medium text-(--text-secondary) transition hover:border-(--brand-teal)/60 hover:text-(--text-primary)"
          >
            {copyState?.target === "config" && copyState.status === "copied" ? (
              <Check className="size-3.5 text-(--brand-teal)" />
            ) : (
              <Copy className="size-3.5" />
            )}
            {renderCopyLabel("config")}
          </button>
        </div>
        <pre className="max-h-[540px] overflow-auto rounded-xl border border-(--border-subtle) bg-(--bg-elevated) p-3.5 font-mono text-xs text-(--text-secondary)">
          {configText}
        </pre>
      </section>

      <section className="rounded-2xl border border-(--border-subtle) bg-(--bg-card) p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-mono text-sm font-semibold text-(--text-primary)">
            {selectedApp ? selectedApp.optionsFile : "options/<app>.json"}
          </h3>
          {optionsText && (
            <button
              type="button"
              aria-label={`Copy ${selectedApp ? selectedApp.optionsFile : "options JSON"}`}
              onClick={() => void handleCopy(optionsText, "options")}
              className="inline-flex items-center gap-1 rounded-full border border-(--border-subtle) bg-(--bg-page) px-3 py-1 text-xs font-medium text-(--text-secondary) transition hover:border-(--brand-teal)/60 hover:text-(--text-primary)"
            >
              {copyState?.target === "options" && copyState.status === "copied" ? (
                <Check className="size-3.5 text-(--brand-teal)" />
              ) : (
                <Copy className="size-3.5" />
              )}
              {renderCopyLabel("options")}
            </button>
          )}
        </div>
        {optionsText ? (
          <pre className="max-h-[540px] overflow-auto rounded-xl border border-(--border-subtle) bg-(--bg-elevated) p-3.5 font-mono text-xs text-(--text-secondary)">
            {optionsText}
          </pre>
        ) : (
          <div className="rounded-xl border border-dashed border-(--border-subtle) bg-(--bg-surface) p-8 text-center text-sm text-(--text-tertiary)">
            Select or add an app to preview its options JSON.
          </div>
        )}
      </section>
    </div>
  );
}
