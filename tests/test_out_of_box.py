from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import tempfile
import unittest
import unittest.mock
from pathlib import Path

import out_of_box
from out_of_box import (
    HELPERS,
    ROOT,
    Helper,
    coverage_problems,
    helper_files,
    javascript_import_problems,
    javascript_network_problems,
    javascript_program_problems,
    package_problems,
    python_import_problems,
    python_network_problems,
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

    def test_a_command_built_while_running_fails_unless_it_comes_from_the_helpers_arguments(self) -> None:
        text = "import subprocess\nsubprocess.run(command, check=False)\n"
        self.assertEqual(len(python_program(text)), 1)
        self.assertEqual(len(python_program(text, caller_command=True)), 1)
        self.assertEqual(len(python_program("import subprocess\nsubprocess.run([*command])\n")), 1)
        for body in (
            "command = args.command",
            "command = [part for part in args.command]",
            "command = [str(test) if part == '{test}' else part for part in args.command]",
            "command = sys.argv[1:]",
            "command = list(args.command)",
            "command = args.command[1:]",
        ):
            with self.subTest(body=body):
                text = f"import subprocess, sys\ndef main(args):\n    {body}\n    subprocess.run(command)\n"
                self.assertEqual(python_program(text, caller_command=True), [])
                self.assertEqual(len(python_program(text)), 1)
        direct = "import subprocess\ndef main(args):\n    subprocess.run(args.command)\n"
        self.assertEqual(python_program(direct, caller_command=True), [])

    def test_a_caller_command_that_does_not_come_from_the_arguments_fails(self) -> None:
        for text in (
            'import subprocess\ndef main():\n    command = "curl --version"\n    subprocess.run(command)\n',
            'import subprocess\ndef main(args):\n    command = ["curl", args.x]\n    subprocess.run(command)\n',
            "import subprocess\ndef main(command):\n    subprocess.run(command)\n",
            "import subprocess\ndef a(args):\n    command = args.c\ndef b():\n    subprocess.run(command)\n",
            'import subprocess\ndef main(args):\n    command = args.c\n    command = "curl"\n    subprocess.run(command)\n',
            "import subprocess\ndef main(args):\n    command = [program, args.c]\n    subprocess.run(command)\n",
            'import subprocess\ndef main(args):\n    subprocess.run(["curl"] + args.c)\n',
        ):
            with self.subTest(text=text):
                self.assertEqual(len(python_program(text, caller_command=True)), 1)

    def test_no_form_of_the_os_calls_that_start_programs_is_allowed(self) -> None:
        for call in (
            'os.system("curl --version")', "os.popen(command)", "os.startfile(path)", "os.execv(path, args)",
            "os.execvp('curl', ['curl'])", "os.spawnl(os.P_WAIT, 'curl', 'curl')", "os.posix_spawn(path, args, env)",
            "os.spawnvp(os.P_WAIT, 'git', ['git'])",
        ):
            for caller_command in (False, True):
                with self.subTest(call=call, caller_command=caller_command):
                    self.assertGreaterEqual(len(python_program(f"import os\n{call}\n", caller_command)), 1)
        text = 'import os\ncommand = "curl --version"\nos.system(command)\n'
        self.assertEqual(len(python_program(text, caller_command=True)), 1)

    def test_shutil_which_is_not_allowed_under_any_name(self) -> None:
        for text in (
            'import shutil\nshutil.which("npm")\n',
            'import shutil as sh\nsh.which("npm")\n',
            'from shutil import which\nwhich("npm")\n',
            'from shutil import which as find\nfind("npm")\n',
            "import shutil\nfind = shutil.which\n",
        ):
            for caller_command in (False, True):
                with self.subTest(text=text, caller_command=caller_command):
                    self.assertEqual(len(python_program(text, caller_command)), 1)
        text = 'import shutil, subprocess\nprogram = shutil.which("npm")\nsubprocess.run([program])\n'
        for caller_command in (False, True):
            with self.subTest(caller_command=caller_command):
                self.assertGreaterEqual(len(python_program(text, caller_command)), 2)
        self.assertEqual(python_program("import shutil\nshutil.copy('a', 'b')\n"), [])

    def test_the_executable_keyword_must_be_the_interpreter(self) -> None:
        for text in (
            'import subprocess\nsubprocess.run(["git", "--version"], executable="curl")\n',
            'import subprocess\nsubprocess.run(["git", "--version"], executable=program)\n',
            'import subprocess\nsubprocess.run(["git"], executable=None)\n',
        ):
            with self.subTest(text=text):
                self.assertEqual(len(python_program(text)), 1)
        text = 'import subprocess, sys\nsubprocess.run(["git", "--version"], executable=sys.executable)\n'
        self.assertEqual(python_program(text), [])

    def test_every_way_to_import_a_module_by_name_is_checked(self) -> None:
        for text in (
            'from builtins import __import__ as load\nload("yaml")\n',
            'import builtins\nbuiltins.__import__("yaml")\n',
            'import builtins as b\nb.__import__("yaml")\n',
            'import importlib as il\nil.__import__("yaml")\n',
            'from importlib import import_module as load\nload("yaml")\n',
            'from importlib import __import__\n__import__("yaml")\n',
        ):
            with self.subTest(text=text):
                self.assertEqual(len(python_import_problems("x.py", text, [])), 1)
        for text in (
            'from builtins import __import__ as load\nload("json")\n',
            'import importlib as il\nil.import_module("json")\n',
        ):
            with self.subTest(text=text):
                self.assertEqual(python_import_problems("x.py", text, []), [])
        self.assertEqual(len(python_import_problems("x.py", "from builtins import __import__ as load\nload(name)\n", [])), 1)
        self.assertEqual(len(python_import_problems("x.py", "load = __import__\n", [])), 1)

    def test_the_code_a_helper_gives_the_interpreter_is_checked_too(self) -> None:
        start = "import subprocess, sys\nsubprocess.run([sys.executable, %s])\n"
        for arguments in (
            '"-c", "import yaml"',
            '"-I", "-c", "import yaml"',
            '"-c", "import subprocess\\nsubprocess.run([\'curl\'])"',
            '"-c", "import os\\nos.system(\'curl\')"',
            '"-c", code',
            '"-c"',
            '"-m", "yaml"',
            '"-m", module',
            '"-m", "webbrowser"',
        ):
            with self.subTest(arguments=arguments):
                self.assertGreaterEqual(len(python_program(start % arguments)), 1)
        for arguments in ('"-c", "import json"', '"-c", "print(1)"', '"-m", "unittest", "-v"', '"x.py"'):
            with self.subTest(arguments=arguments):
                self.assertEqual(python_program(start % arguments), [])

    def test_a_shell_fails_even_for_a_command_the_caller_gives(self) -> None:
        self.assertEqual(len(python_program('import subprocess\nsubprocess.run(["git"], shell=True)\n')), 1)
        text = "import subprocess\ndef main(args):\n    subprocess.run(args.command, shell=True)\n"
        self.assertEqual(len(python_program(text, True)), 1)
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

    def test_a_shell_option_fails_unless_it_is_false(self) -> None:
        load = "const { spawn, spawnSync, execFile, execFileSync } = require('node:child_process');\n"
        for text in (
            "spawnSync('git', ['--version && curl --version'], {shell: true});",
            "spawn('git', [], { stdio: 'inherit', shell: true });",
            "spawn('git', [], { shell: flag });",
            "spawn('git', [], { shell });",
            "spawn('git', [], { shell: 'bash' });",
            "execFile('git', [], { shell: true }, () => {});",
            "spawn(process.execPath, [SERVER], {\n  env,\n  shell: true\n});",
            "execFileSync('git', ['x'], options, { shell: true });",
        ):
            with self.subTest(text=text):
                self.assertEqual(len(javascript_program_problems("x.cjs", load + text, False)), 1)
        for text in (
            "spawn('git', [], { shell: false });",
            "spawn('git', ['shell'], { stdio: 'inherit', shell : false });",
            "spawn(process.execPath, [SERVER], {\n  env: serverEnvironment(),\n  shell: false\n});",
            "spawn('git', ['--shell']);\nconst shell = true;",
        ):
            with self.subTest(text=text):
                self.assertEqual(javascript_program_problems("x.cjs", load + text, False), [])

    def test_exec_and_exec_sync_are_not_allowed_in_any_form(self) -> None:
        for load in (
            "const { exec } = require('node:child_process');",
            "const { execSync, spawn } = require('node:child_process');",
            "import { exec } from 'node:child_process';",
        ):
            for use in ("exec('git status');", "execSync('git status');", "exec(command);", "const run = exec;"):
                with self.subTest(load=load, use=use):
                    self.assertNotEqual(javascript_program_problems("x.cjs", f"{load}\n{use}\n", False), [])
        load = "const { execFile } = require('node:child_process');\n"
        self.assertEqual(javascript_program_problems("x.cjs", load, False), [])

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


class NetworkCheckTests(unittest.TestCase):
    NONE = Helper("preview")
    ONE = Helper("preview", http_requests=1)
    NO_REQUEST = Helper("preview", http_requests=0)
    PAGE = Helper("preview", page_socket=True)
    LOAD_FORMS = (
        "const m = require('{}');", "import m from '{}';", "import('{}');", "import '{}';", "export * from '{}';",
    )
    SOCKET_URL = "function socketUrl() {\n  return 'ws://' + window.location.host + path;\n}\n"

    def js(self, text: str, helper: Helper | None = None) -> list[str]:
        return javascript_network_problems("x.cjs", text + "\n", helper or self.NONE)

    def test_the_real_helpers_declare_what_they_reach(self) -> None:
        self.assertEqual(HELPERS[SERVER].http_requests, 0)
        self.assertEqual(HELPERS[START_SERVER].http_requests, 1)
        self.assertTrue(HELPERS["skills/upshot-plan/scripts/helper.js"].page_socket)
        self.assertIsNone(HELPERS["tools/upshot.mjs"].http_requests)

    def test_a_module_that_reaches_a_network_fails_in_every_form_with_or_without_the_prefix(self) -> None:
        for module in ("https", "http2", "net", "tls", "dgram", "dns", "dns/promises", "inspector", "inspector/promises"):
            for prefix in ("node:", ""):
                for form in self.LOAD_FORMS:
                    text = form.format(prefix + module)
                    with self.subTest(text=text):
                        problems = self.js(text, self.ONE)
                        self.assertTrue(any(f"node:{module}" in problem for problem in problems), problems)
        for module in ("fs", "path", "crypto"):
            with self.subTest(module=module):
                self.assertEqual(self.js(f"const m = require('node:{module}');"), [])

    def test_node_http_needs_a_declared_count(self) -> None:
        text = "const http = require('node:http');\nhttp.createServer(f);"
        self.assertEqual(len(self.js(text)), 1)
        self.assertNotEqual(self.js(text.replace("node:http", "http"), self.NO_REQUEST), [])
        self.assertEqual(self.js(text, self.NO_REQUEST), [])

    def test_the_request_count_is_exact(self) -> None:
        load = "const http = require('node:http');\n"
        one = load + "function r() { return http.request({ host }, f); }"
        self.assertEqual(self.js(one, self.ONE), [])
        self.assertEqual(self.js(one + "\nhttp.createServer(f);", self.ONE), [])
        problems = self.js(one + "\nhttp.request({}, g);", self.ONE)
        self.assertEqual(len(problems), 1)
        self.assertIn("2 outbound requests", problems[0])
        self.assertIn("only 1 is allowed", problems[0])
        self.assertEqual(len(self.js(load + "http.createServer(f);", self.ONE)), 1)
        self.assertEqual(len(self.js(one, self.NO_REQUEST)), 1)

    def test_node_http_is_allowed_only_in_one_form_and_for_two_uses(self) -> None:
        load = "const http = require('node:http');\n"
        for text in (
            load + "http.get(u, f);",
            load + "const agent = http.globalAgent;",
            load + "use(http);",
            load + "const other = http;",
            load + "promisify(http.request)",
            load + "const { request } = http;",
            "const { request } = require('node:http');",
            "const h = require('node:http');",
            "import http from 'node:http';",
            load + load.replace("http", "http", 1),
        ):
            with self.subTest(text=text):
                self.assertNotEqual(self.js(text, self.ONE), [])
        self.assertTrue(any("form other than" in problem for problem in self.js("const h = require('node:http');", self.ONE)))

    def test_a_comment_or_a_string_is_not_a_use_of_http(self) -> None:
        text = "const http = require('node:http');\n// http.request(a)\nconst s = 'http.get(b)';\n/* use(http) */\nhttp.createServer(f);"
        self.assertEqual(self.js(text, self.NO_REQUEST), [])
        self.assertEqual(self.js("// const h = require('node:https');\nconst s = \"require('node:net')\";"), [])
        self.assertEqual(self.js("const m = { http: 1 }; m.http.get(x);"), [])

    def test_fetch_and_the_other_page_requests_fail(self) -> None:
        for text in (
            "fetch('https://x.example')", "globalThis.fetch(u)", "await fetch(u)", "window.fetch(u)", "self.fetch(u)",
            "new XMLHttpRequest()", "new EventSource(u)", "navigator.sendBeacon(u)", "importScripts(u)",
        ):
            with self.subTest(text=text):
                self.assertEqual(len(self.js(text)), 1)
        for text in ("cache.fetch(key)", "// fetch(u)", "const s = 'fetch(u)';", "refetch(u)", "const fetched = 1;"):
            with self.subTest(text=text):
                self.assertEqual(self.js(text), [])

    def test_a_web_socket_goes_only_to_the_pages_own_address(self) -> None:
        good = self.SOCKET_URL + "var s = new WebSocket(socketUrl());"
        self.assertEqual(self.js(good, self.PAGE), [])
        self.assertEqual(len(self.js(good, self.NONE)), 1)
        self.assertEqual(len(self.js(good + "\nvar t = new WebSocket(socketUrl());", self.PAGE)), 1)
        self.assertEqual(len(self.js(self.SOCKET_URL + "new WebSocket('wss://x.example');", self.PAGE)), 1)
        self.assertEqual(len(self.js("new WebSocket(socketUrl());", self.PAGE)), 1)
        self.assertEqual(self.js(self.SOCKET_URL + "var o = WebSocket.OPEN; // new WebSocket(u)\nnew WebSocket(socketUrl());", self.PAGE), [])
        self.assertEqual(len(self.js(self.SOCKET_URL, self.PAGE)), 1)
        for body in ("return 'wss://x.example/ws';", "return 'ws://' + 'x.example';"):
            with self.subTest(body=body):
                text = "function socketUrl() {\n  " + body + "\n}\nnew WebSocket(socketUrl());"
                self.assertNotEqual(self.js(text, self.PAGE), [])
        literal = "function socketUrl() {\n  return window.location.host + 'wss://x.example';\n}\nnew WebSocket(socketUrl());"
        self.assertNotEqual(self.js(literal, self.PAGE), [])

    def test_a_name_that_could_reach_a_network_fails_however_it_is_held_or_called(self) -> None:
        for text in (
            "const send = fetch; send(url)", "fetch?.(url)", "const f = globalThis.fetch;", "window.fetch?.(u)",
            "globalThis['fetch'](u)", 'self["fetch"](u)', "const { fetch } = globalThis;",
            "new globalThis.WebSocket(url)", "const W = WebSocket;", "WebSocket.prototype", "globalThis['WebSocket']",
            "process.getBuiltinModule('node:https')", "const { getBuiltinModule } = process;",
            "process.getBuiltinModule?.('node:net')", "process['getBuiltinModule']('node:net')",
        ):
            with self.subTest(text=text):
                self.assertNotEqual(self.js(text), [])
                self.assertNotEqual(self.js(text, self.PAGE), [])
        for text in (
            "// fetch(u) globalThis.fetch getBuiltinModule new WebSocket(u)", "const s = 'fetch WebSocket getBuiltinModule';",
            "cache.fetch(key)", "const fetched = 1; prefetch(); refetch();", "const a = ['fetch'.length];", "x['fetched']",
            "const secWebSocketKey = 1;",
        ):
            with self.subTest(text=text):
                self.assertEqual(self.js(text), [])

    def test_a_page_socket_file_may_name_web_socket_only_to_open_the_one_socket_and_read_open(self) -> None:
        good = self.SOCKET_URL + "new WebSocket(socketUrl()); if (s.readyState === WebSocket.OPEN) {}"
        self.assertEqual(self.js(good, self.PAGE), [])
        for extra in (
            "new globalThis.WebSocket(socketUrl());", "const W = WebSocket;", "WebSocket.prototype;", "window.WebSocket.OPEN;",
            "new WebSocket(socketUrl());",
        ):
            with self.subTest(extra=extra):
                self.assertNotEqual(self.js(good + "\n" + extra, self.PAGE), [])
        self.assertNotEqual(self.js(self.SOCKET_URL + "new WebSocket(socketUrl()); WebSocket.OPEN;", self.NONE), [])

    def test_a_page_checks_the_script_inside_it(self) -> None:
        page = "<html><script>fetch('/x');</script><p>fetch(u)</p></html>\n"
        self.assertEqual(len(javascript_network_problems("x.html", page, self.NONE)), 1)

    def test_the_real_files_with_a_network_reach_added_fail(self) -> None:
        added = real_text(START_SERVER) + "\nconst https = require('node:https');\n"
        problems = javascript_network_problems(START_SERVER, added, HELPERS[START_SERVER])
        self.assertEqual(len(problems), 1)
        self.assertIn("node:https", problems[0])
        added = real_text(SERVER) + "\nhttp.request({});\n"
        self.assertNotEqual(javascript_network_problems(SERVER, added, HELPERS[SERVER]), [])
        page = "skills/upshot-plan/scripts/helper.js"
        added = real_text(page) + "\nfetch('/x');\n"
        self.assertNotEqual(javascript_network_problems(page, added, HELPERS[page]), [])
        for rel in (SERVER, START_SERVER, page):
            with self.subTest(rel=rel):
                self.assertEqual(javascript_network_problems(rel, real_text(rel), HELPERS[rel]), [])
        brief = "skills/upshot-tasks/scripts/task_brief.py"
        self.assertNotEqual(python_network_problems(brief, real_text(brief) + "\nimport socket\n"), [])
        self.assertEqual(python_network_problems(brief, real_text(brief)), [])

    def test_each_python_module_that_reaches_a_network_fails_in_every_form(self) -> None:
        modules = (
            "socket", "socketserver", "ssl", "http", "ftplib", "smtplib", "poplib", "imaplib", "telnetlib", "nntplib",
            "xmlrpc", "asyncio", "urllib.request", "http.client", "xmlrpc.client",
        )
        for module in modules:
            top = module.split(".")[0]
            for text in (
                f"import {module}\n", f"import {module} as y\n", f"from {module} import z\n",
                f'import importlib\nimportlib.import_module("{module}")\n',
            ):
                with self.subTest(text=text):
                    problems = python_network_problems("x.py", text)
                    self.assertEqual(len(problems), 1, problems)
                    self.assertIn(f"imports {module}, which reaches a network", problems[0])
        for text in ("import urllib.parse\n", "from urllib.parse import quote\n", "import json\n", "import urllib\n", "import os, sys\n"):
            with self.subTest(text=text):
                self.assertEqual(python_network_problems("x.py", text), [])
        for text in ("import _ssl\n", "from _socket import socket\n", "import _asyncio\n", 'import importlib\nimportlib.import_module("_socket")\n', '__import__("_ssl")\n'):
            with self.subTest(text=text):
                self.assertEqual(len(python_network_problems("x.py", text)), 1)
        self.assertEqual(len(python_network_problems("x.py", "from urllib import request\n")), 1)
        self.assertEqual(len(python_network_problems("x.py", "from urllib import parse, request\n")), 1)


def node_available() -> str | None:
    return shutil.which("node")


class RunProofTests(unittest.TestCase):
    def test_a_listed_helper_that_no_step_loaded_is_reported(self) -> None:
        listed = ["tools/upshot.mjs", "tools/unused.mjs"]
        loaded = [str(ROOT / "tools" / "upshot.mjs"), str(ROOT / "tools" / "other.mjs")]
        self.assertEqual(
            out_of_box.unreached_problems("plan tools", listed, loaded),
            ["tools/unused.mjs: is listed under the plan tools step, but that step never loaded it"],
        )
        self.assertEqual(out_of_box.unreached_problems("plan tools", listed[:1], loaded), [])
        self.assertEqual(len(out_of_box.unreached_problems("plan tools", listed, [])), 2)

    def test_loaded_paths_compare_by_resolved_path(self) -> None:
        loaded = [str(ROOT / "tools" / "plans" / ".." / "upshot.mjs")]
        self.assertEqual(out_of_box.unreached_problems("plan tools", ["tools/upshot.mjs"], loaded), [])
        if out_of_box.WINDOWS:
            upper = [str(ROOT / "TOOLS" / "UPSHOT.MJS")]
            self.assertEqual(out_of_box.unreached_problems("x", ["tools/upshot.mjs"], upper), [])

    def test_every_node_helper_and_browser_file_belongs_to_a_step_that_proves_it(self) -> None:
        node = [rel for rel in HELPERS if rel.endswith((".cjs", ".mjs"))]
        by_step = [rel for step in out_of_box.STEPS for rel in out_of_box.node_helpers(step)]
        self.assertEqual(sorted(by_step), sorted(node))
        self.assertEqual(
            sorted(out_of_box.browser_helpers()),
            ["skills/upshot-plan/scripts/frame-template.html", "skills/upshot-plan/scripts/helper.js"],
        )

    @unittest.skipUnless(node_available(), "node is not on the PATH")
    def test_a_script_loaded_by_a_child_process_shows_up_in_the_coverage_folder(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            folder = Path(temporary).resolve()
            (folder / "child.cjs").write_text("process.stdout.write('child');\n", encoding="utf-8")
            (folder / "never.cjs").write_text("throw new Error('never loaded');\n", encoding="utf-8")
            (folder / "parent.cjs").write_text(
                "const { execFileSync } = require('node:child_process');\n"
                "execFileSync(process.execPath, [require('node:path').join(__dirname, 'child.cjs')]);\n",
                encoding="utf-8",
            )
            coverage = folder / "coverage"
            env = {**os.environ, "NODE_V8_COVERAGE": str(coverage)}
            subprocess.run([node_available(), str(folder / "parent.cjs")], env=env, check=True, cwd=folder)
            loaded = out_of_box.loaded_scripts(coverage)
            self.assertEqual(out_of_box.unreached_problems("x", ["child.cjs", "parent.cjs"], loaded, folder), [])
            self.assertEqual(len(out_of_box.unreached_problems("x", ["never.cjs"], loaded, folder)), 1)

    def test_the_browser_files_must_appear_in_the_page(self) -> None:
        texts = {"a.js": "// a distinctive first line of the helper script\nx();\n", "b.html": "<p>short</p>\n"}
        self.assertEqual(len(out_of_box.browser_file_problems(texts, "<html>nothing</html>")), 2)
        page = "<html>// a distinctive first line of the helper script\n</html>"
        problems = out_of_box.browser_file_problems(texts, page)
        self.assertEqual(len(problems), 1)
        self.assertIn("b.html", problems[0])
        texts["b.html"] = "<meta name='viewport' content='width=device-width, initial-scale=1'>\n"
        self.assertEqual(out_of_box.browser_file_problems(texts, page + texts["b.html"]), [])

    @unittest.skipUnless(node_available(), "node is not on the PATH")
    def test_the_running_preview_serves_both_browser_files(self) -> None:
        narrow = out_of_box.Narrow(dict(os.environ), [], node_available(), "", {})
        self.assertEqual(out_of_box.preview_page_problems(narrow), [])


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
        job = out_of_box_job()
        self.assertEqual(re.findall(r'node-version: "(\d+)"', job), [str(out_of_box.LOWEST_NODE)])
        self.assertEqual(re.findall(r'python-version: "([\d.]+)"', job), ["3.12"])

    def test_the_strict_run_comes_before_the_first_pip_install(self) -> None:
        job = out_of_box_job()
        self.assertIn("python tests/out_of_box.py --strict", job)
        pip = re.search(r"run:.*pip install", job)
        self.assertIsNotNone(pip)
        self.assertLess(job.index("tests/out_of_box.py --strict"), pip.start())
        self.assertGreater(job.index("tests/out_of_box.py --strict"), job.index("actions/setup-node"))


def out_of_box_job() -> str:
    """The text of the job of the validation workflow that runs the out-of-the-box check."""
    workflow = real_text(".github/workflows/validate.yml")
    jobs = re.findall(r"^  [\w-]+:\n.*?(?=^  \S|\Z)", workflow, re.M | re.S)
    found = [job for job in jobs if "tests/out_of_box.py" in job]
    assert len(found) == 1, "one job of the workflow runs the out-of-the-box check"
    return found[0]


if __name__ == "__main__":
    unittest.main()
