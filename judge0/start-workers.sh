#!/bin/bash
set -euo pipefail

# The cgv2 image initializes controllers as judge0. Delegate only this
# container's private cgroup so its worker startup can create child groups.
cg_root=/sys/fs/cgroup
if [[ -f "$cg_root/cgroup.controllers" ]]; then
    sudo chown "$(id -u):$(id -g)" \
        "$cg_root" \
        "$cg_root/cgroup.procs" \
        "$cg_root/cgroup.subtree_control"
fi

exec ./scripts/workers
