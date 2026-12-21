#!/usr/bin/env bash
set -euo pipefail

shopt -s nullglob
FILES=(artifacts/*.apk artifacts/*.zip)
if [ "${#FILES[@]}" -eq 0 ]; then
  echo "::error::No built APK or module files found."
  exit 1
fi

git show origin/update:state.json > merged-state.json 2>/dev/null || echo '{"apps":{}}' > merged-state.json
if ! jq -e '.apps | type == "object"' merged-state.json >/dev/null 2>&1; then
  echo '{"apps":{}}' > merged-state.json
fi
# Snapshot of the previous release state, used for the "Updates" section
cp -f merged-state.json prev-state.json

for sf in artifacts/state-*.json; do
  tmp_state=$(mktemp)
  jq -s --arg tag "$TAG" '
    .[0].apps * (.[1].apps | with_entries(.value.releaseTag = (if (.value.releaseTag // "") != "" then .value.releaseTag else $tag end)))
    | { apps: . }
  ' merged-state.json "$sf" > "$tmp_state"
  mv -f "$tmp_state" merged-state.json
done

# Drop planned apps that produced no state artifact so failed builds retry next run
if [ -n "${PLANNED_APP_IDS:-}" ] && jq -e 'type == "array" and all(.[]; type == "string")' >/dev/null 2>&1 <<<"$PLANNED_APP_IDS"; then
  STATE_FILES=(artifacts/state-*.json)
  if [ "${#STATE_FILES[@]}" -gt 0 ]; then
    PRODUCED_APP_IDS=$(jq -s '[.[] | (.apps // {}) | keys[]] | unique' "${STATE_FILES[@]}")
  else
    PRODUCED_APP_IDS='[]'
  fi
  tmp_state=$(mktemp)
  jq --argjson planned "$PLANNED_APP_IDS" --argjson produced "$PRODUCED_APP_IDS" '
    .apps |= with_entries(.key as $k | select(($planned | index($k)) == null or ($produced | index($k)) != null))
  ' merged-state.json > "$tmp_state"
  mv -f "$tmp_state" merged-state.json
fi

# Prune apps removed or disabled in config.json
tmp_state=$(mktemp)
jq --slurpfile cfg config.json '
  ($cfg[0].apps | map(select((.enabled // true) == true) | .id)) as $active
  | .apps |= with_entries(select(.key as $k | $active | index($k) != null))
' merged-state.json > "$tmp_state"
mv -f "$tmp_state" merged-state.json

ZIPS=(artifacts/*.zip)
{
  echo "## Build ${TAG} · $(date -u +%Y-%m-%d)"
  echo ""

  UPDATES=$(jq -r --arg tag "$TAG" --slurpfile prev prev-state.json '
    .apps | to_entries | sort_by(.key)[]
    | select(.value.releaseTag == $tag)
    | .key as $k | .value as $n | ($prev[0].apps[$k] // null) as $o
    | if $o == null then "- 🆕 **\($k)** `\($n.appVersion)` (new)"
      else
        [ (if $o.appVersion != $n.appVersion then "app `\($o.appVersion)` → `\($n.appVersion)`" else empty end),
          (if $o.patchesTag != $n.patchesTag then "patches `\($o.patchesTag)` → `\($n.patchesTag)`" else empty end) ] as $c
        | "- 🆕 **\($k)**: " + (if ($c | length) > 0 then ($c | join(", ")) else "rebuilt (config/options changed)" end)
      end
  ' merged-state.json)
  if [ -n "$UPDATES" ]; then
    echo "### Updates"
    echo "$UPDATES"
    echo ""
  fi

  echo "### Built Apps"
  echo "🆕 = built in this release. Other apps are carried over from earlier releases (no update)."
  echo ""
  echo "| App | Version | Downloads | Patches |"
  echo "| --- | --- | --- | --- |"
  jq -r --arg repo "$RELEASE_REPO" --arg tag "$TAG" '
    .apps | to_entries | sort_by(.key)[] |
    (.value.releaseTag // "") as $rt |
    (if $rt == $tag then "🆕 " else "" end) as $mark |
    (.value as $v | ($v.apkFiles // []) | if length > 0 then . elif ($v.apkFile // "") != "" then [$v.apkFile] else [] end) as $files |
    (if $rt != "" and ($files | length) > 0 then
      ($files | map("[\(if endswith(".zip") then "module" else "apk" end)](https://github.com/\($repo)/releases/download/\($rt)/\(.))") | join(" · "))
    else "-" end) as $dl |
    "| \($mark)**\(.key)** | `\(.value.appVersion)` | \($dl) | `\(.value.patchesSource)` [`\(.value.patchesTag)`](https://github.com/\(.value.patchesSource)/releases/tag/\(.value.patchesTag)) |"
  ' merged-state.json

  echo ""
  awk '
    /^CLI:/ {
      c = $0; sub(/[[:space:]]+$/, "", c)
      if (!seen[c]++) print c "  "
    }
  ' artifacts/build-*.md

  echo ""
  echo "### Install"
  echo "- **Non-root:** install the \`.apk\`. YouTube and YT Music also need [MicroG-RE](https://github.com/MorpheApp/MicroG-RE/)."
  if [ "${#ZIPS[@]}" -gt 0 ]; then
    echo "- **Root:** flash the module \`.zip\` in Magisk or KernelSU. Use [zygisk-detach](https://github.com/j-hc/zygisk-detach) to detach YouTube and YT Music modules from Play Store."
  fi
  echo ""
  echo "<details><summary>SHA-256 checksums (this release)</summary>"
  echo ""
  echo '```'
  (cd artifacts && sha256sum *.apk *.zip 2>/dev/null)
  echo '```'
  echo "</details>"
  echo ""
  echo "---"
  RUN_URL="${GITHUB_SERVER_URL:-https://github.com}/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID:-}"
  echo "[Workflow run](${RUN_URL}) · Built with [morphe-apks](https://github.com/${GITHUB_REPOSITORY})"
} > build.md

cp -f merged-state.json merged-state.tmp
rm -f merged-state.json prev-state.json

DELIM="$(openssl rand -hex 8)"
echo "BUILD_LOG<<${DELIM}" >> "$GITHUB_OUTPUT"
cat build.md >> "$GITHUB_OUTPUT"
echo "${DELIM}" >> "$GITHUB_OUTPUT"
cp -f build.md build.tmp
