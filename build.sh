#!/usr/bin/env bash

set -euo pipefail
shopt -s nullglob

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=utils.sh
source "${SCRIPT_DIR}/utils.sh"

trap "abort" INT

usage() {
	cat <<EOF
Usage: $0 [options] [config.json]

Options:
  clean                  Remove temp/, build/, and build.md
  --validate [file]      Validate config.json and referenced options/*.json without downloading APKs
  --config-update [file] Check for app/patch/config updates against state.json (or build.md) and output filtered config JSON
  --app <id>             Build only the specified app id from config.json
  -h, --help             Show this help message
EOF
}

if [ "${1-}" = "clean" ]; then
	rm -rf "$TEMP_DIR" "$BUILD_DIR" build.md
	exit 0
fi

if [ "${1-}" = "-h" ] || [ "${1-}" = "--help" ]; then
	usage
	exit 0
fi

MODE="build"
CONFIG_FILE="config.json"
FILTER_APP_ID=""

while [ $# -gt 0 ]; do
	case "$1" in
		--validate)
			MODE="validate"
			shift
			;;
		--config-update)
			MODE="config-update"
			shift
			;;
		--app)
			[ $# -ge 2 ] || abort "--app requires an app id"
			FILTER_APP_ID="$2"
			shift 2
			;;
		-*)
			abort "Unknown option: $1"
			;;
		*)
			CONFIG_FILE="$1"
			shift
			;;
	esac
done

jq --version >/dev/null || abort "\`jq\` is not installed. install it with 'apt install jq' or equivalent"

vtf() {
	if ! isoneof "${1}" "true" "false"; then
		abort "ERROR: '${1}' is not a valid option for '${2}': only true or false is allowed"
	fi
}

validate_config() {
	local cfg_file=$1
	if [ ! -f "$cfg_file" ]; then
		abort "Could not find config file '$cfg_file'"
	fi
	if ! jq empty "$cfg_file" 2>/dev/null; then
		abort "Invalid JSON syntax in '$cfg_file'"
	fi

	local cfg_type
	cfg_type=$(jq -r 'type' "$cfg_file")
	if [ "$cfg_type" != "object" ]; then
		abort "Root of '$cfg_file' must be a JSON object"
	fi

	local enable_mod_upd comp_level
	enable_mod_upd=$(jq -r 'if has("enableModuleUpdate") then (.enableModuleUpdate | type) else "boolean" end' "$cfg_file")
	if [ "$enable_mod_upd" != "boolean" ]; then
		abort "enableModuleUpdate must be a boolean"
	fi

	if jq -e 'has("compressionLevel")' "$cfg_file" >/dev/null; then
		comp_level=$(jq -r '.compressionLevel' "$cfg_file")
		if ! [[ "$comp_level" =~ ^[0-9]+$ ]] || ((comp_level < 0 || comp_level > 9)); then
			abort "compressionLevel must be an integer between 0 and 9 (got '$comp_level')"
		fi
	fi

	for key in cliSource defaultPatchesSource; do
		if jq -e --arg k "$key" 'has($k)' "$cfg_file" >/dev/null; then
			local val_type val_str
			val_type=$(jq -r --arg k "$key" '.[$k] | type' "$cfg_file")
			val_str=$(jq -r --arg k "$key" '.[$k]' "$cfg_file")
			if [ "$val_type" != "string" ] || [ -z "$val_str" ]; then
				abort "$key must be a non-empty string"
			fi
		fi
	done

	if ! jq -e 'has("apps") and (.apps | type == "array")' "$cfg_file" >/dev/null; then
		abort "'$cfg_file' must contain an 'apps' array"
	fi

	local count i
	count=$(jq -r '.apps | length' "$cfg_file")
	declare -A seen_ids=()
	local enabled_count=0

	for ((i = 0; i < count; i++)); do
		local app_json app_id enabled build_mode arch include_stock prerelease opt_file
		app_json=$(jq -c ".apps[$i]" "$cfg_file")

		app_id=$(jq -r '.id // empty' <<<"$app_json")
		if [ -z "$app_id" ]; then
			abort "apps[$i] is missing required non-empty 'id'"
		fi
		if [[ -v seen_ids["$app_id"] ]]; then
			abort "Duplicate app id '$app_id' in '$cfg_file'"
		fi
		seen_ids["$app_id"]=1

		enabled=$(jq -r 'if has("enabled") then (.enabled | tostring) else "true" end' <<<"$app_json")
		vtf "$enabled" "apps[$i].enabled ($app_id)"
		if [ "$enabled" = "true" ]; then
			enabled_count=$((enabled_count + 1))
		fi

		if jq -e 'has("prerelease")' <<<"$app_json" >/dev/null; then
			prerelease=$(jq -r '.prerelease | tostring' <<<"$app_json")
			vtf "$prerelease" "apps[$i].prerelease ($app_id)"
		fi

		build_mode=$(jq -r '.buildMode // "apk"' <<<"$app_json")
		if ! isoneof "$build_mode" "apk" "module" "both"; then
			abort "Invalid buildMode '$build_mode' for '$app_id': only 'apk', 'module', or 'both' is allowed"
		fi

		arch=$(jq -r '.arch // "all"' <<<"$app_json")
		if ! isoneof "$arch" "arm64-v8a" "armeabi-v7a" "arm-v7a" "x86_64" "x86" "all" "both"; then
			abort "Invalid arch '$arch' for '$app_id'"
		fi

		include_stock=$(jq -r '.includeStock // "merged"' <<<"$app_json")
		if ! isoneof "$include_stock" "merged" "split" "disable"; then
			abort "Invalid includeStock '$include_stock' for '$app_id': only 'merged', 'split', or 'disable' is allowed"
		fi

		local has_src pkg_name_cfg
		has_src=$(jq -r '(.apkSources // {}) | to_entries | map(select((.key == "apkmirror" or .key == "uptodown" or .key == "archive" or .key == "github") and (.value | type == "string") and (.value | length > 0))) | length' <<<"$app_json")
		pkg_name_cfg=$(jq -r '.packageName // ""' <<<"$app_json")
		if [ "$has_src" -eq 0 ] && [ -z "$pkg_name_cfg" ]; then
			abort "App '$app_id' must define either packageName (for apkget fallback) or at least one non-empty URL in apkSources (apkmirror, uptodown, archive, github)"
		fi

		opt_file=$(jq -r '.optionsFile // empty' <<<"$app_json")
		if [ -n "$opt_file" ]; then
			if [ ! -f "$opt_file" ]; then
				abort "optionsFile '$opt_file' referenced by '$app_id' does not exist"
			fi
			if ! jq empty "$opt_file" 2>/dev/null; then
				abort "Invalid JSON syntax in optionsFile '$opt_file' for '$app_id'"
			fi
			local opt_type
			opt_type=$(jq -r 'type' "$opt_file")
			if [ "$opt_type" != "array" ] && [ "$opt_type" != "object" ]; then
				abort "optionsFile '$opt_file' for '$app_id' must be a JSON array or object"
			fi
		fi
	done

	if [ "$MODE" = "config-update" ]; then
		pr "Config '$cfg_file' is valid ($count apps total, $enabled_count enabled)" >&2
	else
		pr "Config '$cfg_file' is valid ($count apps total, $enabled_count enabled)"
	fi
}

validate_config "$CONFIG_FILE"

if [ "$MODE" = "validate" ]; then
	exit 0
fi

CONFIG_JSON=$(cat "$CONFIG_FILE")
COMPRESSION_LEVEL=$(jq -r '.compressionLevel // 9' <<<"$CONFIG_JSON")
DEF_PATCHES_VER=$(jq -r '.defaultPatchesVersion // "latest"' <<<"$CONFIG_JSON")
DEF_CLI_VER=$(jq -r '.cliVersion // "latest"' <<<"$CONFIG_JSON")
DEF_PATCHES_SRC=$(jq -r '.defaultPatchesSource // "MorpheApp/morphe-patches"' <<<"$CONFIG_JSON")
DEF_CLI_SRC=$(jq -r '.cliSource // "MorpheApp/morphe-desktop"' <<<"$CONFIG_JSON")
DEF_BRAND=$(jq -r '.defaultBrand // "Morphe"' <<<"$CONFIG_JSON")
ENABLE_MODULE_UPDATE=$(jq -r 'if has("enableModuleUpdate") then (.enableModuleUpdate | tostring) else "true" end' <<<"$CONFIG_JSON")

mkdir -p "$TEMP_DIR" "$BUILD_DIR"

if [ "$MODE" = "config-update" ]; then
	config_update "$CONFIG_JSON"
	exit 0
fi

run_java --version >/dev/null || abort "\`java\` (Java 21+) is not installed."
zip --version >/dev/null || abort "\`zip\` is not installed. install it with 'apt install zip' or equivalent"

set_prebuilts

: >build.md
echo '{"apps":{}}' >build-state.json
if [ "$ENABLE_MODULE_UPDATE" = "true" ] && [ -z "${GITHUB_REPOSITORY-}" ]; then
	pr "You are building locally. Module updates will not be enabled."
	ENABLE_MODULE_UPDATE=false
fi

rm -rf module/bin/*/tmp.*
for file in "$TEMP_DIR"/*/changelog.md; do
	[ -f "$file" ] && : >"$file"
done

APP_COUNT=$(jq -r '.apps | length' <<<"$CONFIG_JSON")
for ((i = 0; i < APP_COUNT; i++)); do
	APP_JSON=$(jq -c ".apps[$i]" <<<"$CONFIG_JSON")
	enabled=$(jq -r 'if has("enabled") then (.enabled | tostring) else "true" end' <<<"$APP_JSON")
	if [ "$enabled" = "false" ]; then continue; fi

	declare -A app_args=()
	app_id=$(jq -r '.id' <<<"$APP_JSON")
	if [ -n "$FILTER_APP_ID" ] && [ "$app_id" != "$FILTER_APP_ID" ]; then continue; fi
	cli_src=$(jq -r --arg d "$DEF_CLI_SRC" '.cliSource // $d' <<<"$APP_JSON")
	cli_ver=$(jq -r --arg d "$DEF_CLI_VER" '.cliVersion // $d' <<<"$APP_JSON")

	sources_json=$(get_app_patch_sources_json "$APP_JSON")
	src_count=$(jq -r 'length' <<<"$sources_json")
	patches_jars=()
	patches_srcs=()
	any_prerelease="false"
	cli_jar=""
	prebuilt_failed=false
	for ((s_idx = 0; s_idx < src_count; s_idx++)); do
		s_src=$(jq -r ".[$s_idx].source" <<<"$sources_json")
		s_ver=$(jq -r ".[$s_idx].version" <<<"$sources_json")
		s_pre=$(jq -r ".[$s_idx].prerelease | tostring" <<<"$sources_json")
		if [ "$s_pre" = "true" ]; then any_prerelease="true"; fi
		if ! PREBUILTS="$(get_prebuilts "$cli_src" "$cli_ver" "$s_src" "$s_ver" "$s_pre")"; then
			epr "Could not get prebuilts for '$app_id' ($s_src)"
			prebuilt_failed=true
			break
		fi
		read -r s_patches_jar s_cli_jar <<<"$PREBUILTS"
		patches_jars+=("$s_patches_jar")
		patches_srcs+=("$s_src")
		cli_jar="$s_cli_jar"
	done
	if [ "$prebuilt_failed" = true ]; then continue; fi

	patches_jar=$(IFS='|'; echo "${patches_jars[*]}")
	patches_src="${patches_srcs[0]}"
	prerelease="$any_prerelease"

	app_args[id]=$app_id
	app_args[cli]=$cli_jar
	app_args[ptjar]=$patches_jar
	app_args[prerelease]=$prerelease
	app_args[brand]=$(jq -r --arg d "$DEF_BRAND" '.brand // $d' <<<"$APP_JSON")
	app_args[version]=$(jq -r '.version // "auto"' <<<"$APP_JSON")
	app_args[app_name]=$(jq -r --arg d "$app_id" '.appName // $d' <<<"$APP_JSON")
	app_args[pkg_name]=$(jq -r '.packageName // ""' <<<"$APP_JSON")
	app_args[build_mode]=$(jq -r '.buildMode // "apk"' <<<"$APP_JSON")
	app_args[include_stock]=$(jq -r '.includeStock // "merged"' <<<"$APP_JSON")
	app_args[options_file]=$(jq -r '.optionsFile // ""' <<<"$APP_JSON")
	app_args[patcher_args]=$(jq -r '.patcherArgs // ""' <<<"$APP_JSON")
	app_args[dpi]=$(jq -r '.apkmirrorDpi // .dpi // ""' <<<"$APP_JSON")
	app_args[arch]=$(jq -r '.arch // "all"' <<<"$APP_JSON")
	[ "${app_args[arch]}" = "arm-v7a" ] && app_args[arch]="armeabi-v7a"

	app_id_f=${app_id,,}
	app_id_f=${app_id_f// /-}
	app_args[module_prop_name]=$(jq -r --arg d "${app_id_f}-morphe" '.modulePropName // $d' <<<"$APP_JSON")

	app_args[dl_from]=""
	for dl_from in "${DL_SRCS[@]}"; do
		dl_url=$(jq -r --arg s "$dl_from" '.apkSources[$s] // ""' <<<"$APP_JSON")
		if [ -n "$dl_url" ]; then
			dl_url=${dl_url%/}
			dl_url=${dl_url%download}
			dl_url=${dl_url%/}
			app_args[${dl_from}_dlurl]=$dl_url
			if [ -z "${app_args[dl_from]}" ]; then
				app_args[dl_from]=$dl_from
			fi
		else
			app_args[${dl_from}_dlurl]=""
		fi
	done

	LAST_BUILT_VERSION=""
	LAST_BUILT_FILE=""
	if [ "${app_args[arch]}" = "both" ]; then
		app_args[arch]="arm64-v8a"
		module_prop_name_b=${app_args[module_prop_name]}
		app_args[module_prop_name]="${module_prop_name_b}-arm64"
		build_morphe "$(declare -p app_args)"

		app_args[arch]="armeabi-v7a"
		app_args[module_prop_name]="${module_prop_name_b}-arm"
		build_morphe "$(declare -p app_args)"
	else
		arch_short="${ARCH_SHORT[${app_args[arch]}]:-}"
		if [ -n "$arch_short" ]; then
			app_args[module_prop_name]="${app_args[module_prop_name]}-${arch_short}"
		fi
		build_morphe "$(declare -p app_args)"
	fi

	if [ -n "$LAST_BUILT_VERSION" ]; then
		patches_tags_json="{}"
		patches_tag_built=""
		for ((s_idx = 0; s_idx < ${#patches_jars[@]}; s_idx++)); do
			s_tag="${patches_jars[$s_idx]##*/patches-}"
			s_tag="v${s_tag%.mpp}"
			if [ "$s_idx" -eq 0 ]; then patches_tag_built="$s_tag"; fi
			patches_tags_json=$(jq -c --arg s "${patches_srcs[$s_idx]}" --arg t "$s_tag" '.[$s] = $t' <<<"$patches_tags_json")
		done
		cfg_hash=$(app_config_hash "$CONFIG_JSON" "$APP_JSON")
		tmp_state=$(mktemp)
		jq \
			--arg id "$app_id" \
			--arg ps "$patches_src" \
			--arg pt "$patches_tag_built" \
			--argjson pts "$patches_tags_json" \
			--arg av "$LAST_BUILT_VERSION" \
			--arg ch "$cfg_hash" \
			--arg af "$LAST_BUILT_FILE" \
			--arg rt "${NEXT_VER_CODE:-}" \
			'.apps[$id] = { patchesSource: $ps, patchesTag: $pt, patchesTags: $pts, appVersion: $av, configHash: $ch, apkFile: $af, releaseTag: $rt }' \
			build-state.json >"$tmp_state"
		mv -f "$tmp_state" build-state.json
	fi
done

_clean_tmp
if [ -z "$(ls -A1 "${BUILD_DIR}")" ]; then abort "All builds failed."; fi

log "\nInstall [MicroG-RE](https://github.com/MorpheApp/MicroG-RE/) for non-root YouTube and YT Music APKs"
log "Use [zygisk-detach](https://github.com/j-hc/zygisk-detach) to detach YouTube and YT Music modules from Play Store"
log "\n[morphe-apks](https://github.com/${GITHUB_REPOSITORY:-MorpheApp/morphe-desktop})\n"
for cl in "$TEMP_DIR"/*/changelog.md; do
	[ -f "$cl" ] && log "$(cat "$cl")"
done

SKIPPED=$(cat "$TEMP_DIR/skipped" 2>/dev/null || :)
if [ -n "$SKIPPED" ]; then
	log "\nSkipped:"
	log "$SKIPPED"
fi

pr "Done"
