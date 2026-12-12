#!/usr/bin/env bash

_UTILS_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# shellcheck source=lib/core.sh
source "${_UTILS_DIR}/lib/core.sh"
# shellcheck source=lib/config.sh
source "${_UTILS_DIR}/lib/config.sh"
# shellcheck source=lib/prebuilts.sh
source "${_UTILS_DIR}/lib/prebuilts.sh"
# shellcheck source=lib/sources/apkget.sh
source "${_UTILS_DIR}/lib/sources/apkget.sh"
# shellcheck source=lib/sources/apkmirror.sh
source "${_UTILS_DIR}/lib/sources/apkmirror.sh"
# shellcheck source=lib/sources/uptodown.sh
source "${_UTILS_DIR}/lib/sources/uptodown.sh"
# shellcheck source=lib/sources/archive_github.sh
source "${_UTILS_DIR}/lib/sources/archive_github.sh"
# shellcheck source=lib/update.sh
source "${_UTILS_DIR}/lib/update.sh"
# shellcheck source=lib/build.sh
source "${_UTILS_DIR}/lib/build.sh"
