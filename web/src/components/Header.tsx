import { Archive, Download, FileJson, FolderUp, Menu, Moon, Sun } from "lucide-react";
import type { ColorScheme } from "../lib/useTheme";
import { DropdownMenu } from "./DropdownMenu";

export type TabId = "apps" | "sources" | "global";

const NAV_TABS: ReadonlyArray<{ id: TabId; label: string }> = [
  { id: "apps", label: "Apps & Patches" },
  { id: "sources", label: "Sources & Catalog" },
  { id: "global", label: "Global Settings" },
];

interface HeaderProps {
  theme: ColorScheme;
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  onPrefetchTab: (tab: TabId) => void;
  onToggleTheme: () => void;
  onImportConfigOrZip: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onImportCatalogFile: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onExportConfigOnly: () => void;
  onExportZip: () => void;
}

export function Header({
  theme,
  activeTab,
  onSelectTab,
  onPrefetchTab,
  onToggleTheme,
  onImportConfigOrZip,
  onImportCatalogFile,
  onExportConfigOnly,
  onExportZip,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-20 border-b border-(--border-subtle) bg-(--bg-glass) backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-2.5 sm:gap-x-4 sm:px-6 lg:py-3.5">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <DropdownMenu
            className="md:hidden"
            triggerId="nav-menu-trigger"
            menuId="nav-menu-popover"
            ariaLabel="Open navigation menu"
            title="Navigation menu"
            showCaret={false}
            align="left"
            triggerClassName="inline-flex size-9 items-center justify-center rounded-full border border-(--border-subtle) bg-(--bg-card) text-(--text-secondary) transition hover:border-(--border-hover) hover:text-(--text-primary) sm:size-8"
            menuClassName="w-56"
            trigger={<Menu className="size-4" />}
          >
            {(close) => (
              <nav aria-label="Configurator sections" className="flex flex-col gap-0.5">
                {NAV_TABS.map(({ id, label }) => {
                  const isActive = activeTab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-current={isActive ? "page" : undefined}
                      onPointerEnter={() => onPrefetchTab(id)}
                      onFocus={() => onPrefetchTab(id)}
                      onClick={() => {
                        onSelectTab(id);
                        close();
                      }}
                      className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-medium transition ${
                        isActive
                          ? "bg-(--brand-teal)/10 text-(--brand-teal-ink)"
                          : "text-(--text-secondary) hover:bg-(--bg-hover) hover:text-(--text-primary)"
                      }`}
                    >
                      <span>{label}</span>
                      {isActive && <span className="size-1.5 rounded-full bg-(--brand-teal)" />}
                    </button>
                  );
                })}
              </nav>
            )}
          </DropdownMenu>

          <a
            href="https://morphe.software/"
            target="_blank"
            rel="noreferrer"
            title="Morphe official website"
            className="inline-flex shrink-0 items-center transition hover:opacity-85"
          >
            <img
              src={theme === "dark" ? "./morphe_wordmark_dark.svg" : "./morphe_wordmark_light.svg"}
              alt="Morphe"
              className="h-6 w-auto shrink-0 sm:h-8"
            />
          </a>
          <span className="hidden rounded-full border border-(--border-subtle) bg-(--bg-control) px-2.5 py-0.5 text-[11px] font-semibold tracking-wider text-(--text-tertiary) uppercase sm:inline-block">
            APKS
          </span>

          <nav
            aria-label="Configurator sections"
            className="ml-2 hidden items-center gap-1 md:flex"
          >
            {NAV_TABS.map(({ id, label }) => {
              const isActive = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-current={isActive ? "page" : undefined}
                  onPointerEnter={() => onPrefetchTab(id)}
                  onFocus={() => onPrefetchTab(id)}
                  onClick={() => onSelectTab(id)}
                  className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                    isActive
                      ? "bg-(--brand-teal)/12 text-(--brand-teal-ink)"
                      : "text-(--text-secondary) hover:bg-(--bg-hover) hover:text-(--text-primary)"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            id="theme-toggle"
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
            title={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
            className="inline-flex size-9 items-center justify-center rounded-full border border-(--border-subtle) bg-(--bg-card) text-(--text-secondary) transition hover:border-(--border-hover) hover:text-(--text-primary) sm:size-8"
          >
            {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </button>

          <DropdownMenu
            triggerId="file-menu-trigger"
            menuId="file-menu-popover"
            ariaLabel="Import or export files"
            align="right"
            triggerClassName="inline-flex h-9 items-center gap-1 rounded-full border border-(--border-subtle) bg-(--bg-card) px-2.5 text-xs font-medium text-(--text-secondary) transition hover:border-(--border-hover) hover:text-(--text-primary) sm:h-auto sm:gap-1.5 sm:px-3.5 sm:py-1.5"
            menuClassName="w-72"
            trigger={
              <>
                <FileJson className="size-3.5" />
                <span className="hidden sm:inline">Import / Export</span>
              </>
            }
          >
            {(close) => (
              <>
                <label className="flex cursor-pointer items-start gap-2.5 rounded-lg px-3 py-2 text-left transition focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-(--brand-teal-ink) hover:bg-(--bg-hover)">
                  <FileJson className="mt-0.5 size-4 shrink-0 text-(--brand-teal-ink)" />
                  <div>
                    <div className="text-xs font-medium text-(--text-primary)">
                      Import config / zip
                    </div>
                    <div className="text-[11px] text-(--text-tertiary)">
                      Load an existing config.json or morphe-config.zip
                    </div>
                  </div>
                  <input
                    type="file"
                    accept=".json,.zip,application/json,application/zip"
                    onChange={(e) => {
                      close();
                      onImportConfigOrZip(e);
                    }}
                    className="sr-only"
                  />
                </label>

                <label className="flex cursor-pointer items-start gap-2.5 rounded-lg px-3 py-2 text-left transition focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-(--brand-teal-ink) hover:bg-(--bg-hover)">
                  <FolderUp className="mt-0.5 size-4 shrink-0 text-(--brand-teal-ink)" />
                  <div>
                    <div className="text-xs font-medium text-(--text-primary)">
                      Import catalog.json
                    </div>
                    <div className="text-[11px] text-(--text-tertiary)">
                      Load a custom indexed patch catalog
                    </div>
                  </div>
                  <input
                    type="file"
                    accept=".json,application/json"
                    onChange={(e) => {
                      close();
                      onImportCatalogFile(e);
                    }}
                    className="sr-only"
                  />
                </label>

                <div className="my-1 border-t border-(--border-subtle)" />

                <button
                  type="button"
                  onClick={() => {
                    close();
                    onExportConfigOnly();
                  }}
                  className="flex w-full items-start gap-2.5 rounded-lg px-3 py-2 text-left transition hover:bg-(--bg-hover)"
                >
                  <Download className="mt-0.5 size-4 shrink-0 text-(--text-secondary)" />
                  <div>
                    <div className="text-xs font-medium text-(--text-primary)">
                      Download config.json
                    </div>
                    <div className="text-[11px] text-(--text-tertiary)">
                      Export config.json without options/*.json
                    </div>
                  </div>
                </button>
              </>
            )}
          </DropdownMenu>

          <button
            id="export-zip-btn"
            type="button"
            onClick={onExportZip}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-linear-to-r from-(--brand-cobalt) to-(--brand-gradient-end) px-3 py-1.5 text-xs font-semibold text-white transition hover:opacity-90 sm:h-auto sm:px-4"
          >
            <Archive className="size-3.5" />
            <span className="hidden sm:inline">Export morphe-config.zip</span>
            <span className="sm:hidden">Export</span>
          </button>
        </div>
      </div>
    </header>
  );
}
