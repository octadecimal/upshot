"""Render or check a dedicated NGINX configuration without making connections."""

import argparse
from ipaddress import IPv4Address, IPv4Network
import json
from pathlib import Path
import re


TAILNET = IPv4Network("100.64.0.0/10")
LOOPBACK = IPv4Address("127.0.0.1")
FIELDS = {"bind", "port", "owners", "receiver_host", "dashboard", "companion"}
LABEL = re.compile(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?")
UNTRUSTED_HEADERS = (
    "forwarded", "x_forwarded_for", "x_forwarded_host", "x_forwarded_port",
    "x_forwarded_proto", "x_real_ip", "x_original_host", "x_original_url",
    "x_rewrite_url", "authorization", "proxy_authorization", "cookie",
)


def exact_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("Duplicate setting.")
        result[key] = value
    return result


def address(value):
    if not isinstance(value, str):
        raise ValueError("Use a literal IPv4 address.")
    try:
        return IPv4Address(value)
    except ValueError:
        raise ValueError("Use a literal IPv4 address.") from None


def host(value):
    if not isinstance(value, str) or len(value) > 253:
        raise ValueError("Use exact lower-case DNS names.")
    labels = value.split(".")
    if len(labels) < 2 or labels[-1].isdigit() or not all(LABEL.fullmatch(label) for label in labels):
        raise ValueError("Use exact lower-case DNS names.")
    return value


def alias_server(listener, port, name, target):
    authority = name if port == 443 else f"{name}:{port}"
    reject_headers = "\n".join(
        f'        if ($http_{header} != "") {{ return 400; }}' for header in UNTRUSTED_HEADERS
    )
    return f"""    server {{
        listen {listener} ssl;
        server_name {name};
        ssl_certificate tls/{name}.pem;
        ssl_certificate_key tls/{name}.key;

        if ($ssl_server_name != {name}) {{ return 421; }}
        if ($http_host != {authority}) {{ return 421; }}
        if ($shortcut_owner = 0) {{ return 403; }}
        if ($request_method !~ "^(GET|HEAD)$") {{ return 405; }}
        if ($request !~ "^(GET|HEAD) / HTTP/1[.][01]$") {{ return 404; }}
{reject_headers}
        return 302 "{target}#";
    }}
"""


def render(settings):
    if not isinstance(settings, dict) or settings.keys() != FIELDS:
        raise ValueError("Use exactly the settings in example.json.")
    bind = address(settings["bind"])
    if bind != LOOPBACK and bind not in TAILNET:
        raise ValueError("Bind only to loopback for testing or the host's Tailscale IPv4 address.")
    port = settings["port"]
    if type(port) is not int or not 1 <= port <= 65535 or port == 8443:
        raise ValueError("Use a separate TCP port between 1 and 65535, excluding 8443.")

    if not isinstance(settings["owners"], list) or not settings["owners"]:
        raise ValueError("List at least one exact owner-device IPv4 address.")
    owners = [address(value) for value in settings["owners"]]
    permitted = {LOOPBACK} if bind == LOOPBACK else TAILNET
    if len(set(owners)) != len(owners) or any(owner not in permitted for owner in owners):
        raise ValueError("Use distinct owner addresses on the listener's private network.")

    receiver = host(settings["receiver_host"])
    suffix = ".example" if bind == LOOPBACK else ".ts.net"
    if not receiver.endswith(suffix):
        raise ValueError("Use the certified Tailscale receiver name, or a reserved test name on loopback.")
    if not isinstance(settings["dashboard"], list) or not 1 <= len(settings["dashboard"]) <= 2:
        raise ValueError("List the dashboard alias and, optionally, the verified personal alias.")
    dashboard = [host(value) for value in settings["dashboard"]]
    companion = host(settings["companion"])
    if len(set([*dashboard, companion, receiver])) != len(dashboard) + 2:
        raise ValueError("Alias names and the receiver name must be distinct.")

    listener = f"{bind}:{port}"
    canonical = f"https://{receiver}:8443"
    owner_rules = "\n".join(f"        {owner} 1;" for owner in owners)
    servers = "".join(alias_server(listener, port, name, canonical + "/plans") for name in dashboard)
    servers += alias_server(listener, port, companion, canonical + "/companion")
    return f"""# Dedicated NGINX configuration. Render from private settings.
worker_processes 1;
pid shortcut.pid;
error_log stderr emerg;

events {{ worker_connections 128; }}

http {{
    access_log off;
    server_tokens off;
    ssl_protocols TLSv1.2 TLSv1.3;
    add_header Cache-Control "no-store" always;
    add_header Referrer-Policy "no-referrer" always;

    map $remote_addr $shortcut_owner {{
        default 0;
{owner_rules}
    }}

    server {{
        listen {listener} ssl default_server;
        ssl_reject_handshake on;
        return 421;
    }}

{servers}}}
"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("settings", type=Path)
    parser.add_argument("--check", type=Path, metavar="NGINX_CONF")
    args = parser.parse_args()
    try:
        settings = json.loads(args.settings.read_text(encoding="utf-8"), object_pairs_hook=exact_object)
        expected = render(settings)
        if args.check is None:
            print(expected, end="")
            return 0
        if args.check.read_text(encoding="utf-8") != expected:
            parser.error("Configuration differs from the validated template. Render it again and inspect the diff privately.")
    except (OSError, UnicodeError, json.JSONDecodeError):
        parser.error("Unable to read the settings or configuration as UTF-8.")
    except ValueError as error:
        parser.error(str(error))
    print("Configuration matches. Live DNS, TLS, binding, owner access and receiver trust remain pending.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
