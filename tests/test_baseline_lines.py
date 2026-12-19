from __future__ import annotations

import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

import baseline_lines
from baseline_lines import (
    ALLOWED_LICENSE_LINES, ALLOWED_LINES, HASH_FILE, LICENSE_FILES, BaselineError,
    check, decode, line_hash, matches, read_baseline, text_hashes, tracked_text, write,
)

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = Path(baseline_lines.__file__)
THIRTY = "x" * 30


def run_script(*arguments: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run([sys.executable, str(SCRIPT), *arguments], capture_output=True, text=True, cwd=ROOT)


def git(cwd: Path, *arguments: str) -> str:
    identity = ["-c", "user.name=Test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgsign=false"]
    result = subprocess.run(["git", *identity, *arguments], cwd=cwd, capture_output=True, text=True, check=True)
    return result.stdout.strip()


class LineHashTests(unittest.TestCase):
    def test_a_line_counts_from_thirty_characters_after_trimming(self) -> None:
        self.assertIsNone(line_hash("x" * 29))
        self.assertIsNone(line_hash("   " + "x" * 29 + "\t\r\n"))
        self.assertIsNotNone(line_hash(THIRTY))
        self.assertEqual(line_hash("    " + THIRTY + "  \r\n"), line_hash(THIRTY))

    def test_length_is_measured_before_runs_of_space_are_collapsed(self) -> None:
        wide = "a" * 10 + " " * 12 + "b" * 10  # 32 characters, 21 once collapsed
        self.assertIsNotNone(line_hash(wide))
        self.assertIsNone(line_hash("a" * 10 + " " + "b" * 10))

    def test_runs_of_space_are_collapsed_before_hashing(self) -> None:
        self.assertEqual(line_hash("const value   =\tcompute(first,  second);"), line_hash("const value = compute(first, second);"))
        self.assertNotEqual(line_hash(THIRTY), line_hash("y" * 30))

    def test_a_hash_is_twelve_hexadecimal_digits(self) -> None:
        self.assertRegex(line_hash(THIRTY), r"^[0-9a-f]{12}$")


class MatchTests(unittest.TestCase):
    def test_a_baseline_line_is_reported_with_its_number(self) -> None:
        line = "const answer = computeTheAnswer(input);"
        baseline = text_hashes(line)
        text = "first line that is long enough to count\n\t" + line + "  \nshort\n"
        self.assertEqual(matches("a.js", text, baseline), [(2, line)])
        self.assertEqual(matches("a.js", "const answer = computeAnotherAnswer(input);\n", baseline), [])

    def test_allowed_lines_pass_and_license_lines_pass_only_in_the_license_files(self) -> None:
        allowed = next(iter(ALLOWED_LINES))
        sentence = ALLOWED_LICENSE_LINES[0]
        baseline = text_hashes(allowed + "\n" + sentence)
        self.assertEqual(matches("tests/a.mjs", "  " + allowed + "\n", baseline), [])
        self.assertEqual(sorted(LICENSE_FILES), ["LICENSE-MIT", "dist/THIRD-PARTY-LICENSES.txt"])
        for name in LICENSE_FILES:
            self.assertEqual(matches(name, sentence + "\n", baseline), [])
        for name in ("skills/a.md", "dist/vendor.mjs", "dist/client/THIRD-PARTY-LICENSES.txt", "app/THIRD-PARTY-LICENSES.txt"):
            with self.subTest(name=name):
                self.assertEqual(matches(name, sentence + "\n", baseline), [(1, sentence)])

    def test_every_allowed_line_has_a_reason_and_is_in_the_baseline(self) -> None:
        baseline = read_baseline()
        for line, reason in ALLOWED_LINES.items():
            with self.subTest(line=line):
                self.assertGreater(len(reason), 20)
                self.assertIn(line_hash(line), baseline, "not in the baseline: remove it from the list")
        for name, reason in LICENSE_FILES.items():
            with self.subTest(name=name):
                self.assertGreater(len(reason), 20)
        for line in ALLOWED_LICENSE_LINES:
            with self.subTest(line=line):
                self.assertIn(line_hash(line), baseline, "not in the baseline: remove it from the list")
        self.assertLessEqual(len(ALLOWED_LINES), 10, "the list of allowed lines is meant to stay short")


class EncodingTests(unittest.TestCase):
    LINE = "const answer = computeTheAnswer(input);"

    def test_a_byte_order_mark_does_not_hide_the_first_line(self) -> None:
        baseline = text_hashes(self.LINE)
        encodings = {"utf-8-sig": "UTF-8 with a mark", "utf-16": "UTF-16", "utf-16-be": "UTF-16, big end first"}
        with tempfile.TemporaryDirectory() as directory:
            for encoding, label in encodings.items():
                marked = Path(directory) / f"{encoding}.js"
                data = (self.LINE + "\nlast\n").encode(encoding)
                marked.write_bytes(b"\xfe\xff" + data if encoding == "utf-16-be" else data)
                with self.subTest(encoding=label):
                    self.assertEqual(check([str(marked)], baseline=baseline), [f"{marked.as_posix()}:1: {self.LINE}"])

    def test_bytes_that_are_not_text_are_read_without_an_error(self) -> None:
        self.assertEqual(text_hashes(decode(b"\x89PNG\r\n\x1a\n\x00\xff\xfe" * 20)), set())


class TrackedFileTests(unittest.TestCase):
    LINE = "const answer = computeTheAnswer(input);"

    def test_a_tracked_file_missing_from_the_working_tree_is_read_from_the_index(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            git(root, "init", "-q")
            (root / "kept.js").write_text("nothing in this file matches anything\n", encoding="utf-8")
            (root / "absent.js").write_text("first line of a file that is absent\n" + self.LINE + "\n", encoding="utf-8")
            git(root, "add", "kept.js", "absent.js")
            git(root, "commit", "-q", "-m", "one")
            (root / "absent.js").unlink()
            self.assertIn(self.LINE, tracked_text("absent.js", root))
            self.assertEqual(check([], root=root, baseline=text_hashes(self.LINE)), [f"absent.js:2: {self.LINE}"])

    def test_a_named_file_that_does_not_exist_is_an_error(self) -> None:
        with self.assertRaises(BaselineError):
            check(["no-such-file.js"], baseline={"0" * 12})


class BaselineFileTests(unittest.TestCase):
    def test_the_committed_file_holds_only_sorted_hashes(self) -> None:
        lines = HASH_FILE.read_text(encoding="ascii").splitlines()
        self.assertGreater(len(lines), 20000)
        self.assertEqual(lines, sorted(set(lines)))
        self.assertTrue(all(re.fullmatch(r"[0-9a-f]{12}", line) for line in lines))

    def test_no_tracked_line_matches_the_baseline(self) -> None:
        self.assertEqual(check([]), [])

    def test_the_command_fails_on_a_copy_that_holds_a_baseline_line(self) -> None:
        # An allowed license sentence is a real baseline line. Outside LICENSE nothing allows it.
        with tempfile.TemporaryDirectory() as directory:
            copy = Path(directory) / "copy.md"
            copy.write_text("A line of our own that is long enough.\n" + ALLOWED_LICENSE_LINES[1] + "\n", encoding="utf-8")
            result = run_script("check", str(copy))
            self.assertEqual(result.returncode, 1, result.stderr)
            self.assertIn("copy.md:2: " + ALLOWED_LICENSE_LINES[1], result.stdout)
            self.assertIn("1 line(s) match the baseline", result.stderr)
            copy.write_text("A line of our own that is long enough.\n", encoding="utf-8")
            self.assertEqual(run_script("check", str(copy)).returncode, 0)

    def test_the_command_passes_on_this_repository(self) -> None:
        result = run_script("check")
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)

    def test_a_missing_baseline_file_fails_the_check(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            with self.assertRaises(BaselineError):
                read_baseline(Path(directory) / "absent.txt")
            empty = Path(directory) / "empty.txt"
            empty.write_text("", encoding="ascii")
            with self.assertRaises(BaselineError):
                read_baseline(empty)


class WriteTests(unittest.TestCase):
    def setUp(self) -> None:
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.clone = Path(self.directory.name) / "clone"
        self.clone.mkdir()
        self.out = Path(self.directory.name) / "hashes.txt"
        git(self.clone, "init", "-q")
        (self.clone / "a.txt").write_text("a committed line that is long enough to count\nshort\n", encoding="utf-8")
        git(self.clone, "add", "a.txt")
        git(self.clone, "commit", "-q", "-m", "one")
        self.first = git(self.clone, "rev-parse", "HEAD")
        # The second commit drops the first one's line, so each commit holds a line the other lacks.
        (self.clone / "a.txt").write_text("a line that only the second commit holds\nshort\n", encoding="utf-8")
        git(self.clone, "add", "a.txt")
        git(self.clone, "commit", "-q", "-m", "two")
        self.second = git(self.clone, "rev-parse", "HEAD")

    def test_it_keeps_the_lines_of_both_commits_and_reads_them_from_git(self) -> None:
        (self.clone / "a.txt").write_text("an uncommitted edit that is long enough to count\n", encoding="utf-8")
        for commits in ([self.first, self.second], [self.second, self.first]):
            with self.subTest(commits=commits):
                self.assertEqual(write(self.clone, commits, self.out), 2)
                hashes = self.out.read_text(encoding="ascii").split()
                self.assertEqual(sorted(hashes), hashes)
                self.assertIn(line_hash("a committed line that is long enough to count"), hashes)
                self.assertIn(line_hash("a line that only the second commit holds"), hashes)
                self.assertNotIn(line_hash("an uncommitted edit that is long enough to count"), hashes)

    def test_anything_but_two_commits_that_exist_writes_nothing(self) -> None:
        self.out.write_text("kept\n", encoding="ascii")
        absent = "0" * 40
        cases = (
            (self.clone, [self.first, absent]),
            (self.clone, [self.first[:12], self.second]),
            (self.clone, []),
            (self.clone, [self.first]),
            (self.clone, [self.first, self.first]),
            (self.clone, [self.first, self.second, self.first]),
            (Path(self.directory.name) / "no-clone", [self.first, self.second]),
        )
        for clone, commits in cases:
            with self.subTest(clone=clone.name, commits=commits):
                with self.assertRaises(BaselineError):
                    write(clone, commits, self.out)
                self.assertEqual(self.out.read_text(encoding="ascii"), "kept\n")

    def test_the_write_command_reports_a_missing_clone(self) -> None:
        before = HASH_FILE.read_bytes()
        result = run_script("write", str(Path(self.directory.name) / "no-clone"), self.first, self.second)
        self.assertEqual(result.returncode, 2)
        self.assertIn("is not a directory", result.stderr)
        one_commit = run_script("write", str(self.clone), self.first)
        self.assertEqual(one_commit.returncode, 2)
        self.assertEqual(HASH_FILE.read_bytes(), before)


if __name__ == "__main__":
    unittest.main()
