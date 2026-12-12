import { useState } from "react";
import { Toaster } from "sonner";
import { notifyError, useConfigState } from "./lib/useConfigState";
import { useTheme } from "./lib/useTheme";
import { AddAppModal } from "./components/AddAppModal";
import { AppEditor } from "./components/AppEditor";
import { AppsSidebar } from "./components/AppsSidebar";
import { Footer } from "./components/Footer";
import { GlobalSettingsForm } from "./components/GlobalSettingsForm";
import { Header } from "./components/Header";
import type { TabId } from "./components/Header";
import { SourcesBrowser } from "./components/SourcesBrowser";

function App() {
  const { theme, toggleTheme } = useTheme();
  const [activeTab, setActiveTab] = useState<TabId>("apps");
  const [showAddAppModal, setShowAddAppModal] = useState(false);

  const state = useConfigState(() => setActiveTab("apps"));
  const { catalog, config, optionsByAppId, selectedApp, isConfigDirty, hasUnsavedChanges } = state;
  const enabledAppsCount = config.apps.filter((a) => a.enabled).length;

  return (
    <div className="flex min-h-dvh flex-col bg-(--bg-page) text-(--text-primary)">
      <Header
        theme={theme}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onToggleTheme={toggleTheme}
        onImportConfigOrZip={(e) => {
          void state.handleImportConfigOrZip(e);
        }}
        onImportCatalogFile={(e) => {
          void state.handleImportCatalogFile(e);
        }}
        onExportConfigOnly={state.handleExportConfigOnly}
        onExportZip={() => {
          void state.handleExportZip();
        }}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        <h1 className="sr-only">Morphe APKs Configurator</h1>
        <div className="mb-5 grid grid-cols-2 gap-2 text-xs text-(--text-tertiary) sm:flex sm:flex-wrap sm:items-center">
          <span className="truncate rounded-full border border-(--border-subtle) bg-(--bg-card) px-2.5 py-1 text-center text-(--text-secondary) sm:py-0.5 sm:text-left">
            {catalog ? `Catalog: ${catalog.sources.length} source(s)` : "Catalog: not loaded"}
          </span>
          <span className="truncate rounded-full border border-(--border-subtle) bg-(--bg-card) px-2.5 py-1 text-center text-(--text-secondary) sm:py-0.5 sm:text-left">
            Apps: {enabledAppsCount}/{config.apps.length} enabled
          </span>
          {hasUnsavedChanges && (
            <span
              role="status"
              aria-live="polite"
              className="col-span-2 truncate rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-center font-medium text-(--text-warning) sm:col-span-1 sm:py-0.5 sm:text-left"
            >
              Unsaved config changes
            </span>
          )}
        </div>

        {activeTab === "apps" && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <AppsSidebar
              apps={config.apps}
              selectedAppId={selectedApp?.id}
              onSelectApp={state.setSelectedAppId}
              onOpenAddModal={() => setShowAddAppModal(true)}
            />

            <div className="min-w-0 lg:col-span-9">
              {selectedApp ? (
                <AppEditor
                  key={state.selectedEditorKey}
                  app={selectedApp}
                  catalog={catalog}
                  optionsBundles={optionsByAppId[selectedApp.id]}
                  onChangeApp={state.handleUpdateApp}
                  onChangeOptions={(bundles) =>
                    state.setOptionsByAppId((prev) => ({
                      ...prev,
                      [selectedApp.id]: bundles,
                    }))
                  }
                  onDownloadAppOptions={state.handleDownloadAppOptions}
                  onImportAppOptions={(appId, rawText) => {
                    try {
                      state.handleImportOptionsJson(rawText, appId);
                    } catch (error) {
                      notifyError(error, "Failed to import options.json");
                    }
                  }}
                  onRemoveApp={state.handleRemoveApp}
                  isConfigDirty={isConfigDirty}
                />
              ) : (
                <div className="rounded-2xl border border-dashed border-(--border-subtle) bg-(--bg-card) p-10 text-center text-sm text-(--text-tertiary)">
                  Select an app from the sidebar or add a new app to configure patches and APK
                  sources.
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === "sources" && (
          <SourcesBrowser
            catalog={catalog}
            apps={config.apps}
            onAddAppFromCatalog={state.handleAddAppFromCatalog}
            onImportOptionsJson={state.handleImportOptionsJson}
          />
        )}

        {activeTab === "global" && (
          <GlobalSettingsForm config={config} onChange={state.setConfig} />
        )}
      </main>

      <Footer theme={theme} />

      <Toaster theme={theme} position="bottom-right" richColors closeButton />

      {showAddAppModal && (
        <AddAppModal
          catalog={catalog}
          onSelectFromCatalog={state.handleAddAppFromCatalog}
          onAddBlankApp={state.handleAddCustomApp}
          onClose={() => setShowAddAppModal(false)}
        />
      )}
    </div>
  );
}

export default App;
