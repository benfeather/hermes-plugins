#!/usr/bin/env bash
# fetch-candidates.sh: downloads VRoid's CC0 sample models into the gitignored assets/candidates/, to
# compare as the default avatar. It checks each against its known hash, and skips one already there.
# To make one the default, shrink it into place and update its notice:
#   shrink-textures.py assets/candidates/Vita.vrm plugins/companions/dashboard/defaults/avatar.vrm
set -euo pipefail

source=https://raw.githubusercontent.com/madjin/vrm-samples/e16eb187100149a315ad92c3c9968f1d5baa6c7d/vroid/beta
target=$(cd "$(dirname "$0")/../../.." && pwd)/assets/candidates
mkdir -p "$target"
cd "$target"

fetch() {
  local hash=$1 file=$2
  if ! shasum -a 256 --check --status 2>/dev/null <<<"$hash  $file"; then
    curl --silent --show-error --fail --output "$file.part" "$source/$file"
    if ! shasum -a 256 --check --status <<<"$hash  $file.part"; then
      echo "fetch-candidates: $file does not match its known hash" >&2
      return 1
    fi
    mv "$file.part" "$file"
  fi
  echo "$target/$file"
}

pids=()
while read -r hash file; do
  fetch "$hash" "$file" &
  pids+=("$!")
done <<'EOF'
d8fb05f33e377df028cb6b9d58c441ce68326c41fa23f6c735d40c65ae3dc710 Sakurada_Fumiriya.vrm
b7bcad5e5890abc4d7c65f9afc31da2445db03197d44f1ec10447f9db5abeaff Sendagaya_Shibu.vrm
1e177c1a7b14f783a9c48395831db8616260d3bddd4154cb2784b779adca49b5 Sendagaya_Shino.vrm
b1372131bdbf233f46320146d565f342a7e4f6f4b8f2aefb301f1a283ec07e1e Victoria_Rubin.vrm
f2bf78f28a24e2f75f5ca0b6c3b646654c394e4b03592dfaa0d0633ef0972b4d Vita.vrm
eaf902e041a7a810f1423599ae75682f61184ab6ef0206da9a8ed9caa8ec3a9d Vivi.vrm
EOF
status=0
for pid in "${pids[@]}"; do wait "$pid" || status=1; done
exit "$status"
