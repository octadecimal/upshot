"""The verdict of the two required checks, `test (ubuntu-latest)` and `test (windows-latest)`.

GitHub counts a skipped required job as passed, so the required job always runs and reads here
what every job it needs ended with. Anything but a success, or a skip that a successful `changes`
job explains, fails it.
"""

from __future__ import annotations

import json
import os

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
OUTPUTS = ("docs_only", "browser_unchanged", "receiver")


def gate_problems(event: str, needs: dict) -> list[str]:
    """Why the required check fails for this `needs` context. An empty list is a pass."""
    problems = [f"{name}: the gate does not know this job" for name in needs if name not in (*JOBS, "changes")]
    changes = needs.get("changes", {})
    skippable: set[str] = set()
    if event == "push":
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
        if outputs.get("docs_only") == "true":
            skippable |= {"unit", "npx"}
        if outputs.get("browser_unchanged") == "true":
            skippable |= set(BROWSER_JOBS)
        if outputs.get("receiver") == "false":
            skippable.add("receiver")
    for name in JOBS:
        result = needs.get(name, {}).get("result")
        if result != "success" and not (result == "skipped" and name in skippable):
            problems.append(f"{name}: {result!r}")
    return problems


def main() -> int:
    needs = json.loads(os.environ["NEEDS"])
    for name, job in needs.items():
        print(f"{name}: {job.get('result')} {job.get('outputs') or ''}")
    problems = gate_problems(os.environ["EVENT"], needs)
    for problem in problems:
        print(f"::error::{problem}")
    return 1 if problems else 0


if __name__ == "__main__":
    raise SystemExit(main())
