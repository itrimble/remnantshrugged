#!/bin/bash
# box.sh jobs.json [NAME=FILE...]  under the shared GPU lock
set -euo pipefail; R=$HOME/.local/src/speech-rocmfpx; W=$HOME/voice-work
exec 9>"$XDG_RUNTIME_DIR/bench-gpu.lock"; flock -w 60 9 || { echo "GPU lock is held"; exit 1; }
bwrap --unshare-all --die-with-parent --ro-bind /usr /usr --ro-bind /etc/ld.so.cache /etc/ld.so.cache --symlink usr/lib /lib --symlink usr/lib /lib64 --symlink usr/bin /bin \
 --proc /proc --dev /dev --dev-bind /dev/dri /dev/dri --ro-bind /sys /sys --tmpfs /tmp --dir /home/v --clearenv --setenv PATH /usr/bin --setenv HOME /home/v \
 --ro-bind "$R" /src --ro-bind $HOME/models/media/drama3-rocmfpx /models --bind "$W" /work python3 -I /work/run.py "/work/$1" "${@:2}" 9>&-
