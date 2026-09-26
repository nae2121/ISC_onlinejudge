#!/usr/bin/env bash
set -euo pipefail

project_root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
requested=auto
production=false

usage() {
    cat <<'HELP'
Usage: ./scripts/compose.sh [--cgroup auto|v1|v2] [--prod] COMMAND [ARGS...]

Select Judge0/isolate for the Docker daemon's cgroup version.
Options must precede the Docker Compose command.

  ./scripts/compose.sh up -d --build
  ./scripts/compose.sh --cgroup v1 up -d
  ./scripts/compose.sh --cgroup v2 --prod up -d
  ./scripts/compose.sh config
  ./scripts/compose.sh down
HELP
}

die() { echo "Error: $*" >&2; exit 1; }

while (($#)); do
    case "$1" in
        --cgroup)
            (($# >= 2)) || die '--cgroup requires auto, v1 or v2'
            requested=$2
            case "$requested" in auto|v1|v2) ;; *) die "Invalid cgroup version: $requested" ;; esac
            shift 2
            ;;
        --prod) production=true; shift ;;
        --help|-h) usage; exit 0 ;;
        --) shift; break ;;
        -*) die "Unknown option: $1" ;;
        *) break ;;
    esac
done
(($#)) || { usage >&2; exit 1; }

# Query the daemon, not /sys on the CLI host (Docker may be remote or in a VM).
daemon_version=$(docker info --format '{{.CgroupVersion}}') || die 'Cannot query Docker daemon cgroup version'
case "$daemon_version" in
    1|2) detected="v$daemon_version" ;;
    *) die "Unsupported Docker daemon cgroup version: $daemon_version" ;;
esac
if [[ "$requested" != auto && "$requested" != "$detected" ]]; then
    die "Requested $requested but Docker daemon uses $detected. Use --cgroup $detected or auto."
fi

compose_args=(--project-directory "$project_root" -f "$project_root/docker-compose.yml"
    -f "$project_root/docker-compose.cgroup-$detected.yml")
if "$production"; then
    compose_args+=(-f "$project_root/docker-compose.prod.yml")
fi
echo "Judge0: cgroup $detected (Docker daemon), production=$production" >&2
exec docker compose "${compose_args[@]}" "$@"
