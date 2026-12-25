from __future__ import annotations

import hashlib
import json
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

import built_files
from built_files import ROOT, DIST, folder_problems, import_problems, layouts, pull_request_problems


def git(cwd: Path, *arguments: str) -> str:
    identity = ["-c", "user.name=Test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgsign=false"]
    result = subprocess.run(["git", *identity, *arguments], cwd=cwd, capture_output=True, text=True, check=True)
    return result.stdout.strip()


def write(root: Path, files: dict[str, str]) -> None:
    for name, text in files.items():
        (root / name).parent.mkdir(parents=True, exist_ok=True)
        (root / name).write_text(text, encoding="utf-8", newline="\n")


def record(dist: Path, **changes: object) -> None:
    """Write a build.json that matches the files in a folder, with any field changed."""
    files = {
        path.relative_to(dist).as_posix(): hashlib.sha256(path.read_bytes()).hexdigest()
        for path in sorted(dist.rglob("*")) if path.is_file() and path.name != "build.json"
    }
    info = {"build": "0123456789ab", "version": "4.0.0-preview.1", "ready": False, "source": "0" * 64, "files": files}
    (dist / "build.json").write_text(json.dumps({**info, **changes}), encoding="utf-8")


class Temporary(unittest.TestCase):
    def setUp(self) -> None:
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name).resolve()


class FolderTests(Temporary):
    def setUp(self) -> None:
        super().setUp()
        write(self.root, {"command.mjs": "export {};\n", "client/app.js": "1;\n"})
        record(self.root)

    def test_the_committed_folder_matches_its_record(self) -> None:
        self.assertEqual(folder_problems(DIST), [])

    def test_a_matching_folder_has_no_problem(self) -> None:
        self.assertEqual(folder_problems(self.root), [])

    def test_check_reads_the_folder_that_it_is_given(self) -> None:
        self.assertEqual(built_files.main(["check", str(self.root)]), 0)
        write(self.root, {"command.mjs": 'const host = "github.com";\n'})
        record(self.root)
        self.assertEqual(built_files.main(["check", str(self.root)]), 1)

    def test_an_edited_an_added_and_a_missing_file_each_fail(self) -> None:
        write(self.root, {"command.mjs": "export {}; // edited\n"})
        self.assertEqual(folder_problems(self.root), ["command.mjs: does not match its hash in build.json"])
        write(self.root, {"command.mjs": "export {};\n", "client/extra.js": "1;\n"})
        self.assertEqual(folder_problems(self.root), ["client/extra.js: is not listed in build.json"])
        (self.root / "client/extra.js").unlink()
        (self.root / "client/app.js").unlink()
        self.assertEqual(folder_problems(self.root), ["client/app.js: is listed in build.json and does not exist"])

    def test_a_folder_without_a_readable_record_fails(self) -> None:
        for text in ("{", "[]", "{}"):
            with self.subTest(text=text):
                (self.root / "build.json").write_text(text, encoding="utf-8")
                self.assertEqual(len(folder_problems(self.root)), 1)
        (self.root / "build.json").unlink()
        self.assertEqual(len(folder_problems(self.root)), 1)


class ImportTests(Temporary):
    def problems(self, text: str) -> list[str]:
        write(self.root, {"a.mjs": text, "b.mjs": "export {};\n"})
        return import_problems(self.root)

    def test_the_committed_modules_import_only_each_other_and_built_ins(self) -> None:
        self.assertEqual(import_problems(DIST), [])

    def test_built_ins_and_files_beside_the_module_are_allowed(self) -> None:
        self.assertEqual(self.problems(
            'import fs from "node:fs";\nimport { b } from "./b.mjs";\nexport { b } from "./b.mjs";\nimport "./b.mjs";\n'
            'const path = __require("node:path");\nconst c = await import("./b.mjs");\nvar http = (__require())("node:http");\n'
        ), [])

    def test_backtick_module_names_use_the_same_allowlist_as_quoted_names(self) -> None:
        for loader in ("import", "require", "(__require())"):
            with self.subTest(loader=loader):
                self.assertEqual(self.problems(f"{loader}(`./b.mjs`);\n"), [])
                self.assertEqual(self.problems(f"{loader}(`fastify`);\n"), [
                    "a.mjs:1: loads fastify, which is not built in",
                ])
                self.assertEqual(self.problems(f"{loader}(`node:${{name}}`);\n"), [
                    "a.mjs:1: loads a module by a name that is not a plain string",
                ])

    def test_each_form_of_an_import_that_is_not_built_in_fails(self) -> None:
        for text in (
            'import fastify from "fastify";', 'import "fastify";', 'export * from "fastify";', 'import fs from "fs";',
            'const a = require("fastify");', 'const a = __require("fastify");', 'const a = (__require())("fastify");',
            'const a = await import("fastify");', 'const a = await import(`${name}`);', 'import { c } from "./absent.mjs";', 'import { c } from "../outside.mjs";',
        ):
            with self.subTest(text=text):
                problems = self.problems(text + "\n")
                self.assertEqual(len(problems), 1, problems)
                self.assertIn("a.mjs:1", problems[0])

    def test_a_renamed_loader_and_a_computed_name_fail(self) -> None:
        for text in (
            "await import(name);", "const a = require(name);", "const a = __require(name);", "const a = (__require())(name);",
            'const a = __require$1("fastify");', 'const a = (__require$1())("fastify");', 'const a = __require$12()("fastify");',
            'const a = (/* @__PURE__ */ __require$1())("fastify");', 'const a = (0, __require)("fastify");',
            'const a = module.require("fastify");', 'const a = require?.("fastify");', 'const a = require("node:" + name);',
            "const a = await import(`node:${name}`);", 'const a = createRequire(import.meta.url)("fastify");',
            "const load = createRequire(folder);", 'process.getBuiltinModule("node:child_process");',
            'process["getBuiltinModule"]("node:fs");', '; import fastify from "fastify";', 'import { "a b" as c } from "fastify";',
        ):
            with self.subTest(text=text):
                problems = self.problems(text + "\n")
                self.assertEqual(len(problems), 1, problems)
                self.assertIn("a.mjs:1", problems[0])

    def test_the_bundlers_own_loader_is_allowed(self) -> None:
        self.assertEqual(self.problems(
            'import { createRequire as __createRequire } from "node:module";\n'
            "function __require() {\n\tconst require = __createRequire(import.meta.url);\n"
            "\t__require = () => require;\n\treturn require;\n}\n"
            "var __require$1 = (() => createRequire(import.meta.url))();\nconst cache = (/* @__PURE__ */ __require()).cache;\n"
            'const a = (/* @__PURE__ */ __require$1())("node:http");\nconst b = import.meta.dirname;\n'
        ), [])

    def test_a_module_outside_the_top_folder_fails_whatever_it_holds(self) -> None:
        for name in ("sub/x.mjs", "sub/x.js", "x.cjs", "x.js", "node_modules/p/index.mjs"):
            with self.subTest(name=name):
                write(self.root, {name: "export {};\n"})
                self.assertEqual(import_problems(self.root), [f"{name}: is not a .mjs file directly in the folder"])
                (self.root / name).unlink()
        write(self.root, {"client/app.js": "export {};\n"})
        self.assertEqual(import_problems(self.root), [])

    def test_a_module_that_starts_programs_must_be_declared(self) -> None:
        for text in ('import { spawn } from "node:child_process";', 'const a = __require("node:cluster");'):
            with self.subTest(text=text):
                self.assertIn("not declared to start programs", "".join(self.problems(text + "\n")))

    def test_a_windows_program_that_the_module_is_not_declared_to_name_fails(self) -> None:
        for text in ('const a = windowsProgram("schtasks.exe");', "const a = `powershell.exe`;", 'const a = "C:\\\\Windows\\\\System32\\\\reg.exe";'):
            with self.subTest(text=text):
                problems = self.problems(text + "\n")
                self.assertEqual(len(problems), 1, problems)
                self.assertIn("names the program", problems[0])
        write(self.root, {"a.mjs": "export {};\n", "programs.mjs": 'const a = [windowsProgram("reg.exe"), windowsProgram("rundll32.exe")];\n'})
        self.assertEqual(import_problems(self.root), [])

    def test_spaced_desktop_executable_is_only_allowed_in_programs(self) -> None:
        code = 'const desktop = "T3 Code (Beta).exe";\n'
        write(self.root, {"programs.mjs": code})
        self.assertEqual(import_problems(self.root), [])
        write(self.root, {"worker.mjs": code})
        self.assertEqual(import_problems(self.root), [
            "worker.mjs:1: names the program T3 Code (Beta).exe, which the file is not declared to start",
        ])

    def test_the_text_of_an_npm_command_file_is_no_program_but_a_plain_node_is(self) -> None:
        write(self.root, {"launcher.mjs": r'''const a = `IF EXIST "%dp0%\\node.exe" (SET "_prog=%dp0%\\node.exe")`;''' + "\n"})
        self.assertEqual(import_problems(self.root), [])
        write(self.root, {"launcher.mjs": 'start("node.exe");\n'})
        self.assertEqual(import_problems(self.root), ["launcher.mjs:1: names the program node.exe, which the file is not declared to start"])

    def test_the_login_script_uses_only_the_standard_library_and_starts_only_what_the_launcher_needs(self) -> None:
        write(self.root, {"login.pyw": "import json\nimport subprocess\nimport requests\nfrom numpy import array\n"})
        self.assertEqual(import_problems(self.root), [
            "login.pyw:3: loads requests, which is not in the Python standard library",
            "login.pyw:4: loads numpy, which is not in the Python standard library",
        ])
        source = (ROOT / "app" / "server" / "login" / "login.pyw").read_text(encoding="utf-8")
        write(self.root, {"login.pyw": source})
        self.assertEqual(import_problems(self.root), [])

    def test_text_that_a_validator_would_write_out_is_not_an_import(self) -> None:
        self.assertEqual(self.problems('equal.code = "require(\\"ajv/dist/runtime/equal\\").default";\n'), [])
        self.assertEqual(self.problems("const line = (path) => `const a = require('${path}')`;\n"), [])


class LayoutTests(Temporary):
    def test_each_host_layout_holds_the_command_and_the_built_files_in_a_path_with_a_space(self) -> None:
        folders = layouts(self.root / "with a space")
        self.assertEqual(sorted(folders), ["Antigravity", "Claude Code", "Codex", "npx"])
        for host, folder in folders.items():
            with self.subTest(host=host):
                self.assertIn(" ", str(folder))
                self.assertTrue((folder / "tools" / "upshot.mjs").is_file())
                self.assertEqual(folder_problems(folder / "dist"), [])
        self.assertFalse((folders["npx"] / "app").exists(), "an npx install holds only the listed files")
        self.assertTrue((folders["Claude Code"] / "app").exists())

    @unittest.skipUnless(shutil.which("node"), "node is not on the PATH")
    def test_the_built_files_run_from_every_layout(self) -> None:
        self.assertEqual(built_files.run_problems(shutil.which("node"), None), [])

    @unittest.skipUnless(shutil.which("node"), "node is not on the PATH")
    def test_commands_report_missing_built_files_without_a_stack_trace(self) -> None:
        copy = self.root / "copy"
        shutil.copytree(ROOT / "tools", copy / "tools")
        shutil.copytree(ROOT / "assets" / "slice-browser", copy / "assets" / "slice-browser")
        shutil.copytree(ROOT / "scripts", copy / "scripts")

        def upshot(*arguments: str) -> subprocess.CompletedProcess[str]:
            command = [shutil.which("node"), str(copy / "tools" / "upshot.mjs"), *arguments]
            sample = ROOT / "tests" / "fixtures" / "sample-repo"
            return subprocess.run(command, cwd=sample, capture_output=True, text=True, encoding="utf-8")

        for arguments in (("dashboard", "--version"), ("inbox", "take"), ("quota",),
                          ("plans", "check"), ("learning", "inspect"), ("dashboard", "unknown")):
            with self.subTest(arguments=arguments):
                result = upshot(*arguments)
                self.assertEqual(result.returncode, 1)
                self.assertEqual(result.stdout, "")
                self.assertIn("This copy of Upshot has no built files", result.stderr)
                self.assertNotIn("    at ", result.stderr, "a message, not a stack trace")


class PullRequestTests(Temporary):
    """Each case builds a small repository whose build copies app/source.txt into dist/."""

    def setUp(self) -> None:
        super().setUp()
        git(self.root, "init", "-q", "-b", "main")
        self.builds: list[Path] = []
        write(self.root, {".gitattributes": "* -text\n", "package.json": '{"version": "4.0.0"}', "app/source.txt": "one\n"})
        self.rebuild()
        self.commit("base")
        git(self.root, "switch", "-q", "-c", "work")

    def rebuild(self, **changes: object) -> None:
        write(self.root, {"dist/out.mjs": (self.root / "app/source.txt").read_text(encoding="utf-8")})
        record(self.root / "dist", **changes)

    def commit(self, message: str) -> None:
        git(self.root, "add", "-A")
        git(self.root, "commit", "-q", "-m", message)

    def problems(self) -> list[str]:
        """Merge the branch into main, as the host does for a pull request, and check the result."""
        git(self.root, "switch", "-q", "--detach", "main")
        git(self.root, "merge", "-q", "--no-ff", "-m", "merge", "work")

        def builder(source: Path, out: Path) -> None:
            self.builds.append(source)
            write(out, {"out.mjs": (source / "app/source.txt").read_text(encoding="utf-8")})
            record(out, ready=json.loads((source / "dist/build.json").read_text(encoding="utf-8"))["ready"],
                   version=json.loads((source / "dist/build.json").read_text(encoding="utf-8"))["version"])

        return pull_request_problems("HEAD^1", "HEAD^2", self.root, builder)

    def test_a_change_to_the_source_alone_builds_nothing_and_passes(self) -> None:
        write(self.root, {"app/source.txt": "two\n"})
        self.commit("source only")
        self.assertEqual(self.problems(), [])
        self.assertEqual(self.builds, [])
        # What every run on main checks: the folder still matches its own record.
        self.assertEqual(folder_problems(self.root / "dist"), [])

    def test_a_fresh_build_passes_and_is_built_from_the_head_commit(self) -> None:
        write(self.root, {"app/source.txt": "two\n"})
        self.rebuild()
        self.commit("source and build")
        git(self.root, "switch", "-q", "main")
        write(self.root, {"app/other.txt": "merged beside it\n"})
        self.commit("another slice")
        self.assertEqual(self.problems(), [])
        self.assertEqual(len(self.builds), 1)
        self.assertNotEqual(self.builds[0], self.root)

    def test_a_hand_edit_fails_even_with_a_matching_record(self) -> None:
        write(self.root, {"dist/out.mjs": "edited by hand\n"})
        record(self.root / "dist")
        self.commit("hand edit")
        self.assertEqual(folder_problems(self.root / "dist"), [])
        problems = self.problems()
        self.assertTrue(any("out.mjs: differs from a fresh build" in problem for problem in problems), problems)

    def test_a_build_left_behind_its_source_fails(self) -> None:
        self.rebuild(source="1" * 64)
        write(self.root, {"app/source.txt": "two\n"})
        self.commit("stale build")
        self.assertTrue(self.problems())

    def test_a_version_change_needs_a_rebuild_only_once_the_build_is_ready(self) -> None:
        write(self.root, {"package.json": '{"version": "4.0.1"}'})
        self.commit("a 3.x release")
        self.assertEqual(self.problems(), [])

    def test_a_ready_build_must_have_the_released_version(self) -> None:
        self.rebuild(version="4.0.0", ready=True)
        self.commit("ready")
        git(self.root, "branch", "-f", "main")
        write(self.root, {"package.json": '{"version": "4.0.1"}'})
        self.commit("release without a build")
        problems = self.problems()
        self.assertEqual(len(problems), 1, problems)
        self.assertIn("is 4.0.0, and package.json is 4.0.1", problems[0])


if __name__ == "__main__":
    unittest.main()
