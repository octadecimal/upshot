#!/usr/bin/env python3
"""Export, inspect, or import an explicit Upshot handoff."""

import argparse
import base64
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import stat
import subprocess
import sys
import tempfile


RECORD_LIMIT = 64 * 1024
MANIFEST_LIMIT = 128 * 1024
ASSET_LIMIT = 1024 * 1024
TOTAL_ASSET_LIMIT = 4 * ASSET_LIMIT
BUNDLE_LIMIT = 6 * ASSET_LIMIT
ASSET_COUNT = 32
NAME = re.compile(r"[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}\Z")
RESERVED = re.compile(r"CON|PRN|AUX|NUL|COM[0-9]|LPT[0-9]", re.IGNORECASE)
SHA256 = re.compile(r"[0-9a-f]{64}\Z")
RECORD_FIELDS = {
    "version", "goals", "constraints", "rejectedAlternatives", "approvedStudyRevisions",
    "sourceCommit", "taskOwnership", "verificationEvidence", "pendingQuestion", "nextAllowedAction",
}


def digest(data):
    return hashlib.sha256(data).hexdigest()


def canonical_json(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":")).encode("ascii")


def unique_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("duplicate JSON field")
        result[key] = value
    return result


def real_entry(path):
    entry = path.lstat()
    if stat.S_ISLNK(entry.st_mode) or getattr(entry, "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT:
        raise ValueError("symlink or reparse point in path")
    return entry


def real_directory(path, *, create=False):
    for part in [*reversed(path.parents), path]:
        if create:
            part.mkdir(exist_ok=True)
        if not stat.S_ISDIR(real_entry(part).st_mode):
            raise ValueError("expected a directory")


def read_limited(path, limit):
    real_directory(path.parent)
    entry = real_entry(path)
    if not stat.S_ISREG(entry.st_mode):
        raise ValueError("expected a regular file")
    if entry.st_size > limit:
        raise ValueError("file exceeds size limit")
    flags = os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_BINARY", 0)
    with os.fdopen(os.open(path, flags), "rb") as stream:
        opened = os.fstat(stream.fileno())
        if not stat.S_ISREG(opened.st_mode) or not os.path.samestat(entry, opened):
            raise ValueError("file changed while opening")
        contents = stream.read(limit + 1)
    if len(contents) > limit:
        raise ValueError("file exceeds size limit")
    return contents


def read_json(path, limit):
    return json.loads(read_limited(path, limit).decode("utf-8"), object_pairs_hook=unique_object)


def exact_fields(value, fields, label):
    if type(value) is not dict or value.keys() != fields:
        raise ValueError(f"invalid {label} fields")


def bounded_list(value, limit, label):
    if type(value) is not list or len(value) > limit:
        raise ValueError(f"invalid {label} list")
    return value


def text_field(value, label):
    if type(value) is not str or not value.strip() or len(value) > 2048:
        raise ValueError(f"invalid {label} text")


def validate_record(record, *, manifest=False):
    exact_fields(record, RECORD_FIELDS | ({"assets"} if manifest else set()), "record")
    if type(record["version"]) is not int or record["version"] != 1:
        raise ValueError("unsupported handoff version")
    commit = record["sourceCommit"]
    if type(commit) is not str or not re.fullmatch(r"[0-9a-f]{40}(?:[0-9a-f]{24})?", commit):
        raise ValueError("sourceCommit must be a full lowercase Git object ID")
    if not record["goals"]:
        raise ValueError("at least one goal is required")
    for field in ("goals", "constraints", "verificationEvidence"):
        for value in bounded_list(record[field], 32, field):
            text_field(value, field)
    for field in ("pendingQuestion", "nextAllowedAction"):
        if record[field] is not None:
            text_field(record[field], field)
    ownership = record["taskOwnership"]
    exact_fields(ownership, {"task", "owner"}, "task ownership")
    text_field(ownership["task"], "task")
    text_field(ownership["owner"], "owner")
    for item in bounded_list(record["rejectedAlternatives"], 32, "rejected alternatives"):
        exact_fields(item, {"alternative", "reason"}, "rejected alternative")
        text_field(item["alternative"], "alternative")
        text_field(item["reason"], "reason")
    for item in bounded_list(record["approvedStudyRevisions"], 32, "study revisions"):
        exact_fields(item, {"study", "revision"}, "study revision")
        text_field(item["study"], "study")
        if type(item["revision"]) is not int or not 1 <= item["revision"] <= 2**31 - 1:
            raise ValueError("invalid study revision number")


def portable_name(part):
    return NAME.fullmatch(part) and not part.endswith(".") and not RESERVED.fullmatch(part.split(".")[0])


def validate_paths(paths):
    if len(paths) > ASSET_COUNT:
        raise ValueError("asset count exceeds limit")
    entries = {}
    for path in paths:
        if type(path) is not str or len(path) > 160:
            raise ValueError("invalid asset path")
        parts = path.split("/")
        if not all(portable_name(part) for part in parts):
            raise ValueError("invalid asset path")
        for depth in range(1, len(parts) + 1):
            prefix = "/".join(parts[:depth])
            is_file = depth == len(parts)
            key = prefix.lower()
            if key in entries and (is_file or entries[key] != (prefix, False)):
                raise ValueError("colliding asset paths")
            entries[key] = (prefix, is_file)


def checkpoint_directory():
    result = subprocess.run(
        ["git", "rev-parse", "--path-format=absolute", "--git-common-dir"],
        check=True, capture_output=True, text=True, encoding="utf-8",
    )
    return Path(result.stdout.rstrip("\r\n")) / "upshot" / "handoffs"


def write_new(path, contents):
    # The destination is the user's explicit choice. Leave any existing file alone.
    real_directory(path.parent)
    stream = path.open("xb")
    try:
        with stream:
            stream.write(contents)
    except OSError:
        path.unlink(missing_ok=True)
        raise


def export_handoff(task, bundle, selected):
    if not portable_name(task):
        raise ValueError("invalid handoff directory name")
    validate_paths(selected)
    source = checkpoint_directory() / "outgoing" / task
    record = read_json(source / "record.json", RECORD_LIMIT)
    validate_record(record)
    assets, files = [], []
    remaining = TOTAL_ASSET_LIMIT
    for path in selected:
        contents = read_limited(source / "assets" / path, min(ASSET_LIMIT, remaining))
        remaining -= len(contents)
        assets.append({"path": path, "size": len(contents), "sha256": digest(contents)})
        files.append(base64.b64encode(contents).decode("ascii"))
    manifest = {**record, "assets": assets}
    manifest_bytes = canonical_json(manifest)
    if len(manifest_bytes) > MANIFEST_LIMIT:
        raise ValueError("manifest exceeds size limit")
    write_new(bundle, canonical_json({
        "manifest": manifest, "manifestSha256": digest(manifest_bytes), "files": files,
    }) + b"\n")


def load_bundle(bundle):
    envelope = read_json(bundle, BUNDLE_LIMIT)
    exact_fields(envelope, {"manifest", "manifestSha256", "files"}, "bundle")
    manifest = envelope["manifest"]
    validate_record(manifest, manifest=True)
    assets = bounded_list(manifest["assets"], ASSET_COUNT, "assets")
    files = bounded_list(envelope["files"], ASSET_COUNT, "files")
    if len(assets) != len(files):
        raise ValueError("asset count differs from manifest")
    for entry in assets:
        exact_fields(entry, {"path", "size", "sha256"}, "asset")
    validate_paths([entry["path"] for entry in assets])
    manifest_bytes = canonical_json(manifest)
    if len(manifest_bytes) > MANIFEST_LIMIT:
        raise ValueError("manifest exceeds size limit")
    if envelope["manifestSha256"] != digest(manifest_bytes):
        raise ValueError("manifest digest differs")

    contents = {}
    remaining = TOTAL_ASSET_LIMIT
    for entry, encoded in zip(assets, files, strict=True):
        size = entry["size"]
        checksum = entry["sha256"]
        if type(size) is not int or not 0 <= size <= min(ASSET_LIMIT, remaining):
            raise ValueError("asset exceeds size limit")
        if type(checksum) is not str or not SHA256.fullmatch(checksum):
            raise ValueError("invalid asset digest")
        if type(encoded) is not str or len(encoded) != 4 * ((size + 2) // 3):
            raise ValueError("asset integrity check failed")
        data = base64.b64decode(encoded, validate=True)
        if len(data) != size or digest(data) != checksum:
            raise ValueError("asset integrity check failed")
        remaining -= size
        contents[entry["path"]] = data
    return manifest, contents


def save_import(manifest, assets):
    inbox = checkpoint_directory() / "incoming"
    real_directory(inbox, create=True)
    destination = Path(tempfile.mkdtemp(prefix="handoff-", dir=inbox))
    try:
        for path, data in assets.items():
            target = destination / "assets" / path
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(data)
        # A manifest is the completion marker for the private import directory.
        (destination / "manifest.json").write_bytes(canonical_json(manifest) + b"\n")
    except OSError:
        shutil.rmtree(destination)
        raise
    return destination


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    export = commands.add_parser("export", help="bundle an outgoing record and selected assets")
    export.add_argument("task")
    export.add_argument("bundle", type=Path)
    export.add_argument("--asset", action="append", default=[])
    for command, help_text in (("inspect", "verify and print the manifest"), ("import", "store an inert copy")):
        commands.add_parser(command, help=help_text).add_argument("bundle", type=Path)
    args = parser.parse_args()
    try:
        bundle = args.bundle.absolute()
        if args.command == "export":
            export_handoff(args.task, bundle, args.asset)
            print(bundle)
        else:
            manifest, assets = load_bundle(bundle)
            if args.command == "import":
                print(save_import(manifest, assets))
            else:
                print(json.dumps(manifest, indent=2))
    except subprocess.CalledProcessError:
        print("handoff: run this command from a Git worktree", file=sys.stderr)
        return 2
    except (ValueError, OSError, RecursionError) as error:
        print(f"handoff: {error}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
