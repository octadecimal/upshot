from __future__ import annotations

import os
import re
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

import yaml

from ci_gate import BLOBS, DRAFT_SKIPPABLE, JOBS, LEGS, collect_blobs, gate_problems

ROOT = Path(__file__).resolve().parents[1]
WORKFLOWS = ROOT / ".github" / "workflows"
EVERY = ["lint", "unit", "python", "installed", "journeys-linux", "journeys-windows", "journey-report", "npx", "receiver"]
BROWSER = ["journeys-linux", "journeys-windows", "journey-report"]
DRAFT_SKIPPED = ["python", "installed", "journeys-linux", "journeys-windows", "journey-report", "npx", "receiver"]


EXPECTED_LEGS = {
    "lint": ("lint and types (ubuntu-latest)", "lint and types (windows-latest)"),
    "unit": ("unit (ubuntu-latest 1/1)", "unit (windows-latest 1/2)", "unit (windows-latest 2/2)"),
    "python": ("out of the box and Python (ubuntu-latest)", "out of the box and Python (windows-latest)"),
    "installed": ("installed runtime (ubuntu-latest)", "installed runtime (windows-latest)"),
    "journeys-linux": tuple(f"journeys (ubuntu-latest {shard})" for shard in (1, 2, 3)),
    "journeys-windows": ("journeys (windows-latest smoke)",),
    "journey-report": ("journey report",),
    "npx": ("npx (ubuntu-latest)", "npx (windows-latest)"),
    "receiver": ("receiver / receiver-systemd",),
}


def needs(
    docs_only: str = "false",
    browser_unchanged: str = "false",
    receiver: str = "true",
    draft: str = "false",
    **results: str,
) -> dict:
    """The `needs` context of a pull request run in which every expected job passed."""
    skipped = set()
    if draft == "true":
        skipped |= set(DRAFT_SKIPPED)
    if docs_only == "true":
        skipped |= {"unit", "npx"}
    if browser_unchanged == "true":
        skipped |= set(BROWSER)
    if receiver != "true":
        skipped.add("receiver")
    context = {name: {"result": "skipped" if name in skipped else "success"} for name in EVERY}
    outputs = {"docs_only": docs_only, "browser_unchanged": browser_unchanged, "receiver": receiver, "draft": draft}
    context["changes"] = {"result": "success", "outputs": outputs}
    for name, result in results.items():
        context[name.replace("_", "-")]["result"] = result
    return context


def listed(context: dict) -> list[dict]:
    """The run's job list when every leg of each job ended as `context` says the job did."""
    jobs = []
    for name, job in context.items():
        # A job that was skipped is listed once, before any matrix is expanded.
        legs = (name,) if job["result"] == "skipped" else EXPECTED_LEGS.get(name, (name,))
        jobs += [{"name": leg, "status": "completed", "conclusion": job["result"]} for leg in legs]
    return jobs


def verdict(event: str, context: dict, draft: str = "false") -> list[str]:
    return gate_problems(event, context, listed(context), draft=draft)


class GateTests(unittest.TestCase):
    def assert_fails(self, context: dict, job: str, event: str = "pull_request", draft: str = "false") -> None:
        problems = verdict(event, context, draft=draft)
        self.assertEqual(len(problems), 1, problems)
        self.assertIn(job, problems[0])

    def test_passes_when_every_job_passed(self) -> None:
        self.assertEqual(verdict("pull_request", needs()), [])

    def test_passes_the_skips_a_successful_changes_job_explains(self) -> None:
        context = needs(docs_only="true", browser_unchanged="true", receiver="false")
        self.assertEqual(verdict("pull_request", context), [])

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
                problems = verdict("pull_request", context)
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
        self.assertEqual(verdict("push", context), [])
        context["journeys-linux"]["result"] = "skipped"
        self.assert_fails(context, "journeys-linux", "push")

    def test_an_unknown_event_fails(self) -> None:
        self.assertTrue(verdict("schedule", needs()))

    def test_a_draft_pr_runs_only_lint_and_unit_and_allows_skipping_slow_jobs(self) -> None:
        self.assertEqual(sorted(DRAFT_SKIPPABLE), sorted(DRAFT_SKIPPED))
        context = needs(draft="true")
        jobs = listed(context) + [
            {"name": "draft (ubuntu-latest)", "status": "in_progress", "conclusion": None},
            {"name": "draft (windows-latest)", "status": "in_progress", "conclusion": None},
        ]
        self.assertEqual(gate_problems("pull_request", context, jobs, draft="true"), [])

    def test_a_docs_only_draft_pr_also_allows_skipping_unit(self) -> None:
        context = needs(docs_only="true", browser_unchanged="true", receiver="false", draft="true")
        self.assertEqual(verdict("pull_request", context, draft="true"), [])

    def test_a_draft_pr_still_requires_changes_lint_and_unit(self) -> None:
        for job in ("lint", "unit"):
            with self.subTest(job=job):
                context = needs(draft="true")
                context[job]["result"] = "skipped"
                self.assert_fails(context, job, draft="true")
        context = needs(draft="true")
        context["changes"] = {"result": "failure", "outputs": {}}
        problems = verdict("pull_request", context, draft="true")
        self.assertTrue(any(problem.startswith("changes:") for problem in problems), problems)

    def test_a_draft_pr_fails_if_any_slow_job_failed(self) -> None:
        context = needs(draft="true", receiver="true")
        context["python"]["result"] = "failure"
        self.assert_fails(context, "python", draft="true")

    def test_a_draft_run_cannot_report_under_required_check_names(self) -> None:
        context = needs(draft="true")
        for required_name in ("test (ubuntu-latest)", "test (windows-latest)"):
            with self.subTest(required_name=required_name):
                jobs = listed(context) + [{"name": required_name, "status": "in_progress", "conclusion": None}]
                problems = gate_problems("pull_request", context, jobs, draft="true")
                self.assertEqual(len(problems), 1, problems)
                self.assertIn(required_name, problems[0])

    def test_a_ready_or_push_run_cannot_report_under_draft_check_names(self) -> None:
        context = needs()
        for draft_name in ("draft (ubuntu-latest)", "draft (windows-latest)"):
            with self.subTest(draft_name=draft_name):
                jobs = listed(context) + [{"name": draft_name, "status": "in_progress", "conclusion": None}]
                problems = gate_problems("pull_request", context, jobs, draft="false")
                self.assertEqual(len(problems), 1, problems)
                self.assertIn(draft_name, problems[0])

    def test_a_ready_run_cannot_use_draft_skips(self) -> None:
        context = needs(draft="true")
        context["changes"]["outputs"]["draft"] = "false"
        problems = verdict("pull_request", context, draft="false")
        self.assertEqual(len(problems), len(DRAFT_SKIPPED), problems)

    def test_invalid_or_push_draft_flag_fails_closed(self) -> None:
        for bad_draft in ("", "yes", "True", "1"):
            with self.subTest(bad_draft=bad_draft):
                self.assertTrue(verdict("pull_request", needs(), draft=bad_draft))
        push_context = needs(receiver="false")
        push_context["changes"] = {"result": "skipped", "outputs": {}}
        self.assertTrue(verdict("push", push_context, draft="true"))

    def test_changes_draft_output_must_match_gate_draft_flag(self) -> None:
        context = needs(draft="false")
        context["changes"]["outputs"]["draft"] = "true"
        problems = verdict("pull_request", context, draft="false")
        self.assertTrue(any("draft" in problem for problem in problems), problems)
        context = needs(draft="true")
        del context["changes"]["outputs"]["draft"]
        problems = verdict("pull_request", context, draft="true")
        self.assertTrue(any("draft" in problem for problem in problems), problems)


class LegTests(unittest.TestCase):
    """A job's combined result can read as a success although one of its legs never ran."""

    def test_an_apparent_success_with_one_leg_missing_fails(self) -> None:
        for job, legs in EXPECTED_LEGS.items():
            for leg in legs:
                with self.subTest(leg=leg):
                    context = needs()
                    jobs = [entry for entry in listed(context) if entry["name"] != leg]
                    self.assertEqual(gate_problems("pull_request", context, jobs), [f"{leg}: not in the run's jobs"])

    def test_a_leg_that_did_not_succeed_fails_behind_a_successful_job(self) -> None:
        for conclusion in ("cancelled", "failure", "skipped", None):
            with self.subTest(conclusion=conclusion):
                context = needs()
                jobs = listed(context)
                next(e for e in jobs if e["name"] == "unit (windows-latest 2/2)")["conclusion"] = conclusion
                problems = gate_problems("pull_request", context, jobs)
                self.assertEqual(problems, [f"unit (windows-latest 2/2): {conclusion!r}"])

    def test_a_docs_only_run_needs_no_leg_of_a_skipped_job(self) -> None:
        context = needs(docs_only="true", browser_unchanged="true", receiver="false")
        jobs = listed(context)
        self.assertNotIn("unit (ubuntu-latest 1/1)", [entry["name"] for entry in jobs])
        self.assertEqual(gate_problems("pull_request", context, jobs), [])
        jobs = [entry for entry in jobs if entry["name"] != "installed runtime (windows-latest)"]
        self.assertEqual(len(gate_problems("pull_request", context, jobs)), 1)

    def test_the_legs_are_the_names_the_workflow_gives_its_jobs(self) -> None:
        self.assertEqual({job: sorted(legs) for job, legs in LEGS.items()}, {job: sorted(legs) for job, legs in EXPECTED_LEGS.items()})
        jobs = workflow("validate.yml")["jobs"]
        for job, legs in LEGS.items():
            with self.subTest(job=job):
                self.assertEqual(sorted(legs), sorted(leg_names(job, jobs[job])))

    def test_the_gate_reads_the_jobs_of_its_own_attempt(self) -> None:
        gate = workflow("validate.yml")["jobs"]["test"]
        self.assertEqual(gate["permissions"], {"actions": "read", "contents": "read"})
        script = gate["steps"][-1]["run"]
        self.assertIn("actions/runs/$GITHUB_RUN_ID/attempts/$GITHUB_RUN_ATTEMPT/jobs?per_page=100", script)


def leg_names(job: str, definition: dict) -> list[str]:
    if "uses" in definition:
        called = workflow(Path(definition["uses"]).name)["jobs"]
        return [f"{job} / {name}" for name in called]
    matrix = definition.get("strategy", {}).get("matrix")
    if matrix is None:
        return [definition["name"]]
    combinations = matrix.get("include")
    if combinations is None:
        (key, values), = matrix.items()
        combinations = [{key: value} for value in values]
    return [re.sub(r"\$\{\{ matrix\.(\w+) \}\}", lambda found: str(leg[found[1]]), definition["name"]) for leg in combinations]


class ReportTests(unittest.TestCase):
    def collect(self, present: tuple[str, ...]) -> tuple[list[str], int]:
        with tempfile.TemporaryDirectory() as temporary:
            folder, out = Path(temporary) / "blobs", Path(temporary) / "all"
            for name in present:
                (folder / f"journeys-blob-{name}").mkdir(parents=True)
                # The runner gives blobs of one system the same file name.
                (folder / f"journeys-blob-{name}" / "report.zip").write_text(name, encoding="utf-8")
            problems = collect_blobs(folder, out)
            return problems, len(list(out.glob("*.zip"))) if out.exists() else 0

    def test_a_report_is_complete_only_with_every_input(self) -> None:
        every = ("ubuntu-1", "ubuntu-2", "ubuntu-3", "windows")
        self.assertEqual(self.collect(every), ([], 4))
        for missing in every:
            with self.subTest(missing=missing):
                problems, copied = self.collect(tuple(name for name in every if name != missing))
                self.assertEqual((len(problems), copied), (1, 0), problems)
                self.assertIn(missing, problems[0])
        self.assertEqual(len(self.collect(())[0]), 4)

    def test_the_inputs_are_the_artifacts_the_journey_jobs_upload(self) -> None:
        jobs = workflow("validate.yml")["jobs"]
        names = []
        for job in ("journeys-linux", "journeys-windows"):
            upload = jobs[job]["steps"][-1]
            self.assertEqual(upload["with"]["if-no-files-found"], "error")
            self.assertIs(upload["with"]["overwrite"], True, "a rerun of the job uploads the same name")
            self.assertEqual(upload["if"], "${{ !cancelled() }}")
            shards = jobs[job].get("strategy", {}).get("matrix", {}).get("shard", [None])
            names += [upload["with"]["name"].replace("${{ matrix.shard }}", str(shard)) for shard in shards]
        self.assertEqual(sorted(names), sorted(f"journeys-blob-{name}" for name in BLOBS))
        steps = str(jobs["journey-report"]["steps"])
        self.assertLess(steps.index("tests/ci_gate.py blobs"), steps.index("merge-reports"))


def workflow(name: str) -> dict:
    return yaml.safe_load((WORKFLOWS / name).read_text(encoding="utf-8"))


class WorkflowTests(unittest.TestCase):
    def setUp(self) -> None:
        self.jobs = workflow("validate.yml")["jobs"]

    def test_the_required_names_are_the_gate_over_every_other_job(self) -> None:
        gate = self.jobs["test"]
        self.assertEqual(gate["strategy"]["matrix"], {"os": ["ubuntu-latest", "windows-latest"]})
        self.assertEqual(
            gate["name"],
            "${{ needs.changes.outputs.draft == 'true' && format('draft ({0})', matrix.os) || format('test ({0})', matrix.os) }}",
        )
        self.assertEqual(gate["if"], "${{ always() }}")
        self.assertEqual(sorted(gate["needs"]), sorted(set(self.jobs) - {"test"}))
        self.assertEqual(sorted(gate["needs"]), sorted([*JOBS, "changes"]))
        self.assertEqual(sorted(JOBS), sorted(EVERY))
        self.assertEqual(
            gate["steps"][-1]["env"]["DRAFT"],
            "${{ github.event_name == 'pull_request' && needs.changes.outputs.draft || 'false' }}",
        )
        self.assertIn("python3 tests/ci_gate.py", gate["steps"][-1]["run"])

    def test_triggers_ready_for_review_and_cancels_replaced_pr_runs(self) -> None:
        doc = workflow("validate.yml")
        triggers = doc[True]  # YAML reads the key `on` as true.
        self.assertEqual(
            triggers["pull_request"]["types"],
            ["opened", "synchronize", "reopened", "ready_for_review"],
        )
        self.assertEqual(
            doc["concurrency"],
            {
                "group": "${{ github.workflow }}-${{ github.event.pull_request.number || github.run_id }}",
                "cancel-in-progress": "${{ github.event_name == 'pull_request' }}",
            },
        )

    def test_draft_pr_skips_slow_jobs_and_keeps_fast_checks(self) -> None:
        changes = self.jobs["changes"]
        self.assertEqual(changes["permissions"], {"contents": "read", "pull-requests": "read"})
        self.assertEqual(changes["outputs"]["draft"], "${{ steps.state.outputs.draft }}")
        draft_guard = "needs.changes.outputs.draft != 'true'"
        for job in DRAFT_SKIPPED:
            with self.subTest(job=job):
                self.assertIn(draft_guard, self.jobs[job]["if"])
                self.assertNotIn("pull_request.draft", self.jobs[job]["if"])
        for job in ("lint", "unit"):
            with self.subTest(job=job):
                self.assertNotIn("draft", self.jobs[job]["if"])

    def test_the_app_runs_from_source_only_after_its_packages_are_installed(self) -> None:
        runs = {job: [step.get("run", "") for step in definition.get("steps", [])] for job, definition in self.jobs.items()}
        from_source = {job: steps for job, steps in runs.items() if any("app/cli/entry.ts" in step for step in steps)}
        self.assertIn("python", from_source)
        for job, steps in from_source.items():
            with self.subTest(job=job):
                first = next(index for index, step in enumerate(steps) if "app/cli/entry.ts" in step)
                self.assertTrue(any(step.startswith("npm ci ") for step in steps[:first]))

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


class DraftStateTests(unittest.TestCase):
    """Runs the `changes` job's `state` step script with stubbed `gh`."""

    def run_state(self, event_action: str, gh_output: str, gh_exit: int = 0) -> tuple[int, dict[str, str]]:
        steps = workflow("validate.yml")["jobs"]["changes"]["steps"]
        step = next(entry for entry in steps if entry.get("id") == "state")
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            bin_dir = root / "bin"
            bin_dir.mkdir()
            gh_stub = bin_dir / "gh"
            gh_stub.write_text(
                f"#!/usr/bin/env bash\nprintf '%s\\n' {gh_output!r}\nexit {gh_exit}\n",
                encoding="utf-8",
            )
            gh_stub.chmod(0o755)
            output = root / "output"
            output.write_text("", encoding="utf-8")
            env = {
                **os.environ,
                "PATH": f"{bin_dir}{os.pathsep}{os.environ.get('PATH', '')}",
                "GITHUB_OUTPUT": output.as_posix(),
                "GITHUB_REPOSITORY": "octadecimal/upshot",
                "EVENT_ACTION": event_action,
                "PR_NUMBER": "385",
            }
            result = subprocess.run([bash(), "-eo", "pipefail", "-c", step["run"]], env=env, capture_output=True, text=True)
            parsed = dict(line.split("=", 1) for line in output.read_text(encoding="utf-8").split() if "=" in line)
            return result.returncode, parsed

    def test_ready_for_review_always_selects_full_ci(self) -> None:
        code, outputs = self.run_state("ready_for_review", "true", gh_exit=1)
        self.assertEqual((code, outputs), (0, {"draft": "false"}))

    def test_synchronize_reads_live_pr_draft_state_so_ready_race_runs_full_ci(self) -> None:
        code, outputs = self.run_state("synchronize", "false")
        self.assertEqual((code, outputs), (0, {"draft": "false"}))
        code, outputs = self.run_state("synchronize", "true")
        self.assertEqual((code, outputs), (0, {"draft": "true"}))

    def test_unexpected_or_failed_live_draft_query_fails_closed(self) -> None:
        code, _ = self.run_state("synchronize", "null")
        self.assertNotEqual(code, 0)
        code, _ = self.run_state("synchronize", "false", gh_exit=1)
        self.assertNotEqual(code, 0)


if __name__ == "__main__":
    unittest.main()

class TrialGuardTest(unittest.TestCase):
    def test_trial_blocks_merge(self) -> None:
        self.fail("intentional trial failure so full ready run cannot pass or merge")
