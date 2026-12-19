"""Run every helper the plugin ships with only Node.js, Python, and Git reachable.

    python tests/out_of_box.py [--strict]

The run builds a search path that holds only those three programs and starts each helper with it,
so a helper that needs anything else fails. It also reads each helper's source and fails when the
helper imports a package that is not built in, or starts a program other than Git, the interpreter
it runs on, or (for the preview server) the system's browser opener. It also fails when a helper loads a module
that reaches a network, makes a request its table entry does not allow, or opens a socket to any address but its page's own.

With `--strict`, the run also needs the lowest supported Node.js and Python versions and an
interpreter that holds no Python package but the installer. The CI does this before any
`pip install`. Without it, the run suits a developer's machine, which holds more.

It also checks the built files in `dist/`, which may hold reviewed, bundled packages: each must match
the build record, load only built-in modules and files beside it, and run from a copy of every host's
layout.

This file imports only the Python standard library: it runs before any package is installed.
"""
from __future__ import annotations

import ast
import importlib.metadata
import json
import os
import re
import shlex
import shutil
import subprocess
import sys
import tempfile
import threading
import urllib.parse
import urllib.request
from collections.abc import Callable, Iterable, Mapping
from dataclasses import dataclass
from pathlib import Path, PurePosixPath

import built_files

ROOT = Path(__file__).resolve().parents[1]
LOWEST_NODE = 24
LOWEST_PYTHON = (3, 12)
INSTALLER_PACKAGES = {"pip"}
TIMEOUT = 300
WINDOWS = sys.platform == "win32"
# The interpreter file this script runs from. In a virtual environment on Windows that is a launcher
# in the environment's own folder, so the real interpreter is the one it was made from.
REAL_PYTHON = Path((getattr(sys, "_base_executable", "") if WINDOWS else "") or sys.executable)

STEPS = ("preview", "plan tools", "hook", "python helpers", "capacity", "local learning", "assignment selection")


@dataclass(frozen=True)
class Helper:
    """How a helper file is run, and what it is declared to start."""

    step: str
    caller_command: bool = False  # starts a command its caller passes as arguments
    browser_opener: bool = False  # starts the system's browser opener
    # None: the file may not load node:http. A number: it may, and must make exactly that many requests.
    http_requests: int | None = None
    page_socket: bool = False  # opens one WebSocket to the page's own address


HELPERS: dict[str, Helper] = {
    "skills/upshot-plan/scripts/server.cjs": Helper("preview", browser_opener=True, http_requests=0),
    "skills/upshot-plan/scripts/start-server.cjs": Helper("preview", browser_opener=True, http_requests=1),
    "skills/upshot-plan/scripts/helper.js": Helper("preview", page_socket=True),
    "skills/upshot-plan/scripts/frame-template.html": Helper("preview"),
    "tools/upshot.mjs": Helper("plan tools"),
    "tools/dashboard/api.mjs": Helper("plan tools"),
    "tools/dashboard/build-hash.cjs": Helper("plan tools"),
    "tools/dashboard/capacity-store.mjs": Helper("plan tools"),
    "tools/dashboard/cli.mjs": Helper("plan tools"),
    "tools/dashboard/codex-capacity.mjs": Helper("plan tools"),
    "tools/dashboard/codex-hooks.mjs": Helper("plan tools"),
    "tools/dashboard/hooks-config.mjs": Helper("plan tools"),
    "tools/dashboard/launcher.mjs": Helper("plan tools"),
    "tools/dashboard/observations.mjs": Helper("plan tools"),
    "tools/dashboard/plan-history.mjs": Helper("plan tools"),
    "tools/dashboard/plan-source.mjs": Helper("plan tools"),
    "tools/dashboard/registry.mjs": Helper("plan tools"),
    "tools/dashboard/snapshot.mjs": Helper("plan tools"),
    "tools/dashboard/stage.mjs": Helper("plan tools"),
    "tools/dashboard/t3-reconciliation.mjs": Helper("plan tools"),
    "tools/dashboard/ui-prefs.mjs": Helper("plan tools"),
    "tools/dashboard/worktrees.mjs": Helper("plan tools"),
    "tools/dashboard/slice-browser.mjs": Helper("plan tools"),
    "tools/dashboard/slice-browser.html": Helper("plan tools"),
    "tools/plans/cli.mjs": Helper("plan tools"),
    "tools/plans/plan-queries.mjs": Helper("plan tools"),
    "tools/plans/plan-status.mjs": Helper("plan tools"),
    "tools/routing/capacity.mjs": Helper("capacity"),
    "scripts/claude-session-start.cjs": Helper("hook"),
    "scripts/claude-activity-hook.cjs": Helper("hook"),
    "scripts/antigravity-activity-hook.cjs": Helper("hook"),
    "scripts/codex-activity-hook.cjs": Helper("hook"),
    "scripts/activity-hook-core.cjs": Helper("hook"),
    "scripts/portable_handoff.py": Helper("python helpers"),
    "skills/upshot-tasks/scripts/task_workspace.py": Helper("python helpers"),
    "skills/upshot-tasks/scripts/task_brief.py": Helper("python helpers"),
    "skills/upshot-tasks/scripts/review_package.py": Helper("python helpers"),
    "skills/upshot-debug/scripts/find_test_polluter.py": Helper("python helpers", caller_command=True),
    "tools/routing/learning.mjs": Helper("local learning"),
    "tools/routing/learning-cli.mjs": Helper("local learning"),
    "tools/routing/selector.mjs": Helper("assignment selection"),
    "tools/routing/codex-evidence.mjs": Helper("assignment selection"),
    "tools/routing/profiles.mjs": Helper("assignment selection"),
    "tools/routing/claude-evidence.mjs": Helper("assignment selection"),
    "tools/routing/antigravity-evidence.mjs": Helper("assignment selection"),
    "tools/routing/preferences.mjs": Helper("assignment selection"),
    "tools/routing/assignments.mjs": Helper("assignment selection"),
    "tools/routing/recovery.mjs": Helper("assignment selection"),
}

# Every program the narrow search path may reach, by the install that brings it. Names are compared
# in lower case, without the extension.
ALLOWED_WINDOWS = {
    "Node.js": {"node", "npm", "npx", "corepack", "nodevars", "install_tools"},
    "Python": {"python", "pythonw", "python3"},
    "Git": {
        "git", "gitk", "git-gui", "git-lfs", "git-receive-pack", "git-upload-pack", "git-upload-archive",
        "scalar", "tig", "start-ssh-agent", "start-ssh-pageant",
    },
}
# A Python install's own files: a copy named for its version, such as python3.12, and the installer
# that a CI runner's tool cache keeps beside the install it made, such as python-3.12.10-amd64.
PYTHON_OWN = re.compile(r"python3\.\d+|python-3\.\d+\.\d+-\w+")
# The narrow folder holds one link for each program the run chose, so that is all it may hold.
ALLOWED_POSIX = {"node": "Node.js", "git": "Git", "python": "Python", "python3": "Python"}
CANARIES = ("gh", "curl", "tar")
WINDOWS_NOTE = (
    "When Python starts a program, Windows also searches its own system folders whatever PATH holds. Node.js "
    "searches PATH alone. So on Windows the source checks, not the search path, are what stop a Python helper "
    "from starting a system program."
)
MISSING_PROGRAM = "upshot-missing-program"

# ---- The source checks -----------------------------------------------------------------------------


def helper_files(root: Path) -> list[str]:
    """Every helper file as a relative POSIX path: under skills/*/scripts, scripts, and tools."""
    paths = [*root.glob("skills/*/scripts/**/*"), *(root / "scripts").rglob("*"), *(root / "tools").rglob("*")]
    return sorted(
        path.relative_to(root).as_posix()
        for path in paths
        if path.is_file() and "__pycache__" not in path.parts and path.suffix != ".pyc"
    )


def coverage_problems(files: Iterable[str], helpers: Mapping[str, Helper]) -> list[str]:
    """Each helper file the run leaves out, each entry with no file, and each entry with an unknown step."""
    files = list(files)
    problems = [f"{rel}: is not in the out-of-the-box run" for rel in files if rel not in helpers]
    problems += [f"{rel}: is in the out-of-the-box run but the file does not exist" for rel in helpers if rel not in files]
    problems += [
        f"{rel}: has the unknown step {helper.step!r}" for rel, helper in helpers.items() if helper.step not in STEPS
    ]
    return problems


def parse_python(rel: str, text: str) -> tuple[ast.Module | None, list[str]]:
    try:
        return ast.parse(text), []
    except SyntaxError as error:
        return None, [f"{rel}: cannot be read as Python ({error.msg}, line {error.lineno})"]


def python_import_problems(rel: str, text: str, siblings: Iterable[str]) -> list[str]:
    """Each import of something that is not built in, not a file beside the helper, and not relative."""
    tree, problems = parse_python(rel, text)
    if tree is None:
        return problems
    allowed = set(sys.stdlib_module_names) | {PurePosixPath(name).stem for name in siblings}
    names = python_names(tree)

    def check(module: str, line: int) -> None:
        top = module.split(".")[0]
        if module.startswith("."):
            return
        if top in ("webbrowser", "pty"):
            problems.append(f"{rel}:{line}: imports {top}, which starts programs")
        elif top not in allowed:
            problems.append(f"{rel}:{line}: imports {top}, which is not built into Python")

    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                check(alias.name, node.lineno)
        elif isinstance(node, ast.ImportFrom) and node.level == 0:
            check(node.module or "", node.lineno)
        elif isinstance(node, ast.Call) and is_importer(node.func, names):
            first = node.args[0] if node.args else None
            if isinstance(first, ast.Constant) and isinstance(first.value, str):
                check(first.value, node.lineno)
            else:
                problems.append(f"{rel}:{node.lineno}: imports a module by a name that is not a constant")
    called = {id(node.func) for node in ast.walk(tree) if isinstance(node, ast.Call)}
    for node in ast.walk(tree):
        if isinstance(node, (ast.Name, ast.Attribute)) and is_importer(node, names) and id(node) not in called:
            problems.append(f"{rel}:{node.lineno}: passes the function that imports by name along without calling it")
    return problems


# The functions that import a module by its name, under whatever name a helper gives them.
IMPORTERS = {"builtins.__import__", "importlib.import_module", "importlib.__import__"}


def is_importer(node: ast.AST, names: Mapping[str, str]) -> bool:
    return qualified(node, names) in IMPORTERS or isinstance(node, ast.Name) and node.id == "__import__"


def python_names(tree: ast.AST) -> dict[str, str]:
    """What each imported name stands for: `import subprocess as sp` gives sp -> subprocess."""
    names: dict[str, str] = {}
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                names[alias.asname or alias.name.split(".")[0]] = alias.name if alias.asname else alias.name.split(".")[0]
        elif isinstance(node, ast.ImportFrom) and node.level == 0:
            for alias in node.names:
                names[alias.asname or alias.name] = f"{node.module}.{alias.name}"
    return names


def qualified(node: ast.AST, names: Mapping[str, str]) -> str | None:
    """The dotted name an expression stands for when it is built from imported names, else None."""
    if isinstance(node, ast.Name):
        return names.get(node.id)
    if isinstance(node, ast.Attribute):
        base = qualified(node.value, names)
        return f"{base}.{node.attr}" if base else None
    return None


def starts_program(name: str) -> bool:
    module, _, attribute = name.partition(".")
    if module == "subprocess":
        return attribute in {"run", "Popen", "call", "check_call", "check_output", "getoutput", "getstatusoutput"}
    return module == "os" and (
        attribute in {"system", "popen", "startfile"} or attribute.startswith(("exec", "spawn", "posix_spawn"))
    )


def python_program_problems(rel: str, text: str, caller_command: bool) -> list[str]:
    """Each call that starts a program other than Git or this interpreter, or a command that is not allowed."""
    tree, problems = parse_python(rel, text)
    if tree is None:
        return problems
    names = python_names(tree)
    parents = {id(child): node for node in ast.walk(tree) for child in ast.iter_child_nodes(node)}
    called = {id(node.func) for node in ast.walk(tree) if isinstance(node, ast.Call)}
    for node in ast.walk(tree):
        found = qualified(node, names) if isinstance(node, (ast.Name, ast.Attribute)) else None
        if found == "shutil.which":
            problems.append(f"{rel}:{node.lineno}: uses shutil.which, which no helper may use to look for a program")
        elif found and starts_program(found) and id(node) not in called:
            problems.append(f"{rel}:{node.lineno}: passes {found} along without calling it")
        if not isinstance(node, ast.Call):
            continue
        found = qualified(node.func, names)
        if not found or not starts_program(found):
            continue
        scope = node
        while id(scope) in parents and not isinstance(scope, (ast.FunctionDef, ast.AsyncFunctionDef, ast.Lambda)):
            scope = parents[id(scope)]
        for problem in program_call_problems(rel, found, node, caller_command, scope, names):
            problems.append(f"{rel}:{node.lineno}: {found} {problem}")
    return problems


def program_call_problems(
    rel: str, found: str, call: ast.Call, caller_command: bool, scope: ast.AST, names: Mapping[str, str]
) -> list[str]:
    """What is wrong with a call that starts a program, as the end of a sentence that starts with its name."""
    if found.startswith("os."):
        return ["starts a program in a way no helper may use"]
    problems = []
    for keyword in call.keywords:
        if keyword.arg == "shell" and not (isinstance(keyword.value, ast.Constant) and not keyword.value.value):
            problems.append("runs a shell")
        if keyword.arg == "executable" and ast.unparse(keyword.value) != "sys.executable":
            problems.append(f"sets executable to {ast.unparse(keyword.value)}, which is not the interpreter")
    argument = call.args[0] if call.args else next((k.value for k in call.keywords if k.arg == "args"), None)
    if isinstance(argument, (ast.List, ast.Tuple)) and argument.elts:
        first = argument.elts[0]
        if isinstance(first, ast.Constant) and isinstance(first.value, str):
            if first.value != "git":
                problems.append(f"starts the program {first.value!r}, which is not allowed")
            return problems
        if ast.unparse(first) == "sys.executable":
            return problems + interpreter_code_problems(rel, argument.elts)
    if isinstance(argument, ast.Constant):
        problems.append(f"starts the command {argument.value!r}, which is not allowed")
    elif not (caller_command and argument is not None and from_arguments(argument, scope, names, set())):
        problems.append(
            "starts a command that does not come from the helper's own arguments"
            if caller_command else "starts a command built while running"
        )
    return problems


def interpreter_code_problems(rel: str, elements: list[ast.expr]) -> list[str]:
    """The problems in the code or module a helper gives the interpreter it starts with `-c` or `-m`."""
    for index, element in enumerate(elements):
        if not (isinstance(element, ast.Constant) and element.value in ("-c", "-m")):
            continue
        following = elements[index + 1] if index + 1 < len(elements) else None
        if not (isinstance(following, ast.Constant) and isinstance(following.value, str)):
            return [f"runs the interpreter with {element.value} and something that is not a constant"]
        code = following.value if element.value == "-c" else f"import {following.value}"
        inner = python_import_problems(rel, code, []) + python_program_problems(rel, code, False)
        return [f"runs code that is not allowed: {problem}" for problem in inner]
    return []


def from_arguments(node: ast.AST, scope: ast.AST, names: Mapping[str, str], seen: set[str]) -> bool:
    """Whether a command is built on the helper's own arguments: `args.x`, `sys.argv`, or a name made so."""
    if isinstance(node, ast.Attribute):
        return isinstance(node.value, ast.Name) and node.value.id == "args" or qualified(node, names) == "sys.argv"
    if isinstance(node, (ast.Subscript, ast.Starred)):
        return from_arguments(node.value, scope, names, seen)
    if isinstance(node, (ast.List, ast.Tuple)):
        return bool(node.elts) and from_arguments(node.elts[0], scope, names, seen)
    if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id in ("list", "tuple"):
        return len(node.args) == 1 and from_arguments(node.args[0], scope, names, seen)
    if isinstance(node, (ast.ListComp, ast.GeneratorExp)):
        shown = node.elt.body if isinstance(node.elt, ast.IfExp) else node.elt
        shown_else = node.elt.orelse if isinstance(node.elt, ast.IfExp) else node.elt
        return (
            not isinstance(shown, ast.Constant) and not isinstance(shown_else, ast.Constant)
            and from_arguments(node.generators[0].iter, scope, names, seen)
        )
    if isinstance(node, ast.Name) and node.id not in seen:
        values = [
            assignment.value
            for assignment in ast.walk(scope)
            if isinstance(assignment, ast.Assign)
            and any(isinstance(target, ast.Name) and target.id == node.id for target in assignment.targets)
        ]
        return bool(values) and all(from_arguments(value, scope, names, seen | {node.id}) for value in values)
    return False


def blanked(piece: str, fill: str) -> str:
    """The piece with every character but a line break replaced by `fill`."""
    return re.sub(r"[^\n]", fill, piece)


def strip_javascript(text: str, keep_strings: bool) -> str:
    """The text with each comment blanked, and each string's contents too unless `keep_strings`.

    Every character keeps its place, so a position in the result is a position in the text.
    """
    out: list[str] = []
    i = 0
    while i < len(text):
        if text.startswith("//", i):
            end = text.find("\n", i)
            end = len(text) if end < 0 else end
            out.append(" " * (end - i))
            i = end
        elif text.startswith("/*", i):
            end = text.find("*/", i + 2)
            end = len(text) if end < 0 else end + 2
            out.append(blanked(text[i:end], " "))
            i = end
        elif text[i] in "'\"`":
            quote, end = text[i], i + 1
            while end < len(text) and text[end] != quote:
                end += 2 if text[end] == "\\" else 1
            closed = end < len(text)
            body = text[i + 1 : end]
            out.append(quote + (body if keep_strings else blanked(body, "_")) + (quote if closed else ""))
            i = end + 1 if closed else len(text)
        else:
            out.append(text[i])
            i += 1
    return "".join(out)


def javascript_source(rel: str, text: str) -> str:
    """The script text of a file: all of a JavaScript file, or the inside of the <script> tags of a page."""
    if not rel.endswith(".html"):
        return text
    kept = [character if character == "\n" else " " for character in text]
    for match in re.finditer(r"<script\b[^>]*>(.*?)</script>", text, re.S | re.I):
        kept[match.start(1) : match.end(1)] = text[match.start(1) : match.end(1)]
    return "".join(kept)


def line_of(text: str, position: int) -> int:
    return text.count("\n", 0, position) + 1


DYNAMIC_LOAD = re.compile(r"""(?<![\w$.])(?:require|import)\s*\(\s*(?:(['"])([^'"\n]*)\1\s*[,)])?""")
STATIC_LOAD = re.compile(r"""(?<![\w$.])(?:import|export)\b[^;'"()`]*?\bfrom\s*(['"])([^'"\n]*)\1""")
SIDE_EFFECT_LOAD = re.compile(r"""(?<![\w$.])import\s*(['"])([^'"\n]*)\1""")
NETWORK_FILE = re.compile(
    r"""<(?:script\b[^>]*\bsrc|link\b[^>]*\bhref)\s*=\s*["']?https?:""", re.I
)


def javascript_import_problems(rel: str, text: str) -> list[str]:
    """Each load of something that is not a `node:` built-in or a relative file, or of a file over the network."""
    problems = [
        f"{rel}:{line_of(text, match.start())}: loads a file over the network"
        for match in NETWORK_FILE.finditer(text)
    ]
    code = strip_javascript(javascript_source(rel, text), keep_strings=True)
    for match in DYNAMIC_LOAD.finditer(code):
        if match[2] is None:
            problems.append(f"{rel}:{line_of(code, match.start())}: loads a module by a name that is not a string")
    for pattern in (DYNAMIC_LOAD, STATIC_LOAD, SIDE_EFFECT_LOAD):
        for match in pattern.finditer(code):
            specifier = match[2]
            if specifier is not None and not specifier.startswith(("node:", "./", "../")):
                where = f"{rel}:{line_of(code, match.start())}"
                problems.append(f"{where}: loads {specifier}, which is not a node: built-in or a relative file")
    return problems


CHILD_PROCESS_LOAD = re.compile(
    r"""(?:const|let|var)\s*\{([^}]*)\}\s*=\s*require\(\s*(['"])node:child_process\2\s*\)"""
    r"""|import\s*\{([^}]*)\}\s*from\s*(['"])node:child_process\4"""
)
PLAIN_NAME = re.compile(r"[A-Za-z_$][\w$]*")
DECLARATION = re.compile(r"\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=([^;]*);")
FIRST_ARGUMENT = re.compile(r"""\s*(?:(['"])([^'"\\\n]*)\1\s*(?=[,)])|([^,()]*))""")
BROWSER_OPENERS = {"open", "xdg-open", "rundll32.exe"}
SHELL_OPTION = re.compile(r"(?<![\w$.])shell(?![\w$])")


def call_arguments(text: str, opening: int) -> str:
    """The text between a call's opening parenthesis and the one that closes it."""
    depth = 0
    for index in range(opening, len(text)):
        depth += text[index] in "([{"
        depth -= text[index] in ")]}"
        if depth == 0:
            return text[opening + 1 : index]
    return text[opening + 1 :]


def javascript_program_problems(rel: str, text: str, browser_opener: bool) -> list[str]:
    """Each use of child_process that starts anything but Git, the helper itself, or the browser opener."""
    code = strip_javascript(javascript_source(rel, text), keep_strings=True)
    bare = strip_javascript(javascript_source(rel, text), keep_strings=False)
    mentions = code.count("child_process")
    if not mentions:
        return []
    problems: list[str] = []

    def report(position: int, message: str) -> None:
        problems.append(f"{rel}:{line_of(code, position)}: {message}")

    names: set[str] = set()
    loads = list(CHILD_PROCESS_LOAD.finditer(code))
    for load in loads:
        listed = [name.strip() for name in (load[1] or load[3]).split(",") if name.strip()]
        if {"exec", "execSync"} & set(listed):
            report(load.start(), "loads exec or execSync, which always run a shell")
        if all(PLAIN_NAME.fullmatch(name) for name in listed):
            names.update(listed)
        else:
            report(load.start(), "loads child_process names under another name")
    if mentions != len(loads):
        problems.append(f"{rel}: loads child_process in a form other than plain names in braces")

    declarations = list(DECLARATION.finditer(bare))
    aliases: set[str] = set()
    allowed_spans: list[tuple[int, int]] = [load.span() for load in loads]
    grown = True
    while grown:
        grown = False
        pattern = name_pattern(names | aliases)
        for declaration in declarations:
            declared = declaration[1]
            plain = [use for use in pattern.finditer(bare, *declaration.span(2)) if not is_call(bare, use)]
            if plain and declared not in aliases:
                aliases.add(declared)
                grown = True
            if plain and declared in aliases:
                allowed_spans += [declaration.span(1), *(use.span() for use in plain)]
    for use in name_pattern(names | aliases).finditer(bare):
        if is_call(bare, use):
            opening = use.end() + bare[use.end():].index("(")
            inside = call_arguments(bare, opening)
            for option in SHELL_OPTION.finditer(inside):
                if not re.match(r"\s*:\s*false(?![\w$])", inside[option.end():]):
                    report(opening + 1 + option.start(), "sets the shell option to something other than false")
            argument = FIRST_ARGUMENT.match(code, opening + 1)
            literal, expression = argument[2] if argument[1] else None, (argument[3] or "").strip()
            if literal is not None:
                if literal != "git":
                    report(use.start(), f"starts the program {literal!r}, which is not allowed")
            elif expression == "launcher.bin" and browser_opener:
                continue
            elif expression != "process.execPath":
                report(use.start(), f"starts {expression or 'a command'}, which is built while running")
        elif not any(start <= use.start() and use.end() <= end for start, end in allowed_spans):
            report(use.start(), f"passes {use[0]} along without calling it")

    if browser_opener:
        for assignment in re.finditer(r"""\bbin\s*(?::|=(?!=))\s*([^;,}\n]*)""", code):
            value = assignment[1].strip()
            literal = re.fullmatch(r"""(['"])(.*)\1""", value)
            if not (value == "null" or literal and literal[2] in BROWSER_OPENERS):
                report(assignment.start(), f"sets bin to {value}, which is not a browser opener")
    else:
        for use in re.finditer(r"\blauncher\.bin\b", code):
            report(use.start(), "uses launcher.bin, but the file is not declared to start the browser opener")
    return problems


def name_pattern(names: Iterable[str]) -> re.Pattern[str]:
    """A bare use of one of the names: not a property of something, such as `options.execFile`."""
    return re.compile(r"(?<![\w$.])(?:" + "|".join(sorted(map(re.escape, names))) + r")(?![\w$])")


def is_call(text: str, use: re.Match[str]) -> bool:
    return text[use.end():].lstrip().startswith("(")


NETWORK_MODULES = {"https", "http2", "net", "tls", "dgram", "dns", "dns/promises", "inspector", "inspector/promises"}
HTTP_LOAD = re.compile(r"const http = require\('node:http'\);")
HTTP_USE = re.compile(r"\s*\.\s*(createServer|request)\s*\(")
FETCH_NAME = re.compile(r"(?<![\w$])fetch(?![\w$])")
GLOBAL_OBJECT_BEFORE = re.compile(r"(?<![\w$])(?:globalThis|window|self)\s*\??\.\s*$")
PAGE_REQUEST = re.compile(r"(?<![\w$])(XMLHttpRequest|EventSource|sendBeacon|importScripts|getBuiltinModule)(?![\w$])")
WEB_SOCKET_NAME = re.compile(r"(?<![\w$])WebSocket(?![\w$])")
NEW_BEFORE = re.compile(r"(?<![\w$.])new\s*$")
OPEN_AFTER = re.compile(r"\s*\.\s*OPEN(?![\w$])")
# A string used as a property key: the one way left to name these without writing the name as an identifier.
# A source check goes no further than this: a name built from pieces at run time is out of its reach.
KEYED_NAME = re.compile(r"""\[\s*(['"`])(fetch|WebSocket|getBuiltinModule)\1\s*\]""")
SOCKET_URL_FUNCTION = re.compile(r"function\s+socketUrl\s*\(\s*\)\s*\{")
PAGE_HOST = re.compile(r"window\s*\.\s*location\s*\.\s*host(?![\w$])")
STRING_LITERAL = re.compile(r"""(['"`])((?:\\.|(?!\1).)*)\1""")
# The text a function that builds the page's own address may hold as a literal: the scheme and its separator.
SOCKET_URL_LITERALS = {"", "ws://", "wss://", "http:", "https:"}


def javascript_network_problems(rel: str, text: str, helper: Helper) -> list[str]:
    """Each way a helper can reach a network: a module, a request call, or a socket to another address."""
    source = javascript_source(rel, text)
    code = strip_javascript(source, keep_strings=True)
    bare = strip_javascript(source, keep_strings=False)
    problems: list[str] = []

    def report(position: int, message: str) -> None:
        problems.append(f"{rel}:{line_of(code, position)}: {message}")

    http_loads: list[int] = []
    for pattern in (DYNAMIC_LOAD, STATIC_LOAD, SIDE_EFFECT_LOAD):
        for match in pattern.finditer(code):
            # A match whose first character is blanked in the bare text sits inside a string.
            if match[2] is None or bare[match.start()] != code[match.start()]:
                continue
            name = match[2].removeprefix("node:")
            if name in NETWORK_MODULES:
                report(match.start(), f"loads node:{name}, which reaches a network")
            elif name == "http":
                http_loads.append(match.start())

    if http_loads and helper.http_requests is None:
        for position in http_loads:
            report(position, "loads node:http, which this file is not declared to use")
    elif http_loads:
        declarations = [match for match in HTTP_LOAD.finditer(code) if bare[match.start()] == "c"]
        if len(http_loads) != 1 or len(declarations) != 1:
            report(http_loads[0], "loads node:http in a form other than `const http = require('node:http')`")
        declared = {declarations[0].start() + len("const ")} if len(declarations) == 1 else set()
        requests = 0
        for use in name_pattern(["http"]).finditer(bare):
            if use.start() in declared:
                continue
            following = HTTP_USE.match(bare, use.end())
            if following is None:
                report(use.start(), "uses http other than to create a server or make a request")
            requests += bool(following and following[1] == "request")
        if requests > helper.http_requests:
            report(http_loads[0], f"makes {requests} outbound requests, and only {helper.http_requests} is allowed")
        elif requests < helper.http_requests:
            report(http_loads[0], f"makes {requests} outbound requests, but the helper table allows {helper.http_requests}")

    for use in FETCH_NAME.finditer(bare):
        # A property of some other object, such as cache.fetch, is not the global.
        dotted = bare[: use.start()].rstrip().endswith(".")
        if not dotted or GLOBAL_OBJECT_BEFORE.search(bare[: use.start()]):
            report(use.start(), "names fetch, which reaches a network")
    for use in PAGE_REQUEST.finditer(bare):
        report(use.start(), f"names {use[1]}, which reaches a network")
    for use in KEYED_NAME.finditer(code):
        if bare[use.start()] == "[":
            report(use.start(), f"looks up {use[2]} by a string, which reaches a network or hides a module load")

    sockets: list[re.Match[str]] = []
    for use in WEB_SOCKET_NAME.finditer(bare):
        before, after = bare[: use.start()], bare[use.end():]
        if NEW_BEFORE.search(before) and after.lstrip().startswith("("):
            sockets.append(use)
        elif helper.page_socket and not before.rstrip().endswith(".") and OPEN_AFTER.match(after):
            continue
        elif helper.page_socket:
            report(use.start(), "names WebSocket other than to open the one socket or read WebSocket.OPEN")
        else:
            report(use.start(), "names WebSocket, which this file is not declared to use")
    if not helper.page_socket:
        for use in sockets:
            report(use.start(), "opens a WebSocket, which this file is not declared to do")
    elif len(sockets) != 1:
        problems.append(f"{rel}: opens {len(sockets)} WebSockets, and exactly 1 is allowed")
    else:
        opening = sockets[0].end() + bare[sockets[0].end():].index("(")
        if call_arguments(code, opening).strip() != "socketUrl()":
            report(sockets[0].start(), "opens a WebSocket to something other than socketUrl()")
        problems += socket_url_problems(rel, code, bare)
    return problems


def socket_url_problems(rel: str, code: str, bare: str) -> list[str]:
    """The function that builds the socket's address must build it from the page's own host and no other.

    The check is simple on purpose: the body must mention window.location.host, and every string
    literal in it must be a scheme, so no other host can be written into it.
    """
    start = SOCKET_URL_FUNCTION.search(bare)
    if start is None:
        return [f"{rel}: has no function socketUrl() to build the WebSocket address"]
    body = call_arguments(code, start.end() - 1)
    problems = []
    if not PAGE_HOST.search(body):
        problems.append(f"{rel}:{line_of(code, start.start())}: socketUrl() does not build the address from window.location.host")
    for literal in STRING_LITERAL.finditer(body):
        if literal[2] not in SOCKET_URL_LITERALS:
            problems.append(f"{rel}:{line_of(code, start.start())}: socketUrl() holds the literal {literal[2]!r}, which is not a scheme")
    return problems


NETWORK_PYTHON_MODULES = {
    "socket", "socketserver", "ssl", "http", "ftplib", "smtplib", "poplib", "imaplib", "telnetlib", "nntplib",
    "xmlrpc", "asyncio", "_socket", "_ssl", "_asyncio",
}


def reaches_network(module: str) -> bool:
    return module.split(".")[0] in NETWORK_PYTHON_MODULES or module == "urllib.request" or module.startswith("urllib.request.")


def python_network_problems(rel: str, text: str) -> list[str]:
    """Each import of a module that opens a network connection."""
    tree, _ = parse_python(rel, text)
    if tree is None:
        return []  # python_import_problems reports a file that cannot be read
    names = python_names(tree)
    problems: list[str] = []

    def check(module: str, line: int) -> None:
        if reaches_network(module):
            problems.append(f"{rel}:{line}: imports {module}, which reaches a network")

    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                check(alias.name, node.lineno)
        elif isinstance(node, ast.ImportFrom) and node.level == 0:
            module = node.module or ""
            if reaches_network(module):
                check(module, node.lineno)
            else:
                for alias in node.names:
                    check(f"{module}.{alias.name}", node.lineno)
        elif isinstance(node, ast.Call) and is_importer(node.func, names):
            first = node.args[0] if node.args else None
            if isinstance(first, ast.Constant) and isinstance(first.value, str):
                check(first.value, node.lineno)
    return problems


def source_problems(root: Path) -> list[str]:
    """Each problem the source checks find in the real tree."""
    files = helper_files(root)
    problems = coverage_problems(files, HELPERS)
    for rel in files:
        helper = HELPERS.get(rel)
        if helper is None:
            continue
        path = root / rel
        text = path.read_text(encoding="utf-8")
        if path.suffix == ".py":
            siblings = [sibling.stem for sibling in path.parent.glob("*.py")]
            problems += python_import_problems(rel, text, siblings)
            problems += python_program_problems(rel, text, helper.caller_command)
            problems += python_network_problems(rel, text)
        elif path.suffix in (".cjs", ".mjs", ".js", ".html"):
            problems += javascript_import_problems(rel, text)
            problems += javascript_program_problems(rel, text, helper.browser_opener)
            problems += javascript_network_problems(rel, text, helper)
        else:
            problems.append(f"{rel}: has a kind of file the source checks cannot read")
    return problems


# ---- The programs the narrow search path reaches ---------------------------------------------------


def program_name(file_name: str, windows: bool = WINDOWS) -> str:
    """The name a program goes by in the allowed list: lower case, without the extension on Windows."""
    return (Path(file_name).stem if windows else file_name).lower()


def unlisted_programs(file_names: Iterable[str], windows: bool = WINDOWS) -> list[str]:
    """The file names that no install on the allowed list owns."""
    allowed = set().union(*ALLOWED_WINDOWS.values()) if windows else set(ALLOWED_POSIX)
    return [
        name
        for name in file_names
        if program_name(name, windows) not in allowed
        and not (windows and PYTHON_OWN.fullmatch(program_name(name, windows)))
    ]


def normal_name(name: str) -> str:
    return re.sub(r"[-_.]+", "-", name).lower()


def package_problems(names: Iterable[str]) -> list[str]:
    """One problem that names every installed Python package but the installer's own, with `_` and `-` the same."""
    extra = sorted(name for name in names if normal_name(name) not in INSTALLER_PACKAGES)
    return [f"{len(extra)} Python package(s) installed, which must be none: {', '.join(extra)}"] if extra else []


def narrow_environment(folders: Iterable[str]) -> dict[str, str]:
    """A copy of the environment with every PATH variable, in any letter case, replaced by the folders."""
    env = {key: value for key, value in os.environ.items() if key.upper() != "PATH"}
    env["PATH"] = os.pathsep.join(folders)
    return env


def git_folder(git: str) -> Path:
    """The `cmd` folder of the Git install that holds `git`, else the folder `git` is in."""
    for parent in Path(git).parents:
        if (parent / "cmd" / "git.exe").is_file():
            return parent / "cmd"
    return Path(git).parent


def same_interpreter(reported: str, own: Iterable[str]) -> bool:
    for mine in own:
        if os.path.realpath(reported) == os.path.realpath(mine):
            return True
        try:
            if os.path.samefile(reported, mine):
                return True
        except OSError:
            pass
    return False


@dataclass(frozen=True)
class Narrow:
    """The narrow search path and what it holds."""

    env: dict[str, str]  # the environment every helper runs in
    folders: list[str]
    node: str
    git: str
    launchers: dict[str, list[str]]  # each Python launcher by name, as the command that starts it


# ---- Running the helpers ---------------------------------------------------------------------------

Check = Callable[[str], "str | None"]


def run_step(
    name: str, command: list[str], env: Mapping[str, str], cwd: Path, expected: int = 0, check: Check | None = None
) -> str | None:
    """Run a command, print its name and the command, and return the problem with it, or None."""
    print(f"-- {name}: {subprocess.list2cmdline(command)}")
    try:
        result = subprocess.run(
            command, cwd=cwd, env=dict(env), capture_output=True, text=True, encoding="utf-8", errors="replace",
            timeout=TIMEOUT,
        )
    except subprocess.TimeoutExpired:
        return f"{name}: did not finish in {TIMEOUT} seconds"
    except OSError as error:
        return f"{name}: could not start: {error}"
    output = f"{result.stdout}{result.stderr}".rstrip()
    if result.returncode != expected:
        return f"{name}: exited with {result.returncode}, not {expected}\n{output}"
    problem = check(result.stdout) if check else None
    return f"{name}: {problem}\n{output}" if problem else None


def settle(problems: list[str], *found: str | None) -> None:
    """Print each problem, and keep it."""
    for problem in filter(None, found):
        print(f"PROBLEM: {problem}")
        problems.append(problem)


def printed_folder(output: str) -> str | None:
    folder = output.strip()
    return None if Path(folder).is_dir() else f"{folder!r} is not a folder"


def printed_file_holding(text: str) -> Check:
    def check(output: str) -> str | None:
        path = Path(output.strip())
        if not path.is_file():
            return f"{str(path)!r} is not a file"
        return None if text in path.read_text(encoding="utf-8") else f"{path} does not hold {text!r}"

    return check


def same_text(file: Path) -> Check:
    expected = file.read_text(encoding="utf-8").replace("\r\n", "\n")
    return lambda output: None if output.replace("\r\n", "\n") == expected else f"the output differs from {file.name}"


def hook_check(output: str) -> str | None:
    try:
        context = json.loads(output)["hookSpecificOutput"]["additionalContext"]
    except (ValueError, KeyError, TypeError):
        return "the output is not the hook's JSON"
    return None if "# Upshot Start" in context else "the context does not hold the Upshot Start skill"


def sample_helper_problems(narrow: Narrow) -> list[str]:
    """Each sample helper that starts a missing program and still passes, as a problem."""
    problems: list[str] = []
    python = next(iter(narrow.launchers.values()))
    samples = {
        "python": (python, "sample.py", f"import subprocess\nsubprocess.run([{MISSING_PROGRAM!r}])\n"),
        "node": ([narrow.node], "sample.cjs", f"require('node:child_process').execFileSync('{MISSING_PROGRAM}');\n"),
    }
    with tempfile.TemporaryDirectory() as temporary:
        folder = Path(temporary)
        for kind, (command, file, source) in samples.items():
            (folder / file).write_text(source, encoding="utf-8")
            if run_step(f"sample {kind} helper", [*command, file], narrow.env, folder):
                print("   it failed, as it should")
            else:
                problems.append(f"the sample {kind} helper started a missing program and passed")
    return problems


PLAN = """# Feature Plan

## Global Constraints

- Add no dependencies.

### Task 1: First

Do first work.

### Task 2: Second

Do second work.
"""
RUNNER = "from pathlib import Path\nimport sys\nif Path(sys.argv[1]).read_text() == 'pollute': Path('leak').mkdir()\n"


def python_helpers(narrow: Narrow, launcher: list[str], scratch: Path, problems: list[str]) -> None:
    """Call each Python helper through a launcher, in a new Git repository, and check what it does."""
    env, git = narrow.env, narrow.git
    repo = (scratch / "repo").resolve()
    (repo / "plans").mkdir(parents=True)
    plan = repo / "plans" / "feature.md"
    plan.write_text(PLAN, encoding="utf-8")
    (repo / "tracked.txt").write_text("base\n", encoding="utf-8")
    for arguments in (
        ["init"], ["config", "user.email", "test@example.com"], ["config", "user.name", "Test User"],
        ["add", "tracked.txt", "plans/feature.md"], ["commit", "-m", "test: baseline"],
    ):
        settle(problems, run_step(f"git {arguments[0]}", [git, *arguments], env, repo))
    base = subprocess.run([git, "rev-parse", "HEAD"], cwd=repo, env=env, capture_output=True, text=True).stdout.strip()
    (repo / "tracked.txt").write_text("changed\n", encoding="utf-8")
    settle(problems, run_step("git add", [git, "add", "tracked.txt"], env, repo))

    polluter = scratch / "polluter"
    polluter.mkdir()
    (polluter / "a.test").write_text("clean", encoding="utf-8")
    (polluter / "b.test").write_text("pollute", encoding="utf-8")
    (polluter / "runner.py").write_text(RUNNER, encoding="utf-8")
    handoff = repo / ".git" / "upshot" / "handoffs" / "outgoing" / "demo"
    handoff.mkdir(parents=True)
    (handoff / "record.json").write_text(json.dumps({
        "version": 1, "goals": ["Run the portable handoff helper"], "constraints": [],
        "rejectedAlternatives": [], "approvedStudyRevisions": [], "sourceCommit": base,
        "taskOwnership": {"task": "demo", "owner": "test"}, "verificationEvidence": [],
        "pendingQuestion": None, "nextAllowedAction": None,
    }), encoding="utf-8")
    scripts = "skills/upshot-tasks/scripts/"
    calls: dict[str, tuple[list[str], Path, int, Check]] = {
        "scripts/portable_handoff.py": (
            ["export", "demo", str(scratch / "handoff.json")], repo, 0,
            printed_file_holding('"manifestSha256"'),
        ),
        scripts + "task_workspace.py": ([str(plan)], repo, 0, printed_folder),
        scripts + "task_brief.py": ([str(plan), "1"], repo, 0, printed_file_holding("### Task 1")),
        scripts + "review_package.py": ([str(plan), base, "--staged"], repo, 0, printed_file_holding("+changed")),
        "skills/upshot-debug/scripts/find_test_polluter.py": (
            ["leak", "*.test", *launcher, "runner.py", "{test}"], polluter, 1,
            lambda output: None if "Polluter: b.test" in output else "it did not name b.test as the polluter",
        ),
    }
    for rel, helper in HELPERS.items():
        if helper.step == "python helpers" and rel not in calls:
            settle(problems, f"{rel}: the python helpers step has no call written for it")
    for rel, (arguments, cwd, expected, check) in calls.items():
        command = [*launcher, str(ROOT / rel), *arguments]
        settle(problems, run_step(PurePosixPath(rel).name, command, env, cwd, expected, check))


# ---- Proof that each helper really ran --------------------------------------------------------------


def node_helpers(step: str) -> list[str]:
    """The Node.js helpers a step is declared to run."""
    return [rel for rel, helper in HELPERS.items() if helper.step == step and rel.endswith((".cjs", ".mjs"))]


def browser_helpers() -> list[str]:
    """The files the preview server reads and serves to a browser."""
    return [rel for rel, helper in HELPERS.items() if helper.step == "preview" and not rel.endswith((".cjs", ".mjs"))]


def comparable(path: str | Path) -> str:
    return os.path.normcase(os.path.realpath(path))


def loaded_scripts(folder: Path) -> set[str]:
    """The files that any Node.js process loaded, read from the coverage files the processes wrote."""
    loaded: set[str] = set()
    for file in folder.glob("coverage-*.json"):
        try:
            scripts = json.loads(file.read_text(encoding="utf-8")).get("result", [])
        except ValueError:
            continue
        for script in scripts:
            url = script.get("url", "")
            if url.startswith("file://"):
                loaded.add(comparable(urllib.request.url2pathname(urllib.parse.urlparse(url).path)))
    return loaded


def unreached_problems(step: str, listed: Iterable[str], loaded: Iterable[str], root: Path = ROOT) -> list[str]:
    """Each listed helper that no process of the step loaded."""
    seen = {comparable(path) for path in loaded}
    return [
        f"{rel}: is listed under the {step} step, but that step never loaded it"
        for rel in listed
        if comparable(root / rel) not in seen
    ]


def distinctive_line(text: str) -> str:
    """The first line of 40 characters or more, which a page that holds the file holds too."""
    return next((line.strip() for line in text.splitlines() if len(line.strip()) >= 40), "")


def browser_file_problems(texts: Mapping[str, str], page: str) -> list[str]:
    """Each browser file whose distinctive line the page does not hold."""
    return [
        f"{rel}: is listed under the preview step, but the page the preview serves does not hold its text"
        for rel, text in texts.items()
        if not (line := distinctive_line(text)) or line not in page
    ]


def fetch_preview_page(url: str) -> str:
    """The screen the preview serves: the keyed address sets the cookie that the plain address needs."""
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    with opener.open(url, timeout=15) as first:
        cookie = first.headers.get("Set-Cookie", "").split(";")[0]
    request = urllib.request.Request(url.split("?")[0], headers={"Cookie": cookie})
    with opener.open(request, timeout=15) as response:
        return response.read().decode("utf-8")


def preview_page_problems(narrow: Narrow) -> list[str]:
    """Start the preview, read the page it serves, and require the browser files' text in it. Then stop it."""
    texts = {rel: (ROOT / rel).read_text(encoding="utf-8") for rel in browser_helpers()}
    script = str(ROOT / "skills" / "upshot-plan" / "scripts" / "start-server.cjs")
    problems: list[str] = []
    with tempfile.TemporaryDirectory() as session:
        command = [narrow.node, script, "start", "--session-dir", session]
        print(f"-- preview page: {subprocess.list2cmdline(command)}")
        process = subprocess.Popen(
            command, cwd=ROOT, env=narrow.env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
            encoding="utf-8", errors="replace",
        )
        timer = threading.Timer(60, process.kill)
        timer.start()
        try:
            started = None
            for line in process.stdout:
                if line.startswith("{") and '"server-started"' in line:
                    started = json.loads(line)
                    break
            if started is None:
                return ["preview page: the preview printed no server-started line"]
            (Path(started["screen_dir"]) / "proof.html").write_text("<p>proof</p>\n", encoding="utf-8")
            print(f"-- preview page: GET {started['url'].split('?')[0]}")
            problems += browser_file_problems(texts, fetch_preview_page(started["url"]))
        except (OSError, ValueError, KeyError) as error:
            problems.append(f"preview page: could not read the page: {error}")
        finally:
            timer.cancel()
            if stop := run_step("preview stop", [narrow.node, script, "stop", "--session-dir", session], narrow.env, ROOT):
                problems.append(stop)
            try:
                process.wait(timeout=20)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait()
                problems.append("preview page: the preview did not end after it was told to stop")
            process.stdout.close()
    return problems


# ---- The parts of the run --------------------------------------------------------------------------


def heading(title: str) -> None:
    print(f"\n== {title} ==")


def versions_part(strict: bool, node: str | None, problems: list[str]) -> None:
    heading("Versions")
    version = ".".join(map(str, sys.version_info[:2]))
    lowest = ".".join(map(str, LOWEST_PYTHON))
    print(f"Python {sys.version.split()[0]} ({sys.executable})")
    if sys.version_info[:2] < LOWEST_PYTHON or strict and sys.version_info[:2] != LOWEST_PYTHON:
        settle(problems, f"Python {version} is not {'exactly ' if strict else 'at least '}{lowest}")
    elif sys.version_info[:2] > LOWEST_PYTHON:
        print(f"Note: Python is newer than the lowest supported, {lowest}.")
    major = None
    if node:
        reported = subprocess.run([node, "--version"], capture_output=True, text=True).stdout.strip()
        print(f"Node.js {reported} ({node})")
        found = re.match(r"v(\d+)", reported)
        major = int(found[1]) if found else None
    if major is None:
        settle(problems, "the Node.js version could not be read")
    elif major < LOWEST_NODE or strict and major != LOWEST_NODE:
        settle(problems, f"Node.js {major} is not {'exactly ' if strict else 'at least '}{LOWEST_NODE}")
    elif major > LOWEST_NODE:
        print(f"Note: Node.js is newer than the lowest supported, {LOWEST_NODE}.")


def packages_part(strict: bool, problems: list[str]) -> None:
    heading("No Python package is installed")
    names = sorted({d.metadata["Name"] for d in importlib.metadata.distributions() if d.metadata["Name"]})
    if strict:
        print(f"The interpreter holds {len(names)} package(s): {', '.join(names) or 'none'}")
        settle(problems, *package_problems(names))
    else:
        print(f"The interpreter holds {len(names)} package(s). The check needs --strict, so it is skipped.")
    # Strict runs come before the toolchain is installed, so nothing in app/ can be what makes dist/ run.
    toolchain = (ROOT / "app",) if strict else ()
    for folder in (ROOT, ROOT / "tests" / "fixtures" / "sample-repo", *toolchain):
        if (folder / "node_modules").exists():
            settle(problems, f"{folder / 'node_modules'} exists: no Node.js package may be installed")


def source_part(problems: list[str]) -> None:
    heading("The source checks")
    settle(problems, *source_problems(ROOT))
    print(f"Checked {len(HELPERS)} helper file(s) for what they import, what programs they start, and what they reach on a network.")


def launchers_on_full_path() -> dict[str, list[str]]:
    """The Python launchers on the full PATH that start this interpreter, by name, with their commands."""
    own = [sys.executable, str(REAL_PYTHON)]
    kept: dict[str, list[str]] = {}
    for name in ("python3", "python", "py"):
        path = shutil.which(name)
        if path is None:
            print(f"{name}: not found")
            continue
        command = [path, "-3"] if name == "py" else [path]
        try:
            result = subprocess.run(
                [*command, "-c", "import sys; print(sys.executable); print(sys.version.split()[0])"],
                capture_output=True, text=True, timeout=60,
            )
            reported, version = result.stdout.split()[:2] if result.returncode == 0 else ("", "")
        except (OSError, subprocess.TimeoutExpired, ValueError):
            reported = version = ""
        if not reported:
            print(f"{name}: {path} does not start a working Python: skipped")
        elif same_interpreter(reported, own):
            print(f"{name}: {path} starts Python {version}: used")
            kept[name] = command
        else:
            print(f"{name}: {path} starts another Python install, which this run did not check for packages: skipped")
    if not kept:
        print(f"No launcher starts this interpreter, so the run uses {sys.executable} as python.")
        kept["python"] = [sys.executable]
    return kept


def narrow_path(link_folder: Path, problems: list[str]) -> Narrow | None:
    """Build the narrow search path, or return None when node or git cannot be found."""
    heading("The narrow search path")
    found = {name: shutil.which(name) for name in ("node", "git")}
    for name, path in found.items():
        print(f"{name}: {path or 'not found'}")
        if path is None:
            settle(problems, f"{name} was not found on PATH")
    kept = launchers_on_full_path()
    node, git = found["node"], found["git"]
    if node is None or git is None:
        return None
    if WINDOWS:
        folders = [Path(node).parent, REAL_PYTHON.parent, git_folder(git)]
    else:
        for name, path in {"node": node, "git": git, **{name: command[0] for name, command in kept.items()}}.items():
            (link_folder / name).symlink_to(path)
        folders = [link_folder]
    folders = list(dict.fromkeys(str(folder) for folder in folders))
    search = os.pathsep.join(folders)
    print(f"The narrow search path: {search}")
    launchers: dict[str, list[str]] = {}
    for name, command in kept.items():
        if name == "py" and WINDOWS:
            launchers[name] = command  # the launcher lives in the Windows folder, so it is called by its path
        elif (resolved := shutil.which(name, path=search)) is None:
            settle(problems, f"{name} was not found on the narrow search path")
        else:
            launchers[name] = [resolved, *command[1:]]
    resolved = {name: shutil.which(name, path=search) for name in ("node", "git")}
    if None in resolved.values() or not launchers:
        settle(problems, "the narrow search path does not reach node, git, and a Python launcher")
        return None
    return Narrow(narrow_environment(folders), folders, resolved["node"], resolved["git"], launchers)


def reach_part(narrow: Narrow, problems: list[str]) -> None:
    heading("Programs the narrow search path reaches")
    extensions = {ext.lower() for ext in os.environ.get("PATHEXT", ".COM;.EXE;.BAT;.CMD").split(";") if ext}
    entries = [
        (folder, name)
        for folder in narrow.folders
        for name in sorted(os.listdir(folder))
        if not WINDOWS or Path(name).suffix.lower() in extensions and (Path(folder) / name).is_file()
    ]
    for folder, name in entries:
        print(f"  {name}  in  {folder}")
    if WINDOWS:
        print(f"\nNote: {WINDOWS_NOTE}")
    for folder, name in entries:
        if unlisted_programs([name]):
            settle(problems, f"{name} in {folder} is not on the allowed list")


def narrow_proof_part(narrow: Narrow, strict: bool, problems: list[str]) -> None:
    heading("The search path is really narrow")
    inside = {os.path.normcase(os.path.normpath(folder)) for folder in narrow.folders}
    canary = next(
        (
            (name, path)
            for name in CANARIES
            if (path := shutil.which(name)) and os.path.normcase(os.path.dirname(path)) not in inside
        ),
        None,
    )
    if canary is None:
        print("No canary program (gh, curl, or tar) is on the full PATH, so this proof was skipped.")
        if strict:
            settle(problems, "no canary program was found on the full PATH, so nothing was proved")
    else:
        reached = shutil.which(canary[0], path=narrow.env["PATH"])
        print(f"{canary[0]} is on the full PATH ({canary[1]}); the narrow search path finds: {reached}")
        if reached is not None:
            settle(problems, f"the narrow search path reaches {canary[0]}")
    settle(problems, *sample_helper_problems(narrow))


def with_coverage(env: Mapping[str, str], folder: str) -> dict[str, str]:
    """The environment with Node.js told to write what each process loaded into the folder."""
    return {**env, "NODE_V8_COVERAGE": folder}


def helpers_part(narrow: Narrow, problems: list[str]) -> None:
    heading("The helpers")
    node = narrow.node
    preview = ["tests/preview-companion.test.cjs", "tests/preview-server-edges.test.cjs"]
    with tempfile.TemporaryDirectory() as folder:
        env = with_coverage(narrow.env, folder)
        settle(problems, run_step("preview", [node, "--test", *preview], env, ROOT))
        settle(problems, *preview_page_problems(Narrow(env, narrow.folders, node, narrow.git, narrow.launchers)))
        settle(problems, *unreached_problems("preview", node_helpers("preview"), loaded_scripts(Path(folder))))
    with tempfile.TemporaryDirectory() as folder:
        env = with_coverage(narrow.env, folder)
        sample = ROOT / "tests" / "fixtures" / "sample-repo"
        expected = ROOT / "tests" / "fixtures" / "sample-repo-expected"
        for query in ("check", "status", "ready"):
            command = [node, str(ROOT / "tools" / "upshot.mjs"), "plans", query]
            check = same_text(expected / f"{query}.txt")
            settle(problems, run_step(f"plan tools: plans {query}", command, env, sample, check=check))
        command = [node, str(ROOT / "tools" / "upshot.mjs"), "dashboard", "slices"]
        settle(problems, run_step("plan tools: render the slice browser", command, env, sample,
                                  check=lambda view: None if 'id="slice-snapshot"' in view else "missing slice browser"))
        command = [
            node, "--test", "tests/dashboard-api.test.mjs", "tests/dashboard-capacity-store.test.mjs",
            "tests/dashboard-integration.test.mjs", "tests/plan-history.test.mjs", "tests/t3-dashboard.test.mjs",
        ]
        settle(problems, run_step("plan tools: dashboard integration", command, env, ROOT))
        command = [
            node, "--test", "tests/work-dashboard.test.mjs", "tests/slice-view.test.mjs",
            "tests/timeline-view.test.mjs", "tests/insights-settings.test.mjs",
        ]
        settle(problems, run_step("plan tools: dashboard views", command, env, ROOT))
        settle(problems, *unreached_problems("plan tools", node_helpers("plan tools"), loaded_scripts(Path(folder))))
    manifest = json.loads((ROOT / ".claude-plugin" / "plugin.json").read_text(encoding="utf-8"))
    hook = manifest["hooks"]["SessionStart"][0]["hooks"][0]["command"]
    words = shlex.split(hook.replace("${CLAUDE_PLUGIN_ROOT}", ROOT.as_posix()))
    activity_hook = manifest["hooks"]["UserPromptSubmit"][0]["hooks"][0]["command"]
    activity_words = shlex.split(activity_hook.replace("${CLAUDE_PLUGIN_ROOT}", ROOT.as_posix()))
    antigravity_hooks = json.loads((ROOT / "hooks.json").read_text(encoding="utf-8"))
    antigravity_hook = antigravity_hooks["upshot-activity"]["PreInvocation"][0]["command"]
    antigravity_words = shlex.split(antigravity_hook)
    if (program := shutil.which(words[0], path=narrow.env["PATH"])) is None:
        settle(problems, f"hook: {words[0]} was not found on the narrow search path")
    elif (activity_program := shutil.which(activity_words[0], path=narrow.env["PATH"])) is None:
        settle(problems, f"hook: {activity_words[0]} was not found on the narrow search path")
    elif (antigravity_program := shutil.which(antigravity_words[0], path=narrow.env["PATH"])) is None:
        settle(problems, f"hook: {antigravity_words[0]} was not found on the narrow search path")
    else:
        with tempfile.TemporaryDirectory() as folder:
            hook_env = {**with_coverage(narrow.env, folder), "CLAUDE_PLUGIN_ROOT": str(ROOT)}
            settle(problems, run_step("hook", [program, *words[1:]], hook_env, ROOT, check=hook_check))
            activity_env = {**hook_env, "UPSHOT_CLAUDE_ACTIVITY_HOOK": "0"}
            settle(
                problems,
                run_step(
                    "hook: activity fast-exit",
                    [activity_program, *activity_words[1:]],
                    activity_env,
                    ROOT,
                    check=lambda output: None if output == "" else "disabled activity hook wrote stdout",
                ),
            )
            antigravity_env = {**hook_env, "UPSHOT_ANTIGRAVITY_ACTIVITY_HOOK": "0"}
            settle(
                problems,
                run_step(
                    "hook: antigravity activity fast-exit",
                    [antigravity_program, *antigravity_words[1:]],
                    antigravity_env,
                    ROOT,
                    check=lambda output: None if output == "{}\n" else f"disabled Antigravity hook wrote {output!r}, expected '{{}}\\n'",
                ),
            )
            codex_activity_env = {**hook_env, "UPSHOT_CODEX_ACTIVITY_HOOK": "0"}
            settle(
                problems,
                run_step(
                    "hook: codex activity fast-exit",
                    [node, str(ROOT / "scripts" / "codex-activity-hook.cjs")],
                    codex_activity_env,
                    ROOT,
                    check=lambda output: None if output == "" else "disabled Codex activity hook wrote stdout",
                ),
            )
            settle(
                problems,
                run_step(
                    "hook: activity tests",
                    [node, "--test", "tests/claude-activity-hook.test.cjs", "tests/antigravity-activity-hook.test.cjs", "tests/codex-activity-hook.test.cjs"],
                    hook_env,
                    ROOT,
                ),
            )
            settle(problems, *unreached_problems("hook", node_helpers("hook"), loaded_scripts(Path(folder))))
    for name, launcher in narrow.launchers.items():
        print(f"\nPython helpers through {name}")
        with tempfile.TemporaryDirectory() as scratch:
            python_helpers(narrow, launcher, Path(scratch), problems)
    tests = ["-m", "unittest", "tests.test_task_helpers", "tests.test_quality_helpers", "-v"]
    settle(problems, run_step("python helper tests", [*next(iter(narrow.launchers.values())), *tests], narrow.env, ROOT))
    with tempfile.TemporaryDirectory() as folder:
        env = with_coverage(narrow.env, folder)
        settle(problems, run_step("capacity", [node, "--test", "tests/capacity.test.mjs"], env, ROOT))
        settle(problems, *unreached_problems("capacity", node_helpers("capacity"), loaded_scripts(Path(folder))))
    with tempfile.TemporaryDirectory() as folder:
        env = with_coverage(narrow.env, folder)
        command = [node, "--test", "tests/routing-learning.test.mjs", "tests/learning-cli.test.mjs"]
        settle(problems, run_step("local learning", command, env, ROOT))
        settle(problems, *unreached_problems("local learning", node_helpers("local learning"), loaded_scripts(Path(folder))))
    with tempfile.TemporaryDirectory() as folder:
        env = with_coverage(narrow.env, folder)
        command = [node, "--test", "tests/routing-selector.test.mjs", "tests/routing-assignments.test.mjs",
                   "tests/routing-recovery.test.mjs", "tests/routing-codex-evidence.test.mjs",
                   "tests/routing-profiles.test.mjs",
                   "tests/routing-provider-evidence.test.mjs",
                   "tests/routing-preferences.test.mjs"]
        step = "assignment selection"
        settle(problems, run_step(step, command, env, ROOT))
        settle(problems, *unreached_problems(step, node_helpers(step), loaded_scripts(Path(folder))))


def built_files_part(narrow: Narrow, problems: list[str]) -> None:
    """The files in dist/ hold reviewed, bundled packages, so they have checks of their own in built_files.py."""
    heading("The built files")
    settle(problems, *built_files.folder_problems(built_files.DIST), *built_files.import_problems(built_files.DIST))
    settle(problems, *built_files.run_problems(narrow.node, narrow.env))


def main(arguments: list[str]) -> int:
    if set(arguments) - {"--strict"}:
        print(__doc__, file=sys.stderr)
        return 2
    strict = "--strict" in arguments
    problems: list[str] = []
    versions_part(strict, shutil.which("node"), problems)
    packages_part(strict, problems)
    source_part(problems)
    with tempfile.TemporaryDirectory() as link_folder:
        narrow = narrow_path(Path(link_folder), problems)
        if narrow:
            reach_part(narrow, problems)
            narrow_proof_part(narrow, strict, problems)
            helpers_part(narrow, problems)
            built_files_part(narrow, problems)
    print()
    if problems:
        print(f"{len(problems)} problem(s):")
        for problem in problems:
            print(f"  - {problem.splitlines()[0]}")
        return 1
    print("Every helper ran with only Node.js, Python, and Git reachable.")
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.exit(main(sys.argv[1:]))
