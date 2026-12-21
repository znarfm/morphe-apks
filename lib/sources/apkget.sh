#!/usr/bin/env bash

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
	local os arch asset_suffix rel_url resp asset_json dlurl digest expected actual tmpzip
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
	asset_json=$(jq -e -c --arg s "$asset_suffix" '[.assets[] | select(.name | endswith($s))][0] // empty' <<<"$resp") || return 1
	dlurl=$(jq -r '.browser_download_url // empty' <<<"$asset_json")
	if [ -z "$dlurl" ]; then
		epr "No download URL found for apkget asset (${os}/${arch})"
		return 1
	fi
	digest=$(jq -r '.digest // empty' <<<"$asset_json")
	tmpzip="${TEMP_DIR}/apkget.zip"
	gh_dl "$tmpzip" "$dlurl" >/dev/null || return 1
	if [ -n "$digest" ]; then
		case "$digest" in
			sha256:*) expected=$(tr '[:upper:]' '[:lower:]' <<<"${digest#sha256:}") ;;
			*) epr "Unsupported apkget asset digest: $digest"; rm -f "$tmpzip"; return 1 ;;
		esac
		if command -v sha256sum >/dev/null 2>&1; then
			actual=$(sha256sum "$tmpzip" | awk '{print tolower($1)}')
		elif command -v shasum >/dev/null 2>&1; then
			actual=$(shasum -a 256 "$tmpzip" | awk '{print tolower($1)}')
		else
			epr "Cannot verify apkget asset digest: sha256sum or shasum is required"
			rm -f "$tmpzip"
			return 1
		fi
		if [ "$actual" != "$expected" ]; then
			epr "apkget asset digest mismatch for '$dlurl': expected sha256:$expected, got sha256:$actual"
			rm -f "$tmpzip"
			return 1
		fi
	fi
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
