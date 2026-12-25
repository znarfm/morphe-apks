# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Self-hosters and forkers of `znarfm/morphe-apks` configuring automated Android APK and module builds (run via GitHub Actions or local `bash ./build.sh`). Their job is to select apps, choose patch sources and versions, toggle patches, edit typed patch options, and export valid `config.json` and `options/*.json` files without hand-editing JSON.

## Product Purpose

Provide a zero-backend web configurator for `morphe-apks` (`web/`, deployed to GitHub Pages). Success means users can browse the indexed patch catalog, customize an existing or fresh build configuration, and round-trip import/export `config.json` and `options/*.json` (individually or as `morphe-config.zip`) that pass `build.sh --validate config.json` cleanly.

## Positioning

Purpose-built directly against the repository's indexed Morphe catalog (`catalog.json`), `config.json`, and `options/*.json` schema (`CONFIG.md`), inspired by `rvmm-config-gen`. Unlike generic JSON editors, it understands Morphe patch bundles (`.mpp`), typed patch options, APK source fallbacks (APKMirror, Uptodown, Archive.org, GitHub, apkget), and root/non-root module outputs while remaining 100% static and client-side.

## Operating Context

- Used alongside a forked `znarfm/morphe-apks` repo, GitHub Actions workflows (`ci.yml`, `build.yml`, `index.yml`, `pages.yml`), and local `bash ./build.sh --validate config.json`.
- Companion documentation: `CONFIG.md`, root `README.md`, `web/README.md`, and upstream Morphe ecosystem (`morphe.software`, `MorpheApp/MicroG-RE`, `j-hc/zygisk-detach`).
- Typical flow: load defaults from repo JSON files (or import existing `config.json` / ZIP via the header **File** menu), browse patch sources, add/edit apps and patches, tweak typed options, then export updated files back into the repo.

## Capabilities and Constraints

- **100% static client-side:** No backend, no required environment variables, hosted on GitHub Pages via `.github/workflows/pages.yml`. Reads `catalog.json`, `config.json`, and `options/*.json` directly in the browser.
- **Strict schema fidelity:** Exports and imports must stay round-trip safe with `CONFIG.md` and pass `bash ./build.sh --validate config.json`.
- **Core workflows:** Browse catalog apps and patch bundles, add/remove/edit app entries and metadata, configure APK and patch sources, toggle patches, edit typed patch options, edit global settings, import/export `config.json`, `options/*.json`, and ZIP bundles (`morphe-config.zip`).
- **Toolchain:** Existing `web/` app uses React 19, TypeScript, Tailwind CSS v4, Vite+ (`vp`), Vitest, and `pnpm`.

## Brand Commitments

- Preserve existing Morphe brand assets (`web/public/morphe.svg`, `web/public/morphe_wordmark_light.svg`, `web/public/morphe_wordmark_dark.svg`, `web/public/apple-touch-icon.png`, `web/public/og-image.png`) and brand colors (binding constraint; teal accent and light/dark tokens already in `web/src/index.css`).
- Name: **Morphe APKs Configurator** for `znarfm/morphe-apks` / Morphe (`MorpheApp`) ecosystem.

## Evidence on Hand

- Live catalog and default config: `catalog.json`, `config.json`, `sources.json`, `options/`.
- Docs and metadata: `README.md`, `CONFIG.md`, `web/README.md`, `web/public/llms.txt`, `web/index.html`.
- Existing UI and tests: `web/src/` (components, lib, `App.tsx`, `index.css`, `test/`).
- No marketing testimonials, benchmarks, or pricing claims exist; do not fabricate them.

## Product Principles

- **Schema fidelity over convenience:** Generated JSON and ZIP exports must always match `CONFIG.md` and validate under `build.sh --validate`.
- **Zero-backend simplicity:** Keep everything client-side and static so any fork can host it on GitHub Pages with zero setup.
- **Catalog-driven clarity:** Surface real patch metadata, options, and compatibility straight from `catalog.json` rather than making users remember JSON keys or bundle names.
- **Safe round-trips:** Importing an existing config or ZIP must preserve user values and support clean export back to the repo.

## Accessibility & Inclusion

- Target **WCAG AA** compliance across contrast, keyboard navigation, focus visibility, form labeling, and interactive controls.
