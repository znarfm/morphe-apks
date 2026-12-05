# morphe-apks Web Configurator

Static React + Vite (`vite-plus`) web UI for configuring [morphe-apks](../README.md) without hand-editing JSON. It loads the indexed Morphe patch catalog ([../catalog.json](../catalog.json)) so you can browse patch sources, pick apps, toggle patches, edit patch options, and export `config.json` plus `options/*.json` (individually or as a ZIP bundle). Built for the [Morphe](https://morphe.software) (`MorpheApp`) ecosystem. Website is inspired by [rvmm-config-gen](https://github.com/j-hc/rvmm-config-gen).

## Quickstart

### Prerequisites

- Node.js (LTS)
- `pnpm` (`12.26.0`, declared in [package.json](package.json))

### Install & run

```bash
cd web
pnpm install
pnpm dev
```

## Usage & Configuration

- **Catalog & sources**: Reads [../catalog.json](../catalog.json) (and [../config.json](../config.json) / [../options/](../options/) as defaults) to populate available apps, patch bundles, and typed patch options.
- **Import / Export**: Use the header **File** menu to import an existing `config.json` or ZIP bundle, and export updated `config.json` and `options/*.json` files.
- **No required environment variables**: Runs entirely client-side as a static site; deployed to GitHub Pages via [../.github/workflows/pages.yml](../.github/workflows/pages.yml).

### npm scripts ([package.json](package.json))

- `pnpm dev` — start Vite dev server (`vp dev`).
- `pnpm build` — typecheck (`tsc -b`) and build production bundle into `dist/` (`vp build`).
- `pnpm preview` — preview the production build locally (`vp preview`).
- `pnpm test` — run Vitest suite once (`vp test run`).
- `pnpm test:watch` — run Vitest in watch mode (`vp test`).

## Project Structure & Maintenance

```text
web/
├── index.html               # HTML shell, theme bootstrap, favicon
├── public/                  # Static assets (morphe.svg, wordmarks)
├── vite.config.ts           # Vite, Tailwind v4, oxlint, and oxfmt config
├── vitest.config.ts         # Vitest + jsdom test configuration
└── src/
    ├── App.tsx              # Main layout, navigation, File menu, theme toggle
    ├── index.css            # Tailwind v4 setup and light-dark() design tokens
    ├── types.ts             # Config and catalog TypeScript types
    ├── components/          # AppEditor, AddAppModal, SourcesBrowser, GlobalSettingsForm, JsonPreview, Footer
    ├── lib/                 # catalogHelpers.ts, configIO.ts (ZIP/JSON I/O), icons.ts
    └── test/                # App.test.tsx and test setup
```

### Testing, linting & formatting

```bash
pnpm --dir web test
pnpm --dir web exec vp lint
pnpm --dir web exec vp fmt --check
pnpm --dir web build
```

### Contributing & Help

- Report bugs or open PRs in [znarfm/morphe-apks](https://github.com/znarfm/morphe-apks).
- Upstream Morphe documentation and community links are available at [morphe.software](https://morphe.software).
