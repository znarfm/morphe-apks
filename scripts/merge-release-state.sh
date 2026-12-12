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

for sf in artifacts/state-*.json; do
  tmp_state=$(mktemp)
  jq -s --arg tag "$TAG" '
    .[0].apps * (.[1].apps | with_entries(.value.releaseTag = (if (.value.releaseTag // "") != "" then .value.releaseTag else $tag end)))
    | { apps: . }
  ' merged-state.json "$sf" > "$tmp_state"
  mv -f "$tmp_state" merged-state.json
done

# Prune apps removed or disabled in config.json
tmp_state=$(mktemp)
jq --slurpfile cfg config.json '
  ($cfg[0].apps | map(select((.enabled // true) == true) | .id)) as $active
  | .apps |= with_entries(select(.key as $k | $active | index($k) != null))
' merged-state.json > "$tmp_state"
mv -f "$tmp_state" merged-state.json

ZIPS=(artifacts/*.zip)
{
  echo "### Built Apps"
  echo "| App | Version | Patches |"
  echo "| --- | --- | --- |"
  jq -r --arg repo "$RELEASE_REPO" '
    .apps | to_entries | sort_by(.key)[] |
    (if (.value.apkFile // "") != "" and (.value.releaseTag // "") != "" then
      "[**\(.key)**](https://github.com/\($repo)/releases/download/\(.value.releaseTag)/\(.value.apkFile))"
    else
      "**\(.key)**"
    end) as $app_link |
    "| \($app_link) | `\(.value.appVersion)` | `\(.value.patchesSource)` [`\(.value.patchesTag)`](https://github.com/\(.value.patchesSource)/releases/tag/\(.value.patchesTag)) |"
  ' merged-state.json

  echo ""
  awk '
    /^CLI:/ {
      c = $0; sub(/[[:space:]]+$/, "", c)
      if (!seen[c]++) print c "  "
    }
  ' artifacts/build-*.md

  echo ""
  echo "---"
  echo "Install [MicroG-RE](https://github.com/MorpheApp/MicroG-RE/) for non-root YouTube and YT Music APKs  "
  if [ "${#ZIPS[@]}" -gt 0 ]; then
    echo "Use [zygisk-detach](https://github.com/j-hc/zygisk-detach) to detach YouTube and YT Music modules from Play Store  "
  fi
  echo "Built with [morphe-apks](https://github.com/${GITHUB_REPOSITORY})"
} > build.md

cp -f merged-state.json merged-state.tmp
rm -f merged-state.json

DELIM="$(openssl rand -hex 8)"
echo "BUILD_LOG<<${DELIM}" >> "$GITHUB_OUTPUT"
cat build.md >> "$GITHUB_OUTPUT"
echo "${DELIM}" >> "$GITHUB_OUTPUT"
cp -f build.md build.tmp
