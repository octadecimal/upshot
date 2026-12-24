"""What each role reads at the start, and the most it may weigh.

This is the one list. `test_reading_budgets.py` reads it and fails when a
role's total passes its limit, a skill's body passes the body limit, or a file
passes its own limit.

"At the start" means every page that a session in the role is told to read
whatever its work is: the skills it runs on an ordinary run, the pages and
sections those tell it to read, and, for a slice owner, the sections its launch
prompt names. A page read only in a particular case, such as a review, a
failed check, a pick added to a running build or a registered project, does not
count. A page that every session of a role reads, at any step, does count, even
when a skill links it at the step that needs it.

A limit is in bytes, and only ever comes down. Raising one needs the user's
review. The plan's target for the build coordinator is 150,000 bytes, not
150 KiB. It is a planning target, not a technical limit: the limit here is the
measured size, so it cannot grow.

Sizes are the same on Windows and Linux: line endings are normalized to LF and
then counted as CRLF, in UTF-8.

An entry is a whole page (`path`), one section with its subsections
(`path#anchor`), or a run of sections (`path#first..last`). A closing `^` stops
before the first subsection of the last section named: `path^` is a page's
opening. A tuple holds the alternatives of one choice, such as the provider file
of the running harness, and the largest combination counts.
"""
from __future__ import annotations

import itertools
import re
from dataclasses import dataclass
from pathlib import Path

from test_package import SECTION_ICON, markdown_lines

SKILL_BODY_LIMIT = 24_000
# A whole file, frontmatter included.
FILE_LIMITS = {"skills/upshot-build/SKILL.md": 20_000}

Entry = str | tuple[tuple[str, ...], ...]


@dataclass(frozen=True)
class Role:
    limit: int
    reads: tuple[Entry, ...]


TOOL_GUIDES: Entry = (
    ("skills/upshot-start/references/claude-code-tools.md",),
    ("skills/upshot-start/references/codex-tools.md",),
)
PROVIDERS: Entry = (
    ("references/providers/claude-code.md",),
    ("references/providers/codex.md",),
)
# What model routing has a build read of the running harness's provider file.
ROUTED_PROVIDERS: Entry = (
    ("references/providers/claude-code.md#find-the-effective-installation",
     "references/providers/claude-code.md#candidate-discovery..dispatch-header",
     "references/providers/claude-code.md#thread-tools",
     "references/providers/claude-code.md#follow-ups",
     "references/providers/claude-code.md#find-the-active-plugin-root",
     # Its candidate discovery sends a T3 session here.
     "references/providers/codex.md#t3-dispatch-from-codex-or-claude-code"),
    ("references/providers/codex.md#find-the-effective-installation",
     "references/providers/codex.md#role-mapping..thread-tools",
     "references/providers/codex.md#follow-ups",
      "references/providers/codex.md#find-the-active-plugin-root"),
)

# What a session reads of its checkpoint: what it holds and the guidance in use.
CHECKPOINT: tuple[str, ...] = (
    "references/delivery-checkpoint.md^",
    "references/delivery-checkpoint.md#identify-the-guidance-in-use",
)
# What an ordinary routed run needs of the stored fields.
ROUTING_FIELDS: tuple[str, ...] = (
    "references/routing-fields.md#candidate-evidence..decisions",
    "references/routing-fields.md#capacity-records",
    "references/routing-fields.md#loading-preferences",
    "references/routing-fields.md#assignment-requests",
    "references/routing-fields.md#learning-store",
)

ROLES: dict[str, Role] = {
    "build coordinator": Role(limit=155_485, reads=(
        "skills/upshot-start/SKILL.md",
        TOOL_GUIDES,
        "skills/upshot-build/SKILL.md",
        "skills/upshot-build/references/reading.md",
        "skills/upshot-build/references/launch.md",
        "skills/upshot-build/references/slice-prompt.md",
        "skills/upshot-build/references/monitor-slices.md",
        "skills/upshot-build/references/finish-build.md",
        "skills/upshot-build/references/review-during-a-build.md#how-much-review^",
        "references/guidance-preflight.md#what-it-may-change..1-resolve-the-release-once",
        "references/guidance-preflight.md#2-compare-the-effective-installation^",
        "references/plan-format.md#slice-states..merge^",
        "references/ci-completion.md#delivery-authority",
        "references/ci-completion.md#observe-the-current-revision^",
        "references/ci-completion.md#which-run-counts",
        "references/ci-completion.md#completion-evidence",
        "references/ci-completion.md#before-starting..one-git-owner",
        "references/ci-completion.md#the-ready-gate",
        "references/ci-completion.md#the-summary-of-a-merged-slice..merging-a-slice",
        "references/ci-completion.md#progress-without-repetition",
        "references/threads.md#titles^",
        "references/threads.md#skills-in-a-handoff",
        "references/threads.md#settling",
        "references/model-routing.md^",
        "references/model-routing.md#roles..required-implementation-routing",
        "references/model-routing.md#candidate-discovery..t3-code-model-discovery",
        "references/model-routing.md#route-one-assignment^",
        "references/model-routing.md#follow-ups-to-the-same-worker",
        "references/model-routing.md#route-a-wave..track-the-attempt",
        "references/model-routing.md#capacity-and-cost-evidence",
        "references/model-routing.md#the-learning-question..dispatch-and-escalation",
        *ROUTING_FIELDS,
        ROUTED_PROVIDERS,
        "references/build-command.md#plan-a-pick^",
        "references/build-command.md#path-patterns",
        "references/build-command.md#draft-a-prompt",
        "references/delivery-checkpoint.md#gate-file-removal..record-and-finish-worktree-cleanup",
        "references/delivery-checkpoint.md#the-summary-record",
        "references/cross-provider-review.md#check-that-the-other-provider-can-be-reached^",
        "references/cross-provider-review.md#remember-the-answer^",
        "references/cross-provider-review.md#before-each-send",
        "references/cross-provider-review.md#during-a-build",
        "references/dashboard-inbox.md#ask-and-close^",
        "references/guidance-preflight.md#4-reread-what-this-session-loaded",
        "references/threads.md#host-thread-tools",
        "references/delivery-checkpoint.md#the-queue-file",
        "docs/worktree-cleanup.md^",
        "docs/worktree-cleanup.md#record-one-run..apply-once",
        *CHECKPOINT,
        "references/continuation.md",
        "references/dashboard-inbox.md#quota-for-routing",
    )),
    "slice owner": Role(limit=78_520, reads=(
        "skills/upshot-start/SKILL.md",
        "skills/upshot-deliver/SKILL.md",
        "references/ci-completion.md#delivery-authority",
        "references/ci-completion.md#observe-the-current-revision..completion-evidence",
        "references/ci-completion.md#slice-delivery-in-a-repository-with-plans",
        "references/delivery-checkpoint.md#gate-file-removal..record-and-finish-worktree-cleanup",
        "docs/worktree-cleanup.md^",
        "docs/worktree-cleanup.md#record-one-run..apply-once",
        *CHECKPOINT,
        "references/continuation.md",
        "skills/upshot-verify/SKILL.md#evidence-by-claim",
    )),
    "coordinator": Role(limit=113_846, reads=(
        "skills/upshot-start/SKILL.md",
        TOOL_GUIDES,
        "references/ci-completion.md",
        "references/model-routing.md",
        *ROUTING_FIELDS,
        "references/dashboard-inbox.md#quota-for-routing",
        *CHECKPOINT,
        "references/continuation.md",
        PROVIDERS,
    )),
}


def crlf_bytes(text: str) -> int:
    """The UTF-8 size of a text with every line ending counted as CRLF."""
    return len(text.replace("\r\n", "\n").replace("\n", "\r\n").encode("utf-8"))


def skill_body(text: str) -> str:
    """What follows the frontmatter."""
    text = text.replace("\r\n", "\n")
    match = re.match(r"---\n.*?\n---\n", text, re.S)
    if match is None:
        raise ValueError("A skill starts with frontmatter.")
    return text[match.end():]


def anchor_of(title: str) -> str:
    return re.sub(r"[^\w\- ]", "", SECTION_ICON.sub("", title).lower()).replace(" ", "-")


def entry_lines(root: Path, entry: str) -> tuple[str, list[str], set[int]]:
    """A page's path, its lines with their endings, and the line numbers an entry names."""
    opening = entry.endswith("^")
    path, _, anchors = entry.removesuffix("^").partition("#")
    text = (root / path).read_text(encoding="utf-8")
    rows = markdown_lines(text)
    lines = [line + "\n" for _, line, _, _ in rows]
    if text.endswith("\n"):
        if lines[-1] == "\n":
            lines.pop()
    elif lines:
        lines[-1] = lines[-1][:-1]
    if not anchors and not opening:
        return path, lines, set(range(1, len(lines) + 1))
    first, _, last = anchors.partition("..")
    headings = [(number, found[0], anchor_of(found[1])) for number, _, _, found in rows if found]
    if not anchors:
        first_section = next((n for n, level, _ in headings if level > 1), len(lines) + 1)
        return path, lines, set(range(1, first_section))

    def section(anchor: str) -> tuple[int, int]:
        for index, (number, level, found) in enumerate(headings):
            if found == anchor:
                end = next((n for n, lv, _ in headings[index + 1:] if lv <= level), len(lines) + 1)
                return number, end
        raise ValueError(f"{path} has no section #{anchor}")

    start = section(first)[0]
    last_start, end = section(last or first)
    if opening:
        end = next((n for n, _, _ in headings if n > last_start), len(lines) + 1)
    if end <= start or last_start < start:
        raise ValueError(f"{entry} names its sections out of order")
    return path, lines, set(range(start, end))


def pages_size(root: Path, entries: tuple[str, ...], read: dict[str, set[int]]) -> int:
    """The size of what the entries add to the lines already read."""
    size = 0
    for entry in entries:
        path, lines, numbers = entry_lines(root, entry)
        new = numbers - read.setdefault(path, set())
        read[path] |= new
        size += sum(crlf_bytes(lines[n - 1]) for n in new)
    return size


def role_size(root: Path, role: Role) -> int:
    """The bytes a role reads at the start. A line listed twice counts once."""
    always = tuple(e for e in role.reads if isinstance(e, str))
    choices = [e for e in role.reads if isinstance(e, tuple)]
    return max(
        pages_size(root, always + tuple(e for option in picked for e in option), {})
        for picked in itertools.product(*choices)
    )


def skill_pages(root: Path) -> dict[str, Path]:
    """Every skill on disk and its page."""
    return {page.parent.name: page for page in sorted(root.glob("skills/*/SKILL.md"))}


def budget_problem(name: str, size: int, limit: int) -> str | None:
    return f"{name} reads {size} bytes at the start, over its limit of {limit}" if size > limit else None


def body_problem(skill: str, text: str) -> str | None:
    size = crlf_bytes(skill_body(text))
    if size > SKILL_BODY_LIMIT:
        return f"{skill}: the skill body is {size} bytes, over its limit of {SKILL_BODY_LIMIT}"
    return None


def file_problem(path: str, text: str) -> str | None:
    size = crlf_bytes(text)
    limit = FILE_LIMITS[path]
    return f"{path} is {size} bytes, over its limit of {limit}" if size > limit else None
