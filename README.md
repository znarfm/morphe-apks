# morphe-apks

Automated builder for [Morphe](https://morphe.software) (`MorpheApp`) patched Android APKs and Magisk/KernelSU modules, inspired by [j-hc/revanced-magisk-module](https://github.com/j-hc/revanced-magisk-module). It fetches stock APKs from APKMirror, Uptodown, Archive.org, or GitHub, merges split bundles with APKEditor when needed, and patches them with `morphe-desktop` CLI and `.mpp` patch bundles. A static [Web UI configurator](web/README.md) is included for editing `config.json` and per-app `options/*.json` files visually. It is deployed to GitHub Pages at [https://znarfm.github.io/morphe-apks/](https://znarfm.github.io/morphe-apks/), but it includes my own configs.

## Quickstart

### Prerequisites
- `bash`, `jq`, `curl`, `zip`, `unzip`
- `java` (Java 21+, required by `morphe-desktop` CLI)
- Optional: `node` (for running [scripts/index-patches.mjs](scripts/index-patches.mjs)) and `pnpm` (for [web/](web/))

### Run locally
```bash
# 1. Validate config.json and options/*.json (dry run, no downloads)
bash ./build.sh --validate config.json

# 2. Build all enabled apps into build/
bash ./build.sh

# 3. Clean temporary files and build outputs
bash ./build.sh clean
```

## Usage & Configuration

Configuration lives in [config.json](config.json) and per-app patch option files under [options/](options/). See [CONFIG.md](CONFIG.md) for the full schema.

### Build script flags (`build.sh`)
- `bash ./build.sh [config.json]` — build all enabled apps from the given config (defaults to `config.json`).
- `bash ./build.sh --validate [config.json]` — validate JSON syntax, required fields, and referenced `options/*.json`.
- `bash ./build.sh --config-update [config.json]` — check patch updates against `build.md` and output a filtered config JSON.
- `bash ./build.sh clean` — remove `temp/`, `build/`, and `build.md`.

### Patch indexer (`scripts/index-patches.mjs`)
Indexes Morphe patch sources from [sources.json](sources.json) into [catalog.json](catalog.json) (consumed by the Web UI):
```bash
node scripts/index-patches.mjs [--sources sources.json] [--out catalog.json] [--jar path.jar] [--add-source url] [--remove-source id|url] [--prerelease]
```

### Environment variables
- `GH_TOKEN` — optional GitHub token used by `utils.sh` to avoid GitHub API rate limits.
- `GITHUB_REPOSITORY` / `GH_REPO` — repository slug (`owner/repo`), required when `enableModuleUpdate` is `true` in `config.json`.
- `GITHUB_TOKEN` — optional GitHub token used by `scripts/index-patches.mjs` for GitHub API requests.
- `MORPHE_JAR` — optional path to a local `morphe-desktop-*-all.jar` for `scripts/index-patches.mjs`.

### GitHub Actions workflows
- [.github/workflows/ci.yml](.github/workflows/ci.yml) — daily scheduled check for patch updates that triggers builds.
- [.github/workflows/build.yml](.github/workflows/build.yml) — builds APKs/modules, publishes GitHub Releases, and updates the `update` branch.
- [.github/workflows/index.yml](.github/workflows/index.yml) — refreshes [catalog.json](catalog.json) from [sources.json](sources.json).
- [.github/workflows/pages.yml](.github/workflows/pages.yml) — builds and deploys [web/](web/) to GitHub Pages.

### Notes
- Non-root YouTube / YT Music builds require [MicroG-RE](https://github.com/MorpheApp/MicroG-RE).
- Root modules can be detached from Play Store updates with [zygisk-detach](https://github.com/j-hc/zygisk-detach).

## Project Structure & Maintenance

```text
.
├── build.sh                 # Main build, validation, and config-update entry point
├── utils.sh                 # APK downloaders, APKEditor merge, patching, and module packaging
├── config.json              # App and build configuration (documented in CONFIG.md)
├── options/                 # Per-app Morphe patch options JSON files
├── sources.json             # Patch bundle sources for the indexer
├── catalog.json             # Generated patch catalog consumed by web/
├── scripts/                 # Patch catalog indexer (index-patches.mjs) and tests
├── module/                  # Magisk/KernelSU module template
├── ksu_profile/             # KernelSU profile helper source
├── bin/                     # Prebuilt architecture-specific tools
└── web/                     # Static React/Vite configurator UI (see web/README.md)
```

### Testing & checks
```bash
# Shell syntax check & config validation
bash -n build.sh utils.sh module/action.sh module/customize.sh
bash ./build.sh --validate config.json

# Patch indexer unit tests
node --test scripts/index-patches.test.mjs

# Web UI tests, lint, format, and build
pnpm --dir web test
pnpm --dir web exec vp lint
pnpm --dir web exec vp fmt --check
pnpm --dir web build
```

### Contributing & Help
- Issues and pull requests are welcome on [GitHub](https://github.com/znarfm/morphe-apks).
- For upstream Morphe patches and support, see [MorpheApp](https://github.com/MorpheApp) and [morphe.software](https://morphe.software).
