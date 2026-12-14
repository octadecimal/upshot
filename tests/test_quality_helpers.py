from __future__ import annotations

import os
import shutil
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path


PLUGIN_ROOT = Path(__file__).resolve().parents[1]
POLLUTER = (
    PLUGIN_ROOT / "skills" / "waypoint-debug" / "scripts" / "find_test_polluter.py"
)
RENDERER = PLUGIN_ROOT / "skills" / "waypoint-author-skills" / "scripts" / "render_graphs.mjs"


class QualityHelperTests(unittest.TestCase):
    @unittest.skipUnless(shutil.which("node"), "Node.js is required")
    def test_combined_graph_preserves_edges_after_inline_rank_direction(self) -> None:
        script = (
            "import assert from 'node:assert/strict';"
            f"import {{ graphBody }} from {json.dumps(RENDERER.as_uri())};"
            "assert.equal(graphBody('digraph x { rankdir=LR; a -> b; }'), 'a -> b;');"
        )
        result = subprocess.run(["node", "--input-type=module", "-e", script],
                                capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)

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

    @unittest.skipUnless(shutil.which("node"), "Node.js is required")
    def test_renderer_accepts_skill_without_graphviz_diagrams(self) -> None:
        with tempfile.TemporaryDirectory() as temporary_directory:
            root = Path(temporary_directory)
            (root / "SKILL.md").write_text(
                "---\nname: example\ndescription: Use when testing.\n---\n\nNo diagrams.\n",
                encoding="utf-8",
            )

            result = subprocess.run(
                ["node", str(RENDERER), str(root)],
                capture_output=True,
                text=True,
                check=False,
            )

            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn("No dot blocks found", result.stdout)
            self.assertFalse((root / "diagrams").exists())

    @unittest.skipUnless(shutil.which("node"), "Node.js is required")
    def test_graph_body_starts_at_the_named_graph(self) -> None:
        script = (
            "import assert from 'node:assert/strict';"
            f"import {{ graphBody }} from {json.dumps(RENDERER.as_uri())};"
            "assert.equal(graphBody('// { note }\\ndigraph x { a -> b; }'), 'a -> b;');"
            "assert.equal(graphBody('digraph { a -> b; }'), '');"
            "assert.equal(graphBody('digraph \"x y\" { a -> b; }'), '');"
            "assert.equal(graphBody('no graph here'), '');"
        )
        result = subprocess.run(["node", "--input-type=module", "-e", script],
                                capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)

    @unittest.skipUnless(shutil.which("node"), "Node.js is required")
    def test_renderer_finds_a_block_with_indented_fences(self) -> None:
        with tempfile.TemporaryDirectory() as temporary_directory:
            root = Path(temporary_directory) / "skill"
            empty_path = Path(temporary_directory) / "no-programs"
            root.mkdir()
            empty_path.mkdir()
            (root / "SKILL.md").write_text(
                "1. A step:\n\n  ```dot\n  digraph nested { a -> b; }\n  ```\n", encoding="utf-8",
            )
            environment = {**os.environ, "PATH": str(empty_path)}
            result = subprocess.run(
                [shutil.which("node"), str(RENDERER), str(root)],
                capture_output=True, text=True, check=False, env=environment,
            )
            # The block was found, so the renderer went on to look for Graphviz, which this PATH lacks.
            self.assertNotIn("No dot blocks found", result.stdout)
            self.assertEqual(result.returncode, 2, result.stdout + result.stderr)
            self.assertIn("Graphviz 'dot' is required", result.stderr)

    @unittest.skipUnless(shutil.which("node"), "Node.js is required")
    def test_renderer_shows_an_absolute_path_for_a_relative_argument(self) -> None:
        with tempfile.TemporaryDirectory() as temporary_directory:
            (Path(temporary_directory) / "skill").mkdir()
            result = subprocess.run(
                ["node", str(RENDERER), "skill"],
                capture_output=True, text=True, check=False, cwd=temporary_directory,
            )
            self.assertEqual(result.returncode, 2)
            shown = result.stderr.strip().removeprefix("SKILL.md not found: ")
            self.assertTrue(Path(shown).is_absolute(), result.stderr)

    def render(self, root: Path, *flags: str) -> subprocess.CompletedProcess[str]:
        """Run the renderer with Graphviz: the real one when installed, else a stand-in script."""
        environment = dict(os.environ)
        if not shutil.which("dot"):
            if os.name == "nt":
                self.skipTest("Graphviz is required on Windows, where a script cannot stand in for it")
            programs = root.parent / "programs"
            programs.mkdir(exist_ok=True)
            stand_in = programs / "dot"
            stand_in.write_text(
                '#!/bin/sh\n'
                'if [ "$1" = "-V" ]; then exit 0; fi\n'
                'graph=$(cat)\n'
                'case "$graph" in *BROKEN*) echo "syntax error" >&2; exit 1;; esac\n'
                'echo "<svg></svg>"\n',
                encoding="utf-8", newline="\n",
            )
            stand_in.chmod(0o755)
            environment["PATH"] = str(programs) + os.pathsep + environment.get("PATH", "")
        return subprocess.run(
            ["node", str(RENDERER), str(root), *flags],
            capture_output=True, text=True, check=False, env=environment,
        )

    @unittest.skipUnless(shutil.which("node"), "Node.js is required")
    def test_a_graph_name_never_writes_outside_the_diagrams_folder(self) -> None:
        with tempfile.TemporaryDirectory() as temporary_directory:
            root = Path(temporary_directory) / "my-skill"
            root.mkdir()
            (root / "overview.svg").write_text("keep me", encoding="utf-8")
            (root / "SKILL.md").write_text(
                '```dot\ndigraph "../overview" { a -> b; }\n```\n\n```dot\ndigraph flow { b -> c; }\n```\n',
                encoding="utf-8",
            )
            result = self.render(root)
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
            self.assertEqual((root / "overview.svg").read_text(encoding="utf-8"), "keep me")
            self.assertEqual(sorted(path.name for path in (root / "diagrams").iterdir()), ["flow.svg", "graph_1.svg"])
            self.assertEqual(sorted(path.name for path in root.iterdir()), ["SKILL.md", "diagrams", "overview.svg"])

            combined = self.render(root, "--combine")
            self.assertEqual(combined.returncode, 0, combined.stdout + combined.stderr)
            source = (root / "diagrams" / "my_skill_combined.dot").read_text(encoding="utf-8")
            self.assertIn("digraph my_skill_combined {", source)
            self.assertIn('label="graph_1";', source)
            self.assertIn('label="flow";', source)
            self.assertIn("b -> c;", source)
            self.assertTrue((root / "diagrams" / "my_skill_combined.svg").is_file())

    @unittest.skipUnless(shutil.which("node"), "Node.js is required")
    def test_a_failed_render_exits_one(self) -> None:
        with tempfile.TemporaryDirectory() as temporary_directory:
            root = Path(temporary_directory) / "skill"
            root.mkdir()
            (root / "SKILL.md").write_text("```dot\ndigraph bad { BROKEN -> ; }\n```\n", encoding="utf-8")
            result = self.render(root)
            self.assertEqual(result.returncode, 1, result.stdout + result.stderr)
            self.assertNotIn("Rendered", result.stdout)


if __name__ == "__main__":
    unittest.main()
