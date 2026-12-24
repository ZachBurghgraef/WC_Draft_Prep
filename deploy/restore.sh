#!/usr/bin/env bash
# Put a backup back, or check that one could be (deploy/README.md, "Backups"). On the VM:
#   deploy/restore.sh --check "<address of the copy>"   # read it, change nothing
#   deploy/restore.sh "<address of the copy>"           # replace the league's data with it
# The address is a one-object, read-only pre-authenticated request from Oracle's website. It asks
# for the backup private key, which is never stored here.
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
export COMPOSE_FILE="${COMPOSE_FILE:-$here/compose.yaml}"
[[ $# -gt 0 ]] || { sed -n '2,6s/^# \{0,1\}//p' "$0" >&2; exit 2; }

tty=()
[[ -t 0 ]] || tty=(-T)
restore=(docker compose run --rm --no-deps "${tty[@]}" backup python -m wcd_api.backup restore "$@")

for arg in "$@"; do
  [[ "$arg" != --check ]] || exec "${restore[@]}"
done

# The API must not write while its database is swapped, and its memory of who's signed in must go.
echo "Stopping the site's API until this is done."
docker compose stop api backup
trap 'docker compose up -d --wait --wait-timeout 180 api backup' EXIT
"${restore[@]}"
