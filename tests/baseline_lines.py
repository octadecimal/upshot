"""Compare this repository's lines with a committed baseline of line hashes.

    python tests/baseline_lines.py check [FILE ...]
    python tests/baseline_lines.py write CLONE COMMIT COMMIT

`check` reads `tests/baseline-line-hashes.txt` and fails when a line of a tracked file, or of each
FILE when any is given, has a hash the baseline holds. It fetches nothing. A tracked file that is
missing from the working tree, as in a sparse checkout, is read from Git's index, so no tracked
file is skipped. `write` builds the hash file from a local clone of the baseline project at two
different full commit ids. It reads each file from Git at that commit, never from the working tree,
and writes nothing unless both commits were read.

A line counts when it has 30 characters or more once the space at its ends is trimmed. Its runs of
space are collapsed only after that, and then it is hashed. The baseline file holds the first 12
hexadecimal digits of each SHA-256 hash, so it holds none of the baseline's text.

Text is read as UTF-8, or as UTF-16 when the file starts with a UTF-16 byte-order mark. A leading
byte-order mark is dropped, so it cannot hide a file's first line. Bytes that are not valid text
are replaced, so a binary file is read without an error and matches nothing.
"""
from __future__ import annotations

import codecs
import hashlib
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
HASH_FILE = Path(__file__).resolve().parent / "baseline-line-hashes.txt"
MINIMUM_LENGTH = 30
HASH_LENGTH = 12

# Exact lines the check lets through although the baseline holds them, because any author writes
# them the same way. Each has its reason beside it. Reword any other matching line instead of adding
# it here; a new entry needs a reason a reviewer can check.
ALLOWED_LINES = {
    'import assert from "node:assert/strict";': "an import: the one way to load Node's strict assertions in a module",
    'import { fileURLToPath } from "node:url";': "an import: the one way to turn a module's URL into a path",
    "from __future__ import annotations": "an import: the standard first line of a typed Python file",
    "return new Promise((resolve, reject) => {": "a language idiom: wrapping a callback in a promise",
    "if (require.main === module) {": "a language idiom: Node's test for a script run directly",
    "buffer = Buffer.concat([buffer, chunk]);": "a language idiom: collecting the chunks of a Node stream",
}

# The files that may hold the standard MIT terms, each with its reason. No other file may.
LICENSE_FILES = {
    "LICENSE-MIT": "the prior license text remains available for copies already distributed under those terms",
    "dist/THIRD-PARTY-LICENSES.txt": "the build writes it: the packages bundled in dist/ require their MIT notices to go with them",
}
ALLOWED_LICENSE_LINES = (
    'Permission is hereby granted, free of charge, to any person obtaining a copy',
    'of this software and associated documentation files (the "Software"), to deal',
    'in the Software without restriction, including without limitation the rights',
    'to use, copy, modify, merge, publish, distribute, sublicense, and/or sell',
    'copies of the Software, and to permit persons to whom the Software is',
    'furnished to do so, subject to the following conditions:',
    'The above copyright notice and this permission notice shall be included in all',
    'copies or substantial portions of the Software.',
    'THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR',
    'IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,',
    'FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE',
    'AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER',
    'LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,',
    'OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE',
)


class BaselineError(Exception):
    """The baseline could not be read or written."""


def decode(data: bytes) -> str:
    """The text of a file's bytes, without a leading byte-order mark."""
    if data.startswith((codecs.BOM_UTF16_LE, codecs.BOM_UTF16_BE)):
        return data.decode("utf-16", errors="replace")
    return data.decode("utf-8-sig", errors="replace")


def line_hash(line: str) -> str | None:
    """The shortened hash of a line, or None when the trimmed line is under 30 characters."""
    trimmed = line.strip()
    if len(trimmed) < MINIMUM_LENGTH:
        return None
    collapsed = " ".join(trimmed.split())
    return hashlib.sha256(collapsed.encode("utf-8")).hexdigest()[:HASH_LENGTH]


def text_hashes(text: str) -> set[str]:
    return {digest for digest in map(line_hash, text.splitlines()) if digest}


def is_allowed(path: str, line: str) -> bool:
    collapsed = " ".join(line.split())
    if collapsed in ALLOWED_LINES:
        return True
    return path in LICENSE_FILES and collapsed in ALLOWED_LICENSE_LINES


def matches(path: str, text: str, baseline: set[str]) -> list[tuple[int, str]]:
    """Each line of `text` that the baseline holds and the lists do not allow, as (number, line)."""
    return [
        (number, line.strip())
        for number, line in enumerate(text.splitlines(), start=1)
        if line_hash(line) in baseline and not is_allowed(path, line)
    ]


def read_baseline(hash_file: Path = HASH_FILE) -> set[str]:
    if not hash_file.is_file():
        raise BaselineError(f"{hash_file} is missing: write it with the `write` command")
    hashes = set(hash_file.read_text(encoding="ascii").split())
    if not hashes:
        raise BaselineError(f"{hash_file} is empty")
    return hashes


def git(arguments: list[str], cwd: Path) -> bytes:
    result = subprocess.run(["git", *arguments], cwd=cwd, capture_output=True)
    if result.returncode != 0:
        raise BaselineError(f"git {' '.join(arguments)} failed in {cwd}: {result.stderr.decode(errors='replace').strip()}")
    return result.stdout


def tracked_files(root: Path = ROOT) -> list[str]:
    return [name for name in git(["ls-files", "-z"], root).decode("utf-8").split("\0") if name]


def tracked_text(name: str, root: Path = ROOT) -> str:
    """The text of a tracked file: from the working tree, or from the index when it is not there."""
    path = root / name
    return decode(path.read_bytes() if path.is_file() else git(["cat-file", "blob", f":{name}"], root))


def check(paths: list[str], root: Path = ROOT, baseline: set[str] | None = None) -> list[str]:
    """Problems as `path:line: text`, for the given files or, with none, every tracked file."""
    baseline = read_baseline() if baseline is None else baseline
    problems = []
    for name in paths or tracked_files(root):
        if paths:
            if not Path(name).is_file():
                raise BaselineError(f"{name} is not a file")
            text = decode(Path(name).read_bytes())
        else:
            text = tracked_text(name, root)
        relative = name.replace("\\", "/")
        problems.extend(f"{relative}:{number}: {line}" for number, line in matches(relative, text, baseline))
    return problems


def commit_hashes(clone: Path, commit: str) -> set[str]:
    """The hash of every counted line in every file of `commit`, read from Git's objects."""
    if len(commit) != 40 or any(character not in "0123456789abcdef" for character in commit):
        raise BaselineError(f"{commit} is not a full commit id")
    git(["cat-file", "-e", f"{commit}^{{commit}}"], clone)
    hashes: set[str] = set()
    entries = git(["ls-tree", "-r", "-z", commit], clone).decode("utf-8").split("\0")
    for entry in filter(None, entries):
        mode_type_object, _name = entry.split("\t", 1)
        _mode, kind, object_id = mode_type_object.split(" ")
        if kind == "blob":
            hashes |= text_hashes(decode(git(["cat-file", "blob", object_id], clone)))
    return hashes


def write(clone: Path, commits: list[str], hash_file: Path = HASH_FILE) -> int:
    if len(set(commits)) != 2 or len(commits) != 2:
        raise BaselineError("name two different full commit ids: the baseline holds both releases")
    if not clone.is_dir():
        raise BaselineError(f"{clone} is not a directory")
    hashes: set[str] = set()
    for commit in commits:
        hashes |= commit_hashes(clone, commit)
    if not hashes:
        raise BaselineError("the commits hold no line of 30 characters or more")
    hash_file.write_text("".join(f"{digest}\n" for digest in sorted(hashes)), encoding="ascii", newline="\n")
    return len(hashes)


def main(arguments: list[str]) -> int:
    command, rest = (arguments[0], arguments[1:]) if arguments else ("check", [])
    try:
        if command == "check":
            problems = check(rest)
            for problem in problems:
                print(problem)
            if problems:
                print(f"{len(problems)} line(s) match the baseline. Reword each one.", file=sys.stderr)
                return 1
            print("No line matches the baseline.")
            return 0
        if command == "write" and len(rest) == 3:
            count = write(Path(rest[0]), rest[1:])
            print(f"Wrote {count} hashes to {HASH_FILE}.")
            return 0
    except BaselineError as error:
        print(f"baseline_lines: {error}", file=sys.stderr)
        return 2
    print(__doc__, file=sys.stderr)
    return 2


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.exit(main(sys.argv[1:]))
