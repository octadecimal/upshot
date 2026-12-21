#!/usr/bin/env bash
set -euo pipefail

archive=$(realpath "$1")
node_binary=$(realpath "$2")
image_dir=$(realpath "$3")
fixture=$(realpath tests/receiver-systemd)
units=$(realpath deployment/systemd)
guide=$(realpath docs/receiver-systemd.md)
work=$(mktemp -d "${RUNNER_TEMP:?}/receiver-boot.XXXXXX")
cd "$work"

image=ubuntu-24.04-server-cloudimg-amd64.img
(
    cd "$image_dir"
    gpgv --keyring /usr/share/keyrings/ubuntu-cloudimage-keyring.gpg SHA256SUMS.gpg SHA256SUMS
    awk -v file="$image" '$2 == file || $2 == "*" file' SHA256SUMS | sha256sum --check --strict
)

mkdir -p seed/fixture/deployment
cp -a "$units" seed/fixture/deployment/
cp "$fixture/boot-guest.sh" "$fixture/check-port.py" seed/fixture/
cp "$archive" seed/fixture/package.tgz
cp "$node_binary" seed/fixture/node
awk '/<!-- receiver-setup-start -->/{reading=1; next}
     /<!-- receiver-setup-end -->/{reading=0}
     reading && !/^```/{print}' "$guide" > seed/fixture/setup.sh
test -s seed/fixture/setup.sh
printf 'instance-id: upshot-receiver-boot\nlocal-hostname: upshot-receiver-boot\n' > seed/meta-data
printf 'version: 2\nethernets: {}\n' > seed/network-config
cat > seed/user-data <<'CLOUD'
#cloud-config
runcmd:
  - [ mount, -o, ro, /dev/disk/by-label/cidata, /mnt ]
  - [ cp, -a, /mnt/fixture, /root/upshot-boot ]
  - [ bash, /root/upshot-boot/boot-guest.sh, setup ]
CLOUD
xorriso -as mkisofs -quiet -V cidata -J -R -o seed.iso seed

qemu-img create -q -f qcow2 -F qcow2 -b "$image_dir/$image" guest.qcow2
qemu-img resize -q guest.qcow2 +2G
truncate -s 128M state.ext4
mkfs.ext4 -q -L receiver-state state.ext4
cp /usr/share/OVMF/OVMF_VARS_4M.fd firmware-vars.fd

acceleration=(-accel tcg,thread=multi -cpu max)
if [[ -r /dev/kvm && -w /dev/kvm ]]; then
    acceleration=(-accel kvm -cpu host)
fi

run_phase() {
    local phase=$1 duration=$2 marker=$3 guest_status=0 started=$SECONDS
    local console="$RUNNER_TEMP/receiver-boot-$phase.log"
    printf 'Starting guest phase %s (%s, %s limit).\n' "$phase" "${acceleration[1]}" "$duration"
    timeout --kill-after=10s "$duration" qemu-system-x86_64 "${acceleration[@]}" -smp 2 -m 2048 \
        -nodefaults -display none -monitor none -serial stdio -nic none \
        -drive if=pflash,format=raw,readonly=on,file=/usr/share/OVMF/OVMF_CODE_4M.fd \
        -drive if=pflash,format=raw,file=firmware-vars.fd \
        -drive if=virtio,format=qcow2,file=guest.qcow2 \
        -drive if=virtio,format=raw,file=state.ext4 \
        -cdrom seed.iso | tee "$console" |
        awk '/Receiver guest|Enabled socket activated|Persistent masks|Guest acceptance failed|Receiver reboot acceptance passed|reboot: Power down/ {print; fflush()}' ||
        guest_status=$?
    if (( guest_status != 0 )) || ! grep -Fq "$marker" "$console" ||
        ! grep -Fq "Receiver guest $phase exited with status 0." "$console"; then
        printf 'Guest phase %s ended without verification (QEMU status %s).\n' "$phase" "$guest_status" >&2
        tail -n 100 "$console" >&2
        return 1
    fi
    printf 'QEMU exited successfully after guest phase %s in %ss.\n' "$phase" "$((SECONDS - started))"
}

# Keep the guest disk, state filesystem and firmware variables across launches.
# Include time for Ubuntu's initial provisioning and a clean shutdown.
# Require a clean exit before booting that guest again.
run_phase setup 8m "Receiver guest staged on kernel boot"
run_phase socket-activation 4m "Enabled socket activated after guest boot"
run_phase persistent-withdrawal 4m "Receiver reboot acceptance passed."
