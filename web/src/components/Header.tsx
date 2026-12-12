import { useRef } from "react";
import { Archive, ChevronDown, Download, FileJson, FolderUp, Menu, Moon, Sun } from "lucide-react";
import type { ColorScheme } from "../lib/useTheme";

export type TabId = "apps" | "sources" | "global";

interface HeaderProps {
  theme: ColorScheme;
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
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
  onToggleTheme,
  onImportConfigOrZip,
  onImportCatalogFile,
  onExportConfigOnly,
  onExportZip,
}: HeaderProps) {
  const fileMenuPopoverRef = useRef<HTMLDivElement>(null);
  const navMenuPopoverRef = useRef<HTMLDivElement>(null);

  const hideFileMenu = () => {
    fileMenuPopoverRef.current?.hidePopover?.();
  };

  const hideNavMenu = () => {
    navMenuPopoverRef.current?.hidePopover?.();
  };

  return (
    <header className="sticky top-0 z-20 border-b border-(--border-subtle) bg-(--bg-glass) backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-2.5 sm:gap-x-4 sm:px-6 lg:py-3.5">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <div className="relative">
            <button
              id="nav-menu-trigger"
              type="button"
              popoverTarget="nav-menu-popover"
              aria-label="Open navigation menu"
              title="Navigation menu"
              className="inline-flex size-8 items-center justify-center rounded-full border border-(--border-subtle) bg-(--bg-card) text-(--text-secondary) transition hover:border-(--border-hover) hover:text-(--text-primary)"
            >
              <Menu className="size-4" />
            </button>

            <div
              id="nav-menu-popover"
              ref={navMenuPopoverRef}
              popover="auto"
              className="nav-menu-popover w-56 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-(--border-subtle) bg-(--bg-card) p-1.5 text-(--text-primary) shadow-xl"
            >
              <nav aria-label="Configurator sections" className="flex flex-col gap-0.5">
                {(
                  [
                    { id: "apps", label: "Apps & Patches" },
                    { id: "sources", label: "Sources & Catalog" },
                    { id: "global", label: "Global Settings" },
                  ] as const
                ).map(({ id, label }) => {
                  const isActive = activeTab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-current={isActive ? "page" : undefined}
                      onClick={() => {
                        onSelectTab(id);
                        hideNavMenu();
                      }}
                      className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-medium transition ${
                        isActive
                          ? "bg-(--brand-teal)/10 text-(--brand-teal)"
                          : "text-(--text-secondary) hover:bg-(--bg-hover) hover:text-(--text-primary)"
                      }`}
                    >
                      <span>{label}</span>
                      {isActive && <span className="size-1.5 rounded-full bg-(--brand-teal)" />}
                    </button>
                  );
                })}
              </nav>
            </div>
          </div>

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
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            id="theme-toggle"
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
            title={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
            className="inline-flex size-8 items-center justify-center rounded-full border border-(--border-subtle) bg-(--bg-card) text-(--text-secondary) transition hover:border-(--border-hover) hover:text-(--text-primary)"
          >
            {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </button>

          <div className="relative">
            <button
              id="file-menu-trigger"
              type="button"
              popoverTarget="file-menu-popover"
              aria-label="Import or export files"
              className="inline-flex h-8 items-center gap-1 rounded-full border border-(--border-subtle) bg-(--bg-card) px-2.5 text-xs font-medium text-(--text-secondary) transition hover:border-(--border-hover) hover:text-(--text-primary) sm:h-auto sm:gap-1.5 sm:px-3.5 sm:py-1.5"
            >
              <FileJson className="size-3.5" />
              <span className="hidden sm:inline">Import / Export</span>
              <ChevronDown className="size-3.5" />
            </button>

            <div
              id="file-menu-popover"
              ref={fileMenuPopoverRef}
              popover="auto"
              className="file-menu-popover w-72 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-(--border-subtle) bg-(--bg-card) p-1.5 text-(--text-primary) shadow-xl"
            >
              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg px-3 py-2 text-left transition focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-(--brand-teal) hover:bg-(--bg-hover)">
                <FileJson className="mt-0.5 size-4 shrink-0 text-(--brand-teal)" />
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
                    hideFileMenu();
                    onImportConfigOrZip(e);
                  }}
                  className="sr-only"
                />
              </label>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg px-3 py-2 text-left transition focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-(--brand-teal) hover:bg-(--bg-hover)">
                <FolderUp className="mt-0.5 size-4 shrink-0 text-(--brand-teal)" />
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
                    hideFileMenu();
                    onImportCatalogFile(e);
                  }}
                  className="sr-only"
                />
              </label>

              <div className="my-1 border-t border-(--border-subtle)" />

              <button
                type="button"
                onClick={() => {
                  hideFileMenu();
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
            </div>
          </div>

          <button
            id="export-zip-btn"
            type="button"
            onClick={onExportZip}
            className="inline-flex items-center gap-1.5 rounded-full bg-linear-to-r from-[#1E5AA8] to-[#00AFAE] px-3 py-1.5 text-xs font-semibold text-white transition hover:opacity-90 sm:px-4"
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
