# morphe-apks

Automated builder for Morphe-patched Android APKs and Magisk/KernelSU modules using `morphe-desktop` CLI (`MorpheApp/morphe-desktop`) and `.mpp` patch bundles.

## Features
- Downloads stock APKs/bundles from **APKMirror**, **Uptodown**, **Archive.org**, or **GitHub** (merging split APKs via APKEditor when needed).
- Patches using `morphe-desktop-*-all.jar` (Java 21+) with per-app `options/<app>.json` files.
- Builds non-root APKs (`--striplibs`) and/or root Magisk/KernelSU modules (`--mount`).
- JSON configuration (`config.json` + `options/*.json`) with `--validate` dry-run mode and a static Web UI configurator (`web/`).
- Automated GitHub Actions workflows:
  - `.github/workflows/ci.yml`: Daily check for patch updates and triggers builds.
  - `.github/workflows/build.yml`: Builds APKs/modules, publishes GitHub Releases, and updates `update` branch metadata.
  - `.github/workflows/index.yml`: Indexes Morphe patch sources into `catalog.json`.
  - `.github/workflows/pages.yml`: Deploys the Web UI configurator to GitHub Pages.

## Prerequisites
- `bash`
- `jq`
- `java` (Java 21+)
- `zip` and `unzip`
- `curl`

## Quick Start
1. Validate your configuration:
   ```bash
   bash ./build.sh --validate config.json
   ```
2. Build all enabled apps:
   ```bash
   bash ./build.sh
   ```
3. Clean build artifacts:
   ```bash
   bash ./build.sh clean
   ```

See [CONFIG.md](CONFIG.md) for full `config.json` and `options/*.json` documentation.

## Root Module Notes
- For non-root YouTube / YT Music APKs, install [MicroG-RE](https://github.com/MorpheApp/MicroG-RE/).
- For root modules, use [zygisk-detach](https://github.com/j-hc/zygisk-detach) to detach apps from Play Store updates.
