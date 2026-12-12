#!/usr/bin/env bash

# -------------------- archive --------------------
dl_archive() {
	local url=$1 version=$2 output=$3 arch=$4
	local path version_f=${version// /}
	version_f=${version_f#v}

	if [ -f "${output}.apkm" ]; then
		merge_splits "${output}.apkm" "$output" || return 1
		return 0
	fi

	if ! path=$(grep -m1 "${version_f}-${arch// /}" <<<"$__ARCHIVE_RESP__"); then
		path=$(grep -m1 "${version_f}-all" <<<"$__ARCHIVE_RESP__") || return 1
	fi

	if [ "${path##*.}" = "apkm" ]; then
		req "${url}/${path}" "${output}.apkm" || return 1
		merge_splits "${output}.apkm" "$output" || return 1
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
		local assets_json asset_obj asset_url="" asset_name=""
		assets_json=$(jq -c '[.assets[] | select(.name | test("\\.(apk|apkm)$"))]' <<<"$__GITHUB_RESP__")
		asset_obj=$(jq -c --arg v "$version_f" --arg a "$arch_f" '
			(map(select((.name | contains($v)) and (.name | contains($a)))) | .[0]) //
			(map(select((.name | contains($v)) and (.name | contains("all")))) | .[0]) //
			(map(select(.name | contains($v))) | .[0]) //
			.[0] // empty
		' <<<"$assets_json")
		if [ -n "$asset_obj" ]; then
			asset_url=$(jq -r '.url // .browser_download_url // empty' <<<"$asset_obj")
			asset_name=$(jq -r '.name // empty' <<<"$asset_obj")
		fi
		if [ -z "$asset_url" ]; then
			epr "No APK/APKM asset found in GitHub release '$url'"
			return 1
		fi
		if [ "${asset_name##*.}" = "apkm" ]; then
			gh_dl "${output}.apkm" "$asset_url" || return 1
			merge_splits "${output}.apkm" "${output}" || return 1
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
			merge_splits "${output}.apkm" "${output}" || return 1
		else
			req "$url" "${output}" || return 1
		fi
	fi
}
