#!/usr/bin/env bash
set -euo pipefail

for artifact in upshot-receiver.service upshot-receiver.socket upshot-receiver-block.service upshot-receiver.sysusers upshot-receiver.tmpfiles; do
    if [[ ! -s "deployment/systemd/$artifact" ]]; then
        printf 'Missing systemd setup artifact: %s\n' "$artifact" >&2
        exit 1
    fi
done
