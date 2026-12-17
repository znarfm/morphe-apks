# Performance, Deletions, Properties, and Invariants

This document records the audit work behind `scripts/properties.test.mjs`,
`scripts/shell-invariants.test.mjs`, and `web/src/test/properties.test.tsx`.

## Scope and explicit limits

- **100x faster:** No honest whole-repository 100x speedup exists without changing external
  behavior. The measurable hot-path optimization below is ~76-128x faster (warm median ~106x)
  for repeated app-compatible patch lookups on the real catalog, and the initial runtime load
  removes one sequential fetch waterfall.
- **Delete half the codebase:** The tracked source is small (~10k lines including tests/UI), and
  every major module is reachable from the documented builder, indexer, or web configurator.
  Deleting half would remove features or break contracts. No speculative deletion was done; only
  root-level simplifications and bug fixes landed.
- **Formal proofs:** Full mechanized proofs are out of scope for this repo. The invariants below
  are stated, given proof sketches or deterministic property checks, and every discovered
  counterexample found during this audit was fixed and pinned by a test.

## Measured performance change

`getCompatiblePatches(source, packageName)` is called repeatedly for the same catalog source and
package during editor renders and option merging. It now builds a per-source index once
(`WeakMap<CatalogSource, SourceIndex>`) and memoizes the deduped result per package string.

Measured on `catalog.json`, source `morphe-patches` (`277` patches), package `com.strava`,
`200,000` repeated lookups (Node 26, warm runs):

- naive filter scan: ~370-550 ms
- cached lookup: ~3.5-6.7 ms
- speedup: **~76-128x** (warm median ~106x)

`useConfigState` now starts `catalog.json` and `config.json` fetches concurrently instead of
awaiting them sequentially. Per-app options still depend on the config result.

## Implicit invariants and counterexamples

| Invariant | Status | Proof sketch / property test |
|---|---|---|
| `getCompatiblePatches(source, pkg)` returns unique patch names, including universal + app-specific duplicates and empty package names | Fixed counterexample | Source index dedupes by name with last-wins order; property test drives duplicate universal/app-specific catalog entries and repeated cache reads. Real catalog has duplicate names such as `Spoof signature` for Reddit. |
| `normalizeRepoSlug` is idempotent and strips `.git` even with a trailing slash | Fixed counterexample | Normalize order is trim, strip GitHub prefix, strip trailing slashes, strip `.git`; property test covers `https://github.com/o/r.git/`. |
| `validateCatalogSchema` returns error strings and never throws for arbitrary JSON | Fixed counterexample | Null source/app/patch entries previously threw `TypeError`. Validator now guards plain-object entries at every level; property test feeds 400 random JSON trees plus malformed fixtures. |
| `normalizeConfig` is idempotent, emits only valid enum values, and rejects non-object roots (including arrays) | Fixed counterexample | `isRecord` previously accepted arrays. Defaulting is field-wise idempotent; property test checks idempotence over 300 generated raw configs and invalid roots. |
| `buildOptionsForApp` includes catalog defaults, preserves existing overrides and extra patch keys, and is idempotent on patch data | Property verified | Option merge loops are deterministic maps; property test generates random catalogs and existing overrides and re-runs merge on its output. |
| `getIntersectedCompatibleVersions` is the intersection of non-empty source version lists, falling back only to the first non-empty source when disjoint | Property verified | Direct set-intersection definition; property test compares function output against an independent implementation over random source lists. |
| `aggregateCatalogApps` groups uniquely by package, preserves first app name/source entries, sorts by `appName`, and filters consistently | Property verified | Cache stores only the immutable grouping/sort result; property test checks grouping, sort order, query matching, and repeated-call equality. |
| `exportConfigZip` rejects same-path options conflicts, ignores only volatile `meta.updated_at`, and round-trips config/options | Fixed counterexample | Two apps sharing an options path could false-conflict when `updated_at` crossed a millisecond. Conflict comparison now canonicalizes away `updated_at`; property test covers conflicts and zip round-trips. |
| `exportConfigZip` never writes unsafe `javascript:` links for catalog URLs | Property verified | `toClickableUrl` accepts only `http(s)` or `owner/repo`; component test checks unsafe schemes render text, not links. |
| `OptionValueInput` unwraps catalog `{ label, value }` entries without `[object Object]` | Property verified | Component test selects a non-string option value and asserts the typed value is emitted. |
| `applySourceMutations` keeps ids/URLs unique, is idempotent, and removing by `owner/repo` cannot remove an unrelated source with a colliding derived id | Fixed counterexample | Removal matching now treats slash/URL inputs as URL/repo match and only adds normalized id for plain id inputs; property test includes collision and idempotence cases. |
| `normalizeSourceInput` is stable across shorthand, trailing slashes, and full GitHub URLs | Property verified | Property test asserts all three forms normalize to the same entry and re-normalizing is a fixed point. |
| `compareVersionsDesc` is a total preorder and orders stable releases before same-core prereleases | Property verified | Lexicographic segment comparison with numeric/non-numeric branches and stable-core precedence; property test checks reflexivity, antisymmetry, transitivity, and stable-before-prerelease. |
| `parsePossibleValue` round-trips every split `value (Label)` including nested parentheses | Property verified | Forward scan finds the outer label boundary; property test reparses 500 random strings and asserts equality when split. |
| `parseListPatches`/`parseListVersions` output always builds schema-valid catalogs with unique package lists and non-empty option keys/titles | Property verified | Parser state machine always flushes strings/arrays with deduped packages; property test feeds random line sequences and validates generated catalogs. |
| Truncated or structurally corrupt ZIP archives never yield a manifest; missing manifest yields `null` | Property verified | Bounds checks precede every `readUInt*`/slice; property test checks every truncation length `0..len-1` and corrupt offset/size fields. |
| `parseOptionsJson` returns a typed map for any valid JSON shape, empty map for absent input, and throws on malformed JSON | Property verified | Property test covers 300 random JSON values plus malformed fragments. |
| `mapWithConcurrency` preserves input order and never exceeds the concurrency limit | Property verified | Worker pool writes by original index; property test tracks active count and output order over random delays. |
| `fetchJson` does not retry malformed JSON or non-retryable 4xx, but retries 5xx | Property verified | Body reads occur inside the retryable block with `SyntaxError` rethrown; test asserts call counts for 200-malformed, 404, and 500-then-200. |
| `indexSingleSource` serializes `list-versions` and `options-create` when sharing a patches data dir | Property verified | Fake `java` test asserts exact step order and no overlapping lock marker. |
| `_req` serializes concurrent downloads, cleans temp files, and always removes its lock | Property verified | Fake `curl` integration test runs two concurrent downloads plus a failing download and checks one call/no lock/no temp residue. |
| `get_prebuilts` reuses cached artifacts when latest metadata fetch fails | Property verified | Stubbed `gh_req` failure test asserts cached `.mpp` and `.jar` paths are returned. |
| `build.sh --config-update` writes telemetry/validation to stderr and pure JSON config to stdout | Property verified | Subprocess property test parses stdout for 10 random valid configs and checks stderr contains validation. |
| `merge-release-state.sh` handles states with/without `apkFiles` and falls back to `apkFile` | Property verified | Temp git-repo integration test renders release notes for empty, missing, scalar, and list file states. |
| `module/utils.sh ch_desc` escapes `&`, `|`, and `\` in descriptions | Property verified | POSIX shell property test writes random descriptions containing sed metacharacters and checks `module.prop`. |
| GitHub token fallback uses `GH_TOKEN` first, then `GITHUB_TOKEN` | Property verified | Shell property test checks all four token combinations. |
| `get_app_patch_sources_json` always returns a non-empty list of normalized source/version/prerelease entries | Property verified | Subprocess property test covers single/multi-source app configs with missing optional fields. |

## Bugfix-to-property mapping

| Historical fix area | Commit(s) | Property coverage |
|---|---|---|
| Lazy web loading / initial load | `abee40b` | Existing `web/src/test/App.test.tsx`; concurrent catalog/config fetch in `useConfigState`. |
| Mobile overflow and layout fixes | `974e252`, `87e5f85` | Existing DOM/lint/build checks (not data properties). |
| Release notes missing `apkFiles` | `4cad0a0` | `merge-release-state.sh` subprocess property test. |
| GITHUB_TOKEN fallback | `0c46ec7` | Token precedence shell property test. |
| Indexer corrupt ZIP/JSON, body retry, serialized CLI steps | `38161b1` | ZIP truncation, `parseOptionsJson`, `fetchJson`, fake-java ordering property tests. |
| Shell locking, tokenization, cache selection, DPI parsing | `34ada1c` | `_req` lock integration, cached prebuilt fallback, token/source shell properties. |
| Release-state/workspace hardening | `90682eb` | `ch_desc` escaping property test and shell syntax check. |
| Web editor/state/archive fixes | `7e5e4ea`, `43ffb1a` | Config idempotence, option merge, baseline, archive conflict/round-trip, option-input properties. |
| Strava multi-source and dirty config export guard | `5702eaf` | Existing `App.test.tsx` dirty-export test plus source JSON and formatter properties. |
| Possible values `value (Label)` and pure config-update stdout | `36d0090` | `parsePossibleValue` round-trip and `build.sh --config-update` stdout property tests. |
| Split-bundle merge skip | `6d64271` | Existing shell/CI path; documented behavior covered by build validation. |
| `{ label, value }` option dropdown unwrapping | `f46e362` | `OptionValueInput` component property test. |
| URL scheme safety and accessible controls | `5c7b838` | Catalog URL link-scheme property test plus existing `/web` check. |
| Dynamic fork link default | `2b88c1b` | `detectRepoFromLocation`/`buildForkDispatchUrl` property tests. |
| Repo slug, config normalization, archive conflicts | `43ffb1a`, `7e5e4ea` | `normalizeRepoSlug` and archive canonical-conflict properties. |
