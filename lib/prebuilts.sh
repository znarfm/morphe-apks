#!/usr/bin/env bash

get_prebuilts() {
	local cli_src=$1 cli_ver=$2 patches_src=$3 patches_ver=$4 prerelease=${5:-false}
	pr "Getting prebuilts (${patches_src%/*})" >&2
	local cl_dir=${patches_src%/*}
	cl_dir=${TEMP_DIR}/${cl_dir,,}-morphe
	mkdir -p "$cl_dir"

	local src_ver tag src ver pre dir rv_rel name_ver file grab_cl resp url tag_name matches asset name
	for src_ver in "Patches $patches_src $patches_ver $prerelease" "CLI $cli_src $cli_ver false"; do
		read -r tag src ver pre <<<"$src_ver"

		dir=${src%/*}
		dir=${TEMP_DIR}/${dir,,}-morphe
		mkdir -p "$dir"

		resp=""
		tag_name=""
		rv_rel="https://api.github.com/repos/${src}/releases"
		if [ "$ver" = "dev" ] || { [ "$ver" = "latest" ] && [ "$pre" = "true" ]; }; then
			resp=$(gh_req "$rv_rel" -) || return 1
			ver=$(jq -e -r '.[] | .tag_name' <<<"$resp" | get_highest_ver) || return 1
			resp=""
		fi
		file=""
		grab_cl="false"
		if [ "$tag" = "Patches" ]; then grab_cl="true"; fi

		if [ "$ver" = "latest" ]; then
			rv_rel+="/latest"
			if resp=$(gh_req "$rv_rel" -); then
				tag_name=$(jq -r '.tag_name' <<<"$resp") || return 1
				ver="$tag_name"
				name_ver="$tag_name"
			else
				if [ "$tag" = "CLI" ]; then
					file=$(find "$dir" -maxdepth 1 -name "morphe-desktop-*-all.jar" -type f 2>/dev/null | sort -Vr | head -1 || true)
				elif [ "$tag" = "Patches" ]; then
					file=$(find "$dir" -maxdepth 1 -name "*patches-*.mpp" -type f 2>/dev/null | sort -Vr | head -1 || true)
				else
					abort "unreachable"
				fi
				if [ -n "$file" ]; then
					wpr "Failed to fetch latest release metadata for ${src}; reusing cached '${file}'"
					grab_cl="false"
				else
					return 1
				fi
			fi
		else
			rv_rel+="/tags/${ver}"
			name_ver="$ver"
		fi

		if [ -z "$file" ]; then
			if [ -z "$resp" ]; then
				resp=$(gh_req "$rv_rel" -) || return 1
				tag_name=$(jq -r '.tag_name' <<<"$resp") || return 1
			fi
			if [ "$tag" = "CLI" ]; then
				matches=$(jq -e '.assets | map(select(.name | endswith("-all.jar")))' <<<"$resp") || return 1
			elif [ "$tag" = "Patches" ]; then
				matches=$(jq -e '.assets | map(select(.name | endswith(".mpp")))' <<<"$resp") || return 1
			else
				abort "unreachable"
			fi
			if [ "$(jq 'length' <<<"$matches")" -gt 1 ]; then
				local matches_new
				matches_new=$(jq -e -r 'map(select(.name | contains("-dev") | not))' <<<"$matches" || true)
				if [ -n "$matches_new" ] && [ "$(jq 'length' <<<"$matches_new")" -eq 1 ]; then
					matches=$matches_new
				fi
			fi
			if [ "$(jq 'length' <<<"$matches")" -eq 0 ]; then
				epr "No matching asset found in ${src} (${tag_name})"
				return 1
			elif [ "$(jq 'length' <<<"$matches")" -ne 1 ]; then
				wpr "More than 1 asset found for ${src} (${tag_name}). Using the first one."
			fi
			asset=$(jq -r '.[0]' <<<"$matches")
			url=$(jq -r '.url' <<<"$asset")
			name=$(jq -r '.name' <<<"$asset")
			if [ "$tag" = "Patches" ]; then
				name="patches-${tag_name#v}.mpp"
			fi

			file="${dir}/${name}"
			if [ -f "$file" ]; then
				grab_cl="false"
			else
				gh_dl "$file" "$url" >&2 || return 1
				echo "$tag: ${src}/${name}  " >>"${cl_dir}/changelog.md"
			fi
		fi

		if [ "$tag" = "Patches" ] && [ "$grab_cl" = "true" ]; then
			echo -e "[Changelog](https://github.com/${src}/releases/tag/${tag_name})\n" >>"${cl_dir}/changelog.md"
		fi
		echo -n "$file "
	done
	echo
}

get_app_patch_sources_json() {
	local app_json=$1
	jq -c \
		--arg def_src "${DEF_PATCHES_SRC:-MorpheApp/morphe-patches}" \
		--arg def_ver "${DEF_PATCHES_VER:-latest}" \
		'
		if (.patchesSources | type == "array") and (.patchesSources | length > 0) then
			[ .patchesSources[] | {
				source: (.source // $def_src),
				version: (.version // $def_ver),
				prerelease: (if has("prerelease") then .prerelease else false end)
			} ]
		else
			[ {
				source: (.patchesSource // $def_src),
				version: (.patchesVersion // $def_ver),
				prerelease: (if has("prerelease") then .prerelease else false end)
			} ]
		end
		' <<<"$app_json"
}

patches_list_versions() {
	local cli_jar=$1 patches_jar=$2 pkg_name=$3 is_experimental=$4
	local args=(list-versions --patches "$patches_jar" -f "$pkg_name")
	if [ "$is_experimental" = "true" ]; then args+=(-x); fi
	local op
	if op=$(run_java -jar "$cli_jar" "${args[@]}" 2>&1); then
		echo "$op"
		return 0
	fi
	epr "Could not list versions ($pkg_name) $cli_jar: '$op'"
	return 1
}

patches_list() {
	local cli_jar=$1 patches_jars_str=$2 pkg_name=$3 is_experimental=$4
	local -a jars
	IFS='|' read -r -a jars <<<"$patches_jars_str"
	local jar op all_op=""
	for jar in "${jars[@]}"; do
		local args=(list-patches --patches "$jar" -f "$pkg_name" -p -v)
		if [ "$is_experimental" = "true" ]; then args+=(-x); fi
		if op=$(run_java -jar "$cli_jar" "${args[@]}" 2>&1); then
			all_op+="${op}"$'\n'
		else
			epr "Could not get patches list ($pkg_name) $cli_jar ($jar): '$op'"
			return 1
		fi
	done
	printf '%s' "$all_op"
	return 0
}

get_patch_last_supported_ver() {
	local cli_jar=$1 patches_jars_str=$2 pkg_name=$3 is_experimental=$4
	local -a jars
	IFS='|' read -r -a jars <<<"$patches_jars_str"

	local jar op vers intersected="" primary_vers="" has_constrained=false
	for jar in "${jars[@]}"; do
		op=$(patches_list_versions "$cli_jar" "$jar" "$pkg_name" "$is_experimental") || return 1
		vers=$(sed -n '/Most common compatible versions:/,$p' <<<"$op" | awk 'NR > 1 {print $1}')
		if [ -z "$vers" ]; then
			if [ "${#jars[@]}" -eq 1 ]; then
				abort "No patches found for '$pkg_name' in patches '$jar'"
			fi
			continue
		elif [ "$vers" = "Any" ]; then
			continue
		fi
		if [ -z "$primary_vers" ]; then
			primary_vers="$vers"
		fi
		if [ "$has_constrained" = false ]; then
			intersected="$vers"
			has_constrained=true
		else
			intersected=$(comm -12 <(sort -u <<<"$intersected") <(sort -u <<<"$vers"))
		fi
	done

	if [ "$has_constrained" = false ]; then
		return 0
	fi
	if [ -z "$intersected" ]; then
		wpr "No common compatible version across patch sources for '$pkg_name'; falling back to primary source"
		intersected="$primary_vers"
	fi
	get_highest_ver <<<"$intersected" || return 1
}
