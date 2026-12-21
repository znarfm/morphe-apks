#!/usr/bin/env bash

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

patches_version_str() {
	local patches_jars_str=$1
	local -a jars=() versions=()
	local jar base
	IFS='|' read -r -a jars <<<"$patches_jars_str"
	for jar in "${jars[@]}"; do
		base=${jar##*/}
		base=${base#patches-}
		base=${base%.mpp}
		versions+=("$base")
	done
	if [ "${#versions[@]}" -eq 0 ]; then
		return 0
	fi
	local IFS=','
	printf '%s' "${versions[*]}"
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
		local -a extra_toks=()
		IFS=$' \t\r\n' read -r -d '' -a extra_toks < <(printf '%s\0' "${args[patcher_args]}") || true
		p_patcher_args+=("${extra_toks[@]}")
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
			if [ -z "${LAST_BUILT_FILE-}" ]; then
				LAST_BUILT_FILE="$(basename "$apk_output")"
			fi
			LAST_BUILT_FILES+=("$(basename "$apk_output")")
			pr "Built ${app_id} (non-root): '${apk_output}'"
			continue
		fi

		local base_template
		base_template=$(mktemp -d -p "$TEMP_DIR")
		cp -a "$MODULE_TEMPLATE_DIR/." "$base_template"
		local upj="${app_id,,}-update.json"

		module_config "$base_template" "$pkg_name" "$version" "$arch"

		local patches_ver_str
		patches_ver_str=$(patches_version_str "$patches_jar")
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
				local split_bundle
				split_bundle=$(find_stock_bundle "$stock_apk" || true)
				if [ -z "$split_bundle" ]; then
					epr "Cannot include as 'split' because stock apk of $app_id is not a bundle"
					return 0
				fi
				local excl_raw="${ARCH_UNZIP_EXCLUDES[$arch]:-*x86_64.apk *x86.apk}"
				local -a excl_pats
				read -r -a excl_pats <<<"$excl_raw"
				local excl_args=() excl_pat
				for excl_pat in "${excl_pats[@]}"; do
					excl_args+=(-x "$excl_pat")
				done
				unzip -j "$split_bundle" '*.apk' "${excl_args[@]}" -d "${base_template}/stock/" >/dev/null 2>&1
			fi
		fi

		pushd >/dev/null "$base_template" || abort "Module template dir not found"
		zip -"$COMPRESSION_LEVEL" -FSqr "${CWD}/${BUILD_DIR}/${module_output}" .
		popd >/dev/null || :
		LAST_BUILT_VERSION="$version"
		if [ -z "${LAST_BUILT_FILE-}" ]; then
			LAST_BUILT_FILE="$module_output"
		fi
		LAST_BUILT_FILES+=("$module_output")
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
