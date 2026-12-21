#!/usr/bin/env bash
set -euo pipefail
exec >/dev/console 2>&1
phase=${1:-verification}
printf 'Receiver guest %s entered.\n' "$phase"
trap 'exit 129' HUP
trap 'exit 143' TERM
trap 'result=$?
if (( result != 0 )); then exec >/dev/console 2>&1; fi
printf "Receiver guest %s exited with status %s.\n" "$phase" "$result"
if (( result != 0 )); then
    echo "Guest acceptance failed at line $LINENO"
    journalctl --no-pager -u upshot-receiver.socket -u upshot-receiver.service -n 40 || true
    systemctl --no-block poweroff
fi' EXIT

cd /root/upshot-boot
app=/usr/local/lib/upshot-receiver
state=/var/lib/upshot-receiver
service=upshot-receiver.service
socket=upshot-receiver.socket
boot_id=$(cat /proc/sys/kernel/random/boot_id)

receiver_status() {
    runuser -u upshot-receiver -- env -i HOME="$state/home" PATH=/usr/bin:/bin \
        "$app/current/node/bin/node" "$app/current/upshot/tools/upshot.mjs" dashboard receiver status
}

if [[ ${1:-} == setup ]]; then
    if [[ -f staging-boot ]]; then exit 0; fi
    # This cloud image normally waits for an interface on every boot.
    # The disposable guest has no network device.
    systemctl mask --now systemd-networkd-wait-online.service
    # The later boots use the console for test output. An interactive
    # serial login would hang up that terminal while the check is running.
    systemctl mask --no-reload serial-getty@ttyS0.service
    install -d -m 0755 "$state" "$app/releases/candidate/node/bin" "$app/releases/candidate/upshot"
    printf 'LABEL=receiver-state %s ext4 defaults,nosuid,nodev,noexec 0 2\n' "$state" >> /etc/fstab
    systemctl daemon-reload
    mount "$state"
    install -m 0755 node "$app/releases/candidate/node/bin/node"
    tar -xf package.tgz -C "$app/releases/candidate/upshot" --strip-components=1 --no-same-owner
    ln -s releases/candidate "$app/current"
    install -m 0644 check-port.py "$app/check-port.py"
    bash setup.sh
    systemctl unmask "$socket" "$service"
    systemctl enable "$socket"
    if systemctl is-active --quiet "$socket" "$service"; then exit 1; fi
    cat > /etc/systemd/system/receiver-boot-check.service <<'UNIT'
[Unit]
Description=Disposable private receiver boot verification
After=upshot-receiver.socket

[Service]
Type=oneshot
ExecStart=/bin/bash /root/upshot-boot/boot-guest.sh
TimeoutStartSec=90

[Install]
WantedBy=multi-user.target
UNIT
    systemctl enable receiver-boot-check.service
    touch /etc/cloud/cloud-init.disabled
    printf '%s\n' "$boot_id" > staging-boot
    printf 'Receiver guest staged on kernel boot %s, boot enablement installed.\n' "$boot_id"
    systemctl --no-block poweroff
    exit 0
fi

[[ "$boot_id" != "$(cat staging-boot)" ]]
[[ $(findmnt -n -o LABEL --mountpoint "$state") == receiver-state ]]
if [[ ! -f activation-boot ]]; then
    phase=socket-activation
    [[ $(systemctl is-enabled "$socket") == enabled ]]
    systemctl is-active --quiet "$socket"
    if systemctl is-active --quiet "$service"; then exit 1; fi
    python3 check-port.py 1023 listening
    for attempt in {1..80}; do
        if receiver_status | grep -F 'command listener at http://127.0.0.1:18240'; then break; fi
        sleep 0.25
    done
    receiver_status | grep -F 'command listener at http://127.0.0.1:18240'
    printf 'Enabled socket activated after guest boot %s, with the dedicated state mount.\n' "$boot_id"
    printf '%s\n' "$boot_id" > activation-boot
    printf '{"target":"http://127.0.0.1:1023"}\n' > residual-serve.json
    systemctl disable --no-reload "$socket"
    systemctl mask --now "$socket" "$service"
    systemctl --no-block poweroff
    exit 0
fi

phase=persistent-withdrawal
[[ "$boot_id" != "$(cat activation-boot)" ]]
[[ $(cat residual-serve.json) == '{"target":"http://127.0.0.1:1023"}' ]]
for unit in "$socket" "$service"; do
    [[ $(systemctl is-enabled "$unit" || true) == masked ]]
    if systemctl start "$unit"; then exit 1; fi
done
[[ ! -L "/etc/systemd/system/sockets.target.wants/$socket" ]]
if systemctl is-active --quiet "$socket" "$service"; then exit 1; fi
if python3 check-port.py 1023 listening; then exit 1; fi
runuser -u nobody -- python3 "$app/check-port.py" 1023 privileged
[[ -z $(ss -H -ltn 'sport = :1023 or sport = :18240') ]]
[[ $(stat -c '%U:%a' "$state/home") == upshot-receiver:700 ]]
printf 'Persistent masks and reserved port survived guest reboot %s.\n' "$boot_id"
printf 'Receiver reboot acceptance passed.\n'
systemctl --no-block poweroff
