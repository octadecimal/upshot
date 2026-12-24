"""What each role reads at the start stays within the limits in `reading_budgets`."""
from __future__ import annotations

import os
import re
import tempfile
import unittest
from pathlib import Path

import reading_budgets
from test_package import PLUGIN_ROOT


class ReadingBudgetTests(unittest.TestCase):
    def test_each_role_reads_within_its_limit(self) -> None:
        for name, role in reading_budgets.ROLES.items():
            with self.subTest(role=name):
                size = reading_budgets.role_size(PLUGIN_ROOT, role)
                self.assertIsNone(reading_budgets.budget_problem(name, size, role.limit))

    def test_each_skill_body_is_within_its_limit(self) -> None:
        pages = reading_budgets.skill_pages(PLUGIN_ROOT)
        self.assertTrue(pages)
        for skill, page in pages.items():
            with self.subTest(skill=skill):
                self.assertIsNone(reading_budgets.body_problem(skill, page.read_text(encoding="utf-8")))

    def test_every_skill_on_disk_is_checked(self) -> None:
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            (root / "skills" / "new-one").mkdir(parents=True)
            (root / "skills" / "new-one" / "SKILL.md").write_bytes(b"x")
            self.assertEqual(list(reading_budgets.skill_pages(root)), ["new-one"])

    def test_a_shared_page_counts_once_across_choices(self) -> None:
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            (root / "shared.md").write_bytes(b"1234\n")
            (root / "b.md").write_bytes(b"12\n")
            role = reading_budgets.Role(0, ((("shared.md",), ("b.md",)), (("shared.md",),)))
            self.assertEqual(reading_budgets.role_size(root, role), 6 + 4)

    def test_a_last_line_without_a_newline_adds_no_bytes(self) -> None:
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            (root / "a.md").write_bytes(b"## One\n1\n## Two\n2")
            self.assertEqual(reading_budgets.role_size(root, reading_budgets.Role(0, ("a.md",))), 20)
            self.assertEqual(reading_budgets.role_size(root, reading_budgets.Role(0, ("a.md#two",))), 9)

    def test_an_opening_stops_before_the_first_subsection(self) -> None:
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            (root / "a.md").write_bytes(b"# Page\n0\n## One\n1\n## Two\n2\n### Sub\n3\n")
            def size(entry: str) -> int:
                return reading_budgets.role_size(root, reading_budgets.Role(0, (entry,)))
            self.assertEqual(size("a.md^"), len("# Page\r\n0\r\n"))
            self.assertEqual(size("a.md#two^"), len("## Two\r\n2\r\n"))
            self.assertEqual(size("a.md#one..two^"), len("## One\r\n1\r\n## Two\r\n2\r\n"))
            with self.assertRaises(ValueError):
                size("a.md#two..one^")

    def test_the_build_reading_list_and_the_budget_name_the_same_sections(self) -> None:
        # Each line links one page and names its sections by their headings.
        folder = PLUGIN_ROOT / "skills/upshot-build/references"
        listed = (folder / "reading.md").read_text(encoding="utf-8")
        # A section counted only up to its first subsection says so, and when the rest applies.
        opening = r" \(opening only, with the rest [^();]+\)$"
        named: set[tuple[str, str, bool]] = set()
        for target, names in re.findall(r"^- \[[^\]]+\]\(([^)]+)\): (.+)\.$", listed, re.M):
            path = os.path.relpath(folder / target, PLUGIN_ROOT).replace(os.sep, "/")
            for name in re.split("; | through ", names):
                if name in ("the opening", "all of it"):
                    named.add((path, "", name == "the opening"))
                    continue
                title = re.sub(opening, "", name)
                named.add((path, reading_budgets.anchor_of(title), title != name))
        # A provider page's headings name its host, so those sections are links of their own.
        for target in re.findall(r"\]\((\.\.[^)#]+/providers/[^)]+#[^)]+)\)", listed):
            path, _, anchor = target.partition("#")
            named.add((os.path.relpath(folder / path, PLUGIN_ROOT).replace(os.sep, "/"), anchor, False))
        counted: set[tuple[str, str, bool]] = set()
        for read in reading_budgets.ROLES["build coordinator"].reads:
            for entry in [read] if isinstance(read, str) else [each for option in read for each in option]:
                # The list itself is the one page the list does not name.
                if entry.startswith(("references/", "docs/", "skills/upshot-build/references/")) and not entry.endswith("/reading.md"):
                    path, _, anchors = entry.removesuffix("^").partition("#")
                    *first, last = anchors.split("..")
                    counted.update((path, anchor, False) for anchor in first)
                    counted.add((path, last, entry.endswith("^")))
        self.assertEqual(sorted(named), sorted(counted))

    def test_each_limited_file_is_within_its_limit(self) -> None:
        for path, limit in reading_budgets.FILE_LIMITS.items():
            with self.subTest(path=path):
                text = (PLUGIN_ROOT / path).read_text(encoding="utf-8")
                self.assertIsNone(reading_budgets.file_problem(path, text))
                over = "a" * (limit + 1)
                self.assertIn("over its limit", reading_budgets.file_problem(path, over) or "")

    def test_a_role_fails_one_byte_over_its_limit(self) -> None:
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            (root / "page.md").write_bytes(b"# Page\n\n## One\n\ntext\n\n### Sub\n\nmore\n\n## Two\n\nlast\n")
            whole = reading_budgets.role_size(root, reading_budgets.Role(0, ("page.md",)))
            self.assertEqual(whole, len((root / "page.md").read_bytes().replace(b"\n", b"\r\n")))
            self.assertIsNone(reading_budgets.budget_problem("a", whole, whole))
            self.assertIn("over its limit", reading_budgets.budget_problem("a", whole, whole - 1) or "")

    def test_an_entry_names_a_section_a_run_of_sections_or_the_largest_choice(self) -> None:
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            (root / "a.md").write_bytes(b"## One\n1\n### Sub\n2\n## Two\n3\n")
            (root / "b.md").write_bytes(b"12345678901234567890\n")
            def size(*reads: reading_budgets.Entry) -> int:
                return reading_budgets.role_size(root, reading_budgets.Role(0, reads))
            one = len("## One\r\n1\r\n### Sub\r\n2\r\n")
            self.assertEqual(size("a.md#one"), one)
            self.assertEqual(size("a.md#sub"), len("### Sub\r\n2\r\n"))
            self.assertEqual(size("a.md#one..two"), size("a.md"))
            self.assertEqual(size("a.md#one", "a.md#sub"), one)
            self.assertEqual(size((("a.md#two",), ("b.md",))), 22)
            for wrong in ("a.md#three", "a.md#two..one"):
                with self.subTest(entry=wrong), self.assertRaises(ValueError):
                    size(wrong)

    def test_a_size_is_the_same_with_either_line_ending(self) -> None:
        self.assertEqual(reading_budgets.crlf_bytes("a\nb\n"), reading_budgets.crlf_bytes("a\r\nb\r\n"))
        self.assertEqual(reading_budgets.crlf_bytes("a\nb\n"), 6)

    def test_the_body_limit_counts_bytes_with_windows_line_endings(self) -> None:
        def body(text: str) -> str | None:
            return reading_budgets.body_problem("x", "---\nname: x\n---\n" + text)
        self.assertIsNone(body("a" * 24_000))
        self.assertIn("24001 bytes", body("a" * 24_001) or "")
        self.assertIn("24100 bytes", body("a" * 23_700 + "\n" * 200) or "")
        self.assertIn("over its limit", body("\u00e9" * 12_001) or "")
        with self.assertRaises(ValueError):
            reading_budgets.body_problem("x", "no frontmatter")

    def test_the_built_slice_prompt_names_the_sections_the_slice_owner_budget_counts(self) -> None:
        counted: set[str] = set()
        for entry in reading_budgets.ROLES["slice owner"].reads:
            if isinstance(entry, str) and entry.startswith("references/ci-completion.md#"):
                counted.update(entry.partition("#")[2].split(".."))
        prompt = (PLUGIN_ROOT / "app" / "cli" / "build" / "prompt.ts").read_text(encoding="utf-8")
        line = next(line for line in prompt.splitlines() if "Read references/" in line)
        self.assertEqual(set(re.findall(r"#([\w-]+)", line)), counted)
        self.assertNotIn("model-routing", line)


if __name__ == "__main__":
    unittest.main()
