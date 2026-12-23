from __future__ import annotations

import os
import re
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

import yaml

from ci_gate import JOBS, gate_problems

ROOT = Path(__file__).resolve().parents[1]
WORKFLOWS = ROOT / ".github" / "workflows"
EVERY = ["lint", "unit", "python", "installed", "journeys-linux", "journeys-windows", "journey-report", "npx", "receiver"]
BROWSER = ["journeys-linux", "journeys-windows", "journey-report"]


def needs(docs_only: str = "false", browser_unchanged: str = "false", receiver: str = "true", **results: str) -> dict:
    """The `needs` context of a pull request run in which every expected job passed."""
    skipped = set()
    if docs_only == "true":
        skipped |= {"unit", "npx"}
    if browser_unchanged == "true":
        skipped |= set(BROWSER)
    if receiver != "true":
        skipped.add("receiver")
    context = {name: {"result": "skipped" if name in skipped else "success"} for name in EVERY}
    outputs = {"docs_only": docs_only, "browser_unchanged": browser_unchanged, "receiver": receiver}
    context["changes"] = {"result": "success", "outputs": outputs}
    for name, result in results.items():
        context[name.replace("_", "-")]["result"] = result
    return context


class GateTests(unittest.TestCase):
    def assert_fails(self, context: dict, job: str, event: str = "pull_request") -> None:
        problems = gate_problems(event, context)
        self.assertEqual(len(problems), 1, problems)
        self.assertIn(job, problems[0])

    def test_passes_when_every_job_passed(self) -> None:
        self.assertEqual(gate_problems("pull_request", needs()), [])

    def test_passes_the_skips_a_successful_changes_job_explains(self) -> None:
        context = needs(docs_only="true", browser_unchanged="true", receiver="false")
        self.assertEqual(gate_problems("pull_request", context), [])

    def test_a_failed_or_cancelled_job_fails(self) -> None:
        for job in EVERY:
            for result in ("failure", "cancelled", "", "neutral"):
                with self.subTest(job=job, result=result):
                    context = needs()
                    context[job]["result"] = result
                    self.assert_fails(context, job)

    def test_a_skip_that_nothing_explains_fails(self) -> None:
        for job in EVERY:
            with self.subTest(job=job):
                context = needs()
                context[job]["result"] = "skipped"
                self.assert_fails(context, job)

    def test_a_docs_only_change_does_not_explain_another_skip(self) -> None:
        context = needs(docs_only="true", browser_unchanged="true", python="skipped")
        self.assert_fails(context, "python")

    def test_a_changes_job_that_did_not_succeed_fails_and_explains_nothing(self) -> None:
        for result in ("failure", "cancelled", "skipped"):
            with self.subTest(result=result):
                context = needs(docs_only="true", browser_unchanged="true", receiver="false")
                context["changes"] = {"result": result, "outputs": {}}
                problems = gate_problems("pull_request", context)
                self.assertTrue(any(problem.startswith("changes:") for problem in problems), problems)
                self.assertTrue(any(problem.startswith("unit:") for problem in problems), problems)

    def test_a_missing_output_fails(self) -> None:
        context = needs()
        del context["changes"]["outputs"]["receiver"]
        self.assert_fails(context, "receiver")

    def test_a_missing_or_unknown_job_fails(self) -> None:
        context = needs()
        del context["npx"]
        self.assert_fails(context, "npx")
        context = needs()
        context["extra"] = {"result": "success"}
        self.assert_fails(context, "extra")

    def test_a_push_runs_everything_but_the_classifier_and_the_receiver(self) -> None:
        context = needs(receiver="false")
        context["changes"] = {"result": "skipped", "outputs": {}}
        self.assertEqual(gate_problems("push", context), [])
        context["journeys-linux"]["result"] = "skipped"
        self.assert_fails(context, "journeys-linux", "push")

    def test_an_unknown_event_fails(self) -> None:
        self.assertTrue(gate_problems("schedule", needs()))


def workflow(name: str) -> dict:
    return yaml.safe_load((WORKFLOWS / name).read_text(encoding="utf-8"))


class WorkflowTests(unittest.TestCase):
    def setUp(self) -> None:
        self.jobs = workflow("validate.yml")["jobs"]

    def test_the_required_names_are_the_gate_over_every_other_job(self) -> None:
        gate = self.jobs["test"]
        self.assertEqual(gate["strategy"]["matrix"], {"os": ["ubuntu-latest", "windows-latest"]})
        self.assertNotIn("name", gate)
        self.assertEqual(gate["if"], "${{ always() }}")
        self.assertEqual(sorted(gate["needs"]), sorted(set(self.jobs) - {"test"}))
        self.assertEqual(sorted(gate["needs"]), sorted([*JOBS, "changes"]))
        self.assertEqual(sorted(JOBS), sorted(EVERY))
        self.assertIn("python tests/ci_gate.py", gate["steps"][-1]["run"])

    def test_the_receiver_runs_once_and_only_through_validation(self) -> None:
        triggers = workflow("receiver-systemd.yml")[True]  # YAML reads the key `on` as true.
        self.assertEqual(list(triggers), ["workflow_call"])
        self.assertEqual(self.jobs["receiver"]["uses"], "./.github/workflows/receiver-systemd.yml")

    def test_no_shard_is_left_out(self) -> None:
        linux = self.jobs["journeys-linux"]["strategy"]["matrix"]["shard"]
        self.assertEqual(linux, list(range(1, len(linux) + 1)))
        self.assertGreater(len(linux), 1)
        self.assertIn(f"--shard=${{{{ matrix.shard }}}}/{len(linux)}", str(self.jobs["journeys-linux"]["steps"]))
        legs = self.jobs["unit"]["strategy"]["matrix"]["include"]
        for system in ("ubuntu-latest", "windows-latest"):
            shards = [leg["shard"] for leg in legs if leg["os"] == system]
            total = len(shards)
            self.assertEqual(shards, [f"{index}/{total}" for index in range(1, total + 1)], system)
        self.assertGreater(sum(leg["os"] == "windows-latest" for leg in legs), 1)

    def test_the_sharded_unit_run_covers_the_files_npm_test_runs(self) -> None:
        package = (ROOT / "app" / "package.json").read_text(encoding="utf-8")
        files = re.search(r'"test": "node --test \\"([^"\\]+)\\""', package)
        self.assertIsNotNone(files)
        self.assertIn(f'--test-shard=${{{{ matrix.shard }}}} "{files[1]}"', self.jobs["unit"]["steps"][-1]["run"])


def bash() -> str:
    """Bash as the runner has it. On Windows, Git's own, not the one for the Linux subsystem."""
    if os.name != "nt":
        return "bash"
    git = Path(shutil.which("git")).resolve()
    return str(next(p / "bin" / "bash.exe" for p in git.parents if (p / "bin" / "bash.exe").is_file()))


class ClassificationTests(unittest.TestCase):
    """Runs the `changes` job's script on the merge of a one-file change."""

    def classify(self, path: str) -> dict[str, str]:
        script = workflow("validate.yml")["jobs"]["changes"]["steps"][-1]["run"]
        with tempfile.TemporaryDirectory() as temporary:
            repo = Path(temporary) / "repo"
            output = Path(temporary) / "output"
            repo.mkdir()

            def git(*arguments: str) -> None:
                command = ["git", "-c", "user.name=t", "-c", "user.email=t@example.com", *arguments]
                subprocess.run(command, cwd=repo, check=True, capture_output=True)

            git("init", "-q")
            git("commit", "-q", "--allow-empty", "-m", "base")
            changed = repo / path
            changed.parent.mkdir(parents=True, exist_ok=True)
            changed.write_text("x", encoding="utf-8")
            git("add", "-A")
            git("commit", "-q", "-m", "change")
            output.write_text("", encoding="utf-8")
            env = {**os.environ, "GITHUB_OUTPUT": output.as_posix()}
            subprocess.run([bash(), "-eo", "pipefail", "-c", script], cwd=repo, env=env, check=True)
            return dict(line.split("=", 1) for line in output.read_text(encoding="utf-8").split())

    def test_every_output_is_stated_for_each_kind_of_change(self) -> None:
        cases = {
            "docs/guide.md": ("true", "true", "false"),
            "docs/receiver-systemd.md": ("true", "true", "true"),
            "skills/x/SKILL.md": ("false", "true", "false"),
            "site/index.html": ("false", "false", "false"),
            "app/server/x.ts": ("false", "false", "true"),
            "tools/x.mjs": ("false", "false", "true"),
            "package.json": ("false", "false", "true"),
            "deployment/systemd/x.service": ("false", "false", "true"),
            "tests/receiver-systemd/x.sh": ("false", "false", "true"),
            "assets/slice-browser/x.js": ("false", "false", "true"),
            ".github/workflows/receiver-systemd.yml": ("false", "false", "true"),
        }
        for path, expected in cases.items():
            with self.subTest(path=path):
                outputs = self.classify(path)
                got = tuple(outputs.get(key) for key in ("docs_only", "browser_unchanged", "receiver"))
                self.assertEqual(got, expected)


if __name__ == "__main__":
    unittest.main()
