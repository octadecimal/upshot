"""The verdict of the two required checks, `test (ubuntu-latest)` and `test (windows-latest)`.

GitHub counts a skipped required job as passed, so the required job always runs and reads here
what every job it needs ended with. Anything but a success, or a skip that a successful `changes`
job explains, fails it.

The result of a matrix job can read as a success although one of its legs never ran, so each job
that ran is also looked up leg by leg in the run's own job list.

    python tests/ci_gate.py JOBS_JSON           the gate, with NEEDS, EVENT, and DRAFT in the environment
    python tests/ci_gate.py blobs FOLDER OUT    the journey reports to merge, when all are there
"""

from __future__ import annotations

import json
import os
import shutil
import sys
from pathlib import Path

# Every job of the validation workflow but `changes` and the gate itself.
JOBS = (
    "lint",
    "unit",
    "python",
    "installed",
    "journeys-linux",
    "journeys-windows",
    "journey-report",
    "npx",
    "receiver",
)
BROWSER_JOBS = ("journeys-linux", "journeys-windows", "journey-report")
DRAFT_SKIPPABLE = (
    "python",
    "installed",
    "journeys-linux",
    "journeys-windows",
    "journey-report",
    "npx",
    "receiver",
)
OUTPUTS = ("docs_only", "browser_unchanged", "receiver", "draft")


SYSTEMS = ("ubuntu-latest", "windows-latest")
REQUIRED_GATE_NAMES = tuple(f"test ({system})" for system in SYSTEMS)
DRAFT_GATE_NAMES = tuple(f"draft ({system})" for system in SYSTEMS)
# The name of every job the run lists for a job above, one for each leg of its matrix.
LEGS = {
    "lint": tuple(f"lint and types ({system})" for system in SYSTEMS),
    "unit": ("unit (ubuntu-latest 1/1)", *(f"unit (windows-latest {part}/4)" for part in (1, 2, 3, 4))),
    "python": tuple(f"out of the box and Python ({system})" for system in SYSTEMS),
    "installed": tuple(f"installed runtime ({system})" for system in SYSTEMS),
    "journeys-linux": tuple(f"journeys (ubuntu-latest {shard})" for shard in (1, 2, 3)),
    "journeys-windows": ("journeys (windows-latest smoke)",),
    "journey-report": ("journey report",),
    "npx": tuple(f"npx ({system})" for system in SYSTEMS),
    "receiver": ("receiver / receiver-systemd",),
}
# The journey jobs' report artifacts, without their `journeys-blob-` prefix.
BLOBS = ("ubuntu-1", "ubuntu-2", "ubuntu-3", "windows")


def collect_blobs(folder: Path, out: Path) -> list[str]:
    """Copies the report of each journey job into `out`, and nothing when one is missing."""
    found = {name: sorted((folder / f"journeys-blob-{name}").glob("*.zip")) for name in BLOBS}
    problems = [f"journeys-blob-{name}: no report, so the merged one would be incomplete" for name, zips in found.items() if not zips]
    if not problems:
        out.mkdir(parents=True)
        for name, zips in found.items():
            for blob in zips:
                shutil.copyfile(blob, out / f"{name}-{blob.name}")
    return problems


def gate_problems(event: str, needs: dict, jobs: list[dict], draft: str = "false") -> list[str]:
    """Why the required check fails for this `needs` context and job list. An empty list is a pass."""
    problems = [f"{name}: the gate does not know this job" for name in needs if name not in (*JOBS, "changes")]
    if draft not in ("true", "false"):
        problems.append(f"draft: {draft!r} is neither true nor false")
    is_draft = draft == "true"
    if draft == "true":
        for entry in jobs:
            job_name = entry.get("name")
            if job_name in REQUIRED_GATE_NAMES:
                problems.append(f"{job_name}: draft run must not use a required check name")
    elif draft == "false":
        for entry in jobs:
            job_name = entry.get("name")
            if job_name in DRAFT_GATE_NAMES:
                problems.append(f"{job_name}: non-draft run must not use a draft check name")
    changes = needs.get("changes", {})
    skippable: set[str] = set()
    if event == "push":
        if is_draft:
            problems.append("draft: 'true' on a push, which is never a draft pull request")
        # A push to `main` classifies nothing and runs everything. The receiver runs for pull requests.
        if changes.get("result") != "skipped":
            problems.append(f"changes: {changes.get('result')!r} on a push, where it is skipped")
        skippable = {"receiver"}
    elif event != "pull_request":
        problems.append(f"event: {event!r} is not one this workflow runs for")
    elif changes.get("result") != "success":
        problems.append(f"changes: {changes.get('result')!r}, so no skip is explained")
    else:
        outputs = changes.get("outputs", {})
        unstated = [key for key in OUTPUTS if outputs.get(key) not in ("true", "false")]
        problems += [f"changes: the output {key} is neither true nor false" for key in unstated]
        if outputs.get("draft") in ("true", "false") and draft in ("true", "false") and outputs.get("draft") != draft:
            problems.append(f"draft: gate {draft!r} does not match changes output {outputs.get('draft')!r}")
        if outputs.get("docs_only") == "true":
            skippable |= {"unit", "npx"}
        if outputs.get("browser_unchanged") == "true":
            skippable |= set(BROWSER_JOBS)
        if outputs.get("receiver") == "false":
            skippable.add("receiver")
        if is_draft:
            skippable |= set(DRAFT_SKIPPABLE)
    for name in JOBS:
        result = needs.get(name, {}).get("result")
        if result == "success":
            problems += leg_problems(name, jobs)
        elif not (result == "skipped" and name in skippable):
            problems.append(f"{name}: {result!r}")
    return problems


def leg_problems(job: str, jobs: list[dict]) -> list[str]:
    """Why a job that reads as a success lacks a success for one of its legs."""
    problems = []
    for leg in LEGS[job]:
        conclusions = [entry.get("conclusion") for entry in jobs if entry.get("name") == leg]
        if not conclusions:
            problems.append(f"{leg}: not in the run's jobs")
        problems += [f"{leg}: {conclusion!r}" for conclusion in conclusions if conclusion != "success"]
    return problems


def main(arguments: list[str]) -> int:
    if arguments[0] == "blobs":
        problems = collect_blobs(Path(arguments[1]), Path(arguments[2]))
    else:
        needs = json.loads(os.environ["NEEDS"])
        event = os.environ["EVENT"]
        draft = os.environ.get("DRAFT", "")
        print(f"event: {event} draft: {draft}")
        for name, job in needs.items():
            print(f"{name}: {job.get('result')} {job.get('outputs') or ''}")
        listing = json.loads(Path(arguments[0]).read_text(encoding="utf-8"))
        problems = gate_problems(event, needs, listing["jobs"], draft=draft)
        if listing["total_count"] != len(listing["jobs"]):
            problems.append(f"jobs: {len(listing['jobs'])} of {listing['total_count']} were listed")
    for problem in problems:
        print(f"::error::{problem}")
    return 1 if problems else 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
