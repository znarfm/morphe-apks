#!/usr/bin/env bash

MODULE_TEMPLATE_DIR="module"
CWD=$(pwd)
TEMP_DIR="temp"
BIN_DIR="bin"
BUILD_DIR="build"
DL_SRCS=("github" "archive" "apkmirror" "uptodown")

if [ "${GH_TOKEN-}" ]; then GH_HEADER="Authorization: token ${GH_TOKEN}"; else GH_HEADER=""; fi
if [ "${GH_REPO-}" ]; then GITHUB_REPOSITORY="${GH_REPO}"; fi
NEXT_VER_CODE=${NEXT_VER_CODE:-$(date +'%Y%m%d')}

declare -A ARCH_SHORT=(
	["arm64-v8a"]="arm64"
	["armeabi-v7a"]="arm"
	["arm-v7a"]="arm"
)
declare -A ARCH_STRIPLIBS=(
	["arm64-v8a"]="arm64-v8a"
	["armeabi-v7a"]="armeabi-v7a"
	["arm-v7a"]="armeabi-v7a"
	["x86"]="x86"
	["x86_64"]="x86_64"
)
declare -A ARCH_UNZIP_EXCLUDES=(
	["arm64-v8a"]="*x86_64.apk *x86.apk *armeabi_v7a.apk"
	["armeabi-v7a"]="*x86_64.apk *x86.apk *arm64_v8a.apk"
	["arm-v7a"]="*x86_64.apk *x86.apk *arm64_v8a.apk"
	["x86"]="*x86_64.apk *arm64_v8a.apk *armeabi_v7a.apk"
	["x86_64"]="*x86.apk *arm64_v8a.apk *armeabi_v7a.apk"
)

pr() { echo -e "\033[0;32m[+] ${1}\033[0m"; }
epr() {
	echo >&2 -e "\033[0;31m[-] ${1}\033[0m"
	if [ "${GITHUB_REPOSITORY-}" ]; then echo >&2 -e "::error::utils.sh [-] ${1}\n"; fi
}
wpr() {
	echo >&2 -e "\033[0;33m[!] ${1}\033[0m"
	if [ "${GITHUB_REPOSITORY-}" ]; then echo >&2 -e "::warning::utils.sh [!] ${1}\n"; fi
}

_clean_tmp() {
	rm -rf ./${TEMP_DIR}/*tmp.* ./${TEMP_DIR}/*tmp_* ./${TEMP_DIR}/*/*tmp.* ./${TEMP_DIR}/*-temporary-files ./*-temporary-files
}

abort() {
	epr "ABORT: ${1-}"
	_clean_tmp
	trap - SIGTERM SIGINT EXIT
	kill -9 -- -$$ 2>/dev/null || :
	exit 1
}

run_java() {
	if [ "${JAVA_HOME_21_X64-}" ]; then
		env -i JAVA_HOME="$JAVA_HOME_21_X64" "$JAVA_HOME_21_X64/bin/java" --enable-native-access=ALL-UNNAMED "$@"
	else
		env -i PATH="$PATH" java --enable-native-access=ALL-UNNAMED "$@"
	fi
}

isoneof() {
	local i=$1 v
	shift
	for v; do [ "$v" = "$i" ] && return 0; done
	return 1
}

semver_validate() {
	local a="${1%-*}"
	a="${a#v}"
	local ac="${a//[.0-9]/}"
	[ "${#ac}" -eq 0 ]
}

get_highest_ver() {
	local vers m
	vers=$(tee)
	m=$(head -1 <<<"$vers")
	if [ -z "$m" ]; then return 1; fi
	if ! semver_validate "$m"; then echo "$m"; else sort -s -t- -k1,1Vr <<<"$vers" | head -1; fi
}

_req() {
	local ip="$1" op="$2"
	shift 2
	local dlp="$op"
	if [ "$op" != "-" ]; then
		if [ -f "$op" ]; then return 0; fi
		dlp="$(dirname "$op")/tmp.$(basename "$op")"
		if [ -f "$dlp" ]; then
			while [ -f "$dlp" ]; do sleep 1; done
			return 0
		fi
	fi
	if ! curl -L -c "$TEMP_DIR/cookie.txt" -b "$TEMP_DIR/cookie.txt" --connect-timeout 10 --retry 1 --fail -s -S "$@" "$ip" -o "$dlp"; then
		epr "Request failed: $ip"
		if [ "$dlp" != "-" ]; then rm -f "$dlp"; fi
		return 1
	fi
	if [ "$dlp" != "-" ]; then
		mv -f "$dlp" "$op"
	fi
}

req() { _req "$1" "$2" -H "User-Agent: Mozilla/5.0 (X11; Linux x86_64; rv:108.0) Gecko/20100101 Firefox/108.0"; }
gh_req() {
	local hdrs=()
	[ -n "$GH_HEADER" ] && hdrs+=(-H "$GH_HEADER")
	_req "$1" "$2" "${hdrs[@]}"
}
gh_dl() {
	if [ ! -f "$1" ]; then
		pr "Getting '$1' from '$2'" >&2
		local hdrs=(-H "Accept: application/octet-stream")
		[ -n "$GH_HEADER" ] && hdrs+=(-H "$GH_HEADER")
		_req "$2" "$1" "${hdrs[@]}"
	fi
}

log() { echo -e "$1  " >>"build.md"; }

set_prebuilts() {
	APKSIGNER="${BIN_DIR}/apksigner.jar"
	local arch
	arch=$(uname -m)
	if [ "$arch" = "aarch64" ]; then
		arch=arm64
	elif [ "${arch:0:5}" = "armv7" ]; then
		arch=arm
	fi
	HTMLQ="${BIN_DIR}/htmlq/htmlq-${arch}"
}

get_prebuilts() {
	local cli_src=$1 cli_ver=$2 patches_src=$3 patches_ver=$4 prerelease=${5:-false}
	pr "Getting prebuilts (${patches_src%/*})" >&2
	local cl_dir=${patches_src%/*}
	cl_dir=${TEMP_DIR}/${cl_dir,,}-morphe
	mkdir -p "$cl_dir"

	local src_ver tag src ver dir rv_rel name_ver file grab_cl resp url tag_name matches asset name
	for src_ver in "Patches $patches_src $patches_ver $prerelease" "CLI $cli_src $cli_ver false"; do
		read -r tag src ver pre <<<"$src_ver"

		dir=${src%/*}
		dir=${TEMP_DIR}/${dir,,}-morphe
		mkdir -p "$dir"

		rv_rel="https://api.github.com/repos/${src}/releases"
		if [ "$ver" = "dev" ] || { [ "$ver" = "latest" ] && [ "$pre" = "true" ]; }; then
			resp=$(gh_req "$rv_rel" -) || return 1
			ver=$(jq -e -r '.[] | .tag_name' <<<"$resp" | get_highest_ver) || return 1
		fi
		if [ "$ver" = "latest" ]; then
			rv_rel+="/latest"
			name_ver="*"
		else
			rv_rel+="/tags/${ver}"
			name_ver="$ver"
		fi

		if [ "$tag" = "CLI" ]; then
			file=$(find "$dir" -maxdepth 1 -name "morphe-desktop-${name_ver#v}*-all.jar" -type f 2>/dev/null || true)
			grab_cl="false"
		elif [ "$tag" = "Patches" ]; then
			file=$(find "$dir" -maxdepth 1 -name "*patches-${name_ver#v}.mpp" -type f 2>/dev/null || true)
			grab_cl="true"
		else
			abort "unreachable"
		fi

		if [ "$ver" = "latest" ]; then
			file=$(grep -v '/[^/]*dev[^/]*$' <<<"$file" | head -1 || true)
		else
			file=$(grep "/[^/]*${ver#v}[^/]*\$" <<<"$file" | head -1 || true)
		fi

		if [ -z "$file" ]; then
			resp=$(gh_req "$rv_rel" -) || return 1
			tag_name=$(jq -r '.tag_name' <<<"$resp") || return 1
			if [ "$tag" = "CLI" ]; then
				matches=$(jq -e '.assets | map(select(.name | endswith("-all.jar")))' <<<"$resp") || return 1
			else
				matches=$(jq -e '.assets | map(select(.name | endswith(".mpp")))' <<<"$resp") || return 1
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
			gh_dl "$file" "$url" >&2 || return 1
			echo "$tag: ${src}/${name}  " >>"${cl_dir}/changelog.md"
		else
			grab_cl="false"
		fi

		if [ "$tag" = "Patches" ] && [ "$grab_cl" = "true" ]; then
			echo -e "[Changelog](https://github.com/${src}/releases/tag/${tag_name})\n" >>"${cl_dir}/changelog.md"
		fi
		echo -n "$file "
	done
	echo
}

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
	local count i app_json app_id enabled patches_src patches_ver pre rv_rel last_patches tag_name asset_name op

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
					last_patches=$(gh_req "$rv_rel" - | jq -e -r '.[0]') || { fetch_failed=true; break; }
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
				if ! op=$(grep -m1 "^Patches: ${s_name}/${target_name}" build.md); then
					needs_build=true
					reason="patches updated (${s_name} ${s_cur_tag})"
					break
				fi
			done
		fi

		if [ "$needs_build" = true ]; then
			epr "[update] ${app_id}: ${reason}"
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
		epr "WARN: No common compatible version across patch sources for '$pkg_name'; falling back to primary source"
		intersected="$primary_vers"
	fi
	get_highest_ver <<<"$intersected" || return 1
}

merge_splits() {
	local bundle=$1 output=$2
	if [ "${SKIP_MERGE_SPLITS:-false}" = "true" ]; then
		pr "Skipping split merge (passing bundle directly to CLI)"
		return 0
	fi
	pr "Merging splits"
	if [ ! -f "$TEMP_DIR/apkeditor.jar" ]; then
		local resp dlurl
		resp=$(gh_req "https://api.github.com/repos/REAndroid/APKEditor/releases/latest" -) || return 1
		dlurl=$(jq -e -r '.assets[] | select(.name | endswith(".jar")) | .browser_download_url' <<<"$resp" | head -1) || return 1
		gh_dl "$TEMP_DIR/apkeditor.jar" "$dlurl" >/dev/null || return 1
	fi
	local op
	if ! op=$(run_java -jar "$TEMP_DIR/apkeditor.jar" merge -i "$bundle" -o "${output}-unsigned" -clean-meta -f 2>&1); then
		epr "APKEditor error: $op"
		return 1
	fi
	if ! op=$(run_java -jar "$APKSIGNER" sign --ks ks-p12.keystore --ks-pass pass:123456789 --key-pass pass:123456789 --ks-key-alias jhc \
		--out "${output}" "${output}-unsigned" 2>&1); then
		epr "apksigner error: $op"
		return 1
	fi
	rm -f "${output}.idsig" "${output}-unsigned"
	return 0
}

# -------------------- apkget --------------------
APKGET_VERSION="${APKGET_VERSION:-v1.1.0}"

find_stock_bundle() {
	local base=$1 ext
	for ext in apkm xapk apks; do
		if [ -f "${base}.${ext}" ]; then
			echo "${base}.${ext}"
			return 0
		fi
	done
	return 1
}

ensure_apkget() {
	APKGET="${TEMP_DIR}/apkget"
	if [ -x "$APKGET" ]; then
		return 0
	fi
	if command -v apkget >/dev/null 2>&1; then
		APKGET=$(command -v apkget)
		return 0
	fi
	local os arch asset_suffix rel_url resp dlurl tmpzip
	os=$(uname -s | tr '[:upper:]' '[:lower:]')
	[ "$os" = "darwin" ] && os="macos"
	arch=$(uname -m)
	case "$arch" in
		x86_64|amd64) arch="amd64" ;;
		aarch64|arm64) arch="arm64" ;;
		armv7*) arch="arm" ;;
		*) epr "Unsupported arch for apkget: $arch"; return 1 ;;
	esac
	asset_suffix="_${os}_${arch}.zip"
	if [ "$APKGET_VERSION" = "latest" ]; then
		rel_url="https://api.github.com/repos/igolaizola/apkget/releases/latest"
	else
		rel_url="https://api.github.com/repos/igolaizola/apkget/releases/tags/${APKGET_VERSION}"
	fi
	pr "Downloading apkget ${APKGET_VERSION} (${os}/${arch})" >&2
	resp=$(gh_req "$rel_url" -) || return 1
	dlurl=$(jq -e -r --arg s "$asset_suffix" '.assets[] | select(.name | endswith($s)) | .browser_download_url' <<<"$resp" | head -1) || return 1
	tmpzip="${TEMP_DIR}/apkget.zip"
	gh_dl "$tmpzip" "$dlurl" >/dev/null || return 1
	unzip -o -j "$tmpzip" "apkget" -d "$TEMP_DIR" >/dev/null 2>&1 || { rm -f "$tmpzip"; return 1; }
	rm -f "$tmpzip"
	chmod +x "$APKGET"
	return 0
}

apkget_list_vers() {
	local pkg_name=$1
	ensure_apkget || return 1
	local out
	out=$("$APKGET" list "$pkg_name" 2>/dev/null) || return 1
	jq -r '.[] | .versions[]?' <<<"$out" 2>/dev/null
}

dl_apkget() {
	local pkg_name=$1 version=$2 output=$3
	local existing_bundle
	if existing_bundle=$(find_stock_bundle "$output"); then
		merge_splits "$existing_bundle" "$output"
		return $?
	fi
	ensure_apkget || return 1
	local dl_dir="${TEMP_DIR}/apkget-dl-$$"
	rm -rf "$dl_dir"
	mkdir -p "$dl_dir"
	local args=(-output "$dl_dir")
	if [ -n "$version" ]; then
		args+=(-version "$version")
	fi
	args+=("$pkg_name")
	if ! "$APKGET" "${args[@]}" >/dev/null; then
		rm -rf "$dl_dir"
		return 1
	fi
	local downloaded
	downloaded=$(find "$dl_dir" -maxdepth 1 -type f \( -name '*.apk' -o -name '*.xapk' -o -name '*.apkm' -o -name '*.apks' \) | head -1)
	if [ -z "$downloaded" ]; then
		rm -rf "$dl_dir"
		return 1
	fi
	local ext="${downloaded##*.}"
	ext="${ext,,}"
	if [ "$ext" = "apk" ]; then
		mv -f "$downloaded" "$output"
		rm -rf "$dl_dir"
		return 0
	else
		mv -f "$downloaded" "${output}.${ext}"
		rm -rf "$dl_dir"
		merge_splits "${output}.${ext}" "$output"
		return $?
	fi
}

# -------------------- apkmirror --------------------
apkmirror_search() {
	local resp="$1" dpi="$2" arch="$3" apk_bundle="$4"
	local dlurl="" node app_table emptyCheck

	local apparch=('universal' 'noarch' 'arm64-v8a + armeabi-v7a')
	if [ "$arch" != "all" ]; then
		apparch+=("$arch")
	fi

	local appdpi=("nodpi" "anydpi")
	if [ -n "$dpi" ]; then
		local d
		for d in $dpi; do
			appdpi+=("$d")
		done
	fi

	local n
	for ((n = 1; n < 40; n++)); do
		node=$($HTMLQ "div.table-row.headerFont:nth-last-child($n)" -r "span:nth-child(n+3)" <<<"$resp")
		if [ -z "$node" ]; then break; fi
		emptyCheck=$($HTMLQ -t -w "div.table-cell:nth-child(1) > a:nth-child(1)" <<<"$node" | xargs)
		if [ -z "$emptyCheck" ]; then break; fi
		app_table=$($HTMLQ --text --ignore-whitespace <<<"$node")
		if [ "$(sed -n 3p <<<"$app_table")" != "$apk_bundle" ]; then continue; fi
		dlurl=$($HTMLQ --base https://www.apkmirror.com --attribute href "div:nth-child(1) > a:nth-child(1)" <<<"$node")
		if isoneof "$(sed -n 6p <<<"$app_table")" "${appdpi[@]}" &&
			isoneof "$(sed -n 4p <<<"$app_table")" "${apparch[@]}"; then
			echo "$dlurl"
			return 0
		fi
	done
	if [ "$n" -eq 2 ] && [ -n "$dlurl" ]; then
		echo "$dlurl"
		return 0
	fi
	return 1
}

dl_apkmirror() {
	local url=$1 version=${2// /-} output=$3 arch=$4 dpi=$5 is_bundle=false

	if [ -f "${output}.apkm" ]; then
		merge_splits "${output}.apkm" "${output}"
		return 0
	fi

	if [ "$arch" = "arm-v7a" ]; then arch="armeabi-v7a"; fi
	local resp node apkmname dlurl=""
	apkmname=$($HTMLQ "h1.marginZero" --text <<<"$__APKMIRROR_RESP__")
	apkmname="${apkmname,,}"
	apkmname="${apkmname// /-}"
	apkmname="${apkmname//[^a-z0-9-]/}"
	url="${url}/${apkmname}-${version//./-}-release/"
	resp=$(req "$url" -) || return 1
	node=$($HTMLQ "div.table-row.headerFont:nth-last-child(1)" -r "span:nth-child(n+3)" <<<"$resp")
	if [ -n "$node" ]; then
		local type
		for type in APK BUNDLE; do
			if dlurl=$(apkmirror_search "$resp" "$dpi" "$arch" "$type"); then
				if [ "$type" = "BUNDLE" ]; then
					is_bundle=true
				else
					is_bundle=false
				fi
				break
			fi
		done
		if [ -z "$dlurl" ]; then return 1; fi
		resp=$(req "$dlurl" -) || return 1
	fi
	url=$(echo "$resp" | $HTMLQ --base https://www.apkmirror.com --attribute href "a.btn") || return 1
	url=$(req "$url" - | $HTMLQ --base https://www.apkmirror.com --attribute href "span > a[rel = nofollow]") || return 1

	if [ "$is_bundle" = true ]; then
		req "$url" "${output}.apkm" || return 1
		merge_splits "${output}.apkm" "${output}"
	else
		req "$url" "${output}" || return 1
	fi
}

get_apkmirror_vers() {
	local vers apkm_resp
	apkm_resp=$(req "https://www.apkmirror.com/uploads/?appcategory=${__APKMIRROR_CAT__}" -) || return 1
	vers=$(sed -n 's;.*Version:</span><span class="infoSlide-value">\(.*\) </span>.*;\1;p' <<<"$apkm_resp" | awk '{$1=$1}1')

	vers=$(grep -iv "\(beta\|alpha\)" <<<"$vers" || true)
	local v r_vers=()
	local IFS=$'\n'
	for v in $vers; do
		grep -iq "${v} \(beta\|alpha\)" <<<"$apkm_resp" || r_vers+=("$v")
	done
	echo "${r_vers[*]}"
}

get_apkmirror_pkg_name() { sed -n 's;.*id=\(.*\)" class="accent_color.*;\1;p' <<<"$__APKMIRROR_RESP__"; }
get_apkmirror_resp() {
	__APKMIRROR_RESP__=$(req "${1}" -) || return 1
	__APKMIRROR_CAT__="${1##*/}"
}

# -------------------- uptodown --------------------
get_uptodown_resp() {
	__UPTODOWN_RESP__=$(req "${1}/versions" -) || return 1
	__UPTODOWN_RESP_PKG__=$(req "${1}/download" -) || return 1
}
get_uptodown_vers() { $HTMLQ --text ".version" <<<"$__UPTODOWN_RESP__"; }
dl_uptodown() {
	local uptodown_dlurl=$1 version=$2 output=$3 arch=$4 _dpi=$5
	if [ "$arch" = "arm-v7a" ]; then arch="armeabi-v7a"; fi

	local apparch=('arm64-v8a, armeabi-v7a, x86_64' 'arm64-v8a, armeabi-v7a, x86, x86_64' 'arm64-v8a, armeabi-v7a')
	if [ "$arch" != "all" ]; then
		apparch+=("$arch")
	fi

	local op resp data_code i
	data_code=$($HTMLQ "#detail-app-name" --attribute data-code <<<"$__UPTODOWN_RESP__")
	local versionURL=""
	local is_bundle=false
	for i in {1..20}; do
		resp=$(req "${uptodown_dlurl}/apps/${data_code}/versions/${i}" -) || continue
		if ! op=$(jq -e -r ".data | map(select(.version == \"${version}\")) | .[0]" <<<"$resp"); then
			continue
		fi
		if [ "$(jq -e -r ".kindFile" <<<"$op")" = "xapk" ]; then is_bundle=true; fi
		if versionURL=$(jq -e -r '.versionURL' <<<"$op"); then break; else return 1; fi
	done
	if [ -z "$versionURL" ]; then return 1; fi
	versionURL=$(jq -e -r '.url + "/" + .extraURL + "/" + (.versionID | tostring)' <<<"$versionURL")
	resp=$(req "$versionURL" -) || return 1

	local data_version files node_arch="" data_file_id node_class file_type n
	data_version=$($HTMLQ '.button.variants' --attribute data-version <<<"$resp") || return 1
	if [ -n "$data_version" ]; then
		files=$(req "${uptodown_dlurl%/*}/app/${data_code}/version/${data_version}/files" - | jq -e -r .content) || return 1
		for ((n = 1; n < 12; n += 1)); do
			node_class=$($HTMLQ -w -t ".content > :nth-child($n)" --attribute class <<<"$files") || return 1
			if [ "$node_class" != "variant" ]; then
				node_arch=$($HTMLQ -w -t ".content > :nth-child($n)" <<<"$files" | xargs) || return 1
				continue
			fi
			if [ -z "$node_arch" ]; then return 1; fi
			if ! isoneof "$node_arch" "${apparch[@]}"; then continue; fi

			file_type=$($HTMLQ -w -t ".content > :nth-child($n) > .v-file > span" <<<"$files") || return 1
			if [ "$file_type" = "xapk" ]; then is_bundle=true; else is_bundle=false; fi
			data_file_id=$($HTMLQ ".content > :nth-child($n) > .v-report" --attribute data-file-id <<<"$files") || return 1
			resp=$(req "${uptodown_dlurl}/download/${data_file_id}-x" -)
			break
		done
		if [ "$n" -eq 12 ]; then return 1; fi
	fi
	local data_url
	data_url=$($HTMLQ "#detail-download-button" --attribute data-url <<<"$resp") || return 1
	if [ "$is_bundle" = true ]; then
		req "https://dw.uptodown.com/dwn/${data_url}" "${output}.apkm" || return 1
		merge_splits "${output}.apkm" "${output}"
	else
		req "https://dw.uptodown.com/dwn/${data_url}" "$output"
	fi
}
get_uptodown_pkg_name() { $HTMLQ --text "tr.full:nth-child(1) > td:nth-child(3)" <<<"$__UPTODOWN_RESP_PKG__"; }

# -------------------- archive --------------------
dl_archive() {
	local url=$1 version=$2 output=$3 arch=$4
	local path version_f=${version// /}
	version_f=${version_f#v}

	if [ -f "${output}.apkm" ]; then
		merge_splits "${output}.apkm" "$output"
		return 0
	fi

	if ! path=$(grep -m1 "${version_f}-${arch// /}" <<<"$__ARCHIVE_RESP__"); then
		path=$(grep -m1 "${version_f}-all" <<<"$__ARCHIVE_RESP__") || return 1
	fi

	if [ "${path##*.}" = "apkm" ]; then
		req "${url}/${path}" "${output}.apkm" || return 1
		merge_splits "${output}.apkm" "$output"
	else
		req "${url}/${path}" "${output}" || return 1
	fi
}
get_archive_resp() {
	__ARCHIVE_PKG_NAME__=$(awk -F/ '{print $NF}' <<<"$1")
	local r
	r=$(req "$1" -)
	if [ -z "$r" ]; then return 1; else __ARCHIVE_RESP__=$(sed -n 's;^<a href="\(.*\)"[^"]*;\1;p' <<<"$r"); fi
}
get_archive_vers() { sed 's/^[^-]*-//;s/-\(all\|arm64-v8a\|armeabi-v7a\|arm-v7a\|x86_64\|x86\)\.\(apk\|apkm\)//g' <<<"$__ARCHIVE_RESP__"; }
get_archive_pkg_name() { echo "$__ARCHIVE_PKG_NAME__"; }

# -------------------- github --------------------
get_github_resp() {
	local url=$1
	__GITHUB_DL_MODE__="direct"
	__GITHUB_RESP__=""
	__GITHUB_APKNAME__=""

	if [[ "$url" =~ ^https?://github\.com/([^/]+/[^/]+)/releases/tag/([^/]+)$ ]]; then
		__GITHUB_DL_MODE__="release"
		local repo="${BASH_REMATCH[1]}" tag="${BASH_REMATCH[2]}"
		__GITHUB_RESP__=$(gh_req "https://api.github.com/repos/${repo}/releases/tags/${tag}" -) || return 1
	elif [[ "$url" =~ ^https?://github\.com/([^/]+/[^/]+)/?$ ]]; then
		__GITHUB_DL_MODE__="release"
		local repo="${BASH_REMATCH[1]}"
		__GITHUB_RESP__=$(gh_req "https://api.github.com/repos/${repo}/releases/latest" -) || return 1
	else
		__GITHUB_APKNAME__=$(awk -F/ '{print $NF}' <<<"$url")
	fi
}

get_github_vers() {
	if [ "$__GITHUB_DL_MODE__" = "release" ]; then
		jq -r '.assets[] | select(.name | test("\\.(apk|apkm)$")) | .name' <<<"$__GITHUB_RESP__" |
			sed -n 's/^[^-]*-\([^-]*\)-.*$/\1/p'
	else
		cut -d- -f2 <<<"$__GITHUB_APKNAME__"
	fi
}

get_github_pkg_name() {
	if [ "$__GITHUB_DL_MODE__" = "release" ]; then
		local first_asset
		first_asset=$(jq -r '.assets[] | select(.name | test("\\.(apk|apkm)$")) | .name' <<<"$__GITHUB_RESP__" | head -1)
		if [ -n "$first_asset" ]; then
			cut -d- -f1 <<<"$first_asset"
		else
			jq -r '.tag_name // empty' <<<"$__GITHUB_RESP__"
		fi
	else
		cut -d- -f1 <<<"$__GITHUB_APKNAME__"
	fi
}

dl_github() {
	local url=$1 version=${2// /-} output=$3 arch=$4 _dpi=$5
	local version_f=${version#v}
	local arch_f=${arch// /}

	if [ "$__GITHUB_DL_MODE__" = "release" ]; then
		local asset_url="" asset_name=""
		local assets_json
		assets_json=$(jq -c '[.assets[] | select(.name | test("\\.(apk|apkm)$"))]' <<<"$__GITHUB_RESP__")
		asset_url=$(jq -r --arg v "$version_f" --arg a "$arch_f" '
			(map(select((.name | contains($v)) and (.name | contains($a)))) | .[0]) //
			(map(select((.name | contains($v)) and (.name | contains("all")))) | .[0]) //
			(map(select(.name | contains($v))) | .[0]) //
			.[0] | .browser_download_url // empty
		' <<<"$assets_json")
		asset_name=$(jq -r --arg u "$asset_url" '.[] | select(.browser_download_url == $u) | .name' <<<"$assets_json" | head -1)
		if [ -z "$asset_url" ]; then
			epr "No APK/APKM asset found in GitHub release '$url'"
			return 1
		fi
		if [ "${asset_name##*.}" = "apkm" ]; then
			gh_dl "${output}.apkm" "$asset_url" || return 1
			merge_splits "${output}.apkm" "${output}"
		else
			gh_dl "${output}" "$asset_url" || return 1
		fi
	else
		if ! grep -q "${version_f}-${arch_f}" <<<"$url"; then
			epr "Given github url '$url' for $output does not match '${version_f}-${arch_f}'."
			return 1
		fi
		if [ "${url##*.}" = "apkm" ]; then
			req "$url" "${output}.apkm" || return 1
			merge_splits "${output}.apkm" "${output}"
		else
			req "$url" "${output}" || return 1
		fi
	fi
}

# --------------------------------------------------

patch_apk() {
	local stock_input=$1 patched_apk=$2 cli_jar=$3 patches_jars_str=$4
	shift 4
	local extra_args=("$@")
	local tmp_files
	tmp_files="$(pwd)/$(mktemp -d -p "$TEMP_DIR")"

	local -a jars
	IFS='|' read -r -a jars <<<"$patches_jars_str"

	local cmd=(run_java -jar "$cli_jar" patch)
	local jar
	for jar in "${jars[@]}"; do
		cmd+=(-p "$jar")
	done
	cmd+=(
		--keystore=ks.keystore
		--keystore-entry-password=123456789
		--keystore-password=123456789
		--signer=jhc
		--keystore-entry-alias=jhc
		-t "$tmp_files"
		-o "$patched_apk"
	)
	cmd+=("${extra_args[@]}" "$stock_input")

	pr "${cmd[*]}"
	if "${cmd[@]}"; then
		[ -f "$patched_apk" ]
	else
		rm -f "$patched_apk"
		return 1
	fi
}

check_sig() {
	local file=$1 pkg_name=$2
	local sig
	if [ -f sig.txt ] && grep -q "$pkg_name" sig.txt; then
		sig=$(run_java -jar "$APKSIGNER" verify --print-certs "$file" | grep '^Signer' | grep 'SHA-256' | tail -1 | awk '{print $NF}')
		echo "$pkg_name signature: ${sig}"
		grep -qFx "$sig $pkg_name" sig.txt
	fi
}

build_morphe() {
	eval "declare -A args=${1#*=}"
	local version="" pkg_name=""
	local mode_arg=${args[build_mode]} version_mode=${args[version]}
	local app_name=${args[app_name]}
	local app_name_l=${app_name,,}
	app_name_l=${app_name_l// /-}
	local app_id=${args[id]}
	local dl_from=${args[dl_from]}
	local arch=${args[arch]}
	local arch_f="${arch// /}"
	local cli_jar=${args[cli]}
	local patches_jar=${args[ptjar]}

	local p_patcher_args=()
	if [ "${args[prerelease]}" = "true" ]; then
		p_patcher_args+=(--prerelease)
	fi
	if [ -n "${args[options_file]}" ]; then
		p_patcher_args+=(--options-file "${args[options_file]}")
	fi

	local tried_dl=()
	if [ -n "${args[pkg_name]}" ]; then
		pkg_name="${args[pkg_name]}"
	else
		local dl_p
		for dl_p in "${DL_SRCS[@]}"; do
			if [ -z "${args[${dl_p}_dlurl]}" ]; then continue; fi
			if ! get_"${dl_p}"_resp "${args[${dl_p}_dlurl]}" || ! pkg_name=$(get_"${dl_p}"_pkg_name); then
				args[${dl_p}_dlurl]=""
				epr "ERROR: Could not find ${app_id} in ${dl_p}"
				continue
			fi
			tried_dl+=("$dl_p")
			dl_from=$dl_p
			break
		done
	fi

	if [ -z "$pkg_name" ]; then
		epr "empty pkg name, not building ${app_id}."
		return 0
	fi
	pr "Package name of '${app_id}' is '$pkg_name'"

	local is_experimental="false"
	if [ "$version_mode" = "experimental" ]; then is_experimental="true"; fi

	local list_patches
	list_patches=$(patches_list "$cli_jar" "$patches_jar" "$pkg_name" "$is_experimental") || return 1

	local get_latest_ver=false
	if isoneof "$version_mode" "auto" "experimental"; then
		if ! version=$(get_patch_last_supported_ver "$cli_jar" "$patches_jar" "$pkg_name" "$is_experimental"); then
			epr "get_patch_last_supported_ver failed '$list_patches'"
			return 0
		elif [ -z "$version" ]; then
			get_latest_ver="true"
		fi
	elif [ "$version_mode" = "latest" ]; then
		get_latest_ver="true"
		p_patcher_args+=(-f)
	else
		version=$version_mode
		p_patcher_args+=(-f)
	fi

	if [ "$get_latest_ver" = "true" ]; then
		local pkgvers=""
		if [ -n "$dl_from" ]; then
			if ! isoneof "$dl_from" "${tried_dl[@]}"; then
				if get_"${dl_from}"_resp "${args[${dl_from}_dlurl]}"; then
					pkgvers=$(get_"${dl_from}"_vers)
				else
					epr "ERROR: Could not get '${app_id}' from '${dl_from}'"
				fi
			else
				pkgvers=$(get_"${dl_from}"_vers)
			fi
		fi
		if [ -z "$pkgvers" ]; then
			pr "Resolving latest version for '${app_id}' (${pkg_name}) via apkget"
			pkgvers=$(apkget_list_vers "$pkg_name" || true)
		fi
		if [ -n "$pkgvers" ]; then
			version=$(get_highest_ver <<<"$pkgvers") || version=$(head -1 <<<"$pkgvers")
		fi
	fi

	if [ -z "$version" ]; then
		epr "empty version, not building ${app_id}."
		return 0
	fi

	local build_mode_arr=()
	case "$mode_arg" in
		module) build_mode_arr=(module) ;;
		apk) build_mode_arr=(apk) ;;
		both) build_mode_arr=(apk module) ;;
	esac

	pr "Choosing version '${version}' for ${app_id}"
	local version_f=${version// /}
	version_f=${version_f#v}
	local stock_apk="${TEMP_DIR}/${pkg_name}-${version_f}-${arch_f}.apk"
	local SKIP_MERGE_SPLITS=false
	if [ "$mode_arg" = "apk" ]; then
		SKIP_MERGE_SPLITS=true
	fi
	local stock_bundle=""
	stock_bundle=$(find_stock_bundle "$stock_apk" || true)
	if [ ! -f "$stock_apk" ] && { [ "$SKIP_MERGE_SPLITS" = "false" ] || [ -z "$stock_bundle" ]; }; then
		local dl_p
		for dl_p in "${DL_SRCS[@]}"; do
			if [ -z "${args[${dl_p}_dlurl]}" ]; then continue; fi
			pr "Downloading '${app_id}' from '${dl_p}'"
			if ! isoneof "$dl_p" "${tried_dl[@]}"; then
				if ! get_"${dl_p}"_resp "${args[${dl_p}_dlurl]}"; then
					epr "ERROR: Could not get '${app_id}' from '${dl_p}'"
					continue
				fi
			fi
			if ! dl_"${dl_p}" "${args[${dl_p}_dlurl]}" "$version" "$stock_apk" "$arch" "${args[dpi]}"; then
				epr "ERROR: Could not download '${app_id}' from '${dl_p}' with version '${version}', arch '${arch}', dpi '${args[dpi]}'"
				continue
			fi
			break
		done
		stock_bundle=$(find_stock_bundle "$stock_apk" || true)
		if [ ! -f "$stock_apk" ] && [ -z "$stock_bundle" ]; then
			pr "Downloading '${app_id}' (${pkg_name} @ ${version}) via apkget fallback"
			if ! dl_apkget "$pkg_name" "$version" "$stock_apk"; then
				epr "ERROR: apkget fallback failed for '${app_id}' (${pkg_name} @ ${version})"
			fi
			stock_bundle=$(find_stock_bundle "$stock_apk" || true)
		fi
		if [ ! -f "$stock_apk" ] && [ -z "$stock_bundle" ]; then
			epr "Stock apk not found ($stock_apk)"
			return 0
		fi
	fi

	local patch_input="$stock_apk"
	if [ ! -f "$patch_input" ] && [ -n "$stock_bundle" ]; then
		patch_input="$stock_bundle"
	fi

	local sig_op sig_target="$patch_input" sig_tmp=""
	if [ -n "$stock_bundle" ]; then
		sig_tmp="${stock_apk}-zip"
		rm -rf "$sig_tmp"
		unzip -j "$stock_bundle" -d "$sig_tmp" >/dev/null
		if [ -f "${sig_tmp}/base.apk" ]; then
			sig_target="${sig_tmp}/base.apk"
		elif [ -f "${sig_tmp}/${pkg_name}.apk" ]; then
			sig_target="${sig_tmp}/${pkg_name}.apk"
		else
			sig_target=$(find "$sig_tmp" -maxdepth 1 -type f -name '*.apk' | head -1)
		fi
	fi
	if ! sig_op=$(check_sig "$sig_target" "$pkg_name" 2>&1); then
		epr "Not building $app_id, apk signature mismatch '$sig_target': $sig_op"
		[ -n "$sig_tmp" ] && rm -rf "$sig_tmp"
		return 0
	fi
	[ -n "$sig_tmp" ] && rm -rf "$sig_tmp"

	log "${app_id}: ${version}"
	if [ -n "${args[patcher_args]}" ]; then
		local extra_tok
		for extra_tok in ${args[patcher_args]}; do
			p_patcher_args+=("$extra_tok")
		done
	fi

	local microg_patch
	microg_patch=$(grep "^Name: " <<<"$list_patches" | grep -i "gmscore\|microg" | head -1 || true)
	microg_patch=${microg_patch#*: }

	local patcher_args patched_apk build_mode
	local brand_f=${args[brand],,}
	brand_f=${brand_f// /-}

	for build_mode in "${build_mode_arr[@]}"; do
		patcher_args=("${p_patcher_args[@]}")
		pr "Building '${app_id}' in '$build_mode' mode"
		if [ -n "$microg_patch" ]; then
			patched_apk="${TEMP_DIR}/${app_name_l}-${brand_f}-${version_f}-${arch_f}-${build_mode}.apk"
		else
			patched_apk="${TEMP_DIR}/${app_name_l}-${brand_f}-${version_f}-${arch_f}.apk"
		fi

		if [ "$build_mode" = "apk" ]; then
			if [ -n "$microg_patch" ]; then
				patcher_args+=(-e "$microg_patch")
			fi
			patcher_args+=(--striplibs "${ARCH_STRIPLIBS[$arch]:-arm64-v8a,armeabi-v7a}")
		elif [ "$build_mode" = "module" ]; then
			patcher_args+=(--mount)
			if [ -n "$microg_patch" ]; then
				patcher_args+=(-d "$microg_patch")
			fi
		else
			abort "unreachable"
		fi

		local apk_output="${BUILD_DIR}/${app_name_l}-${brand_f}-v${version_f}-${arch_f}.apk"
		if ! patch_apk "$patch_input" "$patched_apk" "$cli_jar" "$patches_jar" "${patcher_args[@]}"; then
			epr "Building '${app_id}' failed!"
			return 0
		fi
		if [ "$build_mode" = "apk" ]; then
			mv -f "$patched_apk" "$apk_output"
			LAST_BUILT_VERSION="$version"
			LAST_BUILT_FILE="$(basename "$apk_output")"
			pr "Built ${app_id} (non-root): '${apk_output}'"
			continue
		fi

		local base_template
		base_template=$(mktemp -d -p "$TEMP_DIR")
		cp -a "$MODULE_TEMPLATE_DIR/." "$base_template"
		local upj="${app_id,,}-update.json"

		module_config "$base_template" "$pkg_name" "$version" "$arch"

		local patches_ver_str="${patches_jar##*-}"
		module_prop \
			"${args[module_prop_name]}" \
			"${app_name} ${args[brand]}" \
			"${version} (patches ${patches_ver_str})" \
			"${app_name} ${args[brand]} module" \
			"https://raw.githubusercontent.com/${GITHUB_REPOSITORY-}/update/${upj}" \
			"$base_template"

		local module_output="${app_name_l}-${brand_f}-module-v${version_f}-${arch_f}.zip"
		pr "Packing module ${app_id}"
		cp -f "$patched_apk" "${base_template}/base.apk"

		if [ "${args[include_stock]}" != "disable" ]; then
			mkdir -p "${base_template}/stock/"
			if [ "${args[include_stock]}" = "merged" ]; then
				cp -f "$stock_apk" "${base_template}/stock/base.apk"
			elif [ "${args[include_stock]}" = "split" ]; then
				if [ ! -f "${stock_apk}.apkm" ]; then
					epr "Cannot include as 'split' because stock apk of $app_id is not a bundle"
					return 0
				fi
				local excl_args=() excl_pat
				for excl_pat in ${ARCH_UNZIP_EXCLUDES[$arch]:-*x86_64.apk *x86.apk}; do
					excl_args+=(-x "$excl_pat")
				done
				unzip -j "${stock_apk}.apkm" '*.apk' "${excl_args[@]}" -d "${base_template}/stock/" >/dev/null 2>&1
			fi
		fi

		pushd >/dev/null "$base_template" || abort "Module template dir not found"
		zip -"$COMPRESSION_LEVEL" -FSqr "${CWD}/${BUILD_DIR}/${module_output}" .
		popd >/dev/null || :
		LAST_BUILT_VERSION="$version"
		if [ -z "${LAST_BUILT_FILE-}" ]; then
			LAST_BUILT_FILE="$module_output"
		fi
		pr "Built ${app_id} (root): '${BUILD_DIR}/${module_output}'"
	done
}

module_config() {
	local ma="${ARCH_SHORT[$4]:-}"
	echo "PKG_NAME=$2
PKG_VER=$3
MODULE_ARCH=$ma" >"$1/config"
}

module_prop() {
	echo "id=${1}
name=${2}
version=v${3}
versionCode=${NEXT_VER_CODE}
author=morphe-apks
description=${4}" >"${6}/module.prop"

	if [ "$ENABLE_MODULE_UPDATE" = true ]; then echo "updateJson=${5}" >>"${6}/module.prop"; fi
}
