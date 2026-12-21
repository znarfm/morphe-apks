#!/usr/bin/env bash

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

	local key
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

		local enabled_type
		enabled_type=$(jq -r 'if has("enabled") then (.enabled | type) else "boolean" end' <<<"$app_json")
		if [ "$enabled_type" != "boolean" ]; then
			abort "apps[$i].enabled ($app_id) must be a boolean"
		fi
		enabled=$(jq -r 'if has("enabled") then .enabled else true end' <<<"$app_json")
		if [ "$enabled" = "true" ]; then
			enabled_count=$((enabled_count + 1))
		fi

		if jq -e 'has("prerelease")' <<<"$app_json" >/dev/null; then
			local prerelease_type
			prerelease_type=$(jq -r '.prerelease | type' <<<"$app_json")
			if [ "$prerelease_type" != "boolean" ]; then
				abort "apps[$i].prerelease ($app_id) must be a boolean"
			fi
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

		if jq -e 'has("apkSources") and (.apkSources | type) != "object"' <<<"$app_json" >/dev/null; then
			abort "apkSources for '$app_id' must be an object"
		fi
		local bad_src
		bad_src=$(jq -r '
			first(
				(.apkSources // {})
				| to_entries[]
				| select(.key == "apkmirror" or .key == "uptodown" or .key == "archive" or .key == "github")
				| select(
					((.value | type) != "string" and .value != null)
					or ((.value | type) == "string" and (.value | length) > 0 and (.value | startswith("https://") | not))
				)
				| "\(.key)=\(.value)"
			) // empty
		' <<<"$app_json")
		if [ -n "$bad_src" ]; then
			abort "Invalid URL '$bad_src' for '$app_id' in apkSources: only https:// URLs are allowed"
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

	if [ "${MODE:-build}" = "config-update" ]; then
		pr "Config '$cfg_file' is valid ($count apps total, $enabled_count enabled)" >&2
	else
		pr "Config '$cfg_file' is valid ($count apps total, $enabled_count enabled)"
	fi
}
