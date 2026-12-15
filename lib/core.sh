#!/usr/bin/env bash

MODULE_TEMPLATE_DIR="module"
CWD=$(pwd)
TEMP_DIR="temp"
BIN_DIR="bin"
BUILD_DIR="build"
DL_SRCS=("github" "archive" "apkmirror" "uptodown")

GH_API_TOKEN="${GH_TOKEN:-${GITHUB_TOKEN-}}"
if [ -n "$GH_API_TOKEN" ]; then GH_HEADER="Authorization: token ${GH_API_TOKEN}"; else GH_HEADER=""; fi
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
	local dlp="$op" lockdir=""
	if [ "$op" != "-" ]; then
		if [ -f "$op" ]; then return 0; fi
		lockdir="$(dirname "$op")/tmp.$(basename "$op").lock"
		local waited=0
		while ! mkdir "$lockdir" 2>/dev/null; do
			if [ -f "$op" ]; then return 0; fi
			if [ "$waited" -ge 120 ]; then
				epr "Timed out waiting for download of '$op' after ${waited}s"
				return 1
			fi
			sleep 1
			waited=$((waited + 1))
		done
		if [ -f "$op" ]; then
			rmdir "$lockdir" 2>/dev/null || :
			return 0
		fi
		dlp="$(dirname "$op")/tmp.$(basename "$op").$$"
	fi
	if ! curl -L -c "$TEMP_DIR/cookie.txt" -b "$TEMP_DIR/cookie.txt" --connect-timeout 10 --retry 1 --fail -s -S "$@" "$ip" -o "$dlp"; then
		epr "Request failed: $ip"
		if [ "$dlp" != "-" ]; then
			rm -f "$dlp"
			rmdir "$lockdir" 2>/dev/null || :
		fi
		return 1
	fi
	if [ "$dlp" != "-" ]; then
		mv -f "$dlp" "$op"
		rmdir "$lockdir" 2>/dev/null || :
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
