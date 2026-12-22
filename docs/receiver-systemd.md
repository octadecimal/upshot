# Prepare a private Linux receiver

Use the [private receiver instructions](work-dashboard.md#run-the-combined-view-on-a-private-vps)
for access, pairing and revocation. This procedure prepares one receiver
under systemd. It starts with both units persistently masked. Use it only
on an approved host after capacity and permissions checks.

## Preflight

- Use systemd 254 or later with unified cgroup v2 and working CPU, memory
  and PID controllers. The unit uses `RestartMode=direct` for crash retries
  before the failure handler masks both units. Confirm the ports TCP 1023
  and TCP 18240 are dedicated to this receiver. The host must already
  reserve TCP 1023 against unprivileged binds.
- Confirm that the account will have access only to the files and local
  sockets it needs. Check world-readable paths and local service ACLs on
  the host. Give the account no sudo or Tailscale operator rights. Check
  outbound policy and existing Tailscale mappings separately. Keep other
  applications' configuration, sockets and secrets inaccessible.
- Reserve a separate persistent filesystem at `/var/lib/upshot-receiver`
  with mount options `nosuid,nodev,noexec`, root ownership and mode 0755.
  Budget up to 256 MiB for the filesystem and its current home, including
  database and logs. Provide a mount that is available before the socket
  starts, has storage reserved separately from other applications, and
  persists across reboot. Check the filesystem and volume allocation
  before any activation. The socket refuses a missing or oversized mount.
- Verify the intended packaged receiver build and Node runtime against
  their publisher's release or controlled build records. Follow
  [Requirements](../README.md#requirements). Stage both in
  `/usr/local/lib/upshot-receiver/releases/<release-id>/` with the verified
  Node executable at `node/bin/node` and the installed package under
  `upshot/`. Use regular files and directories throughout. Keep the tree
  administrator-owned, with no writable nodes for group or others.
  Point the administrator-owned `/usr/local/lib/upshot-receiver/current` symlink
  at that release. Allow disk space for the complete current, previous and
  incoming releases at the same time. No global Node or Upshot is needed.
- Review any pending unrelated systemd changes before staging, activation
  or a planned withdrawal. The system manager reloads unit definitions
  after unit-file changes. Settle pending work with its owner before
  running a planned operation that reloads the manager.

## Stage the account and units

Run the following as root from the verified checkout containing the units.
It is repeatable for the same staged release, including after a partial
setup. A failure after the ownership stamp reserves the names for this
installation. Investigate a conflict before trying again. Keep exclusive
administrative control of these paths and units while operating them.

<!-- receiver-setup-start -->
```bash
set -euo pipefail
export LC_ALL=C PATH=/usr/sbin:/usr/bin:/sbin:/bin
unset NODE_OPTIONS NODE_PATH LD_PRELOAD LD_LIBRARY_PATH
refuse() { printf '%s\n' "$*" >&2; exit 1; }
test "$(id -u)" = 0 || refuse "Run staging as root."
systemd_version=$(systemctl --version | awk 'NR == 1 {print $2}')
[[ "$systemd_version" =~ ^[0-9]+$ ]] && (( systemd_version >= 254 )) ||
    refuse "Systemd 254 or later is required."
for controller in cpu memory pids; do
    grep -qw "$controller" /sys/fs/cgroup/cgroup.controllers ||
        refuse "Missing cgroup controller: $controller"
done

src=$(realpath deployment/systemd)
app=/usr/local/lib/upshot-receiver
state=/var/lib/upshot-receiver
user=upshot-receiver
units=/usr/local/lib/systemd/system
stamp=$app/.prepared
names=(upshot-receiver.socket upshot-receiver.service upshot-receiver-block.service)
main=(upshot-receiver.socket upshot-receiver.service)
for directory in /usr /usr/local /usr/local/lib /var /var/lib "$app" "$app/releases" "$state"; do
    [[ -d "$directory" && ! -L "$directory" && $(stat -c '%u:%g' "$directory") == 0:0 &&
       -z $(find "$directory" -maxdepth 0 -perm /022 -print) ]] ||
        refuse "Expected an administrator-owned directory without group or other write access: $directory"
done
exec 9<"$app"
flock -n 9 || refuse "Another staging command holds the installation lock."
release=$(realpath -e "$app/current") || refuse "Stage the verified runtime and receiver first."
[[ -L "$app/current" && $(stat -c '%u:%g' "$app/current") == 0:0 &&
   $(dirname "$release") == "$app/releases" ]] || refuse "Unexpected current release path."
[[ $(find "$release" ! -type d ! -type f -print -quit) == "" &&
   $(find "$release" \( ! -uid 0 -o ! -gid 0 -o -perm /022 \) -print -quit) == "" ]] ||
    refuse "The release must contain only administrator-owned files and directories."
node=$release/node/bin/node
entry=$release/upshot/tools/upshot.mjs
[[ -x "$node" && -f "$entry" ]] || refuse "The staged release lacks Node or Upshot."
version=$(runuser -u nobody -- env -i HOME=/nonexistent PATH=/usr/bin:/bin \
    "$node" -p 'Number(process.versions.node.split(".")[0])')
[[ "$version" =~ ^[0-9]+$ ]] && (( version >= 24 )) ||
    refuse "The staged runtime does not meet the Upshot requirements."

mountpoint -q "$state" || refuse "Mount the dedicated state filesystem first."
options=$(findmnt -n -o OPTIONS --mountpoint "$state")
for option in rw nodev nosuid noexec; do
    [[ ",$options," == *",$option,"* ]] || refuse "State mount lacks $option."
done
size=$(df -B1 --output=size "$state" | tail -n 1)
(( size > 0 && size <= 268435456 )) || refuse "State mount exceeds its budget."
first=$(cat /proc/sys/net/ipv4/ip_unprivileged_port_start)
(( first > 1023 )) || refuse "The host permits unprivileged use of the device port."
for port in 1023 18240; do
    listening=$(ss -H -ltn "sport = :$port")
    [[ -z "$listening" ]] || refuse "TCP port $port is already listening."
done

if [[ -e "$stamp" || -L "$stamp" ]]; then
    [[ -f "$stamp" && ! -L "$stamp" && $(stat -c '%u:%g:%a' "$stamp") == 0:0:600 ]] ||
        refuse "Unexpected installation stamp."
else
    if getent passwd "$user" >/dev/null || getent group "$user" >/dev/null ||
        [[ -e "$state/home" || -L "$state/home" ]]; then
        refuse "Receiver account, group or home already exists without a setup stamp."
    fi
fi

listed=$(systemctl list-units --all --plain --no-legend --no-pager --full)
mapfile -t loaded < <(awk 'NF {print $1}' <<<"$listed")
if (( ${#loaded[@]} )); then
    pending=$(systemctl show -p NeedDaemonReload --value -- "${loaded[@]}")
    if grep -Fxq yes <<<"$pending"; then
        refuse "The manager reports pending systemd changes. Review them before staging."
    fi
fi

paths=$(systemd-analyze unit-paths)
for name in "${names[@]}"; do
    active=$(systemctl show -p ActiveState --value "$name")
    [[ "$active" == inactive || "$active" == failed ]] || refuse "$name is $active."
    installed=$(systemctl is-enabled "$name" 2>/dev/null || true)
    case "$installed" in
        not-found|disabled|static|masked|"") ;;
        *) refuse "Unexpected unit enablement for $name: $installed" ;;
    esac
    while IFS= read -r path; do
        [[ -n "$path" ]] || continue
        if [[ -d "$path" ]]; then
            link=$(find "$path/" -mindepth 2 -maxdepth 2 \( -path "*.wants/$name" -o \
                -path "*.requires/$name" -o -path "*.upholds/$name" \) -print -quit)
            [[ -z "$link" ]] || refuse "Existing unit dependency link: $link"
        fi
        if [[ -e "$path/$name" || -L "$path/$name" ]]; then
            [[ -f "$stamp" ]] || refuse "Existing unit without a setup stamp: $path/$name"
            if [[ "$path" == "$units" && -f "$path/$name" && ! -L "$path/$name" ]] &&
                [[ $(stat -c '%u:%g:%a' "$path/$name") == 0:0:644 ]] &&
                cmp -s "$path/$name" "$src/$name"; then
                continue
            fi
            if [[ "$name" != upshot-receiver-block.service && "$path" == /etc/systemd/system &&
                  -L "$path/$name" && $(readlink "$path/$name") == /dev/null ]]; then
                continue
            fi
            refuse "Existing unit: $path/$name"
        fi
    done <<<"$paths"
    [[ -z $(systemctl show -p DropInPaths --value "$name") ]] ||
        refuse "Existing systemd overrides for $name."
done

verify_account() {
    local name uid gid home shell group
    IFS=: read -r name _ uid gid _ home shell < <(getent passwd "$user")
    group=$(getent group "$user" | cut -d: -f3)
    [[ "$name" == "$user" && "$uid" != 0 && "$gid" != 0 && "$gid" == "$group" &&
       "$home" == "$state/home" && "$shell" == /usr/sbin/nologin &&
       $(id -G "$user") == "$gid" ]] || refuse "Unexpected receiver account."
    if [[ -e "$state/home" || -L "$state/home" ]]; then
        [[ -d "$state/home" && ! -L "$state/home" &&
           $(stat -c '%u:%g:%a' "$state/home") == "$uid:$gid:700" ]] ||
            refuse "Unexpected receiver home."
    fi
}
if getent passwd "$user" >/dev/null; then verify_account; fi
SYSTEMD_UNIT_PATH="$src:" systemd-analyze verify "${names[@]/#/$src/}"
[[ -e "$stamp" ]] || install -m 0600 /dev/null "$stamp"
systemctl mask --now "${main[@]}"
systemd-sysusers "$src/upshot-receiver.sysusers"
verify_account
systemd-tmpfiles --create "$src/upshot-receiver.tmpfiles"
verify_account
runuser -u "$user" -- env -i HOME="$state/home" PATH=/usr/bin:/bin \
    "$node" "$entry" dashboard --version
install -d -m 0755 "$units"
for name in "${names[@]}"; do
    install -m 0644 "$src/$name" "$units/$name"
done
systemctl daemon-reload
for name in "${main[@]}"; do
    [[ $(systemctl is-enabled "$name") == masked ]] || refuse "$name is not masked."
done
```
<!-- receiver-setup-end -->

Verify both ports are closed. In a private root terminal, prepare a
temporary oneshot unit copied from the reviewed `[Service]` section.
Keep the account, home, environment, cgroup controls and sandbox. Drop the
socket, restart and failure dependencies and the receiver's `ExecStart`.
Run only `tailscale status --json` and `tailscale serve status --json`,
with output sent to a root-only file rather than the journal. Verify that
the CLI is available in the unit's PATH and can reach its LocalAPI socket,
normally under `/run/tailscale`. The service hides Tailscale's state
directory, `/opt`, `/srv`, `/var/www` and user homes. Review any other
host-specific path that would remain readable. Compare the results
privately to the preflight and discard the temporary unit and output.

## Activate and administer

After activation approval, recheck the current release, mount, free ports
and exact mapping. Unmask both units and reset the failure counters. Start
the service, which pulls in its socket. Confirm the command listener is
healthy and matches the packaged release and service PID before enabling
the socket to start at boot. If activation or limits fail, run the
withdrawal immediately. Repeated startup failures or crashes exhaust the
start limit and trigger persistent blocking.

```bash
systemctl unmask upshot-receiver.socket upshot-receiver.service
for unit in upshot-receiver.socket upshot-receiver.service upshot-receiver-block.service; do
    if systemctl is-failed --quiet "$unit"; then systemctl reset-failed "$unit"; fi
done
systemctl start upshot-receiver.service
```

Run administration from a private root terminal using the dedicated user
and its account home. For example, define this function and run
`receiver status` to check the listener. Do not copy the output of pairing
or administrative commands into a log or deployment transcript.

```bash
receiver() {
    runuser -u upshot-receiver -- env -i HOME=/var/lib/upshot-receiver/home PATH=/usr/bin:/bin \
        /usr/local/lib/upshot-receiver/current/node/bin/node \
        /usr/local/lib/upshot-receiver/current/upshot/tools/upshot.mjs dashboard receiver "$@"
}
receiver status
```

The service requires its effective cgroup settings before launching Node.
Check the service's PID, command and cgroup against the expected build.
On cgroup v2, the unit's `cpu.max` must cap it at half a core,
`memory.high` must be 201326592, `memory.max` 268435456,
`memory.swap.max` 0 and `pids.max` 32. Read these files under the service's
`ControlGroup` in `/sys/fs/cgroup`. Check parent limits and available
headroom too. The receiver's files, including its private log, share the
dedicated filesystem bound. Standard output and error are discarded.
Budget for a monitored idle, cold start and two-sender workload with
reconnects and concurrent viewers before using the shared host.

When healthy, enable `upshot-receiver.socket` for future boots. Continue
with the private Serve instructions only at the approved activation stage.

### Check the browser destinations

Keep an SSH owner session and viewer sessions separate. After verifying
the receiver's identity and Serve mapping, have the owner issue one code
per browser. Pair at the certified receiver origin. Open `/plans`,
`/timeline` and `/companion` on both PCs and the phone. Keep canonical
bookmarks available during changes to shortcuts. Use the
[private shortcut guide](receiver-shortcuts.md) for the private listener,
device allowlist, names, certificates and rollback.

Treat all three friendly addresses as unverified until a separately
authorized operator checks the personal shortcut, dashboard alias and
companion alias on the actual network. Verify capacity and private
reachability while both PCs are off. Check the personal shortcut's
existing target and restore procedure before approving a cutover. Keep
existing routing if a name, certificate or host check fails.

Live activity and snapshot feeds have separate approvals. Start with the
[dashboard's approval and withdrawal procedure](work-dashboard.md#coverage-and-last-known-data-on-the-private-receiver).
Stop and verify the pinned identity through the owner channel if either
the machine pairing or the SSH trust check fails. On a receiver restart
the viewers keep their pairing, but the workspace has no saved copies
until the PCs send fresh reads. Open the local dashboard on the PC that
holds the data for history, full plans and replies.

## Disposable verification

The [Ubuntu systemd test](https://github.com/octadecimal/upshot/actions/runs/50705776095/job/156464824818)
built and packed revision `7bc101e` on a disposable VM with systemd 255,
four logical CPUs and 15.6 GiB of RAM. It used stub Tailscale status and a
local HTTPS proxy. Two synthetic senders reported while three viewers
opened streams together across ten reconnect rounds.

| Window | CPU used | Receiver memory | Tasks observed |
| --- | ---: | ---: | ---: |
| Startup to ready in 1.14 seconds | 0.457 CPU seconds | 39.4 MiB peak | 7 |
| Two seconds idle | 0.0023 CPU seconds | 39.4 MiB | 7 |
| 4.44-second reporting and reconnect workload | 0.334 CPU seconds | 47.6 MiB peak | 11 sampled |

The workload averaged 7.5% of one core and reached 61.9% in roughly
100 ms samples. The configured CPU quota was 50% of one core. The kernel
reported one throttled period and 105.2 ms of throttled time. The
memory-cap, OOM-kill and task-limit counters did not increase. The
recorded limits were 192 MiB for memory throttling, 256 MiB for the
memory cap and 32 tasks. The test home held 449,344 bytes of apparent
data after the workload. At 131,441,283 bytes per runtime and package,
three similar release slots need about 376 MiB plus filesystem overhead,
separate from the 256 MiB state budget. Measure the approved host
workload against its own capacity and reserve before activation.

In the disposable test, the two status subprocesses received neither the
device descriptor nor its activation variables. A compatible rollback
retained the receiver identity and both sender and viewer revocations.
An incompatible configuration, an occupied admin port and exhausted crash
retries each left the units blocked. The masks also held through a system
manager re-exec.

The same job exercised three separate Linux kernel boots in a QEMU guest
with no network interface and the same guest disks and firmware state.
After staging, the enabled socket started the packaged receiver on
demand with the dedicated state filesystem mounted. The next boot
kept both units inactive and masked, with no socket enablement link or
listener on either port. A loopback connection to the synthetic mapping's
recorded target failed, and an unprivileged process could not bind the
device port. Each guest phase powered off cleanly and QEMU exited
successfully. Setup, socket activation and persistent withdrawal took
332, 129 and 118 seconds respectively under software emulation.

For a disposable walkthrough, stage twice and confirm that both units stay
masked with both ports closed. Activate the socket and check the service
identity, loopback ports and limits. Run the synthetic workload and check
the receiver identity and revocations after rollback. Withdraw access and
confirm both masks persist with the device port reserved.

The browser journey uses two synthetic sources, two browser identities
and PC and phone layouts. It checks paired destinations and filters, partial
and missing activity, separately approved snapshots, receiver reconnect and
restart, expiry, and removal of one viewer. Its loopback shortcuts
represent the redirects. The separate [offline shortcut check](receiver-shortcuts.md#prepare-a-private-candidate)
uses the shipped template. Live aliases, certificates, host capacity and
standalone shortcut behavior still need operator acceptance.

From `app/`, run the following after installing the test dependencies.

```text
npm run journeys -- receiver-combined.spec.ts companion.spec.ts receiver-demo.spec.ts receiver-admin.spec.ts
```

For a walkthrough without the automated fixture, build the app and run
`npm run demo -- --no-open --receiver=live`. Choose Atlas and select a slice
in Board, List or Plan. Check the selected reference, state and current work in
the inspector. Graph shows the authorized summary and where to read dependencies.
Open Timeline and check 72h. Open `/companion` directly to see Running, try the
project filter and switch back using **Full dashboard**. Replace `live` with `sleep`,
`sleep-empty`, `sleep-expired`, `lost` or `off` to check the other states
at desktop and phone widths. Use
`npm run demo -- stop --receiver=CASE` with the matching case to stop each
demo. Restart `lost` before opening it at a second width.

### Stage a Dashboard and Retriever update

**December 22, 2026 upgrade notice.** When both ends negotiate channel 4
and plan detail v1, existing selected summary sources automatically share
titles, short outcomes, dependencies, readiness, gate presence and merge
policies. Excerpts may reveal sensitive information. Paired viewers get
one minute of current access. Existing saved-plan approvals allow those
viewers up to 72 hours from the same read. To decline before rollout,
upgrade the source first with publishing disconnected, then turn off
**Settings → Machines → Plan details** for each affected project before
reconnecting. A withdrawal takes effect at the receiver on contact.
Short summaries, saved keys and Timeline history remain independent.

1. In isolated homes, run the released 4.4.0 package and the candidate in both
   upgrade orders. Check activity, existing snapshot feeds and permission
   withdrawal with the mixed pairs. A workspace v2 peer keeps the v2 feeds.
   Timeline history works on v3 and v4. Check an already-open Dashboard and a fresh
   browser session at both shortcut targets before proceeding.
2. With separate rollout approval, stage a versioned receiver package and
   verify the service and private bindings using the checks above. Update the
   receiver first. Check both Dashboard shortcuts and the separate Companion
   shortcut, the viewers and their existing approvals, and current activity
   from each PC. Update one publisher and repeat before updating the second.
3. On the same receiver, inspect 72h and current reports from both publishers.
   Confirm the source and coverage at each project, an approved viewer's
   summaries and a second viewer's restricted feeds. Check the source's
   Timeline history opt-out and restore the original setting after the check.
   Verify a reconnect clears the previous browser copy before any refill and
   that Companion still follows its direct shortcut and links to Dashboard.

History stays in memory. Each publication is at most 24 KiB with at most 32
active scopes across workspace feeds. It retains at most 72 hours of evidence.
Truncation shows the earliest retained evidence and omission counts. The
five-second index refresh fetches changed copies on Dashboard Timeline.
Restart clears retained history and saved snapshots until sources send fresh
copies. Report missing sources separately from an empty or limited history.

If a step fails, pause the publisher updates and use the guarded rollback
below. Preserve the current state and revocations. A strict prior build may
fail to read a newer permission record. Keep access blocked until a compatible
build or the offline reset documented below can start using the current
revocations. Validate both viewer identities before publishing the shortcut
again.

## Withdraw, roll back or remove

If the receiver is healthy, run `receiver off` first to persist the access
block and capture the exact mapping for operator review. If that command
fails, proceed directly to the systemd block. Keep unverified access
offline. The same operation handles a failed activation.

```bash
systemctl disable --no-reload upshot-receiver.socket
systemctl mask --now upshot-receiver.socket upshot-receiver.service
systemctl is-enabled upshot-receiver.socket upshot-receiver.service
test ! -L /etc/systemd/system/sockets.target.wants/upshot-receiver.socket
systemctl show -p ActiveState -p MainPID upshot-receiver.service
ss -H -ltn 'sport = :1023 or sport = :18240'
```

Confirm the socket's boot enablement link is gone, both units report
`masked`, the service has no PID, neither port
listens, and a client request cannot reactivate either unit. Verify an
unprivileged process cannot claim TCP 1023 while the socket is closed.
Keep the masks and keep the port dedicated if any part of cleanup is
uncertain. Independently compare the recorded and current Serve rule.
Remove only the exact rule if it still matches and verify its removal.
Leave other rules as found.

For an upgrade or rollback, keep the units masked while you atomically
switch the `current` link to an already staged release on the same
filesystem and replace only your reviewed unit files if they changed.
Run `systemctl daemon-reload` and verify the masks again. Keep the current
home and filesystem, including revocations. Check the selected build's
documented state compatibility before unmasking. Keep Serve withdrawn
during guarded startup, when the receiver reads and validates current
state. If the build cannot open the state, keep access offline until you
select a compatible build or complete the explicit offline reset and
fresh pairing. Older builds with strict state readers can reject saved
plan-summary or detail permission fields. A source PC that has used the
detail switch also stores the per-project permission and revision. If a
previous build rejects that state, block the PC downgrade and continue
with a compatible build. Keep Serve withdrawn on an incompatible receiver.
Never restore an older state snapshot. After a compatible rollback check identity
continuity, revoked access and effective limits before considering Serve
activation again.

For removal, keep the masks while deleting the inactive vendor units
and package files you installed. Reload systemd and verify the ports
again. Retain the dedicated home, filesystem, account, and port reservation
while the state is retained or mapping cleanup remains uncertain. Remove
the account and reservation only once you have resolved the mapping and
explicitly decided what to do with the retained state.
