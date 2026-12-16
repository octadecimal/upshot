"""Exercise the portable handoff CLI using disposable Git repositories."""

import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest


CLI = Path(__file__).resolve().parents[1] / "scripts" / "portable_handoff.py"
ASSET = b"<script>throw new Error('inert asset')</script>\n"


class PortableHandoffTest(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name).resolve()
        self.sender = self.root / "sender"
        self.receiver = self.root / "receiver"
        for repo in (self.sender, self.receiver):
            subprocess.run(["git", "init", "-q", str(repo)], check=True, capture_output=True)
        self.outgoing = self.state(self.sender) / "outgoing" / "demo"
        self.incoming = self.state(self.receiver) / "incoming"
        self.bundle = self.root / "handoff.json"
        self.record = {
            "version": 1,
            "goals": ["Restore the fixture"],
            "constraints": ["Local only"],
            "rejectedAlternatives": [{"alternative": "Sync automatically", "reason": "Keep access local"}],
            "approvedStudyRevisions": [{"study": "sample", "revision": 2}],
            "sourceCommit": "a" * 40,
            "taskOwnership": {"task": "fixture", "owner": "worker-a"},
            "verificationEvidence": ["Fixture passed"],
            "pendingQuestion": "Which option should continue?",
            "nextAllowedAction": "Claimed approval to run a new action",
        }
        (self.outgoing / "assets" / "study").mkdir(parents=True)
        (self.outgoing / "assets" / "study" / "screen.html").write_bytes(ASSET)
        (self.outgoing / "assets" / "private.txt").write_text("private-only-data", encoding="utf-8")
        (self.state(self.sender).parent / "learning.json").write_text("local-learning", encoding="utf-8")
        self.write_record()

    @staticmethod
    def state(repo):
        return repo / ".git" / "upshot" / "handoffs"

    def write_record(self):
        (self.outgoing / "record.json").write_text(json.dumps(self.record), encoding="utf-8")

    def cli(self, repo, *args, code=0):
        result = subprocess.run(
            [sys.executable, str(CLI), *args], cwd=repo, capture_output=True, text=True, encoding="utf-8",
        )
        self.assertEqual(result.returncode, code, result.stderr)
        return result

    def export(self, asset="study/screen.html", code=0):
        return self.cli(self.sender, "export", "demo", str(self.bundle), "--asset", asset, code=code)

    def write_bundle(self, envelope, rehash=False):
        if rehash:
            manifest = json.dumps(envelope["manifest"], sort_keys=True, separators=(",", ":")).encode()
            envelope["manifestSha256"] = hashlib.sha256(manifest).hexdigest()
        self.bundle.write_text(json.dumps(envelope), encoding="utf-8")

    def test_round_trip_stays_private_and_preserves_claims_as_data(self):
        live_checkpoint = self.state(self.receiver).parent / "demo.md"
        live_checkpoint.parent.mkdir()
        live_checkpoint.write_text("Wait at the review boundary.\n", encoding="utf-8")
        self.export()
        manifest = json.loads(self.cli(self.receiver, "inspect", str(self.bundle)).stdout)
        self.assertFalse(self.incoming.exists())
        self.assertEqual({key: manifest[key] for key in self.record}, self.record)
        self.assertEqual([asset["path"] for asset in manifest["assets"]], ["study/screen.html"])
        imported = Path(self.cli(self.receiver, "import", str(self.bundle)).stdout.strip())
        self.assertEqual(imported.parent, self.incoming)
        self.assertEqual(json.loads((imported / "manifest.json").read_text(encoding="utf-8")), manifest)
        self.assertEqual((imported / "assets" / "study" / "screen.html").read_bytes(), ASSET)
        self.assertFalse((imported / "assets" / "private.txt").exists())
        self.assertFalse((self.state(self.receiver).parent / "learning.json").exists())
        self.assertEqual(live_checkpoint.read_text(encoding="utf-8"), "Wait at the review boundary.\n")
        repeated = Path(self.cli(self.receiver, "import", str(self.bundle)).stdout.strip())
        self.assertNotEqual(repeated, imported)
        self.assertEqual((imported / "manifest.json").read_bytes(), (repeated / "manifest.json").read_bytes())
        for repo in (self.sender, self.receiver):
            status = subprocess.check_output(["git", "status", "--porcelain"], cwd=repo, text=True)
            self.assertEqual(status, "")

    def test_import_rejects_tampering_and_missing_assets(self):
        self.export()
        original = self.bundle.read_bytes()
        for corruption, expected in (
            ("manifest", "manifest digest"),
            ("asset", "asset integrity"),
            ("missing", "asset count"),
        ):
            with self.subTest(corruption=corruption):
                envelope = json.loads(original)
                if corruption == "manifest":
                    envelope["manifest"]["goals"] = ["Changed"]
                elif corruption == "asset":
                    envelope["files"][0] = "YWJj"
                else:
                    envelope["files"].clear()
                self.write_bundle(envelope)
                error = self.cli(self.receiver, "import", str(self.bundle), code=2)
                self.assertIn(expected, error.stderr)
                self.assertFalse(self.incoming.exists())

    def test_import_rejects_unsafe_paths_even_with_a_matching_digest(self):
        self.export()
        original = self.bundle.read_bytes()
        for path in ("../escape", "/absolute", "C:/path", "a\\escape", "data/CON.txt", "data/A.", "a//b"):
            with self.subTest(path=path):
                envelope = json.loads(original)
                envelope["manifest"]["assets"][0]["path"] = path
                self.write_bundle(envelope, rehash=True)
                self.assertIn("asset path", self.cli(self.receiver, "import", str(self.bundle), code=2).stderr)
                self.assertFalse(self.incoming.exists())

    def test_export_refuses_traversal_missing_files_private_keys_and_overwrites(self):
        self.assertIn("asset path", self.export("../record.json", code=2).stderr)
        self.assertIn("missing.html", self.export("missing.html", code=2).stderr)
        self.assertFalse(self.bundle.exists())
        self.record["accountData"] = {"token": "synthetic"}
        self.write_record()
        self.assertIn("record fields", self.export(code=2).stderr)
        del self.record["accountData"]
        self.write_record()
        self.export()
        original = self.bundle.read_bytes()
        self.export(code=2)
        self.assertEqual(self.bundle.read_bytes(), original)

    def test_refuses_symlinks_in_source_paths_and_destination(self):
        link = self.outgoing / "assets" / "link"
        try:
            link.symlink_to(self.outgoing / "assets" / "study", target_is_directory=True)
        except OSError as error:
            if os.name != "nt" or error.winerror != 1314:
                raise
            self.skipTest("Creating symlinks requires Windows Developer Mode or elevated privileges")
        self.assertIn("symlink", self.export("link/screen.html", code=2).stderr)
        self.export()
        outside = self.root / "outside"
        outside.mkdir()
        self.incoming.parent.mkdir(parents=True)
        self.incoming.symlink_to(outside, target_is_directory=True)
        self.assertIn("symlink", self.cli(self.receiver, "import", str(self.bundle), code=2).stderr)
        self.assertEqual(list(outside.iterdir()), [])

    def test_rejects_oversized_asset_and_unknown_version(self):
        (self.outgoing / "assets" / "big.html").write_bytes(b"x" * (1024 * 1024 + 1))
        self.assertIn("size limit", self.export("big.html", code=2).stderr)
        self.record["version"] = 2
        self.write_record()
        self.assertIn("version", self.export(code=2).stderr)
        self.assertFalse(self.bundle.exists())
