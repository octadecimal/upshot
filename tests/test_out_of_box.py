from __future__ import annotations

import json
import os
import re
import unittest
import unittest.mock

import out_of_box
from out_of_box import (
    HELPERS,
    ROOT,
    Helper,
    coverage_problems,
    helper_files,
    javascript_import_problems,
    javascript_program_problems,
    package_problems,
    python_import_problems,
    python_program_problems,
    source_problems,
    unlisted_programs,
)

SERVER = "skills/upshot-plan/scripts/server.cjs"
START_SERVER = "skills/upshot-plan/scripts/start-server.cjs"
WORKSPACE = "skills/upshot-tasks/scripts/task_workspace.py"
CHILD = "const { execFile, spawn } = require('node:child_process');\n"
# The name of the diagram program is built from pieces: no tracked file may hold it.
DIAGRAM_PROGRAM = "dot"


def real_text(rel: str) -> str:
    return (ROOT / rel).read_text(encoding="utf-8")


def python_program(text: str, caller_command: bool = False) -> list[str]:
    return python_program_problems("x.py", text, caller_command)


def javascript_program(text: str, browser_opener: bool = False) -> list[str]:
    return javascript_program_problems("x.cjs", CHILD + text, browser_opener)


class SourceCheckTests(unittest.TestCase):
    def test_the_real_tree_has_no_source_problem(self) -> None:
        self.assertEqual(source_problems(ROOT), [])

    def test_the_table_holds_exactly_the_helper_files(self) -> None:
        files = helper_files(ROOT)
        self.assertGreaterEqual(len(files), 13)
        self.assertEqual(sorted(HELPERS), files)

    def test_a_new_helper_left_out_of_the_run_fails(self) -> None:
        files = [*HELPERS, "skills/upshot-plan/scripts/new-helper.cjs"]
        problems = coverage_problems(files, HELPERS)
        self.assertEqual(len(problems), 1)
        self.assertIn("new-helper.cjs", problems[0])

    def test_an_entry_without_a_file_or_with_an_unknown_step_fails(self) -> None:
        files = list(HELPERS)
        problems = coverage_problems(files[1:], HELPERS)
        self.assertEqual(len(problems), 1)
        self.assertIn(files[0], problems[0])
        problems = coverage_problems(files, {**HELPERS, files[0]: Helper("nowhere")})
        self.assertEqual(len(problems), 1)
        self.assertIn("nowhere", problems[0])


class PythonCheckTests(unittest.TestCase):
    def test_a_helper_that_imports_a_package_fails(self) -> None:
        self.assertEqual(len(python_import_problems("x.py", "import yaml\n", [])), 1)
        self.assertEqual(len(python_import_problems("x.py", "from yaml import safe_load\n", [])), 1)
        self.assertEqual(len(python_import_problems("x.py", "def f():\n    import yaml\n", [])), 1)

    def test_a_helper_that_imports_only_built_in_modules_and_siblings_passes(self) -> None:
        text = "from __future__ import annotations\nimport json\nimport subprocess\nfrom other import x\nfrom . import y\n"
        self.assertEqual(python_import_problems("x.py", text, ["other"]), [])
        self.assertEqual(len(python_import_problems("x.py", text, [])), 1)

    def test_a_module_imported_by_name_must_be_built_in_and_a_constant(self) -> None:
        self.assertEqual(len(python_import_problems("x.py", 'import importlib\nimportlib.import_module("yaml")\n', [])), 1)
        self.assertEqual(len(python_import_problems("x.py", '__import__("yaml")\n', [])), 1)
        self.assertEqual(python_import_problems("x.py", 'import importlib\nimportlib.import_module("json")\n', []), [])
        self.assertEqual(len(python_import_problems("x.py", "import importlib\nimportlib.import_module(name)\n", [])), 1)

    def test_a_helper_that_imports_a_module_that_starts_programs_fails(self) -> None:
        for module in ("webbrowser", "pty"):
            with self.subTest(module=module):
                self.assertEqual(len(python_import_problems("x.py", f"import {module}\n", [])), 1)

    def test_a_program_other_than_git_or_the_interpreter_fails_and_is_named(self) -> None:
        problems = python_program(f'import subprocess\nsubprocess.run(["{DIAGRAM_PROGRAM}", "-V"])\n')
        self.assertEqual(len(problems), 1)
        self.assertIn(f"'{DIAGRAM_PROGRAM}'", problems[0])
        self.assertEqual(len(python_program(f'import subprocess\nsubprocess.run(("{DIAGRAM_PROGRAM}",))\n', True)), 1)

    def test_git_and_the_interpreter_pass(self) -> None:
        self.assertEqual(python_program('import subprocess\nsubprocess.run(["git", "status"])\n'), [])
        self.assertEqual(python_program("import subprocess, sys\nsubprocess.Popen([sys.executable, 'x'])\n"), [])
        self.assertEqual(python_program('import subprocess\nsubprocess.check_output(args=["git", "log"])\n'), [])

    def test_a_command_built_while_running_fails_unless_the_caller_gives_it(self) -> None:
        text = "import subprocess\nsubprocess.run(command, check=False)\n"
        self.assertEqual(len(python_program(text)), 1)
        self.assertEqual(python_program(text, caller_command=True), [])
        self.assertEqual(len(python_program("import subprocess\nsubprocess.run([*command])\n")), 1)

    def test_a_shell_fails_even_for_a_command_the_caller_gives(self) -> None:
        self.assertEqual(len(python_program('import subprocess\nsubprocess.run(["git"], shell=True)\n')), 1)
        self.assertEqual(len(python_program("import subprocess\nsubprocess.run(command, shell=True)\n", True)), 1)
        self.assertEqual(len(python_program('import os\nos.system("x --flag")\n', True)), 1)

    def test_other_ways_to_start_a_program_fail(self) -> None:
        for text in (
            f'import os\nos.system("{DIAGRAM_PROGRAM}")\n',
            f'import os\nos.popen("{DIAGRAM_PROGRAM}")\n',
            f'import os\nos.execvp("{DIAGRAM_PROGRAM}", ["x"])\n',
            f'import os\nos.spawnl(os.P_WAIT, "{DIAGRAM_PROGRAM}", "x")\n',
            f'from subprocess import run\nrun(["{DIAGRAM_PROGRAM}"])\n',
            f'import subprocess as sp\nsp.run(["{DIAGRAM_PROGRAM}"])\n',
            f'from subprocess import run as go\ngo(["{DIAGRAM_PROGRAM}"])\n',
            "import subprocess\nrunner = subprocess.run\n",
        ):
            with self.subTest(text=text):
                self.assertEqual(len(python_program(text)), 1)

    def test_a_real_python_helper_with_a_started_program_added_fails(self) -> None:
        text = real_text(WORKSPACE)
        self.assertEqual(python_program_problems(WORKSPACE, text, False), [])
        added = text + f'\nsubprocess.run(["{DIAGRAM_PROGRAM}", "-V"], check=False)\n'
        problems = python_program_problems(WORKSPACE, added, False)
        self.assertEqual(len(problems), 1)
        self.assertIn(f"'{DIAGRAM_PROGRAM}'", problems[0])


class JavaScriptCheckTests(unittest.TestCase):
    def test_a_load_must_be_a_built_in_or_a_relative_file(self) -> None:
        for text in ("require('yaml')", 'require("yaml")', "import yaml from 'yaml';", "import 'yaml';", "import('yaml')",
                     "import { a } from 'fs';", "export { a } from 'fs';", "require(name)", "import(`./${name}.mjs`)"):
            with self.subTest(text=text):
                self.assertEqual(len(javascript_import_problems("x.cjs", text + "\n")), 1)
        for text in ("require('node:fs')", "require('./server.cjs')", "require('../x.cjs')", "import { a } from 'node:path';",
                     "import './x.mjs';", "import('node:fs')", "import.meta.url", "const require2 = 1; // require('yaml')"):
            with self.subTest(text=text):
                self.assertEqual(javascript_import_problems("x.cjs", text + "\n"), [])

    def test_a_page_may_not_load_a_script_or_style_from_the_network(self) -> None:
        tags = ('<script src="https://x.example/a.js"></script>', "<link rel=stylesheet href='http://x.example/a.css'>")
        for tag in tags:
            with self.subTest(tag=tag):
                self.assertEqual(len(javascript_import_problems("x.html", f"<html>{tag}</html>")), 1)
        page = '<script src="./a.js"></script><script>const fs = require("yaml");</script>'
        self.assertEqual(len(javascript_import_problems("x.html", page)), 1)
        self.assertEqual(javascript_import_problems("x.html", "<p>require('yaml')</p><script>1</script>"), [])

    def test_child_process_names_must_be_loaded_plain(self) -> None:
        for load in ("const cp = require('node:child_process');", "const { execFile: run } = require('node:child_process');",
                     "import { execFile as run } from 'node:child_process';", "import cp from 'node:child_process';",
                     "const { spawn } = require('child_process');"):
            with self.subTest(load=load):
                self.assertNotEqual(javascript_program_problems("x.cjs", load + "\n", False), [])
        load = "import { execFile, spawn } from 'node:child_process';\n"
        self.assertEqual(javascript_program_problems("x.cjs", load, False), [])

    def test_a_program_other_than_git_or_the_helper_fails(self) -> None:
        self.assertEqual(len(javascript_program(f"spawn('{DIAGRAM_PROGRAM}');")), 1)
        self.assertEqual(len(javascript_program(f"execFile('{DIAGRAM_PROGRAM}', ['-V'], () => {{}});")), 1)
        self.assertEqual(len(javascript_program("spawn(command, []);")), 1)
        self.assertEqual(len(javascript_program("spawn('a' + b, []);")), 1)

    def test_git_and_the_helper_itself_pass(self) -> None:
        self.assertEqual(javascript_program("spawn('git', ['status']);"), [])
        self.assertEqual(javascript_program("spawn(process.execPath, [SERVER], { stdio: 'inherit' });"), [])
        self.assertEqual(javascript_program("const child = spawn(process.execPath, [SERVER]);"), [])

    def test_the_browser_opener_is_allowed_only_in_a_file_declared_to_start_it(self) -> None:
        text = "execFile(launcher.bin, launcher.args, () => {});"
        self.assertEqual(javascript_program(text, browser_opener=True), [])
        self.assertEqual(len(javascript_program(text, browser_opener=False)), 2)
        self.assertEqual(len(javascript_program("const bin = launcher.bin;", browser_opener=False)), 1)

    def test_the_browser_opener_names_are_limited(self) -> None:
        for name in ("open", "xdg-open", "rundll32.exe"):
            with self.subTest(name=name):
                text = f"let bin = null;\nbin = '{name}';\nconst o = {{ bin: '{name}' }};"
                self.assertEqual(javascript_program(text, True), [])
        for text in (f"bin = '{DIAGRAM_PROGRAM}';", f"const o = {{ bin: '{DIAGRAM_PROGRAM}' }};", "bin = name;"):
            with self.subTest(text=text):
                self.assertEqual(len(javascript_program(text, True)), 1)

    def test_a_name_kept_under_another_name_counts_like_the_name(self) -> None:
        alias = "const run = options.execFile || execFile;\n"
        self.assertEqual(javascript_program(alias + "run(launcher.bin, launcher.args, () => {});", True), [])
        self.assertEqual(len(javascript_program(alias + f"run('{DIAGRAM_PROGRAM}', [], () => {{}});", True)), 1)
        self.assertEqual(len(javascript_program(alias + "run(launcher.bin, [], () => {});", False)), 2)
        chain = alias + "const go = run;\n"
        self.assertEqual(len(javascript_program(chain + f"go('{DIAGRAM_PROGRAM}');")), 1)

    def test_a_name_that_is_not_called_fails(self) -> None:
        for text in (
            "promisify(execFile);", "const x = { run: spawn };\nx.run('git');", "spawn.call(null, 'git');",
            "function f(run = execFile) {}",
        ):
            with self.subTest(text=text):
                self.assertNotEqual(javascript_program(text), [])

    def test_a_comment_or_a_string_is_not_a_use(self) -> None:
        text = "// spawn the server, not execFile('x')\nconst note = \"call execFile('x') here\";\n/* spawn('x') */\n"
        self.assertEqual(javascript_program(text), [])
        self.assertEqual(javascript_import_problems("x.cjs", "/* require('yaml') */\n// import 'yaml';\n"), [])

    def test_a_file_that_does_not_load_child_process_has_no_problem(self) -> None:
        self.assertEqual(javascript_program_problems("x.cjs", "const fs = require('node:fs');\n", False), [])
        for rel in ("skills/upshot-plan/scripts/helper.js", "skills/upshot-plan/scripts/frame-template.html"):
            with self.subTest(rel=rel):
                self.assertNotIn("child_process", real_text(rel))

    def test_the_real_preview_scripts_pass_only_as_browser_opener_files(self) -> None:
        for rel in (SERVER, START_SERVER):
            with self.subTest(rel=rel):
                text = real_text(rel)
                self.assertEqual(javascript_program_problems(rel, text, browser_opener=True), [])
                self.assertNotEqual(javascript_program_problems(rel, text, browser_opener=False), [])

    def test_a_real_javascript_helper_with_a_started_program_added_fails(self) -> None:
        text = real_text(START_SERVER)
        added = text + f"\nexecFile('{DIAGRAM_PROGRAM}', ['-V'], () => {{}});\n"
        problems = javascript_program_problems(START_SERVER, added, browser_opener=True)
        self.assertEqual(len(problems), 1)
        self.assertIn(f"'{DIAGRAM_PROGRAM}'", problems[0])


class NarrowPathTests(unittest.TestCase):
    def test_a_program_outside_the_allowed_list_is_a_problem(self) -> None:
        self.assertEqual(unlisted_programs(["node", "gh"], windows=False), ["gh"])
        self.assertEqual(unlisted_programs(["node.exe", "GH.EXE", "curl.exe"], windows=True), ["GH.EXE", "curl.exe"])

    def test_every_program_of_the_three_installs_is_allowed(self) -> None:
        posix = ["node", "git", "python", "python3"]
        self.assertEqual(unlisted_programs(posix, windows=False), [])
        windows = [
            "node.exe", "npm.cmd", "npx.cmd", "corepack.cmd", "nodevars.bat", "install_tools.bat",
            "python.exe", "pythonw.exe", "python3.exe", "python3.12.exe", "python-3.12.10-amd64.exe",
            "git.exe", "gitk.exe", "git-gui.exe", "git-lfs.exe", "git-receive-pack.exe", "git-upload-pack.exe",
            "git-upload-archive.exe", "scalar.exe", "tig.exe", "start-ssh-agent.cmd", "start-ssh-pageant.cmd",
        ]
        self.assertEqual(unlisted_programs(windows, windows=True), [])
        others = ["python3.x.exe", "python2.exe", "python-build.exe", "python-3.12-docs.exe"]
        self.assertEqual(unlisted_programs(others, windows=True), others)

    def test_no_package_but_the_installer_is_allowed(self) -> None:
        self.assertEqual(package_problems({"pip"}), [])
        self.assertEqual(package_problems({"Pip"}), [])
        problems = package_problems({"pip", "PyYAML"})
        self.assertEqual(len(problems), 1)
        self.assertIn("PyYAML", problems[0])

    def test_the_narrow_environment_keeps_no_other_path_variable(self) -> None:
        with unittest.mock.patch.dict(os.environ, {"Path": "x", "PATH": "y", "SYSTEMROOT": "z"}, clear=True):
            env = out_of_box.narrow_environment(["a", "b"])
        self.assertEqual(env, {"SYSTEMROOT": "z", "PATH": os.pathsep.join(["a", "b"])})


class LowestVersionTests(unittest.TestCase):
    def test_the_lowest_versions_are_the_ones_the_package_and_the_workflow_state(self) -> None:
        package = json.loads(real_text("package.json"))
        self.assertEqual(package["engines"]["node"], f">={out_of_box.LOWEST_NODE}")
        self.assertEqual(out_of_box.LOWEST_NODE, 24)
        self.assertEqual(out_of_box.LOWEST_PYTHON, (3, 12))
        job = test_job()
        self.assertEqual(re.findall(r'node-version: "(\d+)"', job), [str(out_of_box.LOWEST_NODE)])
        self.assertEqual(re.findall(r'python-version: "([\d.]+)"', job), ["3.12"])

    def test_the_strict_run_comes_before_the_first_pip_install(self) -> None:
        job = test_job()
        self.assertIn("python tests/out_of_box.py --strict", job)
        pip = re.search(r"run:.*pip install", job)
        self.assertIsNotNone(pip)
        self.assertLess(job.index("tests/out_of_box.py --strict"), pip.start())
        self.assertGreater(job.index("tests/out_of_box.py --strict"), job.index("actions/setup-node"))


def test_job() -> str:
    """The text of the `test` job of the validation workflow."""
    workflow = real_text(".github/workflows/validate.yml")
    found = re.search(r"^  test:\n(.*?)(?=^  \S|\Z)", workflow, re.M | re.S)
    assert found, "the workflow has no test job"
    return found[1]


if __name__ == "__main__":
    unittest.main()
