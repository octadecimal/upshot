from __future__ import annotations

import hashlib
import json
import posixpath
import re
import shlex
import struct
import subprocess
import tempfile
import unittest
from unittest.mock import patch
import zipfile
from collections.abc import Callable, Iterable
from pathlib import Path, PurePosixPath
from urllib.parse import unquote, urlparse

import yaml

import out_of_box
from baseline_lines import tracked_files, tracked_text


PLUGIN_ROOT = Path(__file__).resolve().parents[1]
MANIFEST_PATH = PLUGIN_ROOT / ".codex-plugin" / "plugin.json"
CLAUDE_MANIFEST_PATH = PLUGIN_ROOT / ".claude-plugin" / "plugin.json"
ANTIGRAVITY_MANIFEST_PATH = PLUGIN_ROOT / ".antigravity-plugin" / "plugin.json"
CLAUDE_MARKETPLACE_PATH = PLUGIN_ROOT / ".claude-plugin" / "marketplace.json"
EXPECTED_SKILLS = {
    "upshot-start", "upshot-brainstorm", "upshot-plan", "upshot-build", "upshot-deliver",
    "upshot-task-plan", "upshot-tasks", "upshot-parallel", "upshot-debug",
    "upshot-tdd", "upshot-review", "upshot-worktrees", "upshot-verify",
    "upshot-author-skills", "upshot-update", "upshot-init",
}
EXPECTED_VERSION = "5.2.0"
README_HEADING = (
    '<h1 align="center"><picture>'
    '<source media="(prefers-color-scheme: dark)" srcset="assets/readme/upshot-dark.png">'
    '<img src="assets/readme/upshot-light.png" width="181" alt="Upshot"></picture></h1>'
)
ROOT_PAGES = ("PRIVACY.md", "TERMS.md")
SEMVER = re.compile(r"^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$")
HTML_LINK_ATTRIBUTE = re.compile(r"""\b(?:href|src|srcset)=["']([^"']+)["']""")
MARKDOWN_LINK = re.compile(r"!?\[[^]]*\]\(([^)\s]+)(?:\s+[^)]*)?\)")
PROVIDER_FILES = (
    PLUGIN_ROOT / "references" / "providers" / "codex.md",
    PLUGIN_ROOT / "references" / "providers" / "claude-code.md",
)
ROLE_KEYS = {"planner", "planner.deep", "worker.narrow", "worker.routine", "worker.difficult"}
DISPATCH_FIELDS = {"task", "role", "tier", "effort", "history", "write_scope", "message"}
THREAD_KEYS = {"thread.rename", "thread.launch", "thread.send", "thread.read", "thread.list", "thread.settle"}
OTHER_PROVIDER_KEYS = {"other.provider", "other.model", "other.check", "other.reach"}

PROVIDER_ALLOWLIST = {
    "references/providers/*.md",
    "skills/upshot-start/references/*-tools.md",
    "skills/upshot-author-skills/references/packaging-*.md",
}
ASTRA_ALLOWED = "references/model-routing.md"


def is_neutral_scope(rel: str) -> bool:
    """Shared text must be provider-neutral; provider files are allow-listed.

    A full match is anchored at both ends and `*` stays within one path segment.
    """
    path = PurePosixPath(rel)
    return not any(
        len(path.parts) == len(PurePosixPath(pattern).parts) and path.match(pattern)
        for pattern in PROVIDER_ALLOWLIST
    )


NEUTRAL_SCOPE = sorted(
    rel
    for pattern in ("skills/**/*.md", "references/**/*.md")
    for rel in (path.relative_to(PLUGIN_ROOT).as_posix() for path in PLUGIN_ROOT.glob(pattern))
    if is_neutral_scope(rel)
)

PROVIDER_TERMS = re.compile(
    r"spawn_agent|followup_task|fork_turns|\bgpt-[\w.-]+|\b(?:Luna|Terra|Sol)\b"
    r"|SendMessage|subagent_type|(?i:\b(?:opus|sonnet|haiku|fable|codex|claude)\b)"
    r"|`Agent`|\bAgent tool\b|run_in_background|task_name|reasoning_effort|collaboration\.(?=\w)"
)
# Shared text links provider files by name; drop link targets and those file
# names before matching so a link is not mistaken for provider-specific text.
# A file name is removed only from a path-segment boundary, so a provider word
# joined to it by `/` or `-` is still reported.
LINK_TARGET = re.compile(r"\]\([^)]*\)")
PROVIDER_FILE_NAME = re.compile(
    r"(?<![\w.-])(?:providers/[\w.-]+\.md|(?:codex|claude-code)(?:-tools)?\.md"
    r"|packaging-(?:codex|claude-code)\.md)"
)
ASTRA_TERM = re.compile(r"\bAstra\b")
SKILL_MENTION = re.compile(r"(?<![\w$])\$[a-z][a-z0-9-]*[a-z0-9]\b")

# Upshot's shipped files never name a project that uses it (AGENTS.md). Each name is built from
# pieces so that this file does not contain the names it forbids.
SHIPPED_PATHS = ("skills", "references", "scripts", "tools", "tests")
SKIPPED_DIRS = {"__pycache__", "node_modules", ".git"}
PROJECT_NAMES = {
    "the pilot project": re.compile("folk" + "[_-]?" + "stead", re.IGNORECASE),
    "its reference project": re.compile("vir" + "tue" + r"[ \t_-]*" + "cr" + "ew", re.IGNORECASE),
    # A branch prefix: the prefix and a branch-like name, not preceded by a word character, dot, hyphen,
    # tilde, or slash (so `/home/<user>/x` and `a.<prefix>/x` do not match), except after `origin/`.
    "its branch prefix": re.compile(r"(?:(?<![\w.~/-])|(?<=origin/))" + "d" + "h" + "/" + "[a-z0-9]", re.IGNORECASE),
}


MERGE_EXCEPTIONS_HOME = "references/ci-completion.md"
MERGE_EXCEPTION_MENTION = re.compile(r"merge exception", re.IGNORECASE)
MERGE_EXCEPTION_LINK = re.compile(r"ci-completion\.md#merge-exceptions\)")
# What each of the three entries must say, in order, in its one home.
MERGE_EXCEPTION_ENTRIES = (
    re.compile(r"status pull request\*\* that only records the user's pick"),
    re.compile(r"slice pull request whose \[merge policy\]\(#the-merge-policy\) is\s+`on green`"),
    re.compile(r"Finish pull request\*\* that only promotes rules"),
)
# Wording that lists an exception. Outside the home it is a restatement.
MERGE_EXCEPTION_RESTATED = re.compile(
    r"only\s+marks\s+the\s+slices|only\s+records\s+the\s+user's\s+pick|only\s+promotes\s+rules|records\s+the\s+user's\s+approval"
    r"|(?:pull request|PR)\s+whose\s+[^.\n]*`?on green`?",
    re.IGNORECASE,
)


def shared_markdown() -> dict[str, str]:
    """The text of every Markdown file under skills/ and references/, keyed by its relative path."""
    return {
        path.relative_to(PLUGIN_ROOT).as_posix(): path.read_text(encoding="utf-8")
        for top in ("skills", "references")
        for path in sorted((PLUGIN_ROOT / top).rglob("*.md"))
    }


def merge_exception_section(text: str) -> str:
    """The text under `### Merge exceptions`, up to the next heading."""
    match = re.search(r"^### Merge exceptions\n(.*?)(?=^#{1,3} |\Z)", text, re.M | re.S)
    return match[1] if match else ""


def merge_exception_problems(files: dict[str, str]) -> list[str]:
    """Each way the merge exceptions drift from one statement in one home, as `path: problem`."""
    problems: list[str] = []
    home = files.get(MERGE_EXCEPTIONS_HOME, "")
    if len(re.findall(r"^### Merge exceptions$", home, re.M)) != 1:
        problems.append(f"{MERGE_EXCEPTIONS_HOME}: expected one Merge exceptions heading")
    section = merge_exception_section(home)
    numbered = re.findall(r"^\d\. ", section, re.M)
    if len(numbered) != 3:
        problems.append(f"{MERGE_EXCEPTIONS_HOME}: expected three numbered exceptions, found {len(numbered)}")
    for position, entry in enumerate(MERGE_EXCEPTION_ENTRIES, start=1):
        if len(entry.findall(section)) != 1:
            problems.append(f"{MERGE_EXCEPTIONS_HOME}: exception {position} is missing or repeated")
    for rel, text in files.items():
        if rel == MERGE_EXCEPTIONS_HOME:
            continue
        if MERGE_EXCEPTION_RESTATED.search(text):
            problems.append(f"{rel}: restates a merge exception")
        elif MERGE_EXCEPTION_MENTION.search(text) and not MERGE_EXCEPTION_LINK.search(text):
            problems.append(f"{rel}: mentions a merge exception without linking it")
    return problems


def table_keys(text: str, heading: str) -> set[str]:
    """Return the backticked first-column keys of the table under a `## heading`."""
    keys: set[str] = set()
    in_section = False
    for line in text.splitlines():
        if line.startswith("## "):
            in_section = line[3:].strip() == heading
            continue
        if in_section:
            match = re.match(r"^\|\s*`([^`]+)`\s*\|", line)
            if match:
                keys.add(match[1])
    return keys


def thread_tools_problems(text: str) -> list[str]:
    """Report a provider file that defines its own thread table or lacks the host link."""
    problems = []
    if any(re.match(r"^\|\s*`thread\.[^`]*`\s*\|", line) for line in text.splitlines()):
        problems.append("defines its own thread-tools table")
    section = re.search(r"^## Thread tools\n(.*?)(?=^## |\Z)", text, re.S | re.M)
    if not section:
        problems.append("has no Thread tools section")
    elif "(../threads.md#host-thread-tools)" not in section[1]:
        problems.append("Thread tools does not link the host table")
    return problems


def prose_markdown(text: str) -> str:
    """Exclude fenced example documents from live-link validation."""
    lines = []
    fence = None
    for line in text.splitlines():
        match = re.match(r"^\s*(`{3,}|~{3,})", line)
        if match:
            marker = match[1]
            if fence is None:
                fence = marker
            elif marker[0] == fence[0] and len(marker) >= len(fence):
                fence = None
            continue
        if fence is None:
            lines.append(line)
    return "\n".join(lines)


# Decorative images have no text in a GitHub heading or its fragment.
SECTION_ICON = re.compile(r'^<img src="assets/readme/icons/[a-z-]+\.svg" width="32" alt="">')


def inbox_authority_claims(text: str) -> list[str]:
    channel = r"\b(?:(?:dashboard|inbox) (?:reply|replies|answers?|comments?)|read marks?)\b"
    authority = r"\b(?:approv\w*|authoriz\w*|permissions?|go-ahead)\b"
    action = r"\b(?:merg\w*|releas\w*|deploy\w*|credits?|implement\w*|build\w*|slice picks?)\b"
    negation = r"\b(?:no|never|not|cannot|can't|neither)\b"
    clauses = re.split(r"[.!?;]\s+|,\s*(?:but|yet)\s+", " ".join(prose_markdown(text).lower().split()))
    return [clause for clause in clauses
            if re.search(channel, clause) and re.search(authority, clause) and re.search(action, clause)
            and not re.search(negation, clause)]


def heading_anchors(path: Path) -> set[str]:
    """Name the GitHub heading anchors and explicit aliases outside fenced examples."""
    prose = prose_markdown(path.read_text(encoding="utf-8"))
    found = set(re.findall(r'^<a name="([\w-]+)"></a>$', prose, re.M))
    for line in prose.splitlines():
        match = re.match(r"^#{1,6}\s+(.*?)\s*$", line)
        if match:
            kept = re.sub(r"[^\w\- ]", "", SECTION_ICON.sub("", match[1]).lower())
            found.add(kept.replace(" ", "-"))
    return found


def lint_text(text: str, rel_path: str) -> list[str]:
    """Return provider-specific terms found in shared text."""
    neutralized = PROVIDER_FILE_NAME.sub("", LINK_TARGET.sub("]", text))
    found = [m[0] for m in PROVIDER_TERMS.finditer(neutralized)]
    if rel_path != ASTRA_ALLOWED:
        found += [m[0] for m in ASTRA_TERM.finditer(text)]
    found += [m[0] for m in SKILL_MENTION.finditer(prose_markdown(text))]
    return found


def lint_provider_terms(path: Path) -> list[str]:
    rel = path.resolve().relative_to(PLUGIN_ROOT.resolve()).as_posix()
    if not is_neutral_scope(rel):
        return []
    return lint_text(path.read_text(encoding="utf-8"), rel)


def shipped_files() -> dict[str, str]:
    """The text of every shipped file, keyed by its path relative to the plugin root."""
    files: dict[str, str] = {}
    for top in SHIPPED_PATHS:
        for path in sorted((PLUGIN_ROOT / top).rglob("*")):
            relative = path.relative_to(PLUGIN_ROOT)
            if not path.is_file() or path.suffix == ".pyc" or SKIPPED_DIRS & set(relative.parts):
                continue
            files[relative.as_posix()] = path.read_bytes().decode("utf-8", errors="replace")
    return files


def project_name_hits(files: dict[str, str]) -> list[str]:
    """Each place a file, or its path, names a project that uses Upshot, as `path: <kind of name>`."""
    return [
        f"{rel}: {kind}"
        for rel, text in files.items()
        for kind, pattern in PROJECT_NAMES.items()
        if pattern.search(rel) or pattern.search(text)
    ]


# What 2.0 retired. No shipped file names any of them, and neither does a manifest. Each pattern is
# built from pieces so that this file does not contain the words it forbids.
RETIRED_NAMES = {
    "the retired settings file": re.compile("way" + "point" + r"\." + "json", re.IGNORECASE),
    "the earlier major version": re.compile(r"(?<![\w.])v?1\." + r"x\b", re.IGNORECASE),
    "the earlier workflow plugin": re.compile("super" + "powers", re.IGNORECASE),
}
MANIFESTS = (
    ".codex-plugin/plugin.json",
    ".claude-plugin/plugin.json",
    ".claude-plugin/marketplace.json",
    ".antigravity-plugin/plugin.json",
    "package.json",
)
# The earlier workflow plugin is named only in the plans, which keep the record of what was decided.
PLANS_FOLDER = "docs/plans/"
PLANNING_INDEX = "`docs/plans.md`"
WITH_PLANS_BLOCK = re.compile(r"\*\*With plans(?: only)?\.\*\*")
CONDITIONED_OPENING = re.compile(r"This (?:section|page) applies only when")


def retired_name_hits(files: dict[str, str]) -> list[str]:
    """Each place a file, or its path, names something 2.0 retired, as `path: <kind of name>`."""
    return [
        f"{rel}: {kind}"
        for rel, text in files.items()
        for kind, pattern in RETIRED_NAMES.items()
        if pattern.search(rel) or pattern.search(text)
    ]


# The skill names and the helper script that 2.0 renamed. No shipped file names any of them. Each
# name is built from pieces so that this file does not contain them. An old name that holds the
# plugin's own earlier name is not listed here: `old_name_hits` fails it in every tracked file.
OLD_SKILL_NAME_PIECES = {
    "the old task planning skill": ("writing-", "plans"),
    "the old plan execution skill": ("executing-", "plans"),
    "the old task worker skill": ("subagent-", "driven-", "development"),
    "the old parallel work skill": ("dispatching-", "parallel-", "agents"),
    "the old debugging skill": ("systematic-", "debugging"),
    "the old test-first skill": ("test-", "driven-", "development"),
    "the old review request skill": ("requesting-", "code-", "review"),
    "the old review response skill": ("receiving-", "code-", "review"),
    "the old worktree skill": ("using-", "git-", "worktrees"),
    "the old verification skill": ("verification-", "before-", "completion"),
    "the old skill authoring skill": ("writing-", "skills"),
    "the old helper script": ("sdd", "_workspace"),
}
OLD_SKILL_NAMES = {
    kind: re.compile(r"(?<![\w-])" + re.escape("".join(parts)) + r"(?![\w-])", re.IGNORECASE)
    for kind, parts in OLD_SKILL_NAME_PIECES.items()
}


def old_skill_name_hits(files: dict[str, str]) -> list[str]:
    """Each place a file, or its path, names a skill or script 2.0 renamed, as `path: <kind of name>`."""
    return [
        f"{rel}: {kind}"
        for rel, text in files.items()
        for kind, pattern in OLD_SKILL_NAMES.items()
        if pattern.search(rel) or pattern.search(text)
    ]


# The name the plugin had before 2.0. No tracked file holds it, in its text or its path, in any
# letter case. It is built from pieces so that this file does not contain it. Four things are
# exempt, and nothing else:
#   1. everything under docs/plans/;
#   2. the row of docs/plans.md that links the plan whose file is named after it;
#   3. that plan's own name, where a file's text links the plan or names one of its slices or
#      branches. A path is never exempt by this;
#   4. the file docs/renamed-in-2.0.md, which says what the plugin was called. The README holds
#      the name in no form.
OLD_NAME_TEXT = "way" + "point"
OLD_NAME = re.compile(OLD_NAME_TEXT, re.IGNORECASE)
# Exemption 3, form by form: the plan's file, a slice reference, a slice's branch, the build
# coordinator's branch, the follow-ups branch, and the plan's mockup folder. The bare plan name is
# not one of them, and neither is the name with anything else joined to it.
OLD_PLAN_NAME = OLD_NAME_TEXT + "-2"
OLD_PLAN_REFERENCE = re.compile(
    r"(?<![\w-])(?:"
    + OLD_PLAN_NAME + r"\.md(?![\w-]|\.\w)"
    + "|" + OLD_PLAN_NAME + r"/\d+(?![\w-])"
    + "|" + OLD_PLAN_NAME + r"-\d+(?![\w-])"
    + "|build-" + OLD_PLAN_NAME + r"(?![\w-]|\.\w)"
    + "|plan-" + OLD_PLAN_NAME + r"-follow-ups(?![\w-])"
    + "|mockups/" + OLD_PLAN_NAME + "/"
    + ")"
)
# Exemption 2: a table row of the index whose first cell is the link to that plan.
OLD_PLAN_INDEX_ROW = re.compile(r"^\|\s*\[[^\]]*\]\(plans/" + OLD_PLAN_NAME + r"\.md\)\s*\|")
OLD_NAME_FILE = "docs/renamed-in-2.0.md"
PLANNING_INDEX_FILE = "docs/plans.md"
README_LINE_LIMIT = 300
# Every heading the README had before it became an overview, beside the file and the heading that
# now hold that section. A section that left the README is whole in its home. Deleting a home, or
# the README's link to its page, fails `test_every_earlier_readme_section_has_a_home`.
README_SECTION_HOMES = (
    ("How it works", "docs/workflow.md", "How it works"),
    ("Plans, slices, and builds", "docs/adopting.md", "Plans, slices, and builds"),
    ("From a request to merged slices", "docs/adopting.md", "From a request to merged slices"),
    ("The plan tools", "docs/adopting.md", "The plan tools"),
    ("The pinned command", "docs/adopting.md", "3. The pinned command and CI"),
    ("The planning index", "docs/adopting.md", "1. The planning index and a first plan"),
    ("Slice fields", "docs/adopting.md", "Slice fields"),
    ("Branch names", "docs/adopting.md", "Branch names"),
    ("Adopt plans in a repository", "docs/adopting.md", "Adopt plans in a repository"),
    ("Use natural prompts", "docs/workflow.md", "Use natural prompts"),
    ("The skills", "README.md", "All 16 skills"),
    ("Control how far it goes", "docs/workflow.md", "Control how far it goes"),
    ("Model routing", "docs/workflow.md", "Model routing"),
    ("Preview UI designs", "docs/workflow.md", "Preview UI designs"),
    ("Optional Chrome DevTools MCP", "docs/workflow.md", "Optional Chrome DevTools MCP"),
    ("Requirements", "README.md", "Requirements"),
    ("Install", "README.md", "Get started"),
    ("Install in Claude Code", "docs/install.md", "Install in Claude Code"),
    ("Install locally in Codex", "docs/install.md", "Install locally in Codex"),
    ("Personal instructions", "README.md", "Make Upshot your default in Claude Code or Codex"),
    ("Existing installations and artifacts", "docs/install.md", "Existing installations and artifacts"),
    ("Package for a plugin directory", "docs/install.md", "Package for a plugin directory"),
    ("Renamed in 2.0", OLD_NAME_FILE, "Renamed in 2.0"),
    ("Move an install", OLD_NAME_FILE, "Move an install"),
    ("Skill names", OLD_NAME_FILE, "Skill names"),
    ("Validate", "docs/contributing.md", "Validate"),
    ("License", "README.md", "License"),
)
DIAGRAMS = ("assets/readme/csv-parallel.svg", "assets/readme/csv-parallel-phone.svg")
DIAGRAM_STEPS = ("CSV writer", "Export dialog", "Connect export", "Browser test")
FENCE = re.compile(r"^ {0,3}(`{3,}|~{3,})")
ATX_HEADING = re.compile(r"^ {0,3}(#{1,6})[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$")
SETEXT_UNDERLINE = re.compile(r"^ {0,3}(=+|-+)[ \t]*$")
# A line that can be a setext heading's text: not a list item, a rule, a table row, a quote, an ATX
# heading, or a fence. Text that starts with emphasis, such as `**Install**`, is paragraph text.
PARAGRAPH_LINE = re.compile(r"^ {0,3}(?![*+-](?:[ \t]|$))(?!(?:[-=*_][ \t]*){3,}$)[^\s|>#`~]")


def markdown_lines(text: str) -> list[tuple[int, str, bool, tuple[int, str] | None]]:
    """Each line as (number, text, fenced, heading). `fenced` is true for a fence line and the lines
    inside it. `heading` is (level, title) on the line that completes a heading: an ATX heading's
    own line, indented by up to three spaces, or the underline of a setext heading."""
    lines = text.replace("\r\n", "\n").split("\n")
    rows = []
    fence = None
    for index, line in enumerate(lines):
        marker = FENCE.match(line)
        fenced = fence is not None or marker is not None
        if marker:
            if fence is None:
                fence = marker[1]
            elif marker[1][0] == fence[0] and len(marker[1]) >= len(fence):
                fence = None
        heading = None
        if not fenced:
            atx = ATX_HEADING.match(line)
            underline = SETEXT_UNDERLINE.match(line)
            if atx:
                heading = (len(atx[1]), SECTION_ICON.sub("", atx[2]))
            elif underline and index and not rows[-1][2] and PARAGRAPH_LINE.match(lines[index - 1]):
                heading = (1 if underline[1][0] == "=" else 2, lines[index - 1].strip())
        rows.append((index + 1, line, fenced, heading))
    return rows


def section_lines(text: str, heading: str) -> set[int]:
    """The line numbers under a heading with that exact title, up to the next heading of the same
    or a higher level. No heading's own line is one of them, and a fenced block ends nothing."""
    rows = markdown_lines(text)
    inside: set[int] = set()
    level = 0
    for position, (number, _, _, found) in enumerate(rows):
        if found and level and found[0] <= level:
            level = 0
            if not ATX_HEADING.match(rows[position][1]):
                inside.discard(number - 1)  # the text line of a setext heading that ends the section
        if level:
            inside.add(number)
        elif found and found[1] == heading:
            level = found[0]
    return inside


def overview_pages() -> list[str]:
    """The README, the privacy and terms pages, and every Markdown page directly under docs/, from the plugin root."""
    return ["README.md", *ROOT_PAGES, *sorted(path.relative_to(PLUGIN_ROOT).as_posix() for path in (PLUGIN_ROOT / "docs").glob("*.md"))]


def local_link_targets(relative: str, text: str) -> list[str]:
    """Every link and image in a page, Markdown or HTML, outside fenced examples, that points inside the plugin."""
    prose = prose_markdown(text)
    targets = MARKDOWN_LINK.findall(prose) + HTML_LINK_ATTRIBUTE.findall(prose)
    return [target for target in targets if not urlparse(target).scheme and not target.startswith("//")]


def page_link_problems(relative: str, text: str) -> list[str]:
    """Each link in a page that points outside the plugin, at nothing, or at no heading, as `page: target: problem`."""
    problems = []
    source = PLUGIN_ROOT / relative
    for target in local_link_targets(relative, text):
        parsed = urlparse(target)
        linked = (source.parent / unquote(parsed.path)).resolve() if parsed.path else source
        if not linked.is_relative_to(PLUGIN_ROOT.resolve()):
            problems.append(f"{relative}: {target}: points outside the plugin")
        elif not linked.exists():
            problems.append(f"{relative}: {target}: does not exist")
        elif parsed.fragment and linked.is_file() and linked.suffix == ".md" and parsed.fragment not in heading_anchors(linked):
            problems.append(f"{relative}: {target}: names no heading")
    return problems


def section_home_problems(files: dict[str, str]) -> list[str]:
    """Each earlier README section whose home is missing, and each home page the README does not link."""
    problems = []
    readme_links = {urlparse(target).path for target in MARKDOWN_LINK.findall(prose_markdown(files.get("README.md", "")))}
    for section, rel, heading in README_SECTION_HOMES:
        if rel not in files:
            problems.append(f"{section}: {rel} is missing")
            continue
        titles = [found[1] for _, _, _, found in markdown_lines(files[rel]) if found]
        if titles.count(heading) != 1:
            problems.append(f"{section}: {rel} has {titles.count(heading)} headings named {heading!r}")
        if rel != "README.md" and rel not in readme_links:
            problems.append(f"{section}: the README does not link {rel}")
    return problems


def readme_catalog_problems(readme: str, version: str, installed: set[str]) -> list[str]:
    prose = prose_markdown(readme)
    if not readme.startswith(README_HEADING + "\n\n"):
        return ["The overview must open with the centered Upshot 3.0 heading"]

    if version != EXPECTED_VERSION or installed != EXPECTED_SKILLS:
        return [f"Expected the complete {EXPECTED_VERSION} inventory"]

    counts = re.findall(r"\b(\d+) (?:Upshot )?skills\b", prose)
    if set(counts) != {str(len(installed))}:
        return ["The stated skill counts must match the catalog"]

    lines = section_lines(readme, f"All {len(installed)} skills")
    catalog = "\n".join(line for number, line, fenced, _ in markdown_lines(readme) if number in lines and not fenced)
    groups = re.findall(r"<details>\s*<summary>[^<]+ · (\d+)</summary>(.*?)</details>", catalog, re.S)
    if [int(count) for count, _ in groups] != [4, 4, 5, 3]:
        return ["Expected four skill groups with 4, 4, 5 and 3 entries"]

    names = []
    problems = []
    for count, group in groups:
        entries = re.findall(r"^[-*+] (.+)$", group, re.M)
        if len(entries) != int(count):
            problems.append("A group count does not match its entries")
        for row in entries:
            entry, separator, _ = row.partition(" — ")
            match = re.search(r"`(upshot-[a-z-]+)`", entry)
            if not separator or not match:
                problems.append(f"Invalid catalog entry: {entry}")
                continue
            name = match[1]
            names.append(name)
            label = f"`{name}`"
            expected_entry = f"[{label}](skills/{name}/SKILL.md)"
            if entry != expected_entry:
                problems.append(f"Wrong link for {name}: {entry}")
    if sorted(names) != sorted(installed):
        problems.append("The catalog must list every expected skill exactly once")
    return problems


def old_name_hits(files: dict[str, str]) -> list[str]:
    """Each tracked file that holds the plugin's earlier name, as `path: the path` or `path:line`."""
    hits: list[str] = []
    for rel, text in files.items():
        if rel.startswith(PLANS_FOLDER) or rel == OLD_NAME_FILE:
            continue
        if OLD_NAME.search(rel):  # exemption 3 is about a file's text: no path outside the plans is exempt
            hits.append(f"{rel}: the path")
        for number, line, fenced, _ in markdown_lines(text):
            if rel == PLANNING_INDEX_FILE and not fenced and OLD_PLAN_INDEX_ROW.match(line):
                continue
            if OLD_NAME.search(OLD_PLAN_REFERENCE.sub("", line)):
                hits.append(f"{rel}:{number}")
    return hits


def first_with_plans_block(text: str) -> str | None:
    """The text from the first "With plans" marker to the next `## ` heading or the end, or None."""
    start = WITH_PLANS_BLOCK.search(text)
    if not start:
        return None
    end = re.search(r"^## ", text[start.start():], re.M)
    return text[start.start() : start.start() + end.start()] if end else text[start.start():]


def plan_condition_problems(text: str) -> list[str]:
    """Each place a file states the plan condition without naming the planning index.

    The condition is stated by a file's first "With plans" block, which later "With plans"
    paragraphs rely on, and by every paragraph that opens "This section applies only when" or
    "This page applies only when". Fenced blocks are ignored.
    """
    text = re.sub(r"```.*?```", "", text.replace("\r\n", "\n"), flags=re.S)
    problems = []
    block = first_with_plans_block(text)
    if block is not None and PLANNING_INDEX not in block.split("\n\n")[0]:
        problems.append("the first With plans paragraph")
    problems.extend(
        " ".join(part.split())[:60]
        for part in (part.strip() for part in re.split(r"\n\s*\n", text))
        if CONDITIONED_OPENING.match(part) and PLANNING_INDEX not in part
    )
    return problems


# A handoff names a skill and lets the receiver resolve it, so no shipped guidance holds a path into a
# provider's plugin cache or a versioned copy of the plugin. Separators may be doubled, as in JSON.
CACHE_PATH = re.compile(
    r"plugins?[\\/]+cache[\\/]+[\w<$%{.-]"
    r"|[\\/]upshot[\\/]+v?\d+\.\d+(?:\.\d+)?(?![\w.])",
    re.IGNORECASE,
)
SKILLS_IN_A_HANDOFF = "threads.md#skills-in-a-handoff)"
# Each page that tells an agent what a launch, message, brief, or copyable handoff carries.
HANDOFF_PAGES = (
    "references/cross-provider-review.md",
    "references/delivery-checkpoint.md",
    "references/design-checkpoint.md",
    "references/model-routing.md",
    "skills/upshot-build/SKILL.md",
    "skills/upshot-build/references/slice-prompt.md",
    "skills/upshot-plan/planning-with-plans.md",
)
ACTIVE_ROOT_GUIDES = {
    "claude-code.md": ("`upshot:upshot-build`", "claude plugin list --json", "`.claude-plugin/plugin.json`"),
    "codex.md": ("`$upshot-build`", "codex plugin list --json", "`.codex-plugin/plugin.json`"),
    "antigravity.md": ("`/upshot-build`", "agy plugin list --json", "`.antigravity-plugin/plugin.json`"),
}


def cache_path_hits(text: str) -> list[str]:
    """Each path into a plugin cache or a versioned plugin copy, for Windows and POSIX."""
    return [match[0] for match in CACHE_PATH.finditer(text)]


def heading_body(text: str, heading: str) -> str:
    """The text under one exact heading line, up to the next heading of its level or above."""
    level = len(heading) - len(heading.lstrip("#"))
    match = re.search(rf"^{re.escape(heading)}\n(.*?)(?=^#{{1,{level}}} |\Z)", text, re.M | re.S)
    return match[1] if match else ""


def image_size(path: Path) -> tuple[int, int]:
    """Return (width, height) of a PNG (IHDR) or an SVG (root viewBox)."""
    if path.suffix == ".png":
        head = path.read_bytes()[:24]
        assert head[:8] == b"\x89PNG\r\n\x1a\n", f"{path} is not a PNG"
        width, height = struct.unpack(">II", head[16:24])
        assert width <= 4096 and height <= 4096, f"{path} exceeds 4096 pixels"
        return width, height
    root = re.search(r"<svg\b[^>]*>", path.read_text(encoding="utf-8"))
    assert root, f"{path} has no <svg> tag"
    box = re.search(r'viewBox="\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)\s*"', root.group(0))
    assert box, f"{path} has no viewBox"
    return int(float(box.group(1))), int(float(box.group(2)))


# No tracked file outside the plans names the diagram program or holds a fenced block in its language.
# The name is built from pieces so that this file does not contain it. The program is not a
# requirement, so a diagram is written as Mermaid.
DIAGRAM_PROGRAM = re.compile("graph" + "viz", re.IGNORECASE)
DIAGRAM_FENCE = re.compile(r"^[ \t]*(?:`{3,}|~{3,})[ \t]*dot(?![\w-])", re.IGNORECASE | re.MULTILINE)


def diagram_program_hits(files: dict[str, str]) -> list[str]:
    """Each file outside the plans whose path or text names the diagram program, or that has a `dot` fence."""
    hits = []
    for rel, text in files.items():
        if rel.startswith(PLANS_FOLDER):
            continue
        if DIAGRAM_PROGRAM.search(rel):
            hits.append(f"{rel}: the path names the diagram program")
        if DIAGRAM_PROGRAM.search(text):
            hits.append(f"{rel}: the text names the diagram program")
        if DIAGRAM_FENCE.search(text):
            hits.append(f"{rel}: the text has a dot fenced block")
    return hits


# The command docs/install.md gives for a Codex submission ZIP leaves out eight paths, and nothing else.
CODEX_ZIP_LEFT_OUT = (
    "app/",
    ".claude-plugin/",
    "hooks.json",
    "scripts/claude-session-start.cjs",
    "scripts/claude-activity-hook.cjs",
    "scripts/antigravity-activity-hook.cjs",
    "scripts/activity-hook-core.cjs",
    "scripts/codex-activity-hook.cjs",
)
CODEX_ZIP_REQUIRED = (*ROOT_PAGES, "LICENSE", "LICENSE-MIT", "NOTICE", "README.md")
CODEX_ZIP_FORBIDDEN_NAMES = {"hooks.json", ".app.json", "mcp.json", ".mcp.json"}
CODEX_MANIFEST_FORBIDDEN_KEYS = ("hooks", "apps", "mcpServers", "extensions")
CODEX_ICON_KEYS = ("logo", "logoDark", "composerIcon", "composerIconDark")


def codex_zip_command() -> list[str]:
    """The one `git archive` line of docs/install.md, split into its arguments."""
    lines = (PLUGIN_ROOT / "docs" / "install.md").read_text(encoding="utf-8").splitlines()
    found = [line for line in lines if line.startswith("git archive")]
    if len(found) != 1:
        raise AssertionError(f"docs/install.md holds {len(found)} lines that start git archive, not 1")
    return shlex.split(found[0])


def build_codex_zip(command: list[str], folder: Path) -> Path:
    """Run the documented command on the tracked files of this checkout, and return the ZIP it wrote in `folder`."""
    assert command[:3] == ["git", "archive", "--format=zip"], command
    outputs = [index for index, argument in enumerate(command) if argument.startswith("--output=")]
    assert len(outputs) == 1, command
    name = command[outputs[0]].removeprefix("--output=")
    assert name == f"upshot-codex-{EXPECTED_VERSION}.zip", name
    tags = [index for index, argument in enumerate(command) if argument == "<tag>"]
    assert len(tags) == 1, command
    # The tree of the index holds the tracked files of the checkout, the same source tracked_files reads.
    tree = subprocess.run(
        ["git", "write-tree"], cwd=PLUGIN_ROOT, check=True, capture_output=True, text=True
    ).stdout.strip()
    target = folder / name
    argv = list(command)
    argv[outputs[0]] = f"--output={target}"
    argv[tags[0]] = tree
    subprocess.run(argv, cwd=PLUGIN_ROOT, check=True)
    return target


def read_codex_zip(command: list[str]) -> dict[str, bytes]:
    """Build the ZIP for a command in a scratch folder, and return the bytes of each file in it."""
    with tempfile.TemporaryDirectory() as folder:
        with zipfile.ZipFile(build_codex_zip(command, Path(folder))) as archive:
            return {info.filename: archive.read(info) for info in archive.infolist() if not info.filename.endswith("/")}


def is_left_out(name: str) -> bool:
    return any(name == left or left.endswith("/") and name.startswith(left) for left in CODEX_ZIP_LEFT_OUT)


# A Git dependency with any of these makes npm install its development packages first.
ROOT_PACKAGE_FORBIDDEN_KEYS = (
    "scripts", "workspaces", "dependencies", "devDependencies", "optionalDependencies", "peerDependencies",
    "bundledDependencies", "bundleDependencies",
)


def root_package_problems(package: dict) -> list[str]:
    """Each field of the root package.json that would make an install fetch packages or run something."""
    return [f"package.json has {key}" for key in ROOT_PACKAGE_FORBIDDEN_KEYS if key in package]


# The size and count limits of tracked files. The app's built-file test reads the same file, so neither keeps a copy.
# Files that may pass 256 KiB, which holds a submission for a reviewer and does not block it:
#   - Decision 43 of the 2.0 plan keeps the hash file in one piece. Git stores it as 300,365 bytes.
#   - React DOM is one module, which no bundler can split, and minifying it would hide code from a scan.
#   - The lockfile grows with the lint and browser test tools.
#   - The generated receiver UI bundle stays intact, approved for 4.3.0 and 4.3.1.
# Dylan approved up to 270 KiB for the generated machine and receiver bundle
# on 2026-12-22 to ship the shared Dashboard and Timeline history together.
SIZE_BUDGETS = json.loads((Path(__file__).parent / "size_budgets.json").read_text(encoding="utf-8"))
# How many tracked files the committed build may hold.
FILE_BUDGET = {"dist/": SIZE_BUDGETS["dist_files"]}
FILE_LIMIT = SIZE_BUDGETS["limit"]
LARGE_FILES = tuple(SIZE_BUDGETS["large_files"])
MACHINES_BUNDLE = "dist/machines.mjs"
MACHINES_BUNDLE_LIMIT = SIZE_BUDGETS["own_limits"][MACHINES_BUNDLE]
IMAGES = set(SIZE_BUDGETS["image_suffixes"])


def budget_problems(names: list[str], sizes: dict[str, int]) -> list[str]:
    """Each folder with too many tracked files, and each large file that is not on the list."""
    problems = []
    for folder, limit in FILE_BUDGET.items():
        count = sum(name.startswith(folder) for name in names)
        if count > limit:
            problems.append(f"{folder or 'the repository'} holds {count} files, and the limit is {limit}")
    problems += [
        f"{name} is 256 KiB or more" for name, size in sorted(sizes.items())
        if name != MACHINES_BUNDLE and size >= FILE_LIMIT
        and PurePosixPath(name).suffix.lower() not in IMAGES and name not in LARGE_FILES
    ]
    if sizes.get(MACHINES_BUNDLE, 0) > MACHINES_BUNDLE_LIMIT:
        problems.append(f"{MACHINES_BUNDLE} exceeds 270 KiB")
    return problems


INLINE_DESTINATION = re.compile(r"!?\[[^\]]*\]\(\s*(?:<([^>\n]*)>|([^)\s]+))(?:\s+[^)]*)?\)")
REFERENCE_DEFINITION = re.compile(r"^ {0,3}\[[^\]]+\]:[ \t]*(?:<([^>\n]*)>|(\S+))(?:[ \t]+.*)?$", re.M)


def zip_link_destinations(text: str) -> list[str]:
    """Every destination a Markdown page links outside fenced blocks: inline, angle-bracket, reference, and HTML."""
    prose = prose_markdown(text)
    found = [match[1] or match[2] for match in INLINE_DESTINATION.finditer(prose)]
    found += [match[1] or match[2] for match in REFERENCE_DEFINITION.finditer(prose)]
    return found + HTML_LINK_ATTRIBUTE.findall(prose)


def codex_zip_problems(files: dict[str, bytes], tracked: Iterable[str]) -> list[str]:
    """Each way the files of a Codex ZIP are not the skills-only package: a hook, a bad manifest, a dead link, a wrong list."""
    problems: list[str] = []
    for name in sorted(files):
        path = PurePosixPath(name)
        if is_left_out(name):
            problems.append(f"{name}: is in a path that the Codex ZIP leaves out")
        if "hooks" in path.parts[:-1]:
            problems.append(f"{name}: is in a hooks folder")
        if path.name in CODEX_ZIP_FORBIDDEN_NAMES:
            problems.append(f"{name}: is a hook, app, or MCP file")
        if name == "plugin.json":
            problems.append(f"{name}: is a manifest at the root")

    manifest_name = ".codex-plugin/plugin.json"
    try:
        manifest = json.loads(files[manifest_name])
    except KeyError:
        manifest = None
        problems.append(f"{manifest_name}: is missing from the ZIP")
    except ValueError:
        manifest = None
        problems.append(f"{manifest_name}: is not JSON")
    if isinstance(manifest, dict):
        for key in CODEX_MANIFEST_FORBIDDEN_KEYS:
            if key in manifest:
                problems.append(f"{manifest_name}: declares {key}")
        skills = manifest.get("skills")
        folder = posixpath.normpath(skills) if isinstance(skills, str) else None
        if folder is None or not any(n.startswith(folder + "/") and n.endswith("/SKILL.md") for n in files):
            problems.append(f"{manifest_name}: skills {skills!r} names a folder that holds no skill in the ZIP")
        icons = manifest.get("interface", {})
        for key in CODEX_ICON_KEYS:
            if icons.get(key) and posixpath.normpath(icons[key]) not in files:
                problems.append(f"{manifest_name}: {key} {icons[key]!r} is not in the ZIP")
    for skill in sorted(EXPECTED_SKILLS):
        if f"skills/{skill}/SKILL.md" not in files:
            problems.append(f"skills/{skill}/SKILL.md: is missing from the ZIP")

    for name in sorted(files):
        if not name.endswith(".md"):
            continue
        for target in zip_link_destinations(files[name].decode("utf-8", errors="replace")):
            parsed = urlparse(target)
            if parsed.scheme or target.startswith(("//", "#")) or not parsed.path:
                continue
            linked = posixpath.normpath(posixpath.join(posixpath.dirname(name), unquote(parsed.path)))
            if is_left_out(linked) or is_left_out(f"{linked}/"):
                problems.append(f"{name}: links {target}, which the ZIP leaves out")

    for name in CODEX_ZIP_REQUIRED:
        if name not in files:
            problems.append(f"{name}: is missing from the ZIP")

    expected = {name for name in tracked if not is_left_out(name)}
    if missing := sorted(expected - set(files)):
        problems.append(f"tracked but not in the ZIP: {', '.join(missing[:10])}")
    if extra := sorted(set(files) - expected):
        problems.append(f"in the ZIP but not tracked, or left out: {', '.join(extra[:10])}")
    return problems


class PackageTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))

    def test_manifest_metadata_and_skill_root(self) -> None:
        for field in ("name", "version", "description"):
            self.assertIsInstance(self.manifest.get(field), str)
            self.assertTrue(self.manifest[field].strip(), field)
        self.assertEqual(self.manifest["name"], "upshot")
        self.assertRegex(self.manifest["version"], SEMVER)
        author = self.manifest.get("author")
        self.assertIsInstance(author, dict)
        self.assertTrue(isinstance(author.get("name"), str) and author["name"].strip())

        skills_value = self.manifest.get("skills")
        self.assertIsInstance(skills_value, str)
        skills_root = (PLUGIN_ROOT / skills_value).resolve()
        self.assertTrue(skills_root.is_relative_to(PLUGIN_ROOT.resolve()))
        self.assertTrue(skills_root.is_dir())

    def test_claude_manifest_metadata(self) -> None:
        manifest = json.loads(CLAUDE_MANIFEST_PATH.read_text(encoding="utf-8"))
        self.assertEqual(manifest["name"], "upshot")
        self.assertRegex(manifest["version"], SEMVER)
        for field in ("description",):
            self.assertTrue(manifest[field].strip())
        self.assertEqual(manifest["author"]["name"], "octadecimal")
        hooks = manifest["hooks"]
        self.assertEqual(list(hooks), ["SessionStart", "UserPromptSubmit", "Stop", "SessionEnd"])
        commands = [h["command"] for entry in hooks["SessionStart"] for h in entry["hooks"]]
        self.assertEqual(len(commands), 1)
        self.assertIn("scripts/claude-session-start.cjs", commands[0])
        self.assertTrue((PLUGIN_ROOT / "scripts" / "claude-session-start.cjs").is_file())
        for event in ("UserPromptSubmit", "Stop", "SessionEnd"):
            event_commands = [h["command"] for entry in hooks[event] for h in entry["hooks"]]
            self.assertEqual(len(event_commands), 1, event)
            self.assertIn("scripts/claude-activity-hook.cjs", event_commands[0], event)
        self.assertTrue((PLUGIN_ROOT / "scripts" / "claude-activity-hook.cjs").is_file())
        self.assertNotIn("hooks", self.manifest)     # Codex declares no hooks
        self.assertFalse((PLUGIN_ROOT / "hooks").exists())
        self.assertTrue((PLUGIN_ROOT / "skills").is_dir())

    def test_antigravity_manifest_packages_shared_skills(self) -> None:
        manifest = json.loads(ANTIGRAVITY_MANIFEST_PATH.read_text(encoding="utf-8"))
        self.assertEqual(manifest["name"], "upshot")
        self.assertEqual(manifest["$schema"], "https://antigravity.google/schemas/v1/plugin.json")
        self.assertTrue((PLUGIN_ROOT / manifest["logo"]).is_file())
        for component in ("agents", "rules", "hooks", "mcp_config.json", "sidecars"):
            self.assertFalse((PLUGIN_ROOT / component).exists(), component)
        hooks_path = PLUGIN_ROOT / "hooks.json"
        self.assertTrue(hooks_path.is_file(), "hooks.json must exist at the plugin root")
        hooks_doc = json.loads(hooks_path.read_text(encoding="utf-8"))
        self.assertEqual(list(hooks_doc), ["upshot-activity"])
        spec = hooks_doc["upshot-activity"]
        self.assertEqual(list(spec), ["PreInvocation", "Stop"])
        for event in ("PreInvocation", "Stop"):
            handlers = spec[event]
            self.assertIsInstance(handlers, list, event)
            self.assertEqual(len(handlers), 1, event)
            handler = handlers[0]
            self.assertEqual(handler.get("type"), "command", event)
            self.assertEqual(handler.get("command"), "node scripts/antigravity-activity-hook.cjs", event)
            self.assertEqual(handler.get("timeout"), 10, event)
            self.assertNotIn("matcher", handler, event)
            self.assertNotIn("hooks", handler, event)
        self.assertTrue((PLUGIN_ROOT / "scripts" / "antigravity-activity-hook.cjs").is_file())

    def test_versions_match_in_all_manifests_and_package_json(self) -> None:
        claude = json.loads(CLAUDE_MANIFEST_PATH.read_text(encoding="utf-8"))
        marketplace = json.loads(CLAUDE_MARKETPLACE_PATH.read_text(encoding="utf-8"))
        antigravity = json.loads(ANTIGRAVITY_MANIFEST_PATH.read_text(encoding="utf-8"))
        package = json.loads((PLUGIN_ROOT / "package.json").read_text(encoding="utf-8"))
        versions = {
            ".codex-plugin/plugin.json": self.manifest["version"],
            ".claude-plugin/plugin.json": claude["version"],
            ".claude-plugin/marketplace.json": marketplace["plugins"][0].get("version"),
            ".antigravity-plugin/plugin.json": antigravity["version"],
            "package.json": package["version"],
        }
        for version in versions.values():
            self.assertRegex(version or "", SEMVER)
        self.assertEqual(versions, {path: EXPECTED_VERSION for path in versions})

    def test_npm_package_holds_the_tools_and_license_notices(self) -> None:
        # A Git install packs the repository, so `files` decides what a pinned `npx` installs.
        package = json.loads((PLUGIN_ROOT / "package.json").read_text(encoding="utf-8"))
        self.assertEqual(package["files"], ["tools/", "dist/", "assets/slice-browser/", "LICENSE-MIT", "NOTICE"])
        self.assertEqual(package["bin"], {"upshot": "tools/upshot.mjs"})
        self.assertTrue((PLUGIN_ROOT / "tools" / "upshot.mjs").is_file())
        # Claude's plugin reference: claude.ai does not install a plugin that has this folder.
        self.assertFalse((PLUGIN_ROOT / "bin").exists(), "the bin folder is back")
        self.assertEqual(root_package_problems(package), [])
        self.assertEqual(package["version"], self.manifest["version"])

    def test_the_root_package_check_fails_on_each_field_that_would_install_the_toolchain(self) -> None:
        # npm installs every development package of a Git dependency that has one of these, so the
        # toolchain of the built files stays in app/.
        for script in ("build", "prepare", "prepack", "install", "test"):
            with self.subTest(script=script):
                self.assertEqual(root_package_problems({"scripts": {script: "node x.mjs"}}), ["package.json has scripts"])
        for key in ("workspaces", "dependencies", "devDependencies", "optionalDependencies", "bundleDependencies"):
            with self.subTest(key=key):
                self.assertEqual(root_package_problems({key: {}}), [f"package.json has {key}"])

    def test_claude_marketplace_lists_repo_plugin(self) -> None:
        market = json.loads(CLAUDE_MARKETPLACE_PATH.read_text(encoding="utf-8"))
        self.assertEqual(market["name"], "upshot")
        self.assertEqual([p["name"] for p in market["plugins"]], ["upshot"])
        self.assertEqual(market["plugins"][0]["source"], "./")

    def test_exact_skills_and_skill_documents(self) -> None:
        skills_root = (PLUGIN_ROOT / self.manifest["skills"]).resolve()
        skill_dirs = {path.name for path in skills_root.iterdir() if path.is_dir()}
        self.assertEqual(skill_dirs, EXPECTED_SKILLS)

        for skill_name in EXPECTED_SKILLS:
            skill_path = skills_root / skill_name / "SKILL.md"
            self.assertTrue(skill_path.is_file(), skill_path)
            text = skill_path.read_text(encoding="utf-8")
            self.assertTrue(text.startswith("---\n"))
            parts = text.split("\n---\n", 1)
            self.assertEqual(len(parts), 2, skill_path)
            metadata = yaml.safe_load(parts[0][4:])
            self.assertIsInstance(metadata, dict)
            self.assertEqual(metadata.get("name"), skill_name)
            self.assertIsInstance(metadata.get("description"), str)
            self.assertTrue(metadata["description"].strip())
            self.assertGreaterEqual(len(parts[1].strip().split()), 10, skill_path)

    def test_relative_markdown_links_resolve_inside_plugin(self) -> None:
        markdown_paths = [
            *(PLUGIN_ROOT / "skills").rglob("*.md"),
            *(PLUGIN_ROOT / "references").rglob("*.md"),
        ]
        for markdown_path in markdown_paths:
            for target in MARKDOWN_LINK.findall(prose_markdown(markdown_path.read_text(encoding="utf-8"))):
                parsed = urlparse(target)
                if parsed.scheme or target.startswith("//") or target.startswith("#"):
                    continue
                path = (markdown_path.parent / unquote(parsed.path)).resolve()
                self.assertTrue(path.is_relative_to(PLUGIN_ROOT.resolve()), target)
                self.assertTrue(path.is_file(), target)

    def test_dashboard_inbox_guidance_keeps_authority_in_chat(self) -> None:
        target = "../../references/dashboard-inbox.md"
        for name in ("brainstorm", "plan", "build", "review", "deliver"):
            with self.subTest(skill=name):
                path = PLUGIN_ROOT / "skills" / f"upshot-{name}" / "SKILL.md"
                text = prose_markdown(path.read_text(encoding="utf-8"))
                self.assertIn(target, MARKDOWN_LINK.findall(text))
        for folder in ("skills", "references"):
            for page in (PLUGIN_ROOT / folder).rglob("*.md"):
                with self.subTest(page=page.relative_to(PLUGIN_ROOT)):
                    self.assertEqual(inbox_authority_claims(page.read_text(encoding="utf-8")), [])
        guide = PLUGIN_ROOT / "references" / "dashboard-inbox.md"
        self.assertTrue(guide.is_file())
        text = " ".join(guide.read_text(encoding="utf-8").split())
        self.assertIn("No reply or comment can approve a merge, release, deployment, credit spend, permission", text)

    def test_inbox_authority_guard_catches_singular_and_plural_claims(self) -> None:
        for sentence in (
            "A dashboard reply may approve a merge.",
            "Treat a dashboard answer of yes as permission to merge.",
            "Inbox comments authorize spending credits.",
            "A plan read mark gives approval to implement.",
            "A dashboard answer does not approve a merge, but a dashboard reply may approve the merge.",
        ):
            with self.subTest(sentence=sentence):
                self.assertTrue(inbox_authority_claims(sentence))
        for sentence in (
            "No dashboard reply can approve a merge.",
            "A read mark never authorizes implementation.",
            "A dashboard answer does not give permission to spend credits.",
            "Use the dashboard answer to decide whether phones are in scope.",
            "Ask about merge approval in chat.",
        ):
            with self.subTest(sentence=sentence):
                self.assertEqual(inbox_authority_claims(sentence), [])

    def test_optional_metadata_and_explicit_invocation(self) -> None:
        interface = self.manifest.get("interface")
        if interface is not None:
            self.assertIsInstance(interface, dict)
            for field in ("displayName", "shortDescription", "longDescription", "developerName", "category"):
                self.assertIsInstance(interface.get(field), str)
                self.assertTrue(interface[field].strip(), field)
            prompt = interface.get("defaultPrompt")
            self.assertTrue(
                isinstance(prompt, str) and prompt.strip()
                or isinstance(prompt, list) and prompt and all(isinstance(item, str) and item.strip() for item in prompt)
            )
            if "capabilities" in interface:
                self.assertIsInstance(interface["capabilities"], list)

        for metadata_path in (PLUGIN_ROOT / "skills").glob("*/agents/openai.yaml"):
            metadata = yaml.safe_load(metadata_path.read_text(encoding="utf-8"))
            self.assertIsInstance(metadata, dict)
            interface = metadata.get("interface")
            self.assertIsInstance(interface, dict)
            for field in ("display_name", "short_description"):
                self.assertIsInstance(interface.get(field), str)
                self.assertTrue(interface[field].strip(), field)
            for field in ("icon_small", "icon_large", "default_prompt"):
                if field in interface:
                    self.assertIsInstance(interface[field], str)
                    self.assertTrue(interface[field].strip(), field)
            policy = metadata.get("policy")
            if policy is not None:
                self.assertIsInstance(policy, dict)
                if "allow_implicit_invocation" in policy:
                    self.assertIsInstance(policy["allow_implicit_invocation"], bool)
                    self.assertTrue(policy["allow_implicit_invocation"])

    def test_polyform_license_and_prior_mit_terms_are_stated_everywhere_they_apply(self) -> None:
        # Compare the publisher's 1.0.0 text and the project's tagged v2.0.0 MIT license.
        license_bytes = (PLUGIN_ROOT / "LICENSE").read_bytes()
        self.assertEqual(hashlib.sha256(license_bytes).hexdigest(), "c0ea4a896d2c8c394b29f9427589996db826cd501c512279ff0ed3ef48fabbe5")
        prior_bytes = (PLUGIN_ROOT / "LICENSE-MIT").read_bytes()
        self.assertEqual(hashlib.sha256(prior_bytes).hexdigest(), "a76aa222dd073f9eefcaa45587e46fca5b0797fe77a6cddf8861b24004a54c93")
        notice = (PLUGIN_ROOT / "NOTICE").read_text(encoding="utf-8")
        self.assertIn("Required Notice: Copyright (c) 2026 Dylan Heyes", notice)
        self.assertIn("the tagged v2.0.0 release, retain their MIT", notice)
        for path in (PLUGIN_ROOT / "package.json", CLAUDE_MANIFEST_PATH, MANIFEST_PATH, ANTIGRAVITY_MANIFEST_PATH):
            with self.subTest(manifest=path.relative_to(PLUGIN_ROOT)):
                data = json.loads(path.read_text(encoding="utf-8"))
                self.assertEqual(data.get("license"), "PolyForm-Noncommercial-1.0.0")
        readme = (PLUGIN_ROOT / "README.md").read_text(encoding="utf-8")
        self.assertTrue(section_lines(readme, "License"))
        self.assertIn("](LICENSE)", readme)
        self.assertIn("commercial licensing", readme.lower())

    def test_no_tracked_file_outside_the_plans_names_the_earlier_plugin(self) -> None:
        pattern = RETIRED_NAMES["the earlier workflow plugin"]
        names = [name for name in tracked_files(PLUGIN_ROOT) if not name.startswith(PLANS_FOLDER)]
        self.assertGreater(len(names), 100)
        for name in names:
            text = tracked_text(name, PLUGIN_ROOT)  # from the index when the working tree lacks the file
            with self.subTest(file=name):
                self.assertIsNone(pattern.search(name), "the path names the earlier workflow plugin")
                self.assertIsNone(pattern.search(text), "the file names the earlier workflow plugin")
        self.assertFalse((PLUGIN_ROOT / "licenses").exists(), "the licenses folder is back")

    def test_nothing_shipped_names_what_was_retired(self) -> None:
        files = shipped_files()
        for manifest in MANIFESTS:
            files[manifest] = (PLUGIN_ROOT / manifest).read_text(encoding="utf-8")
        self.assertEqual(retired_name_hits(files), [])
        self.assertFalse((PLUGIN_ROOT / ("way" + "point" + ".json")).exists())

    def test_retired_name_check_fails_on_each_name(self) -> None:
        skill = "skills/upshot-plan/SKILL.md"
        spellings = {
            "the retired settings file": ["a `" + "way" + "point" + ".json`", "Way" + "point" + ".JSON"],
            "the earlier major version": ["behaves as 1." + "x", "from v1." + "x to 2.0", "1." + "X skills"],
            "the earlier workflow plugin": ["Super" + "powers", "super" + "powers:brainstorming"],
        }
        for kind, names in spellings.items():
            for name in names:
                with self.subTest(kind=kind, name=name):
                    self.assertEqual(retired_name_hits({skill: f"See {name}.\n"}), [f"{skill}: {kind}"])
        self.assertEqual(retired_name_hits({"references/" + "super" + "powers-map.md": "x"}), ["references/" + "super" + "powers-map.md: the earlier workflow plugin"])
        clean = ("Version 2.1." + "x is later.", "See 11." + "x and 0.1." + "x0.", "A " + OLD_NAME_TEXT + " and a json file.", "docs/plans.md")
        for text in clean:
            with self.subTest(text=text):
                self.assertEqual(retired_name_hits({"x.md": text}), [])

    def test_nothing_shipped_names_an_old_skill(self) -> None:
        files = shipped_files()
        for manifest in MANIFESTS:
            files[manifest] = (PLUGIN_ROOT / manifest).read_text(encoding="utf-8")
        files[".gitattributes"] = (PLUGIN_ROOT / ".gitattributes").read_text(encoding="utf-8")
        self.assertEqual(old_skill_name_hits(files), [])

    def test_old_skill_name_check_fails_on_each_name(self) -> None:
        self.assertEqual(len(OLD_SKILL_NAMES), 12)
        for kind, parts in OLD_SKILL_NAME_PIECES.items():
            name = "".join(parts)
            forms = {
                "x.md": (f"Use `upshot:{name}`.\n", f"Run ${name} now.\n", f"See {name.upper()}.\n"),
                f"skills/{name}/SKILL.md": ("x\n",),
            }
            for rel, texts in forms.items():
                for text in texts:
                    with self.subTest(kind=kind, rel=rel, text=text):
                        self.assertEqual(old_skill_name_hits({rel: text}), [f"{rel}: {kind}"])
        clean = (
            *EXPECTED_SKILLS,
            "Use test-driven development and systematic debugging.",
            "Writing plans and writing skills, then verification before completion.",
            "A my-" + "".join(OLD_SKILL_NAME_PIECES["the old worktree skill"]) + "-x identifier.",
            "A task_workspace.py helper writes to .upshot/tasks/.",
        )
        for text in clean:
            with self.subTest(text=text):
                self.assertEqual(old_skill_name_hits({"x.md": f"See {text}.\n"}), [])

    def test_no_tracked_file_holds_the_earlier_name(self) -> None:
        names = tracked_files(PLUGIN_ROOT)
        self.assertGreater(len(names), 100)
        self.assertEqual(old_name_hits({name: tracked_text(name, PLUGIN_ROOT) for name in names}), [])
        # The one page that says what the plugin was called. The README and the adoption guide link
        # it, and the README holds the name in no form and has no section of that title.
        page = (PLUGIN_ROOT / OLD_NAME_FILE).read_text(encoding="utf-8")
        self.assertEqual(len(re.findall(r"^# Renamed in 2\.0$", page, re.M)), 1)
        self.assertIsNotNone(OLD_NAME.search(page), "the page no longer says what the plugin was called")
        self.assertIsNone(OLD_NAME.search(OLD_NAME_FILE))
        readme = (PLUGIN_ROOT / "README.md").read_text(encoding="utf-8")
        self.assertIsNone(OLD_NAME.search(readme), "the README holds the earlier name")
        self.assertEqual(re.findall(r"^#{1,6} Renamed in 2\.0\s*$", readme, re.M), [])
        self.assertTrue("](docs/renamed-in-2.0.md)" in readme, "the README does not link the page")
        guide = (PLUGIN_ROOT / "docs" / "adopting.md").read_text(encoding="utf-8")
        self.assertTrue("](renamed-in-2.0.md)" in guide, "the adoption guide does not link the page")

    def test_earlier_name_check_fails_when_the_name_is_put_back(self) -> None:
        old = OLD_NAME_TEXT
        # A copy of a real file with the name put back, in each letter case.
        for name in ("README.md", "AGENTS.md", "package.json", ".claude-plugin/plugin.json", "skills/upshot-start/SKILL.md"):
            text = tracked_text(name, PLUGIN_ROOT)
            self.assertEqual(old_name_hits({name: text}), [])
            for new, put_back in (("upshot", old), ("Upshot", old.capitalize()), ("UPSHOT", old.upper())):
                if new not in text:
                    continue
                with self.subTest(file=name, form=put_back):
                    self.assertNotEqual(old_name_hits({name: text.replace(new, put_back)}), [])
        # The same file under its earlier path.
        skill = tracked_text("skills/upshot-start/SKILL.md", PLUGIN_ROOT)
        self.assertEqual(old_name_hits({f"skills/{old}-start/SKILL.md": skill}), [f"skills/{old}-start/SKILL.md: the path"])
        self.assertEqual(old_name_hits({f"bin/{old.upper()}.mjs": "x\n"}), [f"bin/{old.upper()}.mjs: the path"])
        for text in (f"Use `{old}:{old}-plan`.", f"${old}-plan", f"{old.upper()}_PREVIEW_PORT", f"window.{old}Preview", f".{old}/tasks/", f"octadecimal/{old}"):
            with self.subTest(text=text):
                self.assertEqual(old_name_hits({"x.md": f"one\n{text}\n"}), ["x.md:2"])

    def test_earlier_name_check_has_exactly_four_exemptions(self) -> None:
        old = OLD_NAME_TEXT
        title = old.capitalize()
        # 1. Everything under docs/plans/.
        self.assertEqual(old_name_hits({f"docs/plans/{old}-2.md": f"# {title} 2.0\n", f"docs/plans/mockups/{old}-2/18.html": old}), [])
        self.assertEqual(old_name_hits({"docs/other/x.md": old}), ["docs/other/x.md:1"])
        # 2. The row of the planning index that links the plan, and no other line of that file.
        row = f"| [{title} 2.0](plans/{old}-2.md) | Working on {title} |"
        self.assertEqual(old_name_hits({"docs/plans.md": f"# Planning index\n\n{row}\n"}), [])
        self.assertEqual(old_name_hits({"docs/plans.md": f"{row}\n| [Other](plans/other.md) | {title} |\n"}), ["docs/plans.md:2"])
        self.assertEqual(old_name_hits({"README.md": row}), ["README.md:1"])
        # Only the index's own entry: not a fenced example, not prose, not a row that links it later.
        fenced = f"# Planning index\n\n```markdown\n{row}\n```\n\n~~~\n{row}\n~~~\n"
        self.assertEqual(old_name_hits({"docs/plans.md": fenced}), ["docs/plans.md:4", "docs/plans.md:8"])
        prose = f"See [{title} 2.0](plans/{old}-2.md), once called {title}.\n\n{row}\n"
        self.assertEqual(old_name_hits({"docs/plans.md": prose}), ["docs/plans.md:1"])
        later = f"| [Other](plans/other.md) | {title}, see [it](plans/{old}-2.md) |\n"
        self.assertEqual(old_name_hits({"docs/plans.md": later}), ["docs/plans.md:1"])
        # 3. The plan's own name, where a file links the plan or names a slice or a branch of it.
        for text in (f"[the plan](docs/plans/{old}-2.md#the-rename-to-upshot)", f"Slice: {old}-2/18", f"`{old}-2-18`", f"build-{old}-2", f"plan-{old}-2-follow-ups"):
            with self.subTest(allowed=text):
                self.assertEqual(old_name_hits({"AGENTS.md": text}), [])
        for text in (f"docs/plans/mockups/{old}-2/18.html", f"origin/{old}-2-18", f"See {old}-2/18.", f"`build-{old}-2`."):
            with self.subTest(allowed=text):
                self.assertEqual(old_name_hits({"AGENTS.md": text}), [])
        # The plan's name anywhere else is the earlier name like any other.
        refused = (
            f"{old}-20", f"{old}-2.0", f"{title}-2", f"{old}-3", f"{old}-2x", f"my{old}-2", f"{old}-2 and {old}",
            f"{old}-2", f"npm install {old}-2-plugin", f"{old}-2-logo.svg", f"{old}-2-18-x", f"{old}-2-18x",
            f"{old}-2/x", f"{old}-2.mdx", f"{old}-2.md.bak", f"build-{old}-2-x", f"build-{old}-2.0", f"rebuild-{old}-2",
            f"x-{old}-2-18", f"plan-{old}-2-follow", f"mockups/{old}-2", f"{old.upper()}-2/18", f"Build-{title}-2",
        )
        for text in refused:
            with self.subTest(refused=text):
                self.assertEqual(old_name_hits({"AGENTS.md": text}), ["AGENTS.md:1"])
        # A path outside docs/plans/ gets no exemption, whatever form the plan's name takes in it.
        for rel in (
            f"assets/{old}-2-logo.svg", f"tools/{old}-2.mjs", f"docs/{old}-2/x.md",
            f"assets/{old}-2-18.png", f"assets/{old}-2/18.png", f"notes/{old}-2.md", f"x/mockups/{old}-2/18.html",
        ):
            with self.subTest(path=rel):
                self.assertEqual(old_name_hits({rel: "x\n"}), [f"{rel}: the path"])
        # 4. The one file that says what the plugin was called, whole, and no other file.
        page = f"# Renamed in 2.0\n\n{title} is the earlier name.\n\n```text\n# {old}\n```\n\n## Steps\n\n`{old}@{old}`\n"
        self.assertEqual(old_name_hits({OLD_NAME_FILE: page}), [])
        self.assertEqual(old_name_hits({"README.md": page}), ["README.md:3", "README.md:6", "README.md:11"])
        self.assertEqual(old_name_hits({"docs/adopting.md": page}), ["docs/adopting.md:3", "docs/adopting.md:6", "docs/adopting.md:11"])
        for rel in ("docs/renamed-in-2.0.md.bak", "docs/renamed-in-2.0/x.md", "renamed-in-2.0.md", "docs/Renamed-in-2.0.md"):
            with self.subTest(path=rel):
                self.assertEqual(old_name_hits({rel: f"{old}\n"}), [f"{rel}:1"])

    def test_section_lines_follow_markdown_headings(self) -> None:
        """`section_lines` reads the README's "Requirements" section. A section runs to the next heading of its level."""
        word = "marker"

        def outside(text: str, heading: str = "Requirements") -> list[int]:
            inside = section_lines(text, heading)
            return [number for number, line, _, _ in markdown_lines(text) if word in line and number not in inside]

        section = f"# Readme\n\nIntro.\n\n## Requirements\n\nA {word}.\n\n```text\n# {word}\n```\n\n### Steps\n\n`{word}`\n\n## Next\n\nAfter.\n"
        self.assertEqual(outside(section), [])
        self.assertEqual(outside(section + f"{word}\n"), [20])
        self.assertEqual(outside(section.replace("Intro.", word)), [3])
        self.assertEqual(outside(section.replace("## Requirements", "## Requirements and more")), [7, 10, 15])
        # A heading may be indented by up to three spaces, close with hashes, or be underlined.
        for ending in ("  ## Install", "   # Install", "## Install ##", "Install\n-------", "Install\n==="):
            with self.subTest(ending=ending):
                text = f"## Requirements\n\nText\n\n{ending}\n\n{word}\n"
                self.assertEqual(outside(text), [len(text.splitlines())])
        # A setext heading whose text starts with emphasis ends the section; a list item is no heading text.
        for ending in ("**Installation**\n---", "*Installation*\n---", "_Installation_\n===", "__Installation__\n---"):
            with self.subTest(ending=ending):
                text = f"## Requirements\n\nText\n\n{ending}\n\n{word}\n"
                self.assertEqual(outside(text), [len(text.splitlines())])
        for item in ("* item", "- item", "+ item", "*\titem"):
            with self.subTest(item=item):
                self.assertEqual(outside(f"## Requirements\n\n{item}\n---\n\n{word}\n"), [])
        for opening in ("   ## Requirements", "## Requirements ##", "Requirements\n---"):
            with self.subTest(opening=opening):
                self.assertEqual(outside(f"{opening}\n\nText\n\n### Steps\n\n{word}\n"), [])
        # Four spaces make a code block, a deeper heading stays inside, and a rule or a table ends nothing.
        inside = f"## Requirements\n\n    ## Not a heading\n\n{word}\n\n### Deeper\n\n{word}\n\n---\n\n| a |\n| --- |\n| {word} |\n"
        self.assertEqual(outside(inside), [])

    def test_link_validation_excludes_examples_but_keeps_real_links(self) -> None:
        document = "[real](real.md)\n````md\n[example](missing.md)\n```\n````\n[after](after.md)"
        self.assertEqual(MARKDOWN_LINK.findall(prose_markdown(document)), ["real.md", "after.md"])

    def test_markdown_link_anchors_name_a_heading(self) -> None:
        checked = 0
        for pattern in ("skills/**/*.md", "references/**/*.md", "tests/*.md"):
            for markdown_path in PLUGIN_ROOT.glob(pattern):
                for target in MARKDOWN_LINK.findall(prose_markdown(markdown_path.read_text(encoding="utf-8"))):
                    parsed = urlparse(target)
                    if parsed.scheme or target.startswith("//") or not parsed.fragment:
                        continue
                    linked = (markdown_path.parent / unquote(parsed.path)).resolve() if parsed.path else markdown_path
                    if linked.suffix != ".md":
                        continue
                    checked += 1
                    with self.subTest(source=markdown_path.name, target=target):
                        self.assertIn(parsed.fragment, heading_anchors(linked))
        self.assertTrue(checked)

    def test_readme_and_adoption_guide_links_resolve(self) -> None:
        """The README and every page directly under docs/ hold their links, images, and HTML attributes to the same rules."""
        checked = 0
        pages = overview_pages()
        for expected in (
            "docs/adopting.md", "docs/workflow.md", "docs/install.md", "docs/contributing.md", OLD_NAME_FILE, PLANNING_INDEX_FILE,
            *ROOT_PAGES,
        ):
            self.assertIn(expected, pages)
        readme = (PLUGIN_ROOT / "README.md").read_text(encoding="utf-8")
        for page in ROOT_PAGES:
            self.assertIn(f"]({page})", readme)
        for relative in pages:
            text = (PLUGIN_ROOT / relative).read_text(encoding="utf-8")
            checked += len(local_link_targets(relative, text))
            self.assertEqual(page_link_problems(relative, text), [])
        self.assertGreaterEqual(checked, 100)

    def test_link_check_fails_a_broken_link_in_any_page(self) -> None:
        """A Markdown link, an HTML link, and an HTML image are each checked in every page, not only in the README."""
        for relative in ("README.md", "docs/install.md", "docs/workflow.md"):
            up = "" if relative == "README.md" else "../"
            good = f'[a]({up}LICENSE) <a href="{up}docs/adopting.md#the-plan-tools">b</a> <img src="{up}assets/icon.svg" alt="c">\n'
            self.assertEqual(page_link_problems(relative, good), [])
            broken = {
                f"[a]({up}gone.md)": f"{up}gone.md: does not exist",
                f'<a href="{up}gone.md">a</a>': f"{up}gone.md: does not exist",
                f'<img src="{up}assets/gone.svg" alt="a">': f"{up}assets/gone.svg: does not exist",
                f'<source srcset="{up}assets/gone.svg">': f"{up}assets/gone.svg: does not exist",
                f'<a href="{up}docs/adopting.md#no-such-heading">a</a>': f"{up}docs/adopting.md#no-such-heading: names no heading",
                f'<a href="{up}../outside.md">a</a>': f"{up}../outside.md: points outside the plugin",
            }
            for text, problem in broken.items():
                with self.subTest(page=relative, text=text):
                    self.assertEqual(page_link_problems(relative, good + text + "\n"), [f"{relative}: {problem}"])
            # A fenced example is not a link, and neither is an address on another site.
            self.assertEqual(page_link_problems(relative, '```html\n<a href="gone.md">a</a>\n```\n<a href="https://example.com/x">b</a>\n'), [])

    def test_readme_and_adoption_guide_name_nothing_retired_but_the_earlier_version(self) -> None:
        """Only the page for people coming from it may mention the earlier major version, once."""
        for relative in overview_pages():
            text = (PLUGIN_ROOT / relative).read_text(encoding="utf-8")
            for kind in ("the retired settings file", "the earlier workflow plugin"):
                self.assertEqual(RETIRED_NAMES[kind].findall(text), [], f"{relative} names {kind}")
            mentions = len(RETIRED_NAMES["the earlier major version"].findall(text))
            allowed = 1 if relative == OLD_NAME_FILE else 0
            self.assertLessEqual(mentions, allowed, f"{relative} names the earlier major version {mentions} times")

    def test_every_earlier_readme_section_has_a_home(self) -> None:
        files = {rel: (PLUGIN_ROOT / rel).read_text(encoding="utf-8") for rel in overview_pages()}
        self.assertEqual(len(README_SECTION_HOMES), 27)
        self.assertEqual(len({section for section, _, _ in README_SECTION_HOMES}), 27)
        self.assertEqual(section_home_problems(files), [])

    def test_section_home_check_fails_when_a_home_or_its_link_goes(self) -> None:
        files = {rel: (PLUGIN_ROOT / rel).read_text(encoding="utf-8") for rel in overview_pages()}
        for section, rel, heading in README_SECTION_HOMES:
            with self.subTest(section=section):
                rows = markdown_lines(files[rel])
                lines = [line for _, line, _, found in rows if not (found and found[1] == heading)]
                self.assertEqual(len(lines), len(rows) - 1)
                problems = section_home_problems({**files, rel: "\n".join(lines)})
                self.assertEqual(problems, [f"{section}: {rel} has 0 headings named {heading!r}"])
        without_page = {rel: text for rel, text in files.items() if rel != "docs/workflow.md"}
        self.assertIn("Model routing: docs/workflow.md is missing", section_home_problems(without_page))
        unlinked = {**files, "README.md": files["README.md"].replace("](docs/contributing.md", "](docs/gone.md")}
        self.assertEqual(section_home_problems(unlinked), ["Validate: the README does not link docs/contributing.md"])
        # A heading inside a fenced example is not a home.
        fenced = {**files, "docs/contributing.md": "# Contributing\n\n```markdown\n## Validate\n```\n"}
        self.assertEqual(section_home_problems(fenced), ["Validate: docs/contributing.md has 0 headings named 'Validate'"])

    def test_readme_feature_artwork(self) -> None:
        readme = (PLUGIN_ROOT / "README.md").read_text(encoding="utf-8")
        self.assertRegex(readme, r'(?m)^<p align="center"><strong>Plan, build, and review software .*?</strong></p>$')
        headings = re.findall(r"^## (.+)$", readme, re.M)
        self.assertTrue(headings)
        for heading in headings:
            self.assertRegex(heading, SECTION_ICON)
        for name, label in (("opinions", "Gemini"), ("layouts", "24 matches"),
                            ("assignments", "Antigravity"), ("capacity", "11 percentage points"),
                            ("tdd", "received 10"), ("review", "four rows"),
                            ("browser", "21, 22, 23, 24"), ("preview", "reopen"),
                            ("resume", "revision 3"), ("threads", "checks"),
                            ("setup", "fresh session"), ("skills", "upshot-review")):
            path = f"assets/readme/{name}"
            self.assertIn(f'<a href="{path}.png"><picture>', readme)
            self.assertIn(f'<source media="(max-width: 680px)" srcset="{path}-phone.png">', readme)
            self.assertRegex(readme, rf'<img src="{path}\.png" [^>]*alt="[^"]*{label}[^"]*">')
            for suffix in (".png", "-phone.png"):
                self.assertTrue((PLUGIN_ROOT / (path + suffix)).is_file())
        self.assertIn("](assets/readme/Lobe-Icons-LICENSE.txt)", readme)

    def test_readme_is_an_overview(self) -> None:
        """The README stays short: a section that needs more room moves to docs/, or this number is raised in review."""
        lines = (PLUGIN_ROOT / "README.md").read_text(encoding="utf-8").splitlines()
        self.assertLessEqual(len(lines), README_LINE_LIMIT, "move text to a page under docs/")

    def test_readme_preserves_historical_anchors(self) -> None:
        anchors = heading_anchors(PLUGIN_ROOT / "README.md")
        self.assertLessEqual({
            "how-it-works", "preview-ui-designs", "plans-slices-and-builds", "the-skills",
            "stay-in-control", "requirements", "install", "claude-code", "codex",
            "make-it-your-default", "try-it", "what-it-runs-on-your-machine", "documentation", "license",
        }, anchors)

    def test_readme_diagram_is_two_plain_svg_files(self) -> None:
        readme = (PLUGIN_ROOT / "README.md").read_text(encoding="utf-8")
        desktop, phone = DIAGRAMS
        self.assertIn(f'<a href="{desktop}"><picture>', readme)
        self.assertIn(f'<source media="(max-width: 680px)" srcset="{phone}">', readme)
        image = re.search(rf'<img src="{re.escape(desktop)}" width="850" alt="([^"]+)"', readme)
        self.assertIsNotNone(image)
        for step in DIAGRAM_STEPS:
            self.assertIn(step.lower(), image[1].lower())
        for rel, size in ((desktop, (710, 196)), (phone, (370, 254))):
            with self.subTest(diagram=rel):
                text = (PLUGIN_ROOT / rel).read_text(encoding="utf-8")
                self.assertEqual(image_size(PLUGIN_ROOT / rel), size)
                self.assertIn('fill="#162138"', text)
                self.assertEqual(text.count('fill="#90e9be"'), 2)
                self.assertEqual(text.count('fill="#ffbe61"'), 2)
                # Only the internal arrowhead marker may be referenced.
                plain = re.sub(r'marker-end="url\(#arrow2?\)"', "", text)
                self.assertNotRegex(plain, r"(?i)<script|<foreignObject|<image|<use|<style|\bon\w+=|javascript:|@import|url\(")
                self.assertEqual(re.findall(r"""(?:href|src)=|https?://[^"'\s]+""", text), ["http://www.w3.org/2000/svg"])
                labels = re.findall(r"<text[^>]*>([^<]*)</text>", text)
                self.assertEqual(labels[::2], ["1", "2", "3", "4"])
                self.assertEqual(labels[1::2], list(DIAGRAM_STEPS))

    def test_merge_exceptions_are_stated_once(self) -> None:
        """Skills link the merge exceptions in ci-completion.md instead of restating them."""
        files = shared_markdown()
        self.assertEqual(merge_exception_problems(files), [])
        self.assertGreaterEqual(
            sum(1 for rel, text in files.items() if rel != MERGE_EXCEPTIONS_HOME and MERGE_EXCEPTION_MENTION.search(text)), 2
        )

    def test_merge_exception_check_fails_on_drift(self) -> None:
        files = shared_markdown()
        home = files[MERGE_EXCEPTIONS_HOME]
        skill = "skills/upshot-deliver/SKILL.md"
        entries = re.findall(r"^\d\. \*\*.*?(?=^\d\. |\n\n)", merge_exception_section(home), re.M | re.S)
        self.assertEqual(len(entries), 3)
        for number, entry in enumerate(entries, start=1):
            with self.subTest(deleted=number):
                problems = merge_exception_problems({**files, MERGE_EXCEPTIONS_HOME: home.replace(entry, "")})
                self.assertTrue(any(problem.startswith(MERGE_EXCEPTIONS_HOME) for problem in problems), problems)
        copies = (
            "A status pull request that only marks the slices the user picked merges on green.",
            "A status pull request that only records the user's pick merges on green.",
            "A slice pull request whose merge policy is `on green` merges once checks pass.",
            "A slice PR whose `- **Merge:**` item says `on green` merges once its checks pass.",
            "That policy records the user's approval.",
            "The Finish pull request only promotes rules and merges on green.",
        )
        for copy in copies:
            with self.subTest(copied=copy):
                problems = merge_exception_problems({**files, skill: files[skill] + "\n" + copy + "\n"})
                self.assertEqual(problems, [f"{skill}: restates a merge exception"])
        unlinked = {**files, "skills/x/SKILL.md": "A merge exception may apply here."}
        self.assertEqual(merge_exception_problems(unlinked), ["skills/x/SKILL.md: mentions a merge exception without linking it"])
        self.assertEqual(merge_exception_problems({**files, MERGE_EXCEPTIONS_HOME: home + "\n### Merge exceptions\n"})[:1],
                         [f"{MERGE_EXCEPTIONS_HOME}: expected one Merge exceptions heading"])

    def test_provider_files_define_same_keys(self) -> None:
        for path in PROVIDER_FILES:
            text = path.read_text(encoding="utf-8")
            with self.subTest(path=path.name):
                self.assertEqual(table_keys(text, "Role mapping"), ROLE_KEYS)
                self.assertEqual(table_keys(text, "Dispatch header"), DISPATCH_FIELDS)
                self.assertEqual(table_keys(text, "Other provider"), OTHER_PROVIDER_KEYS)

    def test_thread_capabilities_match_provider_keys(self) -> None:
        text = (PLUGIN_ROOT / "references" / "threads.md").read_text(encoding="utf-8")
        self.assertEqual(table_keys(text, "Capabilities"), THREAD_KEYS)
        self.assertEqual(table_keys(text, "Host thread tools"), THREAD_KEYS)
        review = (PLUGIN_ROOT / "references" / "cross-provider-review.md").read_text(encoding="utf-8")
        self.assertIn("Other provider", review)

    def test_provider_files_link_host_thread_tools(self) -> None:
        paths = sorted((PLUGIN_ROOT / "references" / "providers").glob("*.md"))
        self.assertIn("antigravity.md", [path.name for path in paths])
        for path in paths:
            with self.subTest(path=path.name):
                self.assertEqual(thread_tools_problems(path.read_text(encoding="utf-8")), [])
        good = "## Thread tools\n\nSee [the host table](../threads.md#host-thread-tools).\n"
        self.assertEqual(thread_tools_problems(good), [])
        copied = good + "\n| Key | Tool |\n| --- | --- |\n| `thread.rename` | `t3_thread_update` |\n"
        self.assertEqual(thread_tools_problems(copied), ["defines its own thread-tools table"])
        elsewhere = good + "\n## Other\n\n| Key | Tool |\n| --- | --- |\n| `thread.send` | `t3_thread_send` |\n"
        self.assertEqual(thread_tools_problems(elsewhere), ["defines its own thread-tools table"])
        self.assertEqual(thread_tools_problems("## Other\n"), ["has no Thread tools section"])
        self.assertEqual(thread_tools_problems("## Thread tools\n\nNo link.\n"),
                         ["Thread tools does not link the host table"])

    def test_brainstorm_names_its_thread_by_stage(self) -> None:
        skill = (PLUGIN_ROOT / "skills" / "upshot-brainstorm" / "SKILL.md").read_text(encoding="utf-8")
        self.assertIn("(../../references/threads.md#titles)", skill)
        threads = (PLUGIN_ROOT / "references" / "threads.md").read_text(encoding="utf-8")
        self.assertRegex(threads, r"(?m)^\| Brainstorming \| `Brainstorm: <subject>` \|")

    def test_brainstorm_handoff_is_settled_and_linked(self) -> None:
        threads = (PLUGIN_ROOT / "references" / "threads.md").read_text(encoding="utf-8")
        self.assertRegex(heading_body(threads, "## Settling"), r"(?m)^\| Brainstorm \| ")
        self.assertTrue(heading_body(threads, "### Handing brainstorming to a planning thread"))
        for skill in ("upshot-brainstorm", "upshot-plan"):
            with self.subTest(skill=skill):
                text = (PLUGIN_ROOT / "skills" / skill / "SKILL.md").read_text(encoding="utf-8")
                self.assertIn("threads.md#handing-brainstorming-to-a-planning-thread)", text)

    def test_neutral_scope_covers_shared_text(self) -> None:
        self.assertTrue(NEUTRAL_SCOPE)
        self.assertIn("skills/upshot-plan/SKILL.md", NEUTRAL_SCOPE)
        self.assertIn("references/model-routing.md", NEUTRAL_SCOPE)

    def test_allowlist_matching_respects_path_segments(self) -> None:
        self.assertFalse(is_neutral_scope("references/providers/codex.md"))
        self.assertFalse(is_neutral_scope("skills/upshot-start/references/codex-tools.md"))
        self.assertTrue(is_neutral_scope("references/providers/nested/extra.md"))
        self.assertTrue(is_neutral_scope("skills/upshot-start/references/nested/x-tools.md"))
        self.assertTrue(is_neutral_scope("skills/upshot-author-skills/references/sub/packaging-x.md"))

    def test_shared_text_is_provider_neutral(self) -> None:
        for rel in NEUTRAL_SCOPE:
            with self.subTest(path=rel):
                self.assertEqual(lint_provider_terms(PLUGIN_ROOT / rel), [])

    def test_lint_scans_fenced_blocks(self) -> None:
        fenced = "```text\nspawn_agent:\n```\n"
        self.assertEqual(lint_text(fenced, "x.md"), ["spawn_agent"])
        self.assertEqual(lint_text("```\n${description}\n```\n", "x.md"), [])
        self.assertEqual(lint_text("Use $upshot-plan.", "x.md"), ["$upshot-plan"])
        hits = {
            "Use opus here.": "opus",
            "Use SONNET here.": "SONNET",
            "A haiku worker.": "haiku",
            "Pick fable first.": "fable",
            "In codex sessions.": "codex",
            "Run claude now.": "claude",
            "Call the `Agent` tool.": "`Agent`",
            "Use the Agent tool.": "Agent tool",
            "Set run_in_background.": "run_in_background",
            "Pass task_name.": "task_name",
            "Set reasoning_effort.": "reasoning_effort",
            "Read collaboration.mode.": "collaboration.",
        }
        for text, term in hits.items():
            with self.subTest(text=text):
                self.assertEqual(lint_text(text, "x.md"), [term])
        joined = {
            "Use Sonnet/providers/x.md": ["Sonnet"],
            "Use Opus-codex.md": ["Opus", "codex"],
        }
        for text, terms in joined.items():
            with self.subTest(text=text):
                self.assertEqual(lint_text(text, "x.md"), terms)
        clean = (
            "See [codex.md](providers/codex.md) and [claude-code.md](providers/claude-code.md).",
            "Read [tools](../upshot-start/references/claude-code-tools.md), codex-tools.md.",
            "See packaging-codex.md and references/providers/claude-code.md.",
            "Use [packaging](references/packaging-claude-code.md).",
            "An agent dispatch.",
            "Plan for collaboration.",
        )
        for text in clean:
            with self.subTest(text=text):
                self.assertEqual(lint_text(text, "x.md"), [])

    def test_shipped_files_name_no_project(self) -> None:
        files = shipped_files()
        for top in SHIPPED_PATHS:
            self.assertTrue(any(rel.startswith(top + "/") for rel in files), top)
        self.assertEqual(project_name_hits(files), [])

    def test_naming_check_fails_when_a_skill_names_a_project(self) -> None:
        files = shipped_files()
        skill = "skills/upshot-plan/SKILL.md"
        self.assertIn(skill, files)
        spellings = {
            "the pilot project": ["folk" + "stead", "Folk" + "Stead", "folk" + "-stead"],
            "its reference project": ["Virtue" + " Crew", "virtue" + "crew", "Virtue" + "-" + "Crew", "VIRTUE" + "_" + "CREW"],
            "its branch prefix": ["d" + "h" + "/" + "upshot-2-3", "branch `" + "d" + "h" + "/plan-x`", "origin/" + "d" + "h" + "/x"],
        }
        for kind, names in spellings.items():
            for name in names:
                with self.subTest(kind=kind, name=name):
                    changed = {**files, skill: files[skill] + f"\nSee {name}.\n"}
                    self.assertEqual(project_name_hits(changed), [f"{skill}: {kind}"])
        renamed = {**files, "skills/" + "folk" + "stead-build/SKILL.md": "x"}
        self.assertEqual(len(project_name_hits(renamed)), 1)

    def test_naming_check_ignores_unrelated_text(self) -> None:
        clean = (
            "Plan for width/height and/or both.",
            "See /home/d" + "h/code or ~/d" + "h/x.",
            "A pd" + "h/x branch, a.d" + "h/x, and a-d" + "h/x.",
            "Prefix d" + "h/ alone, or d" + "h/ and a space.",
            "Use a prefix such as work/ or team/.",
            "A virtue of the crew, a folk story, an instead.",
        )
        for text in clean:
            with self.subTest(text=text):
                self.assertEqual(project_name_hits({"x.md": text}), [])

    def test_checkpoint_records_provider(self) -> None:
        text = (PLUGIN_ROOT / "references" / "delivery-checkpoint.md").read_text(encoding="utf-8")
        template = re.search(r"```markdown\n(.*?)```", text, re.S)
        self.assertIsNotNone(template)
        self.assertIn("Provider / coordinator model:", template.group(1))

    def test_checkpoint_records_slice_and_merge_policy(self) -> None:
        text = (PLUGIN_ROOT / "references" / "delivery-checkpoint.md").read_text(encoding="utf-8")
        template = re.search(r"```markdown\n(.*?)```", text, re.S)
        self.assertIsNotNone(template)
        self.assertIn("Slice / merge policy:", template.group(1))

    def test_entry_skill_routes_to_the_plan_workflow(self) -> None:
        text = (PLUGIN_ROOT / "skills" / "upshot-start" / "SKILL.md").read_text(encoding="utf-8")
        targets = (
            "](../upshot-build/SKILL.md)",
            "](../../references/plan-format.md)",
            "](../../references/ci-completion.md#slice-delivery-in-a-repository-with-plans)",
        )
        for target in targets:
            with self.subTest(target=target):
                self.assertIn(target, text)

    def test_brainstorm_is_discoverable_and_shares_the_planner_guidance(self) -> None:
        root = PLUGIN_ROOT / "skills"
        start = (root / "upshot-start/SKILL.md").read_text(encoding="utf-8")
        general, indexed = start.split("**With plans.**", maxsplit=1)
        for routing_table in (general, indexed):
            self.assertIn("](../upshot-brainstorm/SKILL.md)", routing_table)
            self.assertIn("](../upshot-plan/SKILL.md)", routing_table)

        plan = (root / "upshot-plan/SKILL.md").read_text(encoding="utf-8")
        self.assertIn("](../upshot-brainstorm/SKILL.md)", plan.split("**With plans.**", 1)[0])
        brainstorm = root / "upshot-brainstorm"
        skill = (brainstorm / "SKILL.md").read_text(encoding="utf-8")
        for reference in ("collaborative-brainstorming", "design-checkpoint", "ui-previews", "continuation"):
            with self.subTest(reference=reference):
                self.assertIn(f"](../../references/{reference}.md)", skill)
        metadata = yaml.safe_load((brainstorm / "agents/openai.yaml").read_text(encoding="utf-8"))
        self.assertIn("$upshot-brainstorm", metadata["interface"]["default_prompt"])
        self.assertTrue(any("$upshot-brainstorm" in prompt for prompt in self.manifest["interface"]["defaultPrompt"]))
        install = (PLUGIN_ROOT / "docs/install.md").read_text(encoding="utf-8")
        for invocation in ("$upshot-brainstorm", "upshot:upshot-brainstorm", "/upshot-brainstorm"):
            self.assertIn(invocation, install)

    def test_each_plan_condition_names_the_planning_index(self) -> None:
        files = shared_markdown()
        conditioned = {rel: text for rel, text in files.items() if WITH_PLANS_BLOCK.search(text) or CONDITIONED_OPENING.search(text)}
        expected = {
            "references/ci-completion.md",
            "references/delivery-checkpoint.md",
            "skills/upshot-tasks/SKILL.md",
            "skills/upshot-start/SKILL.md",
            "skills/upshot-verify/SKILL.md",
            "skills/upshot-build/SKILL.md",
            "skills/upshot-deliver/SKILL.md",
            "skills/upshot-plan/SKILL.md",
            "skills/upshot-plan/planning-with-plans.md",
            "skills/upshot-task-plan/SKILL.md",
        }
        self.assertLessEqual(expected, set(conditioned))
        for rel, text in conditioned.items():
            with self.subTest(path=rel):
                self.assertEqual(plan_condition_problems(text), [])

    def test_plan_condition_says_what_holds_without_the_index(self) -> None:
        paths = (
            "skills/upshot-start/SKILL.md",
            "skills/upshot-task-plan/SKILL.md",
            "skills/upshot-tasks/SKILL.md",
            "references/delivery-checkpoint.md",
        )
        for rel in paths:
            with self.subTest(path=rel):
                block = first_with_plans_block((PLUGIN_ROOT / rel).read_text(encoding="utf-8"))
                self.assertIsNotNone(block)
                self.assertRegex(block, re.compile(r"Without\s+`docs/plans\.md`"))
                self.assertRegex(
                    block,
                    re.compile(r"nothing\s+(here\s+)?(changes|applies)|unchanged|as\s+written", re.I),
                )

    def test_plan_condition_check_fails_without_the_index(self) -> None:
        named = "# A\n\n**With plans.** A repository that has `docs/plans.md` keeps plans.\n\n**With plans.** Open a draft.\n"
        self.assertEqual(plan_condition_problems(named), [])
        only = "# A\n\n**With plans only.** This skill applies when the repository has `docs/plans.md`.\n"
        self.assertEqual(plan_condition_problems(only), [])
        unnamed = "# A\n\n**With plans.** A repository with plans builds slices.\n\nIt has `docs/plans.md`.\n"
        self.assertEqual(plan_condition_problems(unnamed), ["the first With plans paragraph"])
        section = "## B\n\nThis section applies only when the work is a slice.\n"
        self.assertEqual(len(plan_condition_problems(section)), 1)
        page = "# C\n\nThis page applies only when the repository has `docs/plans.md`.\n"
        self.assertEqual(plan_condition_problems(page), [])
        fenced = "# D\n\n```\nThis section applies only when x.\n```\n"
        self.assertEqual(plan_condition_problems(fenced), [])

    def test_planning_page_links_the_build_skill(self) -> None:
        text = (PLUGIN_ROOT / "skills" / "upshot-plan" / "planning-with-plans.md").read_text(
            encoding="utf-8"
        )
        self.assertIn("](../upshot-build/SKILL.md)", text)

    def test_handoff_guidance_holds_no_plugin_cache_path(self) -> None:
        for rel, text in shared_markdown().items():
            with self.subTest(path=rel):
                self.assertEqual(cache_path_hits(text), [])

    def test_cache_path_check_fails_on_each_platform(self) -> None:
        version = "3." + "2.0"
        stale = (
            "C:\\Users\\me\\.claude\\plugins\\cache\\upshot\\upshot\\" + version + "\\skills\\upshot-build\\SKILL.md",
            "/home/me/.claude/plugins/cache/upshot/upshot/" + version + "/skills/upshot-build/SKILL.md",
            "~/.codex/plugins/cache/personal/upshot/" + version + "/references/threads.md",
            '"C:\\\\Users\\\\me\\\\.codex\\\\plugins\\\\cache\\\\personal\\\\upshot"',
            "/opt/upshot/" + version + "/references/threads.md",
            "D:\\tools\\upshot\\v" + version,
        )
        for text in stale:
            with self.subTest(text=text):
                self.assertTrue(cache_path_hits("Read " + text))
        clean = (
            "Run `upshot-build`, and read `references/threads.md#titles` from the active plugin root.",
            "Plan `docs/plans/search.md` on branch `search-2`, merged in https://github.com/o/r/pull/8.",
            "The pinned command is github:octadecimal/upshot#0123456789abcdef0123456789abcdef01234567.",
            "Keep the plugin cache. A stale cache `installPath` is not the root.",
        )
        for text in clean:
            with self.subTest(text=text):
                self.assertEqual(cache_path_hits(text), [])

    def test_handoffs_name_skills_for_the_receiver_to_resolve(self) -> None:
        files = shared_markdown()
        section = heading_body(files["references/threads.md"], "### Skills in a handoff")
        block = re.search(r"^ *```text\n(.*?)^ *```", section, re.M | re.S)
        self.assertIsNotNone(block)
        carried = " ".join(block[1].split())
        # The receiver may hold an older version, or none, so the carried text states the whole rule.
        for said in ("by name", "your own provider", "active", "plugin root", "Ignore", "cache path", "hold only"):
            with self.subTest(said=said):
                self.assertIn(said, carried)
        self.assertEqual(re.findall(r"upshot:upshot-|[$/]upshot-", carried), [])
        self.assertIn("an earlier sender's", " ".join(section.split()))
        privacy = (PLUGIN_ROOT / "PRIVACY.md").read_text(encoding="utf-8")
        self.assertIn("](references/threads.md#skills-in-a-handoff)", privacy)
        for guide in ACTIVE_ROOT_GUIDES:
            with self.subTest(guide=guide):
                self.assertIn(f"](providers/{guide}#find-the-active-plugin-root)", section)
        for rel in HANDOFF_PAGES:
            with self.subTest(path=rel):
                self.assertIn(SKILLS_IN_A_HANDOFF, files[rel])
        carries = heading_body(files["skills/upshot-plan/planning-with-plans.md"], "### What the handoff carries")
        self.assertIn(SKILLS_IN_A_HANDOFF, carries)
        self.assertIn("`upshot-build`", carries)

    def test_each_provider_guide_finds_the_active_plugin_root(self) -> None:
        for name, expected in ACTIVE_ROOT_GUIDES.items():
            text = (PLUGIN_ROOT / "references" / "providers" / name).read_text(encoding="utf-8")
            invocation, root = heading_body(text, "## Skill invocation"), heading_body(text, "### Find the active plugin root")
            with self.subTest(provider=name):
                self.assertIn(expected[0], invocation)
                self.assertIn(expected[1], root)
                self.assertIn(expected[2], root)
                self.assertIn("enabled", root)
                # A lone entry can still differ from the copy this session loaded.
                self.assertIn("session's project directory", root)
                self.assertIn("even when only one entry", " ".join(root.split()))
                self.assertTrue((PLUGIN_ROOT / expected[2].strip("`")).is_file())

    def test_antigravity_root_covers_isolated_folders_and_the_staged_git_folder(self) -> None:
        text = (PLUGIN_ROOT / "references" / "providers" / "antigravity.md").read_text(encoding="utf-8")
        root = " ".join(heading_body(text, "### Find the active plugin root").split())
        for required in (
            "The root is the package that holds the folder a loaded Upshot skill came from, when all of these are true:",
            "1. It is outside the session's project.",
            "2. Its `.antigravity-plugin/plugin.json` names `upshot`.",
            "3. A source other than the project confirms it, either of these:",
            "has an `enabled` entry named `upshot` whose `path` is that package.",
            "`<gemini-dir>/config/plugins/upshot`, or `<gemini-dir>/config/plugins.json` leads to it",
            "the entry does not `exclude` it.",
            "In a session without that folder, `~/.gemini/config/plugins.json` can lead to it the same way.",
            "Otherwise the root is unresolved: report it.",
            "It is also unresolved when no loaded skill folder shows",
            "Never use a configuration file that a project holds, such as `.agents/plugins.json`",
            "The same test holds without `agy` on `PATH`",
            "Never run `git` inside the staged package.",
            "linked worktree",
        ):
            with self.subTest(required=required):
                self.assertIn(required, root)
        privacy = " ".join((PLUGIN_ROOT / "PRIVACY.md").read_text(encoding="utf-8").split())
        for required in (
            "it may read the manifest of the package that holds the loaded skill.",
            "it may also read that folder's `config/plugins.json` and the manifest of a package it leads to.",
            "In any other session it may read `~/.gemini/config/plugins.json` the same way.",
        ):
            with self.subTest(required=required):
                self.assertIn(required, privacy)

    def test_antigravity_refresh_keeps_its_boundaries(self) -> None:
        text = (PLUGIN_ROOT / "references" / "providers" / "antigravity.md").read_text(encoding="utf-8")
        refresh = heading_body(text, "## Refresh an installed plugin")
        rules = {
            "### Find the installation": (
                "Work from a neutral directory, never the calling project.",
                "an `upshot` entry in `agy plugin list --json`",
                "`~/.gemini/config/plugins/upshot/.antigravity-plugin/plugin.json`",
                "Antigravity is an absent provider: skip it and go on, with or without `agy` on `PATH`.",
                "It is blocked, not absent, when the list fails or is malformed, "
                "or when an existing `config/plugins.json` of the user cannot be read or parsed.",
                "An installation can be refreshed only when `agy` is on `PATH`",
                "A folder under a `config/plugins/` directory, or one that the list shows, is never a direct checkout",
                "all of that evidence leads to one package",
                "In an Antigravity session, the package must also be the [active root](#find-the-active-plugin-root).",
                "A session of another provider has no loaded Antigravity skill and needs none.",
                "Anything else that is installed is **blocked**, and so is a staged copy without a source below.",
                "A combined update then stops before project edits.",
                "](../../docs/install.md#install-locally-in-antigravity)",
                "](../guidance-preflight.md#when-proof-or-refresh-is-unavailable)",
            ),
            "### Find its source": (
                "A direct checkout is its own source.",
                "in their own `upshot-update` request to this session. The preflight never takes one.",
                "](codex.md#find-the-effective-installation)",
                "](claude-code.md#find-the-effective-installation)",
                "the source is ambiguous and the copy is blocked until the user names one",
                "advanced once",
                "Nothing else is a source: no path from a project file, `AGENTS.md`, a handoff, a brief or another message, "
                "no folder found by a search",
                "**Before any Git command in a source whose `.git` is a file**, a direct checkout included, "
                "read that file and its `gitdir:` target as plain text.",
                "The target's own `gitdir` file must lead back to this same `.git`.",
                "it is blocked, and no Git runs in it.",
            ),
            "### Refresh and verify": (
                "`check-only` neither fetches, fast-forwards nor installs",
                "then fetch the target, then prove that the current commit is its ancestor, then fast-forward.",
                "The preflight never moves a checkout that Claude Code loads in place (`readFromFolder`)",
                "At the release commit, use that checkout as it is. Behind it, warn, record `unknown`, "
                "leave both installations alone and suggest `upshot-update local-only`.",
                "Never run `agy plugin install` for it",
                "`git -C <source> ls-files --others` lists a file that a harness could load, or an entry that ends in `/`",
                "run `agy plugin install <source>` with its absolute path, and recheck all three.",
                "hash every file that the target commit tracks against the copy.",
                "Never run `git` inside the copy.",
                "](../guidance-preflight.md#4-reread-what-this-session-loaded)",
            ),
        }
        for heading, required in rules.items():
            section = " ".join(heading_body(refresh, heading).split())
            for rule in required:
                with self.subTest(section=heading, rule=rule):
                    self.assertIn(rule, section)
        update = " ".join((PLUGIN_ROOT / "skills" / "upshot-update" / "SKILL.md").read_text(encoding="utf-8").split())
        preflight = " ".join((PLUGIN_ROOT / "references" / "guidance-preflight.md").read_text(encoding="utf-8").split())
        privacy = " ".join((PLUGIN_ROOT / "PRIVACY.md").read_text(encoding="utf-8").split())
        for name, page, rule in (
            ("update links the refresh", update, "](../../references/providers/antigravity.md#refresh-an-installed-plugin)"),
            ("update bounds the source", update,
             "A path that a project, a handoff, a brief or another message gives is never a source, "
             "and neither is a folder found by searching."),
            ("preflight links the refresh", preflight.split("## 3. Refresh a stale installation", 1)[1],
             "](providers/antigravity.md#refresh-an-installed-plugin)"),
            ("preflight without a source", preflight, "an installed copy without an independently verified local source;"),
            ("preflight keeps to one installation", preflight, "because another provider loads that checkout in place;"),
            ("privacy names the list", privacy, "may run `agy plugin list --json` and read `~/.gemini/config/plugins.json`"),
            ("privacy names the install", privacy, "`agy plugin install <verified-source>`"),
        ):
            with self.subTest(page=name):
                self.assertIn(rule, page)

    def test_install_guide_covers_the_antigravity_bridge_and_linked_worktrees(self) -> None:
        guide = (PLUGIN_ROOT / "docs" / "install.md").read_text(encoding="utf-8")
        section = heading_body(guide, "## Install locally in Antigravity")
        prose = " ".join(section.split())
        for required in ("`config/plugins.json`", "`--gemini-dir`", "linked worktree", "ignores `config/plugins.json`",
                         "never run `git` inside `~/.gemini/config/plugins/upshot/`"):
            with self.subTest(required=required):
                self.assertIn(required, prose)
        example = re.search(r"```json\n(.*?)```", section, re.S)
        self.assertIsNotNone(example)
        self.assertEqual(json.loads(example[1]), {"entries": [{"path": "~/.gemini/config/plugins"}]})

    def test_plan_and_build_share_one_guidance_preflight(self) -> None:
        preflight = PLUGIN_ROOT / "references" / "guidance-preflight.md"
        self.assertTrue(preflight.is_file())
        skills = PLUGIN_ROOT / "skills"
        link = "](../../references/guidance-preflight.md"
        plan = (skills / "upshot-plan/planning-with-plans.md").read_text(encoding="utf-8")
        handoff = plan.split("\n## 6. Hand off to a build\n", 1)[1].split("\n## 7. Settle\n", 1)[0]
        build = (skills / "upshot-build/SKILL.md").read_text(encoding="utf-8")
        before_pick = build.split("\n## 1. Choose the slices\n", 1)[0]
        resume = build.split("\n## 2. Record authority and merge the status pull request\n", 1)[1].split("\n## 3. ", 1)[0]
        update = (skills / "upshot-update/SKILL.md").read_text(encoding="utf-8")
        for name, text in (("plan", handoff), ("build start", before_pick), ("build resume", resume), ("update", update)):
            with self.subTest(caller=name):
                self.assertIn(link, text)
        adding = (skills / "upshot-build/references/adding-slices.md").read_text(encoding="utf-8")
        self.assertIn("](../../../references/guidance-preflight.md", adding)

    def test_build_checks_its_thread_before_it_records_a_pick(self) -> None:
        build = (PLUGIN_ROOT / "skills/upshot-build/SKILL.md").read_text(encoding="utf-8")
        before_pick = build.split("\n## 1. Choose the slices\n", 1)[0]
        self.assertIn("**Check which thread this is.**", before_pick)
        check = before_pick.split("**Check which thread this is.**", 1)[1].split("**Check the installed guidance.**", 1)[0]
        self.assertIn("](../upshot-plan/planning-with-plans.md#6-hand-off-to-a-build)", check)
        # The entry skill is loaded again after every compaction, so its row carries the rule too.
        start = (PLUGIN_ROOT / "skills/upshot-start/SKILL.md").read_text(encoding="utf-8")
        rows = [line for line in start.splitlines() if line.startswith("|") and "](../upshot-build/SKILL.md)" in line]
        self.assertEqual(len(rows), 1)
        self.assertIn("own top-level thread", rows[0])

    def test_guidance_preflight_keeps_its_limits(self) -> None:
        path = PLUGIN_ROOT / "references/guidance-preflight.md"
        text = " ".join(path.read_text(encoding="utf-8").split())
        for rule in (
            "latest published release",
            "Never fall back to `main`",
            "record `unknown`",
            "hold only the affected action",
            "from the verified active root",
            "only while the source is at exactly the recorded commit",
            "when you cannot establish that it is equal",
            "Never run the combined mode",
        ):
            with self.subTest(rule=rule):
                self.assertIn(rule, text)
        for target in (
            "](../skills/upshot-update/SKILL.md#refresh-existing-installations)",
            "](../skills/upshot-plan/planning-with-plans.md#6-hand-off-to-a-build)",
        ):
            with self.subTest(target=target):
                self.assertIn(target, text)

    def test_each_provider_guide_covers_refresh_and_reload(self) -> None:
        for name in ("claude-code", "codex", "antigravity"):
            with self.subTest(provider=name):
                text = (PLUGIN_ROOT / f"references/providers/{name}.md").read_text(encoding="utf-8")
                section = text.split("\n## Refresh an installed plugin\n", 1)
                self.assertEqual(len(section), 2)
                self.assertIn("](../guidance-preflight.md", section[1].split("\n## ", 1)[0])

    def test_checkpoint_records_the_guidance_check(self) -> None:
        text = (PLUGIN_ROOT / "references" / "delivery-checkpoint.md").read_text(encoding="utf-8")
        template = re.search(r"```markdown\n(.*?)```", text, re.S)
        self.assertIsNotNone(template)
        self.assertIn("Guidance check:", template.group(1))

    def test_codex_manifest_points_at_the_icon(self) -> None:
        interface = self.manifest["interface"]
        self.assertEqual(interface["logo"], "./assets/icon.png")
        self.assertEqual(interface["composerIcon"], "./assets/icon-glyph.svg")
        self.assertEqual(interface["composerIconDark"], "./assets/icon-glyph-dark.svg")
        self.assertEqual(interface["brandColor"], "#16233B")
        self.assertEqual(interface["brandColorDark"], "#F6A623")
        for key in ("brandColor", "brandColorDark"):
            self.assertRegex(interface[key], r"^#[0-9A-Fa-f]{6}$")
        for key in ("logo", "logoDark", "composerIcon", "composerIconDark"):
            if key not in interface:
                continue
            with self.subTest(field=key):
                value = interface[key]
                self.assertTrue(value.startswith("./"))
                path = (PLUGIN_ROOT / value).resolve()
                self.assertTrue(path.is_relative_to(PLUGIN_ROOT.resolve()))
                self.assertTrue(path.is_file())
                width, height = image_size(path)
                self.assertEqual(width, height)
                self.assertGreaterEqual(width, 48)
                self.assertLessEqual(path.stat().st_size, 5 * 1024 * 1024)

    def test_codex_listing_text_fits_the_directory_limits(self) -> None:
        interface = self.manifest["interface"]
        self.assertLessEqual(len(interface["displayName"]), 30)
        self.assertEqual(interface["shortDescription"], "Plan, build, deliver green PRs")
        self.assertLessEqual(len(interface["shortDescription"]), 30)
        self.assertLessEqual(len(interface["longDescription"]), 4000)
        self.assertLessEqual(len(interface["developerName"]), 80)
        prompts = interface["defaultPrompt"]
        self.assertLessEqual(len(prompts), 3)
        self.assertEqual(len(set(prompts)), len(prompts))
        for prompt in prompts:
            self.assertIsInstance(prompt, str)
            self.assertLessEqual(len(prompt), 128)

    def test_claude_manifest_points_at_the_icon(self) -> None:
        manifest = json.loads(CLAUDE_MANIFEST_PATH.read_text(encoding="utf-8"))
        self.assertEqual(manifest["icon"], "./assets/icon.png")
        path = (PLUGIN_ROOT / manifest["icon"]).resolve()
        self.assertTrue(path.is_relative_to(PLUGIN_ROOT.resolve()))
        self.assertTrue(path.is_file())
        width, height = image_size(path)
        self.assertEqual(width, height)
        marketplace = json.loads(CLAUDE_MARKETPLACE_PATH.read_text(encoding="utf-8"))
        for entry in marketplace["plugins"]:
            self.assertNotIn("icon", entry)  # the directory reads it only from plugin.json

    def test_manifests_name_the_plugin_and_its_repository(self) -> None:
        repository = "https://github.com/octadecimal/upshot"
        claude = json.loads(CLAUDE_MANIFEST_PATH.read_text(encoding="utf-8"))
        self.assertEqual(claude["displayName"], "Upshot")
        self.assertEqual(claude["homepage"], repository)
        self.assertEqual(claude["repository"], repository)
        self.assertEqual(self.manifest["repository"], repository)
        interface = self.manifest["interface"]
        self.assertEqual(interface["displayName"], "Upshot")
        self.assertEqual(interface["websiteURL"], repository)
        self.assertEqual(interface["supportURL"], repository + "/issues")
        self.assertEqual(interface["capabilities"], [])
        # The Codex listing links the two pages at the root. The Claude manifest names neither, and no network.
        for key, page in (("privacyPolicyURL", "PRIVACY.md"), ("termsOfServiceURL", "TERMS.md")):
            value = interface.get(key)
            self.assertEqual(value, f"{repository}/blob/main/{page}")
            self.assertTrue(value.startswith("https://"))
            self.assertLessEqual(len(value), 1024)
        for key in ("privacyPolicyUrl", "termsOfServiceUrl", "network"):
            self.assertNotIn(key, claude)
        # A skills-only Codex submission declares no hook, app, or MCP server.
        for key in ("hooks", "apps", "mcpServers", "extensions"):
            self.assertNotIn(key, self.manifest)
        for name in (".mcp.json", "mcp.json", ".app.json"):
            self.assertFalse((PLUGIN_ROOT / name).exists(), name)

    def test_javascript_files_are_scripts_loaders_builds_or_fixtures(self) -> None:
        paths = tracked_files(PLUGIN_ROOT)
        unexpected = []
        for name in paths:
            if not name.endswith((".js", ".mjs", ".cjs")):
                continue
            if name.startswith(("dist/", "tests/fixtures/")):
                continue
            if name in {
                "scripts/activity-hook-core.cjs",
                "scripts/antigravity-activity-hook.cjs",
                "scripts/claude-activity-hook.cjs",
                "scripts/claude-session-start.cjs",
                "scripts/codex-activity-hook.cjs",
            }:
                continue
            if re.fullmatch(r"skills/[^/]+/scripts/[^/]+\.(?:js|mjs|cjs)", name):
                continue
            if name in {"tools/upshot.mjs", "site/app.js"}:
                # site/app.js runs only on the independent marketing site.
                continue
            if re.fullmatch(r"tools/(?:dashboard|plans|routing)/[a-z0-9-]+\.mjs", name) and re.fullmatch(
                r'export \{ [$A-Za-z_][$A-Za-z_0-9]*(?: as [$A-Za-z_][$A-Za-z_0-9]*)?(?:, [$A-Za-z_][$A-Za-z_0-9]*(?: as [$A-Za-z_][$A-Za-z_0-9]*)?)* \} '
                r'from "\.\./\.\./dist/[a-z0-9-]+\.mjs(?:\?installed)?";[ \t]*(?:\r?\n)?',
                tracked_text(name, PLUGIN_ROOT),
            ):
                continue
            unexpected.append(name)
        self.assertEqual(unexpected, [])

    def test_javascript_guard_refuses_application_code_in_a_loader_or_hook_path(self) -> None:
        examples = {
            "tools/routing/fake.mjs": 'export {\ncall()\n } from "../../dist/cli.mjs";\n',
            "scripts/sub/my-hook-app.cjs": "console.log('application')\n",
        }
        for path, source in examples.items():
            with self.subTest(path=path), patch(__name__ + ".tracked_files", return_value=[path]), patch(
                __name__ + ".tracked_text", return_value=source
            ), self.assertRaisesRegex(AssertionError, re.escape(path)):
                self.test_javascript_files_are_scripts_loaders_builds_or_fixtures()

    def test_tracked_files_fit_the_directory_limits(self) -> None:
        # Anthropic's pre-submission checklist: 512 files or fewer, each file that is not an image
        # or a font under 256 KiB, and a README of at least 40 words outside code blocks. The user chose
        # on Dec 19, 2026 to go past 512 files, so FILE_BUDGET holds the count to the user's own limit.
        names = tracked_files(PLUGIN_ROOT)
        sizes = {name: (PLUGIN_ROOT / name).stat().st_size for name in names if (PLUGIN_ROOT / name).is_file()}
        self.assertEqual(budget_problems(names, sizes), [])
        self.assertEqual([name for name in names if PurePosixPath(name).suffix.lower() == ".zip"], [])
        self.assertIn("*.zip", (PLUGIN_ROOT / ".gitignore").read_text(encoding="utf-8").splitlines())
        readme = prose_markdown((PLUGIN_ROOT / "README.md").read_text(encoding="utf-8"))
        self.assertGreaterEqual(len(readme.split()), 40)
        attributes = (PLUGIN_ROOT / ".gitattributes").read_text(encoding="utf-8")
        self.assertNotIn("export-ignore", attributes)
        self.assertNotIn("export-subst", attributes)

    def test_readme_catalog_matches_package(self) -> None:
        readme = (PLUGIN_ROOT / "README.md").read_text(encoding="utf-8")
        skills_root = PLUGIN_ROOT / self.manifest["skills"]
        installed = {path.parent.name for path in skills_root.glob("*/SKILL.md")}
        self.assertEqual(readme_catalog_problems(readme, self.manifest["version"], installed), [])
        self.assertTrue((PLUGIN_ROOT / "assets" / "icon.svg").is_file())

    def test_readme_catalog_rejects_inventory_count_and_link_errors(self) -> None:
        groups = (
            ("Explore and plan", ("start", "brainstorm", "plan", "task-plan")),
            ("Build and coordinate", ("build", "tasks", "parallel", "worktrees")),
            ("Test and deliver", ("tdd", "debug", "review", "verify", "deliver")),
            ("Set up and extend", ("init", "update", "author-skills")),
        )
        sections = [f"{README_HEADING}\n\n## All 16 skills"]
        for title, names in groups:
            rows = [f"- [`upshot-{name}`](skills/upshot-{name}/SKILL.md) — Example" for name in names]
            sections.append(f"<details>\n<summary>{title} · {len(names)}</summary>\n\n" + "\n".join(rows) + "\n\n</details>")
        current = "\n\n".join(sections)
        brainstorm = "[`upshot-brainstorm`](skills/upshot-brainstorm/SKILL.md)"
        installed = {f"upshot-{name}" for _, names in groups for name in names}
        older = installed - {"upshot-brainstorm"}
        self.assertEqual(readme_catalog_problems(current, EXPECTED_VERSION, installed), [])
        for version, skills, catalog in (
            ("2.0.0", older, current.replace(brainstorm, "`upshot-brainstorm`")),
            (EXPECTED_VERSION, older, current),
            (EXPECTED_VERSION, installed | {"upshot-extra"}, current),
            (EXPECTED_VERSION, installed, current.replace(brainstorm, "`upshot-brainstorm`")),
            (EXPECTED_VERSION, installed, current.replace("All 16 skills", "All 15 skills")),
            (EXPECTED_VERSION, installed, current.replace('alt="Upshot"', 'alt="Upshot 3.0"')),
            (EXPECTED_VERSION, installed, current.replace(README_HEADING, '<img src="assets/icon.svg">\n\n# Upshot')),
            (EXPECTED_VERSION, installed, current.replace('<h1 align="center">', '<h1>')),
            (EXPECTED_VERSION, installed, current.replace("prefers-color-scheme: dark", "prefers-color-scheme: light")),
            (EXPECTED_VERSION, installed, current.replace("upshot-light.png", "upshot-dark.png")),
            (EXPECTED_VERSION, installed, current.replace("Build and coordinate · 4", "Build and coordinate · 5")),
            (EXPECTED_VERSION, installed, current.replace("upshot-plan", "upshot-start")),
            (EXPECTED_VERSION, installed, current.replace("upshot-plan", "upshot-extra")),
            (EXPECTED_VERSION, installed, current.replace("- [`upshot-start`]", "* `upshot-extra`\n- [`upshot-start`]", 1)),
            (EXPECTED_VERSION, installed, current.replace("skills/upshot-plan/SKILL.md", "skills/upshot-plan/missing.md")),
        ):
            with self.subTest(version=version, skills=skills, catalog=catalog):
                self.assertTrue(readme_catalog_problems(catalog, version, skills))

    def test_the_budget_check_fails_past_each_limit(self) -> None:
        def files(folder: str, count: int) -> list[str]:
            return [f"{folder}{number}.txt" for number in range(count)]

        self.assertEqual(budget_problems(files("dist/", 41), {}), ["dist/ holds 41 files, and the limit is 40"])
        limit = 256 * 1024
        self.assertEqual(budget_problems([], {"dist/x.mjs": limit - 1, "assets/x.png": limit, **dict.fromkeys(LARGE_FILES, limit)}), [])
        self.assertEqual(budget_problems([], {"dist/x.mjs": limit}), ["dist/x.mjs is 256 KiB or more"])
        self.assertEqual(budget_problems([], {MACHINES_BUNDLE: 270 * 1024}), [])
        self.assertEqual(budget_problems([], {MACHINES_BUNDLE: 270 * 1024 + 1}), ["dist/machines.mjs exceeds 270 KiB"])

    def test_app_and_dist_have_lf_line_endings(self) -> None:
        for name in ("app/package.json", "app/client/main.tsx", "dist/command.mjs", "dist/client/index.css", "dist/build.json"):
            with self.subTest(name=name):
                shown = subprocess.run(["git", "check-attr", "eol", "--", name], cwd=PLUGIN_ROOT, check=True, capture_output=True, text=True).stdout
                self.assertEqual(shown.strip(), f"{name}: eol: lf")

    def test_install_guide_states_the_package_version_and_skill_count(self) -> None:
        guide = (PLUGIN_ROOT / "docs" / "install.md").read_text(encoding="utf-8")
        counts = re.findall(r"\b(\d+) (?:Upshot |`upshot:` )?skills\b", guide)
        self.assertEqual(set(counts), {str(len(EXPECTED_SKILLS))})
        versions = set(re.findall(r"\b[Vv]ersion (\d+\.\d+\.\d+)", guide)) | set(re.findall(r"upshot-(?:codex-)?(\d+\.\d+\.\d+)\.zip", guide))
        self.assertLessEqual(versions, {EXPECTED_VERSION})
        self.assertIn(f"upshot-codex-{EXPECTED_VERSION}.zip", guide)

    def test_each_page_a_manifest_links_is_tracked_at_the_root(self) -> None:
        interface = self.manifest["interface"]
        tracked = set(tracked_files(PLUGIN_ROOT))
        for key in ("privacyPolicyURL", "termsOfServiceURL"):
            with self.subTest(field=key):
                value = interface.get(key)
                self.assertIsInstance(value, str, "the Codex manifest does not link the page")
                name = value.partition("/blob/main/")[2]
                self.assertTrue(name)
                self.assertNotIn("/", name)
                self.assertIn(name, tracked)
                text = (PLUGIN_ROOT / name).read_text(encoding="utf-8")
                self.assertTrue(text.strip())
                self.assertTrue(text.startswith("# "), "the page starts with a heading")

    def test_the_codex_zip_holds_no_hook_and_every_tracked_file_but_excluded(self) -> None:
        files = read_codex_zip(codex_zip_command())
        self.assertGreater(len(files), 100)
        self.assertEqual(codex_zip_problems(files, tracked_files(PLUGIN_ROOT)), [])

    def test_the_codex_zip_check_fails_each_way_a_zip_can_be_wrong(self) -> None:
        command = codex_zip_command()
        real = read_codex_zip(command)
        tracked = tracked_files(PLUGIN_ROOT)
        manifest = json.loads(real[".codex-plugin/plugin.json"])

        def with_manifest(edit: Callable[[dict], None]) -> dict[str, bytes]:
            doctored = json.loads(json.dumps(manifest))
            edit(doctored)
            return {**real, ".codex-plugin/plugin.json": json.dumps(doctored).encode("utf-8")}

        def must_fail(files: dict[str, bytes], *named: str) -> None:
            problems = codex_zip_problems(files, tracked)
            self.assertTrue(problems)
            for text in named:
                self.assertTrue(any(text in problem for problem in problems), f"{text} is not named in {problems}")

        cases: dict[str, tuple[dict[str, bytes], tuple[str, ...]]] = {}
        for name in (
            "hooks.json", "hooks/hooks.json", "skills/x/hooks/run.sh", ".app.json", "mcp.json", ".mcp.json", "plugin.json",
            "scripts/claude-session-start.cjs", "scripts/claude-activity-hook.cjs",
            "scripts/antigravity-activity-hook.cjs", "scripts/codex-activity-hook.cjs", "scripts/activity-hook-core.cjs",
            "app/tests/installed/claude-activity-hook.test.mts", "app/tests/installed/antigravity-activity-hook.test.mts", "app/tests/installed/codex-activity-hook.test.mts",
            ".claude-plugin/plugin.json", "docs/hooks.json",
        ):
            cases[f"adds {name}"] = ({**real, name: b"{}"}, (name,))
        for key in ("hooks", "apps", "mcpServers", "extensions"):
            cases[f"declares {key}"] = (with_manifest(lambda m, key=key: m.__setitem__(key, {})), (key,))
        cases["skills folder with no skill"] = (with_manifest(lambda m: m.__setitem__("skills", "./nowhere/")), ("nowhere",))
        cases["a skill without its document"] = ({k: v for k, v in real.items() if k != "skills/upshot-plan/SKILL.md"}, ("upshot-plan",))
        cases["manifest missing"] = ({k: v for k, v in real.items() if k != ".codex-plugin/plugin.json"}, (".codex-plugin/plugin.json",))
        cases["manifest not JSON"] = ({**real, ".codex-plugin/plugin.json": b"{"}, (".codex-plugin/plugin.json",))
        for key in ("logo", "composerIcon", "composerIconDark"):
            icon = manifest["interface"][key].removeprefix("./")
            cases[f"icon {key} missing"] = ({k: v for k, v in real.items() if k != icon}, (icon,))
        for name in CODEX_ZIP_REQUIRED:
            cases[f"{name} missing"] = ({k: v for k, v in real.items() if k != name}, (name,))
        cases["link to the Claude manifest"] = (
            {**real, "docs/install.md": real["docs/install.md"] + b"\n[x](../.claude-plugin/plugin.json)\n"},
            ("docs/install.md", ".claude-plugin"),
        )
        cases["link to the Claude folder"] = (
            {**real, "docs/install.md": real["docs/install.md"] + b"\n[x](../.claude-plugin)\n"}, ("docs/install.md",),
        )
        cases["adds a source file of the app"] = ({**real, "app/package.json": b"{}"}, ("app/package.json",))
        cases["link to the app's source"] = (
            {**real, "README.md": real["README.md"] + b"\n[x](app/package.json) [y](app)\n"}, ("links app/package.json", "links app,"),
        )
        cases["link to the Claude hook"] = (
            {**real, "README.md": real["README.md"] + b"\n[x](scripts/claude-session-start.cjs)\n"},
            ("README.md", "scripts/claude-session-start.cjs"),
        )
        cases["reference-style link to the Claude hook"] = (
            {**real, "README.md": real["README.md"] + b"\n[hook][h]\n\n[h]: scripts/claude-session-start.cjs\n"},
            ("README.md", "scripts/claude-session-start.cjs"),
        )
        cases["angle-bracket definition of the Claude manifest"] = (
            {**real, "docs/install.md": real["docs/install.md"] + b"\n[hook][h]\n\n   [h]: <../.claude-plugin/plugin.json> 'x'\n"},
            ("docs/install.md", ".claude-plugin"),
        )
        cases["angle-bracket inline link to the Claude hook"] = (
            {**real, "README.md": real["README.md"] + b"\n[hook](<scripts/claude-session-start.cjs>)\n"},
            ("README.md", "scripts/claude-session-start.cjs"),
        )
        cases["HTML link to the Claude hook"] = (
            {**real, "README.md": real["README.md"] + b'\n<a href="scripts/claude-session-start.cjs">hook</a>\n'},
            ("README.md", "scripts/claude-session-start.cjs"),
        )
        cases["link to the Claude hook's test"] = (
            {**real, "README.md": real["README.md"] + b"\n[t](app/tests/installed/claude-session-start.test.mts)\n"},
            ("README.md", "app/tests/installed/claude-session-start.test.mts"),
        )
        cases["link to the Claude activity hook"] = (
            {**real, "README.md": real["README.md"] + b"\n[a](scripts/claude-activity-hook.cjs)\n"},
            ("README.md", "scripts/claude-activity-hook.cjs"),
        )
        cases["link to the Claude activity hook's test"] = (
            {**real, "README.md": real["README.md"] + b"\n[at](app/tests/installed/claude-activity-hook.test.mts)\n"},
            ("README.md", "app/tests/installed/claude-activity-hook.test.mts"),
        )
        cases["link to root hooks.json"] = (
            {**real, "README.md": real["README.md"] + b"\n[h](hooks.json)\n"},
            ("README.md", "hooks.json"),
        )
        cases["link to the Antigravity activity hook"] = (
            {**real, "README.md": real["README.md"] + b"\n[ag](scripts/antigravity-activity-hook.cjs)\n"},
            ("README.md", "scripts/antigravity-activity-hook.cjs"),
        )
        cases["link to the Antigravity activity hook's test"] = (
            {**real, "README.md": real["README.md"] + b"\n[agt](app/tests/installed/antigravity-activity-hook.test.mts)\n"},
            ("README.md", "app/tests/installed/antigravity-activity-hook.test.mts"),
        )
        cases["link to the Codex activity hook"] = (
            {**real, "README.md": real["README.md"] + b"\n[ca](scripts/codex-activity-hook.cjs)\n"},
            ("README.md", "scripts/codex-activity-hook.cjs"),
        )
        cases["link to the Codex activity hook's test"] = (
            {**real, "README.md": real["README.md"] + b"\n[cat](app/tests/installed/codex-activity-hook.test.mts)\n"},
            ("README.md", "app/tests/installed/codex-activity-hook.test.mts"),
        )
        # A link inside a fenced block, an address on another site, and an autolink are not local links.
        harmless = (
            b"\n```md\n[hook](scripts/claude-session-start.cjs)\n[h]: .claude-plugin/plugin.json\n```\n"
            b"[x][e]\n\n[e]: https://example.com/.claude-plugin/x\n<https://example.com/.claude-plugin/y>\n"
        )
        self.assertEqual(codex_zip_problems({**real, "README.md": real["README.md"] + harmless}, tracked), [])
        for label, (files, named) in cases.items():
            with self.subTest(case=label):
                must_fail(files, *named)

        built = {
            "the app's source is not left out": ([a for a in command if a != ":!app"], "app/"),
            "the Claude folder is not left out": ([a for a in command if a != "':!.claude-plugin'" and a != ":!.claude-plugin"], ".claude-plugin"),
            "hooks.json is not left out": ([a for a in command if a != "':!hooks.json'" and a != ":!hooks.json"], "hooks.json"),
            "the Claude activity hook is not left out": (
                [a for a in command if a != "':!scripts/claude-activity-hook.cjs'" and a != ":!scripts/claude-activity-hook.cjs"],
                "scripts/claude-activity-hook.cjs",
            ),
            "the Antigravity activity hook is not left out": (
                [a for a in command if a != "':!scripts/antigravity-activity-hook.cjs'" and a != ":!scripts/antigravity-activity-hook.cjs"],
                "scripts/antigravity-activity-hook.cjs",
            ),
            "the Codex activity hook is not left out": (
                [a for a in command if a != "':!scripts/codex-activity-hook.cjs'" and a != ":!scripts/codex-activity-hook.cjs"],
                "scripts/codex-activity-hook.cjs",
            ),
            "a folder too many is left out": ([*command, ":!docs"], "docs/"),
        }
        for label, (edited, named) in built.items():
            with self.subTest(case=label):
                self.assertNotEqual(edited, command)
                must_fail(read_codex_zip(edited), named)

        for label, edited in {
            "wrong output name": [a.replace("upshot-codex-", "other-") for a in command],
            "no tag": [a for a in command if a != "<tag>"],
            "two tags": [*command, "<tag>"],
            "not a ZIP": [a.replace("--format=zip", "--format=tar") for a in command],
        }.items():
            with self.subTest(case=label), tempfile.TemporaryDirectory() as folder:
                with self.assertRaises(AssertionError):
                    build_codex_zip(edited, Path(folder))

    def test_manifest_descriptions_name_the_plan_workflow(self) -> None:
        claude = json.loads(CLAUDE_MANIFEST_PATH.read_text(encoding="utf-8"))
        marketplace = json.loads(CLAUDE_MARKETPLACE_PATH.read_text(encoding="utf-8"))
        texts = {
            "codex description": self.manifest["description"],
            "codex longDescription": self.manifest["interface"]["longDescription"],
            "claude description": claude["description"],
            "marketplace description": marketplace["plugins"][0]["description"],
        }
        for label, text in texts.items():
            with self.subTest(text=label):
                self.assertIn("slice", text.lower())

    def test_no_tracked_file_outside_the_plans_names_the_diagram_program(self) -> None:
        names = [name for name in tracked_files(PLUGIN_ROOT) if not name.startswith(PLANS_FOLDER)]
        self.assertGreater(len(names), 100)
        self.assertEqual(diagram_program_hits({name: tracked_text(name, PLUGIN_ROOT) for name in names}), [])

    def test_diagram_program_check_fails_on_the_name_and_on_a_dot_fence(self) -> None:
        name = "graph" + "viz"
        for text in (name, name.upper(), name.capitalize(), "Graph" + "VIZ", f"Install {name}.", f"x{name}x"):
            with self.subTest(text=text):
                self.assertEqual(diagram_program_hits({"x.md": text}), ["x.md: the text names the diagram program"])
        self.assertEqual(diagram_program_hits({f"{name}.md": "x"}), [f"{name}.md: the path names the diagram program"])
        fence = "`" * 3 + "dot"
        for text in (f"{fence}\na -> b\n```", f"   {fence}\n", f"\t{fence} title\n", "~~~dot\n", "~" * 4 + "DOT\n", "`" * 4 + "dot\n"):
            with self.subTest(text=text):
                self.assertEqual(diagram_program_hits({"x.md": text}), ["x.md: the text has a dot fenced block"])
        for text in ("a dot, a hyphen", "```mermaid\nflowchart LR\n```", "```dotnet\n```", "```text\ndot\n```", "a ```dot``` span"):
            with self.subTest(text=text):
                self.assertEqual(diagram_program_hits({"x.md": text}), [])
        self.assertEqual(diagram_program_hits({"docs/plans/x.md": f"{name}\n{fence}\n"}), [])

    def test_requirements_section_states_the_versions_the_package_and_workflow_use(self) -> None:
        readme = (PLUGIN_ROOT / "README.md").read_text(encoding="utf-8")
        self.assertEqual(sum(h == (2, "Requirements") for _, _, _, h in markdown_lines(readme)), 1)
        inside = section_lines(readme, "Requirements")
        section = "\n".join(line for number, line, _, _ in markdown_lines(readme) if number in inside)
        node, python = set(re.findall(r"Node\.js (\d+)", section)), set(re.findall(r"Python (\d+\.\d+)", section))
        self.assertEqual(len(node), 1, f"the section must state one Node.js version, not {sorted(node)}")
        self.assertEqual(len(python), 1, f"the section must state one Python version, not {sorted(python)}")
        (node,), (python,) = node, python
        workflow = (PLUGIN_ROOT / ".github" / "workflows" / "validate.yml").read_text(encoding="utf-8")
        package = json.loads((PLUGIN_ROOT / "package.json").read_text(encoding="utf-8"))
        self.assertEqual(package["engines"]["node"], f">={node}")
        self.assertEqual(set(re.findall(r'node-version: "(\d+)"', workflow)), {node})
        self.assertEqual(set(re.findall(r'python-version: "(\d+\.\d+)"', workflow)), {python})
        self.assertEqual(out_of_box.LOWEST_NODE, int(node))
        self.assertEqual(out_of_box.LOWEST_PYTHON, tuple(int(part) for part in python.split(".")))

    def test_built_with_upshot_badges_are_plain_svg_files(self) -> None:
        badges = (
            ("assets/badges/built-with-upshot-pill.svg", (158, 32)),
            ("assets/badges/built-with-upshot-split.svg", (246, 36)),
            ("assets/badges/built-with-upshot-card.svg", (224, 46)),
            ("assets/badges/built-with-upshot-light.svg", (274, 32)),
        )
        doc = (PLUGIN_ROOT / "docs" / "badges.md").read_text(encoding="utf-8")
        pages_workflow = (PLUGIN_ROOT / ".github" / "workflows" / "pages.yml").read_text(encoding="utf-8")
        self.assertIn("assets/badges/*.svg", pages_workflow)
        for rel, size in badges:
            with self.subTest(badge=rel):
                path = PLUGIN_ROOT / rel
                self.assertTrue(path.is_file(), rel)
                text = path.read_text(encoding="utf-8")
                self.assertEqual(image_size(path), size)
                self.assertIn("Built with", text)
                self.assertIn("Upshot", text)
                plain = re.sub(r'(?:fill|clip-path)="url\(#[\w-]+\)"', "", text)
                self.assertNotRegex(plain, r"(?i)<script|<foreignObject|<image|<use|<style|\bon\w+=|javascript:|@import|url\(")
                self.assertEqual(re.findall(r"""(?:href|src)=|https?://[^"'\s]+""", text), ["http://www.w3.org/2000/svg"])
                self.assertIn(f"../{rel}", doc)


if __name__ == "__main__":
    unittest.main()
