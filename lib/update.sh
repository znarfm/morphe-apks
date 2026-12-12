#!/usr/bin/env bash

app_config_hash() {
	local config_json=$1 app_json=$2
	local opt_file opt_content=""
	opt_file=$(jq -r '.optionsFile // empty' <<<"$app_json")
	if [ -n "$opt_file" ] && [ -f "$opt_file" ]; then
		opt_content=$(cat "$opt_file")
	fi
	jq -cS \
		--argjson app "$app_json" \
		--arg opt "$opt_content" \
		'{
			global: {
				compressionLevel: (.compressionLevel // 9),
				cliSource: (.cliSource // "MorpheApp/morphe-desktop"),
				cliVersion: (.cliVersion // "latest"),
				defaultPatchesSource: (.defaultPatchesSource // "MorpheApp/morphe-patches"),
				defaultPatchesVersion: (.defaultPatchesVersion // "latest"),
				defaultBrand: (.defaultBrand // "Morphe"),
				enableModuleUpdate: (if has("enableModuleUpdate") then .enableModuleUpdate else true end)
			},
			app: $app,
			options: $opt
		}' <<<"$config_json" | sha256sum | awk '{print $1}'
}

resolve_latest_stock_ver() {
	local app_json=$1
	local dl_from dl_url pkgvers ver=""
	for dl_from in "${DL_SRCS[@]}"; do
		dl_url=$(jq -r --arg s "$dl_from" '.apkSources[$s] // ""' <<<"$app_json")
		if [ -z "$dl_url" ]; then continue; fi
		dl_url=${dl_url%/}
		dl_url=${dl_url%download}
		dl_url=${dl_url%/}
		if get_"${dl_from}"_resp "$dl_url" >/dev/null 2>&1; then
			pkgvers=$(get_"${dl_from}"_vers 2>/dev/null || true)
			if [ -n "$pkgvers" ]; then
				ver=$(get_highest_ver <<<"$pkgvers" || head -1 <<<"$pkgvers")
				if [ -n "$ver" ]; then
					echo "$ver"
					return 0
				fi
			fi
		fi
	done
	local pkg_name
	pkg_name=$(jq -r '.packageName // ""' <<<"$app_json")
	if [ -n "$pkg_name" ]; then
		pkgvers=$(apkget_list_vers "$pkg_name" 2>/dev/null || true)
		if [ -n "$pkgvers" ]; then
			ver=$(get_highest_ver <<<"$pkgvers" || head -1 <<<"$pkgvers")
			if [ -n "$ver" ]; then
				echo "$ver"
				return 0
			fi
		fi
	fi
	return 1
}

config_update() {
	local config_json=$1
	local state_file="state.json"
	local has_state=false
	if [ -f "$state_file" ] && jq -e '.apps | type == "object"' "$state_file" >/dev/null 2>&1; then
		has_state=true
	elif [ ! -f build.md ]; then
		echo "$config_json"
		return 0
	fi

	declare -A source_tags
	: >"$TEMP_DIR/skipped"
	local upped=()
	local prcfg=false
	local count i app_json app_id enabled patches_src patches_ver pre rv_rel last_patches tag_name asset_name

	count=$(jq -r '.apps | length' <<<"$config_json")
	for ((i = 0; i < count; i++)); do
		app_json=$(jq -c ".apps[$i]" <<<"$config_json")
		enabled=$(jq -r 'if has("enabled") then (.enabled | tostring) else "true" end' <<<"$app_json")
		if [ "$enabled" = "false" ]; then continue; fi
		app_id=$(jq -r '.id' <<<"$app_json")
		local sources_json src_count s_idx cur_tags_json="{}" primary_src="" primary_tag="" fetch_failed=false
		sources_json=$(get_app_patch_sources_json "$app_json")
		src_count=$(jq -r 'length' <<<"$sources_json")

		for ((s_idx = 0; s_idx < src_count; s_idx++)); do
			patches_src=$(jq -r ".[$s_idx].source" <<<"$sources_json")
			patches_ver=$(jq -r ".[$s_idx].version" <<<"$sources_json")
			pre=$(jq -r ".[$s_idx].prerelease | tostring" <<<"$sources_json")

			local key="${patches_src}/${patches_ver}/${pre}"
			if [[ -v source_tags["$key"] ]]; then
				tag_name="${source_tags["$key"]}"
			else
				rv_rel="https://api.github.com/repos/${patches_src}/releases"
				if [ "$patches_ver" = "dev" ] || { [ "$patches_ver" = "latest" ] && [ "$pre" = "true" ]; }; then
					local rels_resp resolved_ver
					rels_resp=$(gh_req "$rv_rel" -) || { fetch_failed=true; break; }
					resolved_ver=$(jq -e -r '.[] | .tag_name' <<<"$rels_resp" | get_highest_ver) || { fetch_failed=true; break; }
					last_patches=$(jq -e --arg t "$resolved_ver" '[.[] | select(.tag_name == $t)] | .[0]' <<<"$rels_resp") || { fetch_failed=true; break; }
				elif [ "$patches_ver" = "latest" ]; then
					last_patches=$(gh_req "$rv_rel/latest" -) || { fetch_failed=true; break; }
				else
					last_patches=$(gh_req "$rv_rel/tags/${patches_ver}" -) || { fetch_failed=true; break; }
				fi
				tag_name=$(jq -e -r '.tag_name' <<<"$last_patches") || abort "config_update error: No tag name"
				if ! asset_name=$(jq -e -r '.assets[] | select(.name | endswith(".mpp")) | .name' <<<"$last_patches" | head -1); then
					abort "config_update error: No .mpp asset in '$patches_src' ($tag_name)"
				fi
				if [ -z "$asset_name" ]; then fetch_failed=true; break; fi
				source_tags["$key"]="$tag_name"
			fi

			if [ "$s_idx" -eq 0 ]; then
				primary_src="$patches_src"
				primary_tag="$tag_name"
			fi
			cur_tags_json=$(jq -c --arg s "$patches_src" --arg t "$tag_name" '.[$s] = $t' <<<"$cur_tags_json")
		done
		if [ "$fetch_failed" = true ]; then continue; fi
		patches_src="$primary_src"
		tag_name="$primary_tag"

		local needs_build=false
		local reason=""
		if [ "$has_state" = true ]; then
			local prev_entry prev_tag prev_hash prev_ver cur_hash ver_mode latest_stock
			prev_entry=$(jq -c --arg id "$app_id" '.apps[$id] // empty' "$state_file")
			cur_hash=$(app_config_hash "$config_json" "$app_json")
			if [ -z "$prev_entry" ]; then
				needs_build=true
				reason="new app"
			else
				prev_tag=$(jq -r '.patchesTag // ""' <<<"$prev_entry")
				prev_hash=$(jq -r '.configHash // ""' <<<"$prev_entry")
				prev_ver=$(jq -r '.appVersion // ""' <<<"$prev_entry")
				local tag_changed=false
				if [ "$prev_hash" != "$cur_hash" ]; then
					needs_build=true
					reason="config/options changed"
				else
					for ((s_idx = 0; s_idx < src_count; s_idx++)); do
						local s_name s_cur_tag s_prev_tag
						s_name=$(jq -r ".[$s_idx].source" <<<"$sources_json")
						s_cur_tag=$(jq -r --arg s "$s_name" '.[$s] // ""' <<<"$cur_tags_json")
						s_prev_tag=$(jq -r --arg s "$s_name" '.patchesTags[$s] // empty' <<<"$prev_entry")
						if [ -z "$s_prev_tag" ] && [ "$s_idx" -eq 0 ]; then
							s_prev_tag="$prev_tag"
						fi
						if [ "${s_prev_tag#v}" != "${s_cur_tag#v}" ]; then
							tag_changed=true
							reason="patches updated (${s_name}: ${s_prev_tag:-none} -> ${s_cur_tag})"
							break
						fi
					done
					if [ "$tag_changed" = true ]; then
						needs_build=true
					else
						ver_mode=$(jq -r '.version // "auto"' <<<"$app_json")
						if [ "$ver_mode" = "latest" ]; then
							latest_stock=$(resolve_latest_stock_ver "$app_json" || true)
							if [ -n "$latest_stock" ] && [ "$latest_stock" != "$prev_ver" ]; then
								needs_build=true
								reason="stock APK updated (${prev_ver} -> ${latest_stock})"
							fi
						fi
					fi
				fi
			fi
		else
			for ((s_idx = 0; s_idx < src_count; s_idx++)); do
				local s_name s_cur_tag target_name
				s_name=$(jq -r ".[$s_idx].source" <<<"$sources_json")
				s_cur_tag=$(jq -r --arg s "$s_name" '.[$s] // ""' <<<"$cur_tags_json")
				target_name="patches-${s_cur_tag#v}.mpp"
				if ! grep -qm1 "^Patches: ${s_name}/${target_name}" build.md; then
					needs_build=true
					reason="patches updated (${s_name} ${s_cur_tag})"
					break
				fi
			done
		fi

		if [ "$needs_build" = true ]; then
			pr "[update] ${app_id}: ${reason}" >&2
			prcfg=true
			upped+=("$app_id")
		else
			echo "${app_id} (${patches_src} ${tag_name})" >>"$TEMP_DIR/skipped"
		fi
	done

	if [ "$prcfg" = true ]; then
		local ids_json
		ids_json=$(printf '%s\n' "${upped[@]}" | jq -R . | jq -s .)
		jq --argjson ids "$ids_json" '.apps |= map(select(.id as $id | $ids | index($id) != null))' <<<"$config_json"
	fi
}
