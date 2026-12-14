from __future__ import annotations

import subprocess
import sys
import tempfile
import unittest
from pathlib import Path


PLUGIN_ROOT = Path(__file__).resolve().parents[1]
POLLUTER = (
    PLUGIN_ROOT / "skills" / "upshot-debug" / "scripts" / "find_test_polluter.py"
)


class QualityHelperTests(unittest.TestCase):
    def test_polluter_reports_first_file_that_creates_path(self) -> None:
        with tempfile.TemporaryDirectory() as temporary_directory:
            root = Path(temporary_directory)
            (root / "a.test").write_text("clean", encoding="utf-8")
            (root / "b.test").write_text("pollute", encoding="utf-8")
            runner = root / "runner.py"
            runner.write_text(
                "from pathlib import Path\n"
                "import sys\n"
                "if Path(sys.argv[1]).read_text() == 'pollute': Path('leak').mkdir()\n",
                encoding="utf-8",
            )

            result = subprocess.run(
                [
                    sys.executable,
                    str(POLLUTER),
                    "leak",
                    "*.test",
                    sys.executable,
                    str(runner),
                    "{test}",
                ],
                cwd=root,
                capture_output=True,
                text=True,
                check=False,
            )

            self.assertEqual(result.returncode, 1, result.stderr)
            self.assertIn("Polluter: b.test", result.stdout)

    def test_polluter_refuses_dirty_start(self) -> None:
        with tempfile.TemporaryDirectory() as temporary_directory:
            root = Path(temporary_directory)
            (root / "leak").mkdir()
            (root / "only.test").touch()

            result = subprocess.run(
                [
                    sys.executable,
                    str(POLLUTER),
                    "leak",
                    "*.test",
                    sys.executable,
                    "{test}",
                ],
                cwd=root,
                capture_output=True,
                text=True,
                check=False,
            )

            self.assertEqual(result.returncode, 2)
            self.assertIn("pollution already exists", result.stderr)

    def test_polluter_reports_missing_test_command(self) -> None:
        with tempfile.TemporaryDirectory() as temporary_directory:
            root = Path(temporary_directory)
            (root / "only.test").touch()

            result = subprocess.run(
                [
                    sys.executable,
                    str(POLLUTER),
                    "leak",
                    "*.test",
                    "definitely-not-a-real-test-command",
                    "{test}",
                ],
                cwd=root,
                capture_output=True,
                text=True,
                check=False,
            )

            self.assertEqual(result.returncode, 2)
            self.assertIn("Could not run test command", result.stderr)


if __name__ == "__main__":
    unittest.main()
