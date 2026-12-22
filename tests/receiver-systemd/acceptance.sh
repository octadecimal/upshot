#!/usr/bin/env bash
set -Eeuo pipefail
trap 'printf "Systemd acceptance failed at line %s\n" "$LINENO" >&2' ERR
archive=$1 upgrade_archive=$2 node_binary=$3 runner_temp=$4
app=/usr/local/lib/upshot-receiver
state=/var/lib/upshot-receiver
fixture=/run/upshot-receiver-fixture
units=/usr/local/lib/systemd/system
user=upshot-receiver
service=upshot-receiver.service
socket=upshot-receiver.socket
block=upshot-receiver-block.service
home=$state/home
test_root=$(realpath tests/receiver-systemd)
admin_port=18240
device_port=1023

must_fail() {
    if "$@"; then
        printf 'Unexpected success: %s\n' "$1" >&2
        return 1
    fi
}

[[ $(id -u) == 0 && $(cat /proc/1/comm) == systemd ]]
printf 'Disposable runner: %s, Linux %s, %s logical CPUs, %s.\n' \
    "$(systemctl --version | sed -n '1p')" "$(uname -r)" "$(nproc)" "$(grep '^MemTotal:' /proc/meminfo)"
for reserved in "$app" "$state" "$fixture" "$units/$service" "$units/$socket" "$units/$block"; do
    [[ ! -e "$reserved" && ! -L "$reserved" ]]
done
must_fail getent passwd "$user"
must_fail getent group "$user"
for port in "$admin_port" "$device_port" 8443; do
    [[ -z $(ss -H -ltn "sport = :$port") ]]
done

work=$(mktemp -d "$runner_temp/receiver-systemd.XXXXXX")
cleanup() {
    status=$?
    trap - EXIT
    if (( status != 0 )); then
        systemctl show -p ExecStartPre -p Result "$socket" "$service" || true
        printf 'Test mount namespace: %s. PID 1 mount namespace: %s.\n' \
            "$(readlink /proc/self/ns/mnt)" "$(readlink /proc/1/ns/mnt)"
        nsenter -t 1 -m -- findmnt -n -o TARGET,OPTIONS --mountpoint "$state" || true
        nsenter -t 1 -m -- cat /proc/sys/net/ipv4/ip_unprivileged_port_start || true
        journalctl --no-pager -u "$socket" -u "$service" -u "$block" -n 70 || true
    fi
    if [[ -n ${holder:-} ]]; then kill "$holder" 2>/dev/null || true; fi
    if [[ -n ${canary_pid:-} ]]; then systemctl stop upshot-receiver-canary.service || status=1; fi
    if [[ -e "$units/$socket" ]]; then systemctl disable --no-reload "$socket" || status=1; fi
    systemctl mask --now "$socket" "$service" || status=1
    if [[ -e "$units/$block" ]]; then systemctl stop "$block" || status=1; fi
    rm -f "$units/$socket" "$units/$service" "$units/$block" \
        "/run/systemd/system/$service.d/github-fixture.conf" "$fixture/github" \
        "/run/systemd/system/$service.d/fixture.conf" "/run/systemd/system/$service.d/limit-fixture.conf"
    systemctl unmask "$socket" "$service" || status=1
    systemctl daemon-reload || status=1
    if mountpoint -q "$state"; then umount "$state" || status=1; fi
    exit "$status"
}
trap cleanup EXIT

bash "$test_root/layout.sh"
awk '/<!-- receiver-setup-start -->/{reading=1; next}
     /<!-- receiver-setup-end -->/{reading=0}
     reading && !/^```/{print}' docs/receiver-systemd.md > "$work/setup.sh"
install -d -m 0755 "$app/releases/test-a/node/bin" "$app/releases/test-a/upshot" "$app/test-bin" "$state" "$fixture"
truncate -s 128M "$work/state.ext4"
mkfs.ext4 -q "$work/state.ext4"
mount -o loop,nosuid,nodev,noexec "$work/state.ext4" "$state"
tar -xf "$archive" -C "$app/releases/test-a/upshot" --strip-components=1 --no-same-owner
ln -s releases/test-a "$app/current"
# Place the executable fixture on the same executable filesystem as Node.
# The runner's /run may be mounted noexec.
install -m 0755 "$test_root/tailscale" "$app/test-bin/tailscale"
install -m 0644 "$test_root/check-port.py" "$fixture/check-port.py"
printf '{}\n' > "$fixture/serve.json"
cp /etc/hosts "$fixture/hosts"
printf '\n127.0.0.1 receiver.example.ts.net\n' >> "$fixture/hosts"
openssl req -x509 -newkey rsa:2048 -nodes -days 1 \
    -subj /CN=receiver.example.ts.net -addext subjectAltName=DNS:receiver.example.ts.net \
    -keyout "$fixture/key.pem" -out "$fixture/cert.pem" > "$work/cert.log" 2>&1

refuses() {
    local reason=$1; shift
    if "$@" > "$work/refusal" 2>&1 || ! grep -F "$reason" "$work/refusal"; then
        cat "$work/refusal" >&2
        return 1
    fi
}
wait_for() {
    local attempt
    for ((attempt=0; attempt<160; attempt++)); do
        if "$@"; then return; fi
        sleep 0.25
    done
    printf 'Timed out waiting for %s\n' "$*" >&2
    return 1
}
hold_port() {
    local port=$1
    mkfifo "$work/holder-input"
    exec 8<>"$work/holder-input"
    python3 "$test_root/check-port.py" "$port" hold <&8 > "$work/holder-ready" &
    holder=$!
    wait_for grep -q ready "$work/holder-ready"
}
release_port() {
    kill "$holder"
    wait "$holder" 2>/dev/null || true
    unset holder
    exec 8>&-
    rm "$work/holder-input" "$work/holder-ready"
}

refuses "staged release lacks Node" bash "$work/setup.sh"
install -m 0755 "$node_binary" "$app/releases/test-a/node/bin/node"
chmod 0777 "$state"
refuses "without group or other write access: $state" bash "$work/setup.sh"
chmod 0755 "$state"
for port in "$admin_port" "$device_port"; do
    hold_port "$port"
    refuses "TCP port $port is already listening" bash "$work/setup.sh"
    release_port
done
[[ ! -e "$app/.prepared" ]]
must_fail getent passwd "$user"

# Simulate an interruption immediately after the setup stamp and first mask.
install -m 0600 /dev/null "$app/.prepared"
systemctl mask "$socket"
bash "$work/setup.sh"
bash "$work/setup.sh"

install -d -m 0755 "$fixture/harness/app" "$fixture/harness/tests/receiver-systemd"
install -d -o "$user" -g "$user" -m 0700 "$fixture/synthetic"
cp -a app/{cli,demo,server,shared,node_modules,package.json} "$fixture/harness/app/"
install -m 0644 "$test_root/load.mts" "$fixture/harness/tests/receiver-systemd/load.mts"
chown "$user:$user" "$fixture/serve.json" "$fixture/key.pem"

masked() {
    [[ $(systemctl is-enabled "$service" 2>/dev/null || true) == masked &&
       $(systemctl is-enabled "$socket" 2>/dev/null || true) == masked ]]
}
closed() {
    ! systemctl is-active --quiet "$service" "$socket" &&
        [[ -z $(ss -H -ltn "sport = :$device_port or sport = :$admin_port") ]]
}
offline() {
    masked
    closed
    must_fail systemctl start "$socket" "$service" >/dev/null
    must_fail python3 "$test_root/check-port.py" "$device_port" listening
    runuser -u nobody -- python3 "$fixture/check-port.py" "$device_port" privileged
    masked
    closed
}
offline
must_fail runuser -u nobody -- test -x "$home"
must_fail runuser -u "$user" -- test -w "$app/current/node/bin/node"
[[ $(getent passwd "$user" | cut -d: -f6,7) == "$home:/usr/sbin/nologin" ]]
[[ $(stat -c '%a' "$home") == 700 ]]

install -d -m 0755 "/run/systemd/system/$service.d"
cat > "/run/systemd/system/$service.d/fixture.conf" <<EOF
[Service]
Environment=PATH=$app/test-bin NODE_EXTRA_CA_CERTS=$fixture/cert.pem
BindReadOnlyPaths=$fixture/hosts:/etc/hosts
IPAddressDeny=any
IPAddressAllow=localhost
EOF
systemctl daemon-reload

activate_socket() {
    systemctl unmask "$socket" "$service"
    for unit in "$socket" "$service" "$block"; do
        [[ $(systemctl show -p LoadState --value "$unit") == loaded ]]
        if systemctl is-failed --quiet "$unit"; then systemctl reset-failed "$unit"; fi
    done
    systemctl start "$socket"
}
withdraw() {
    systemctl disable --no-reload "$socket"
    systemctl mask --now "$socket" "$service"
    [[ ! -L "/etc/systemd/system/sockets.target.wants/$socket" ]]
}
receiver() {
    runuser -u "$user" -- env -i HOME="$home" PATH=/usr/bin:/bin \
        "$app/current/node/bin/node" "$app/current/upshot/tools/upshot.mjs" dashboard receiver "$@"
}
ready() {
    receiver status 2>/dev/null | grep -Fq 'command listener at http://127.0.0.1:18240'
}
verify_limits() {
    local cgroup cpu period
    cgroup=/sys/fs/cgroup$(systemctl show --property=ControlGroup --value "$service")
    read -r cpu period < "$cgroup/cpu.max"
    (( cpu * 2 == period ))
    [[ $(<"$cgroup/memory.high") == 201326592 ]]
    [[ $(<"$cgroup/memory.max") == 268435456 ]]
    [[ $(<"$cgroup/memory.swap.max") == 0 ]]
    [[ $(<"$cgroup/pids.max") == 32 ]]
}
main_pid() { systemctl show --property=MainPID --value "$service"; }
load() {
    local cgroup
    cgroup=/sys/fs/cgroup$(systemctl show --property=ControlGroup --value "$service")
    runuser -u "$user" -- env -i HOME="$home" PATH=/usr/bin:/bin RECEIVER_CGROUP="$cgroup" \
        "$app/current/node/bin/node" "$fixture/harness/tests/receiver-systemd/load.mts" \
        "$1" "$fixture/synthetic" "$home" "$fixture"
}

printf 'synthetic-only\n' > "$fixture/github"
chmod 0400 "$fixture/github"
systemd-run --unit=upshot-receiver-canary.service --property="LoadCredential=hidden:$fixture/github" /usr/bin/sleep 300
canary_pid=$(systemctl show -p MainPID --value upshot-receiver-canary.service)
[[ "$canary_pid" != 0 ]]

# This host has working controllers. A bad effective limit must still
# reject activation and produce the same persistent block.
printf '[Service]\nMemoryMax=infinity\n' > "/run/systemd/system/$service.d/limit-fixture.conf"
systemctl daemon-reload
activate_socket
python3 "$test_root/check-port.py" "$device_port" listening
wait_for masked
wait_for closed
offline
[[ ! -d "$home/.upshot-dashboard" ]]
rm "/run/systemd/system/$service.d/limit-fixture.conf"
# Exercise the documented drop-in under the real unit's namespace, with a
# separate canary unit's credential that must remain hidden from this unit.
cat > "$fixture/harness/credential.mjs" <<'EOF'
import { readdirSync } from "node:fs";
import { hostToken } from "./app/server/machines/github.ts";
const dir = process.env.CREDENTIALS_DIRECTORY;
if (dir !== "/run/credentials/upshot-receiver.service" ||
    readdirSync("/run/credentials").join() !== "upshot-receiver.service" ||
    readdirSync(dir).join() !== "github" || hostToken() !== "synthetic-only") process.exit(1);
EOF
awk '/<!-- github-credential-start -->/{reading=1; next}
     /<!-- github-credential-end -->/{reading=0}
     reading && !/^```/{print}' docs/work-dashboard.md |
    sed "s|/etc/upshot-secrets/github|$fixture/github|" > "/run/systemd/system/$service.d/github-fixture.conf"
cat >> "/run/systemd/system/$service.d/github-fixture.conf" <<EOF
ExecStartPre=$app/current/node/bin/node $fixture/harness/credential.mjs
EOF
systemctl daemon-reload

activate_socket
systemctl enable "$socket"
must_fail systemctl is-active --quiet "$service"
started_at=$(date +%s%N)
python3 "$test_root/check-port.py" "$device_port" listening
wait_for ready
ready_at=$(date +%s%N)
pid=$(main_pid)
[[ $(readlink "/proc/$pid/exe") == "$app/releases/test-a/node/bin/node" ]]
grep -Fx "HOME=$home" < <(tr '\0' '\n' < "/proc/$pid/environ")
grep -Fx "PATH=$app/test-bin" < <(tr '\0' '\n' < "/proc/$pid/environ")
grep -Fx "LISTEN_PID=$pid" < <(tr '\0' '\n' < "/proc/$pid/environ")
grep -Fx "LISTEN_FDS=1" < <(tr '\0' '\n' < "/proc/$pid/environ")
readlink "/proc/$pid/fd/3" > "$fixture/socket-inode"
grep -Eq '^socket:\[[0-9]+\]$' "$fixture/socket-inode"
flags=$(awk '$1 == "flags:" {print $2}' "/proc/$pid/fdinfo/3")
(( (8#$flags & 02000000) != 0 ))
printf 'The receiver owns the systemd device socket at close-on-exec fd 3.\n'
[[ $(ss -H -ltn "sport = :$device_port" | awk '{print $4}') == 127.0.0.1:$device_port ]]
[[ $(ss -H -ltn "sport = :$admin_port" | awk '{print $4}') == 127.0.0.1:$admin_port ]]
verify_limits
identity=$(receiver status | grep '^Local receiver identity: ')
build_header=$(receiver status | sed -n '1p' | cut -d')' -f1)
cgroup=/sys/fs/cgroup$(systemctl show --property=ControlGroup --value "$service")
cpu_usec() { awk '$1 == "usage_usec" {print $2}' "$cgroup/cpu.stat"; }
printf 'Startup: ready_ms=%s cpu_us=%s memory_peak_bytes=%s task_count=%s\n' \
    "$(((ready_at - started_at) / 1000000))" "$(cpu_usec)" "$(<"$cgroup/memory.peak")" "$(<"$cgroup/pids.current")"
before_idle=$(cpu_usec)
sleep 2
printf 'Idle (2s): cpu_us=%s memory_bytes=%s task_count=%s\n' \
    "$(($(cpu_usec) - before_idle))" "$(<"$cgroup/memory.current")" "$(<"$cgroup/pids.current")"
receiver preview owner@example.test --acknowledge-outbound
grep -Fx 'status --json' "$home/fixture-status-calls"
grep -Fx 'serve status --json' "$home/fixture-status-calls"
[[ ! -e "$home/inherited-device-socket" ]]
printf 'Both Tailscale status subprocesses completed without the activation socket or environment.\n'
load load
[[ ! -e "$home/inherited-device-socket" ]]
printf 'Receiver home after workload: %s bytes of apparent file data.\n' "$(du -sb "$home" | cut -f1)"
printf 'Candidate runtime and package: %s bytes of apparent file data.\n' "$(du -sb "$app/releases/test-a" | cut -f1)"

receiver off
withdraw
offline
rm "/run/systemd/system/$service.d/github-fixture.conf" "$fixture/github"
systemctl daemon-reexec
offline
grep -Fq 'http://127.0.0.1:1023' "$fixture/serve.json"
[[ $(systemctl show -p MainPID --value upshot-receiver-canary.service) == "$canary_pid" ]]

# The second release has its own fixture version, built and packed from the
# same sources. Switching versions and rolling back preserves private state.
install -d -m 0755 "$app/releases/test-b/upshot"
cp -a "$app/releases/test-a/node" "$app/releases/test-b/"
tar -xf "$upgrade_archive" -C "$app/releases/test-b/upshot" --strip-components=1 --no-same-owner
select_release() {
    ln -s "releases/$1" "$app/.next"
    mv -Tf "$app/.next" "$app/current"
}
for slot in test-b test-a; do
    select_release "$slot"
    activate_socket
    python3 "$test_root/check-port.py" "$device_port" listening
    wait_for ready
    [[ $(readlink "/proc/$(main_pid)/exe") == "$app/releases/$slot/node/bin/node" ]]
    [[ $(receiver status | grep '^Local receiver identity: ') == "$identity" ]]
    verify_limits
    if [[ "$slot" == test-a ]]; then
        [[ $(receiver status | sed -n '1p' | cut -d')' -f1) == "$build_header" ]]
        load rollback
    else
        [[ $(receiver status) == *"Upshot dashboard 0.0.0-systemd-fixture"* ]]
    fi
    withdraw
    offline
done

# An unsupported configuration is preserved and both units are blocked.
# This fixture changes only the format version and restores the current
# file afterward. It never replaces grants or revocations with snapshots.
config="$home/.upshot-dashboard/app/private-receiver.json"
cp "$config" "$work/current-config.json"
runuser -u "$user" -- python3 - "$config" <<'PY'
import json
from pathlib import Path
import sys

path = Path(sys.argv[1])
config = json.loads(path.read_text())
config["version"] = 0
path.write_text(json.dumps(config))
PY
activate_socket
python3 "$test_root/check-port.py" "$device_port" listening
wait_for masked
wait_for closed
offline
grep -Fq '"version": 0' "$config"
install -o "$user" -g "$user" -m 0600 "$work/current-config.json" "$config"

# A startup failure while the other loopback listener is occupied must end
# in the same persistent block as a withdrawal.
hold_port "$admin_port"
activate_socket
python3 "$test_root/check-port.py" "$device_port" listening
wait_for masked
release_port
wait_for closed
offline

# Let the first two crashes recover, then exhaust the three-start budget.
activate_socket
python3 "$test_root/check-port.py" "$device_port" listening
wait_for ready
new_pid() { local now; now=$(main_pid); [[ "$now" != 0 && "$now" != "$previous" ]]; }
for attempt in 1 2; do
    previous=$(main_pid)
    kill -KILL "$previous"
    wait_for new_pid
    wait_for ready
done
kill -KILL "$(main_pid)"
wait_for masked
wait_for closed
offline
rm "$units/$socket" "$units/$service" "$units/$block"
systemctl daemon-reload
offline
[[ -f "$home/.upshot-dashboard/app/machines.json" ]]
[[ $(systemctl show -p MainPID --value upshot-receiver-canary.service) == "$canary_pid" ]]
systemctl stop upshot-receiver-canary.service
unset canary_pid
printf 'Systemd socket activation, descriptor isolation, limits, release switch, rollback and fail-closed withdrawal passed.\n'
