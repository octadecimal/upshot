#!/usr/bin/env bash
set -euo pipefail
archive=$1 node_binary=$2 runner_temp=$3
app=/opt/upshot-receiver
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

[[ $(id -u) == 0 && $(cat /proc/1/comm) == systemd ]]
for reserved in "$app" "$state" "$fixture" "$units/$service" "$units/$socket" "$units/$block"; do
    [[ ! -e "$reserved" && ! -L "$reserved" ]]
done
! getent passwd "$user"
! getent group "$user"
for port in "$admin_port" "$device_port"; do
    [[ -z $(ss -H -ltn "sport = :$port") ]]
done

work=$(mktemp -d "$runner_temp/receiver-systemd.XXXXXX")
cleanup() {
    status=$?
    trap - EXIT
    if (( status != 0 )); then
        journalctl --no-pager -u "$socket" -u "$service" -u "$block" -n 70 || true
    fi
    if [[ -n ${holder:-} ]]; then kill "$holder" 2>/dev/null || true; fi
    systemctl mask --now "$socket" "$service" || status=1
    systemctl stop "$block" || status=1
    systemctl disable "$socket" || status=1
    rm -f "$units/$socket" "$units/$service" "$units/$block" \
        "/run/systemd/system/$service.d/fixture.conf"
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
install -d -m 0755 "$app/releases/test-a/node/bin" "$app/releases/test-a/upshot" "$state" "$fixture"
truncate -s 128M "$work/state.ext4"
mkfs.ext4 -q "$work/state.ext4"
mount -o loop,nosuid,nodev,noexec "$work/state.ext4" "$state"
tar -xf "$archive" -C "$app/releases/test-a/upshot" --strip-components=1 --no-same-owner
ln -s releases/test-a "$app/current"
install -m 0755 "$test_root/tailscale" "$fixture/tailscale"
printf '{}\n' > "$fixture/serve.json"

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
hold_admin_port() {
    mkfifo "$work/holder-input"
    exec 8<>"$work/holder-input"
    python3 "$test_root/check-port.py" "$admin_port" hold <&8 > "$work/holder-ready" &
    holder=$!
    wait_for grep -q ready "$work/holder-ready"
}
release_admin_port() {
    kill "$holder"
    wait "$holder" 2>/dev/null || true
    unset holder
    exec 8>&-
    rm "$work/holder-input" "$work/holder-ready"
}

refuses "staged release lacks Node" bash "$work/setup.sh"
install -m 0755 "$node_binary" "$app/releases/test-a/node/bin/node"
chmod 0777 "$state"
refuses "Expected administrator-owned mode 0755" bash "$work/setup.sh"
chmod 0755 "$state"
hold_admin_port
refuses "TCP port $admin_port is already listening" bash "$work/setup.sh"
release_admin_port
[[ ! -e "$app/.prepared" ]]
! getent passwd "$user"

# Simulate an interruption immediately after the setup stamp and first mask.
install -m 0600 /dev/null "$app/.prepared"
systemctl mask "$socket"
bash "$work/setup.sh"
bash "$work/setup.sh"

masked() {
    [[ $(systemctl is-enabled "$service" 2>/dev/null) == masked &&
       $(systemctl is-enabled "$socket" 2>/dev/null) == masked ]]
}
closed() {
    ! systemctl is-active --quiet "$service" "$socket" &&
        [[ -z $(ss -H -ltn "sport = :$device_port or sport = :$admin_port") ]]
}
offline() {
    masked
    closed
    ! systemctl start "$socket" "$service" >/dev/null 2>&1
    ! python3 "$test_root/check-port.py" "$device_port" listening
    runuser -u nobody -- python3 "$test_root/check-port.py" "$device_port" privileged
    masked
    closed
}
offline
! runuser -u nobody -- test -x "$home"
! runuser -u "$user" -- test -w "$app/current/node/bin/node"
[[ $(getent passwd "$user" | cut -d: -f6,7) == "$home:/usr/sbin/nologin" ]]
[[ $(stat -c '%a' "$home") == 700 ]]

install -d -m 0755 "/run/systemd/system/$service.d"
cat > "/run/systemd/system/$service.d/fixture.conf" <<EOF
[Service]
Environment=PATH=$fixture
IPAddressDeny=any
IPAddressAllow=localhost
EOF
systemctl daemon-reload

activate_socket() {
    systemctl unmask "$socket" "$service"
    systemctl reset-failed "$socket" "$service" "$block"
    systemctl start "$socket"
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

activate_socket
systemctl enable "$socket"
! systemctl is-active --quiet "$service"
python3 "$test_root/check-port.py" "$device_port" listening
wait_for ready
pid=$(main_pid)
[[ $(readlink "/proc/$pid/exe") == "$app/releases/test-a/node/bin/node" ]]
grep -Fx "HOME=$home" < <(tr '\0' '\n' < "/proc/$pid/environ")
grep -Fx "LISTEN_PID=$pid" < <(tr '\0' '\n' < "/proc/$pid/environ")
grep -Fx "LISTEN_FDS=1" < <(tr '\0' '\n' < "/proc/$pid/environ")
readlink "/proc/$pid/fd/3" > "$fixture/socket-inode"
grep -Eq '^socket:\[[0-9]+\]$' "$fixture/socket-inode"
flags=$(awk '$1 == "flags:" {print $2}' "/proc/$pid/fdinfo/3")
(( (8#$flags & 02000000) != 0 ))
[[ $(ss -H -ltn "sport = :$device_port" | awk '{print $4}') == 127.0.0.1:$device_port ]]
[[ $(ss -H -ltn "sport = :$admin_port" | awk '{print $4}') == 127.0.0.1:$admin_port ]]
verify_limits
identity=$(receiver status | grep '^Local receiver identity: ')
receiver preview owner@example.test --acknowledge-outbound
grep -Fx 'status --json' "$home/fixture-status-calls"
grep -Fx 'serve status --json' "$home/fixture-status-calls"
[[ ! -e "$home/inherited-device-socket" ]]

receiver off
systemctl mask --now "$socket" "$service"
systemctl disable "$socket"
offline

# Both releases use the candidate package. The release-slot switch and
# subsequent rollback must preserve the current home and identity.
cp -a "$app/releases/test-a" "$app/releases/test-b"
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
    systemctl mask --now "$socket" "$service"
    offline
done

# A startup failure while the other loopback listener is occupied must end
# in the same persistent block as a withdrawal.
hold_admin_port
activate_socket
python3 "$test_root/check-port.py" "$device_port" listening
wait_for masked
release_admin_port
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
printf 'Systemd socket activation, descriptor isolation, limits, release switch, rollback and fail-closed withdrawal passed.\n'
