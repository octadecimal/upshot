# Private receiver shortcuts

Use one private HTTPS listener for the dashboard and companion aliases. A
name resolves to that listener, which sends the browser to the receiver's
certified Tailscale origin. The receiver keeps its existing Tailscale Serve
mapping and its own access controls. The aliases can work while both PCs
are off if the shortcut host and receiver stay reachable.

| Shortcut | Opens on the receiver |
| --- | --- |
| Dashboard alias and optional personal alias | `/plans`, with Timeline in the dashboard navigation |
| Companion alias | `/companion`, opening Running |
| Direct bookmark | The chosen view, such as `/timeline` |

The shortcut listener already sends these exact paths in its redirect
response. Until the receiver route slices land, the receiver takes both
`/plans` and `/companion` to `/running`. Check the shortcut response's
`Location` now and verify the destination views after those slices land.

## Prepare a private candidate

1. Record the personal shortcut's current URL, including its HTTPS port,
   and the procedure for restoring it. Keep it in use while verifying the
   two new aliases.
2. On a private, always-on host, prepare a dedicated NGINX instance with TLS
   support and `ssl_reject_handshake`. Give it its own prefix and an HTTPS
   listener on the host's Tailscale IPv4 address. Keep its port separate from
   the receiver's Serve port 8443. Restrict the port at the host firewall
   and in tailnet policy to the owner's devices. Use direct connections
   so NGINX sees the originating device's Tailscale address. Every alias
   on this listener uses the same port. Include it in each alias URL and
   HTTP authority when it differs from 443, as in
   `https://dashboard.example:9443/`. To retain the existing personal URL,
   the common listener must use the personal shortcut's existing port.
   A conflict with that port leaves the personal mapping in place.
3. Configure private DNS for the aliases and obtain browser-trusted
   certificates for their exact names. Choose an alias domain free of
   shared credential cookies. A browser can send a parent-domain cookie
   to its subdomains, and the shortcut rejects requests carrying cookies.
   In the private NGINX prefix, place
   each certificate chain at `tls/<alias>.pem` and each private key at
   `tls/<alias>.key`. Restrict access to this prefix. Create its `logs`
   and `temp` directories and give the service account the write access
   NGINX needs for its runtime files.
4. Copy [the reserved-name example](../deployment/shortcuts/example.json)
   outside the checkout. Set `bind` and `port` to the separate listener,
   `owners` to exact owner-device IPv4 addresses, and `receiver_host`
   to the verified receiver name without a scheme, port or path. Set
   `dashboard` to the new dashboard alias and `companion` to the
   companion alias. After approval, the dashboard list can also hold
   the verified personal alias. With the example settings, the listener
   and allowed source are both loopback and the receiver name is reserved.

With Python, render [the NGINX template](../deployment/shortcuts/configure.py)
to a candidate file under the dedicated prefix. Pass that same file to
the offline check. Use a UTF-8 shell and keep the files private.

```sh
python deployment/shortcuts/configure.py /private/shortcuts/settings.json > /private/shortcuts/nginx.conf
python deployment/shortcuts/configure.py /private/shortcuts/settings.json --check /private/shortcuts/nginx.conf
nginx -p /private/shortcuts/ -c nginx.conf -e stderr -t
```

The offline check compares the entire configuration with the generated
template, including the bind, exact device allowlist, SNI and HTTP names,
and fixed destinations. The dedicated instance has no config includes,
upstreams or proxy rules. Its default TLS virtual host rejects unknown
names. The accepted request is GET or HEAD for the raw root URL, with the
matching HTTP authority and TLS name. Requests with query strings, other
paths, credentials or common forwarding headers are rejected. The redirect
uses a fixed path and an explicit empty fragment so a fragment supplied to an
alias stays off the receiver URL. Responses use `no-store` and `no-referrer`.
Access logs are disabled. Keep diagnostics at the template's emergency
level and keep startup diagnostics private. Use the template as the
instance's full configuration. [NGINX TLS configuration](https://nginx.org/en/docs/http/ngx_http_ssl_module.html)

DNS resolution, certificate name and trust, interface ownership, tailnet
policy, reachability and the receiver's verified identity require host checks.
An offline pass or NGINX syntax check leaves those checks pending.

## Accept the shortcuts

1. Verify the receiver's current runtime probe and exact Serve target using
   the [receiver operation guide](work-dashboard.md#run-the-combined-view-on-a-private-vps).
   Use that certified origin for viewer pairing and sender configuration.
   The shortcut names are only browser entry points.
2. From each allowed device, check certificate trust at each alias and
   follow the root URL. Verify the canonical origin and the exact path in
   the shortcut response's `Location`.
   Once the destination views ship, open Timeline from the dashboard, check
   a direct `/timeline` bookmark, and try the companion at desktop and phone
   widths.
   Confirm an unlisted device cannot use the listener and that a certificate
   trust failure stops navigation. Use a fresh browser profile to check that
   the receiver requests viewer pairing.
3. Obtain a viewer code privately at the receiver through its verified
   owner channel. Enter it at the canonical origin after following the
   shortcut. Pair each browser separately. Publisher, command and
   SSH-backed owner access have their own credentials and workflows.
   Keep viewer codes and credentials out of shortcut URLs and files.
4. Sign out via the receiver page. Use `upshot dashboard receiver viewer-list`
   and `upshot dashboard receiver viewer-revoke ID` on the receiver to remove
   a browser's access. Check that the removed browser needs pairing to get a
   live view again. A new shortcut or app installation does not grant access.

## Optional launch in Chrome

Bookmark the canonical `/plans`, `/timeline` or `/companion` URL in any
browser. For a separate Chrome window on desktop, open the chosen canonical
page and use Chrome's shortcut or install command if available. Close every
window for that app, then launch the shortcut again and verify the view. The
shared manifest starts at `/` with root scope, so a browser that installs
using the manifest can start at the receiver's default view.

On desktops where Chrome accepts `--app`, an OS shortcut that launches
Chrome with `--app=https://receiver.example:8443/companion` is a
destination-specific alternative. Use the real canonical URL and the normal
browser profile you have paired. Verify the landing after closing and
reopening the shortcut. Use the direct bookmark whenever the platform
opens another view or offers no standalone launch option.

The existing worker caches the application shell and static files. The
shortcut adds no worker, cache or private responses. Viewer access and
the receiver's existing browser data handling apply in either window mode.

## Roll back

Change the personal shortcut only after the operator verifies its existing
purpose and approves the cutover. If a new alias fails or must be withdrawn,
restore the previously recorded personal mapping and remove the affected
private DNS record or restore its previous value. Disable the dedicated
listener if it is no longer needed. Recheck the old shortcut and the direct
receiver bookmark. Use viewer revocation separately when the browser's
receiver access must end.
