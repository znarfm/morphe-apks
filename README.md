# morphe-apks

Automated Morphe APK/module builder. Fetches stock APKs (APKMirror, Uptodown, Archive.org, GitHub, apkget fallback), merges splits with APKEditor, patches via `morphe-desktop` CLI + `.mpp` bundles. Web configurator in [web/](web/README.md), live at [znarfm.github.io/morphe-apks](https://znarfm.github.io/morphe-apks/).

## Quickstart

Deps: `bash`, `jq`, `curl`, `zip`, `unzip`, Java 21+ (optional: `node`, `pnpm`).

```bash
bash ./build.sh --validate config.json  # validate config + options
bash ./build.sh                         # build enabled apps -> build/
bash ./build.sh --app <id>              # build one app
bash ./build.sh clean                   # remove temp/, build/, build.md
```

Config: `config.json` + `options/*.json`, schema in [CONFIG.md](CONFIG.md). Flags: `--validate`, `--config-update [file]`, `--app <id>`, `clean`, `-h`.

Env: `GH_TOKEN`/`GITHUB_TOKEN` (GitHub API), `GITHUB_REPOSITORY`/`GH_REPO` (module updates), `MORPHE_JAR` (local CLI jar for indexer).

Indexer: `node scripts/index-patches.mjs` builds [catalog.json](catalog.json) from [sources.json](sources.json) (supports `--add-source`, `--remove-source`, `--prerelease`).

Workflows: `ci.yml` (daily update check), `build.yml` (build + release + `update` branch), `index.yml` (catalog), `pages.yml` (web deploy).

## Checks

```bash
bash -n build.sh utils.sh lib/*.sh lib/sources/*.sh scripts/merge-release-state.sh
bash ./build.sh --validate config.json
node --test scripts/index-patches.test.mjs
pnpm --dir web install --frozen-lockfile
pnpm --dir web exec vp check && pnpm --dir web test && pnpm --dir web build
```

Notes: non-root YouTube/YT Music needs [MicroG-RE](https://github.com/MorpheApp/MicroG-RE); root modules detach with [zygisk-detach](https://github.com/j-hc/zygisk-detach).
