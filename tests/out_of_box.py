"""Run every helper the plugin ships with only Node.js, Python, and Git reachable.

    python tests/out_of_box.py [--strict]

The run builds a search path that holds only those three programs and starts each helper with it,
so a helper that needs anything else fails. It also reads each helper's source and fails when the
helper imports a package that is not built in, or starts a program other than Git, the interpreter
it runs on, or (for the preview server) the system's browser opener.

With `--strict`, the run also needs the lowest supported Node.js and Python versions and an
interpreter that holds no Python package but the installer. The CI does this before any
`pip install`. Without it, the run suits a developer's machine, which holds more.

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
from collections.abc import Callable, Iterable, Mapping
from dataclasses import dataclass
from pathlib import Path, PurePosixPath

ROOT = Path(__file__).resolve().parents[1]
LOWEST_NODE = 24
LOWEST_PYTHON = (3, 12)
INSTALLER_PACKAGES = {"pip"}
TIMEOUT = 300
WINDOWS = sys.platform == "win32"
# The interpreter file this script runs from. In a virtual environment on Windows that is a launcher
# in the environment's own folder, so the real interpreter is the one it was made from.
REAL_PYTHON = Path((getattr(sys, "_base_executable", "") if WINDOWS else "") or sys.executable)

STEPS = ("preview", "plan tools", "hook", "python helpers")


@dataclass(frozen=True)
class Helper:
    """How a helper file is run, and what it is declared to start."""

    step: str
    caller_command: bool = False  # starts a command its caller passes as arguments
    browser_opener: bool = False  # starts the system's browser opener


HELPERS: dict[str, Helper] = {
    "skills/upshot-plan/scripts/server.cjs": Helper("preview", browser_opener=True),
    "skills/upshot-plan/scripts/start-server.cjs": Helper("preview", browser_opener=True),
    "skills/upshot-plan/scripts/helper.js": Helper("preview"),
    "skills/upshot-plan/scripts/frame-template.html": Helper("preview"),
    "tools/upshot.mjs": Helper("plan tools"),
    "tools/plans/cli.mjs": Helper("plan tools"),
    "tools/plans/plan-queries.mjs": Helper("plan tools"),
    "tools/plans/plan-status.mjs": Helper("plan tools"),
    "scripts/claude-session-start.cjs": Helper("hook"),
    "skills/upshot-tasks/scripts/task_workspace.py": Helper("python helpers"),
    "skills/upshot-tasks/scripts/task_brief.py": Helper("python helpers"),
    "skills/upshot-tasks/scripts/review_package.py": Helper("python helpers"),
    "skills/upshot-debug/scripts/find_test_polluter.py": Helper("python helpers", caller_command=True),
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
        elif isinstance(node, ast.Call) and (
            qualified(node.func, names) == "importlib.import_module"
            or isinstance(node.func, ast.Name) and node.func.id == "__import__"
        ):
            first = node.args[0] if node.args else None
            if isinstance(first, ast.Constant) and isinstance(first.value, str):
                check(first.value, node.lineno)
            else:
                problems.append(f"{rel}:{node.lineno}: imports a module by a name that is not a constant")
    return problems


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
    """Each call that starts a program other than Git or this interpreter, or a command built while running."""
    tree, problems = parse_python(rel, text)
    if tree is None:
        return problems
    names = python_names(tree)
    called = {id(node.func) for node in ast.walk(tree) if isinstance(node, ast.Call)}
    for node in ast.walk(tree):
        found = qualified(node, names) if isinstance(node, (ast.Name, ast.Attribute)) else None
        if found and starts_program(found) and id(node) not in called:
            problems.append(f"{rel}:{node.lineno}: passes {found} along without calling it")
        if not isinstance(node, ast.Call):
            continue
        found = qualified(node.func, names)
        if not found or not starts_program(found):
            continue
        problem = program_call_problem(node, caller_command)
        if problem:
            problems.append(f"{rel}:{node.lineno}: {found} {problem}")
    return problems


def program_call_problem(call: ast.Call, caller_command: bool) -> str | None:
    for keyword in call.keywords:
        if keyword.arg == "shell" and not (isinstance(keyword.value, ast.Constant) and not keyword.value.value):
            return "runs a shell"
    argument = call.args[0] if call.args else next((k.value for k in call.keywords if k.arg == "args"), None)
    if isinstance(argument, (ast.List, ast.Tuple)) and argument.elts:
        first = argument.elts[0]
        if isinstance(first, ast.Constant) and isinstance(first.value, str):
            return None if first.value == "git" else f"starts the program {first.value!r}, which is not allowed"
        if ast.unparse(first) == "sys.executable":
            return None
    if isinstance(argument, ast.Constant):
        return f"starts the command {argument.value!r}, which is not allowed"
    return None if caller_command else "starts a command built while running"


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
            argument = FIRST_ARGUMENT.match(code, use.end() + bare[use.end():].index("(") + 1)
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
        elif path.suffix in (".cjs", ".mjs", ".js", ".html"):
            problems += javascript_import_problems(rel, text)
            problems += javascript_program_problems(rel, text, helper.browser_opener)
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
    scripts = "skills/upshot-tasks/scripts/"
    calls: dict[str, tuple[list[str], Path, int, Check]] = {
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
    for folder in (ROOT, ROOT / "tests" / "fixtures" / "sample-repo"):
        if (folder / "node_modules").exists():
            settle(problems, f"{folder / 'node_modules'} exists: no Node.js package may be installed")


def source_part(problems: list[str]) -> None:
    heading("The source checks")
    settle(problems, *source_problems(ROOT))
    print(f"Checked {len(HELPERS)} helper file(s) for what they import and what programs they start.")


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


def helpers_part(narrow: Narrow, problems: list[str]) -> None:
    heading("The helpers")
    env, node = narrow.env, narrow.node
    preview = ["tests/preview-companion.test.cjs", "tests/preview-server-edges.test.cjs"]
    settle(problems, run_step("preview", [node, "--test", *preview], env, ROOT))
    sample = ROOT / "tests" / "fixtures" / "sample-repo"
    expected = ROOT / "tests" / "fixtures" / "sample-repo-expected"
    for query in ("check", "status", "ready"):
        command = [node, str(ROOT / "tools" / "upshot.mjs"), "plans", query]
        check = same_text(expected / f"{query}.txt")
        settle(problems, run_step(f"plan tools: plans {query}", command, env, sample, check=check))
    manifest = json.loads((ROOT / ".claude-plugin" / "plugin.json").read_text(encoding="utf-8"))
    hook = manifest["hooks"]["SessionStart"][0]["hooks"][0]["command"]
    words = shlex.split(hook.replace("${CLAUDE_PLUGIN_ROOT}", ROOT.as_posix()))
    if (program := shutil.which(words[0], path=env["PATH"])) is None:
        settle(problems, f"hook: {words[0]} was not found on the narrow search path")
    else:
        hook_env = {**env, "CLAUDE_PLUGIN_ROOT": str(ROOT)}
        settle(problems, run_step("hook", [program, *words[1:]], hook_env, ROOT, check=hook_check))
    for name, launcher in narrow.launchers.items():
        print(f"\nPython helpers through {name}")
        with tempfile.TemporaryDirectory() as scratch:
            python_helpers(narrow, launcher, Path(scratch), problems)
    tests = ["-m", "unittest", "tests.test_task_helpers", "tests.test_quality_helpers", "-v"]
    settle(problems, run_step("python helper tests", [*next(iter(narrow.launchers.values())), *tests], env, ROOT))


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
