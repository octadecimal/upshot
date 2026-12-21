#!/usr/bin/env bash
set -euo pipefail

archive=$(realpath "$1")
node_binary=$(realpath "$2")
fixture=$(realpath tests/receiver-systemd)
units=$(realpath deployment/systemd)
guide=$(realpath docs/receiver-systemd.md)
work=$(mktemp -d "${RUNNER_TEMP:?}/receiver-boot.XXXXXX")
cd "$work"

image_base=https://cloud-images.ubuntu.com/releases/noble/release
image=ubuntu-24.04-server-cloudimg-amd64.img
for file in SHA256SUMS SHA256SUMS.gpg "$image"; do
    curl --fail --silent --show-error --location --proto '=https' --proto-redir '=https' \
        --retry 2 --connect-timeout 15 --max-time 150 --output "$file" "$image_base/$file"
done
gpgv --keyring /usr/share/keyrings/ubuntu-cloudimage-keyring.gpg SHA256SUMS.gpg SHA256SUMS
awk -v file="$image" '$2 == file || $2 == "*" file' SHA256SUMS | sha256sum --check --strict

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

qemu-img create -q -f qcow2 -F qcow2 -b "$work/$image" guest.qcow2
qemu-img resize -q guest.qcow2 +2G
truncate -s 128M state.ext4
mkfs.ext4 -q -L receiver-state state.ext4
cp /usr/share/OVMF/OVMF_VARS_4M.fd firmware-vars.fd

acceleration=(-accel tcg,thread=multi -cpu max)
if [[ -r /dev/kvm && -w /dev/kvm ]]; then
    acceleration=(-accel kvm -cpu host)
fi

printf 'Booting the verified Ubuntu guest without a network interface (%s).\n' "${acceleration[1]}"
if ! timeout --kill-after=10s 7m qemu-system-x86_64 "${acceleration[@]}" -smp 2 -m 2048 \
    -nodefaults -display none -serial file:guest.log -nic none \
    -drive if=pflash,format=raw,readonly=on,file=/usr/share/OVMF/OVMF_CODE_4M.fd \
    -drive if=pflash,format=raw,file=firmware-vars.fd \
    -drive if=virtio,format=qcow2,file=guest.qcow2 \
    -drive if=virtio,format=raw,file=state.ext4 \
    -cdrom seed.iso; then
    tail -n 100 guest.log >&2
    exit 1
fi
if ! grep -F 'Receiver reboot acceptance passed.' guest.log; then
    tail -n 100 guest.log >&2
    exit 1
fi
grep -E 'Enabled socket activated after guest boot|Persistent masks and reserved port survived guest reboot' guest.log
