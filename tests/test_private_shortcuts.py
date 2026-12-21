"""Offline checks of the operator's standalone NGINX configuration."""

from http.client import HTTPResponse
import json
import os
from pathlib import Path
import re
import socket
import ssl
import subprocess
import sys
import tempfile
import time
import unittest


EXAMPLE = Path(__file__).resolve().parents[1] / "deployment" / "shortcuts"
RENDERER = EXAMPLE / "configure.py"


class ShortcutConfiguration(unittest.TestCase):
    def run_tool(self, *args):
        return subprocess.run(
            [sys.executable, str(RENDERER), *map(str, args)],
            capture_output=True, text=True, check=False,
        )

    def test_exact_mappings_and_changed_config(self):
        with tempfile.TemporaryDirectory() as directory:
            rendered = Path(directory) / "nginx.conf"
            result = self.run_tool(EXAMPLE / "example.json")
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertEqual(result.stdout.count('https://receiver.example:8443/plans#'), 2)
            self.assertEqual(result.stdout.count('https://receiver.example:8443/companion#'), 1)
            self.assertIn(
                "    map $remote_addr $shortcut_owner {\n"
                "        default 0;\n"
                "        127.0.0.1 1;\n"
                "    }",
                result.stdout,
            )
            self.assertCountEqual(
                re.findall(r"\b(?:access_log|error_log)\s+[^;]+;", result.stdout),
                ["access_log off;", "error_log stderr emerg;"],
            )
            _, default, *aliases = result.stdout.split("    server {\n")
            self.assertIn("ssl_reject_handshake on;", default)
            self.assertEqual(len(aliases), 3)
            names = ("dashboard.example", "personal.example", "companion.example")
            for alias, server in zip(names, aliases, strict=True):
                with self.subTest(alias=alias):
                    guards, redirect, _ = server.partition("return 302")
                    self.assertEqual(redirect, "return 302")
                    self.assertIn(f"server_name {alias};", guards)
                    self.assertIn(f"ssl_certificate tls/{alias}.pem;", guards)
                    self.assertIn(f"if ($ssl_server_name != {alias}) {{ return 421; }}", guards)
                    self.assertIn(f"if ($http_host != {alias}:9443) {{ return 421; }}", guards)
                    self.assertIn("if ($shortcut_owner = 0) { return 403; }", guards)
                    self.assertIn('if ($request_method !~ "^(GET|HEAD)$") { return 405; }', guards)
                    self.assertIn('if ($request !~ "^(GET|HEAD) / HTTP/1[.][01]$") { return 404; }', guards)
                    for header in ("authorization", "proxy_authorization", "cookie"):
                        self.assertIn(f'if ($http_{header} != "") {{ return 400; }}', guards)
            rendered.write_text(result.stdout, encoding="utf-8")
            valid = self.run_tool(EXAMPLE / "example.json", "--check", rendered)
            self.assertEqual(valid.returncode, 0, valid.stderr)
            self.assertIn("pending", valid.stdout)
            for edit in (
                result.stdout.replace("/plans#", "/timeline#"),
                result.stdout.replace("127.0.0.1:9443", "0.0.0.0:9443"),
                result.stdout.replace("default 0;", "default 1;"),
                result.stdout.replace("dashboard.example.pem", "wrong.example.pem"),
                result.stdout + "\n# proxy_pass or includes are outside this template\n",
            ):
                rendered.write_text(edit, encoding="utf-8")
                self.assertNotEqual(self.run_tool(EXAMPLE / "example.json", "--check", rendered).returncode, 0)

    def test_invalid_private_parameters(self):
        sample = json.loads((EXAMPLE / "example.json").read_text(encoding="utf-8"))
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / "private.json"
            for changes in (
                {"bind": "0.0.0.0"}, {"bind": "8.8.8.8"}, {"port": 8443},
                {"owners": []}, {"owners": ["127.0.0.0/8"]}, {"owners": ["100.64.0.1"]},
                {"companion": "dashboard.example"}, {"companion": "*.example"},
                {"receiver_host": "companion.example"}, {"receiver_host": "receiver.example/path"},
                {"receiver_host": "receiver.example@outside.example"},
                {"dashboard": ["dashboard.example; include another.conf"]},
                {"proxy": "https://outside.example"},
                {"bind": "100.64.0.5", "owners": ["100.64.0.6"]},
            ):
                with self.subTest(changes=changes):
                    source.write_text(json.dumps(sample | changes), encoding="utf-8")
                    result = self.run_tool(source)
                    self.assertNotEqual(result.returncode, 0)
                    self.assertEqual(result.stdout, "")

            source.write_text(json.dumps(sample).replace('"port":', '"port": 443, "port":'), encoding="utf-8")
            self.assertNotEqual(self.run_tool(source).returncode, 0)

    @unittest.skipUnless(
        os.environ.get("UPSHOT_TEST_NGINX") and os.environ.get("UPSHOT_TEST_OPENSSL"),
        "set UPSHOT_TEST_NGINX and UPSHOT_TEST_OPENSSL to exercise disposable HTTPS",
    )
    def test_rendered_https(self):
        settings = json.loads((EXAMPLE / "example.json").read_text(encoding="utf-8"))
        with socket.socket() as probe:
            probe.bind(("127.0.0.1", 0))
            port = probe.getsockname()[1]
        settings["port"] = port
        routes = {
            "dashboard.example": "/plans", "personal.example": "/plans",
            "companion.example": "/companion",
        }
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / "tls").mkdir()
            (root / "logs").mkdir()
            (root / "temp").mkdir()
            config = root / "settings.json"
            config.write_text(json.dumps(settings), encoding="utf-8")
            result = self.run_tool(config)
            self.assertEqual(result.returncode, 0, result.stderr)
            (root / "nginx.conf").write_text(result.stdout, encoding="utf-8")

            context = ssl.create_default_context()
            for name in routes:
                cert = root / "tls" / f"{name}.pem"
                key = root / "tls" / f"{name}.key"
                subprocess.run(
                    [os.environ["UPSHOT_TEST_OPENSSL"], "req", "-x509", "-newkey", "ec",
                     "-pkeyopt", "ec_paramgen_curve:P-256", "-noenc", "-days", "1",
                     "-subj", f"/CN={name}", "-addext", f"subjectAltName=DNS:{name}",
                     "-out", cert, "-keyout", key],
                    cwd=root, capture_output=True, check=True,
                )
                context.load_verify_locations(cafile=cert)

            nginx = [os.environ["UPSHOT_TEST_NGINX"], "-p", root.as_posix() + "/",
                     "-c", "nginx.conf", "-e", "stderr"]
            syntax = subprocess.run([*nginx, "-t"], cwd=root, capture_output=True, text=True, check=False)
            self.assertEqual(syntax.returncode, 0, syntax.stderr)
            with subprocess.Popen([*nginx, "-g", "daemon off; master_process off;"], cwd=root) as server:
                try:
                    for attempt in range(100):
                        try:
                            with socket.create_connection(("127.0.0.1", port), timeout=2):
                                break
                        except OSError:
                            if server.poll() is not None or attempt == 99:
                                raise
                            time.sleep(0.05)
                    self.check_https_redirects(port, routes, context)
                finally:
                    if server.poll() is None:
                        subprocess.run([*nginx, "-s", "stop"], cwd=root, capture_output=True, check=True)
                        server.wait(timeout=5)

    def check_https_redirects(self, port, routes, context):
        def request(sni, host=None, line="GET / HTTP/1.1", extra="", trust=context, source="127.0.0.1"):
            with socket.create_connection(("127.0.0.1", port), timeout=2, source_address=(source, 0)) as tcp:
                with trust.wrap_socket(tcp, server_hostname=sni) as tls:
                    authority = host or f"{sni}:{port}"
                    tls.sendall(f"{line}\r\nHost: {authority}\r\nConnection: close\r\n{extra}\r\n".encode())
                    with HTTPResponse(tls) as response:
                        response.begin()
                        return response.status, dict(response.getheaders())

        for name, route in routes.items():
            for verb in ("GET", "HEAD"):
                status, headers = request(name, line=f"{verb} / HTTP/1.1")
                self.assertEqual(status, 302)
                self.assertEqual(headers["Location"], f"https://receiver.example:8443{route}#")
                self.assertEqual(headers["Cache-Control"], "no-store")
                self.assertEqual(headers["Referrer-Policy"], "no-referrer")
                self.assertNotIn("Set-Cookie", headers)

        name = "dashboard.example"
        for line in ("GET /? HTTP/1.1", "GET /?next=https://other.example HTTP/1.1",
                     "GET /timeline HTTP/1.1", "GET /%2e HTTP/1.1",
                     f"GET https://{name}:{port}/ HTTP/1.1"):
            self.assertEqual(request(name, line=line)[0], 404, line)
        self.assertEqual(request(name, line="POST / HTTP/1.1")[0], 405)
        self.assertEqual(request(name, host=f"companion.example:{port}")[0], 421)
        self.assertEqual(request(name, host=f"unlisted.example:{port}")[0], 421)
        self.assertEqual(request(name, host=f"{name}:8443")[0], 421)
        self.assertEqual(request(name, source="127.0.0.2")[0], 403)
        for header in ("Forwarded: host=other.example", "X-Forwarded-For: 127.0.0.1",
                       "Authorization: Bearer demo", "Cookie: viewer=demo"):
            self.assertEqual(request(name, extra=header + "\r\n")[0], 400)
            self.assertEqual(request(name, extra=header + "\r\n", source="127.0.0.2")[0], 403)
        with self.assertRaises(ssl.SSLCertVerificationError):
            request(name, trust=ssl.create_default_context())
        with self.assertRaises(ssl.SSLError):
            request("unlisted.example")
