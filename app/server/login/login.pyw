"""Start the Upshot dashboard from Windows without a window.

    pythonw.exe -I login.pyw          what the login entry runs: start the launcher, then end
    pythonw.exe -I login.pyw --open   what the Start menu entry runs: open a signed-in page
    pythonw.exe -I login.pyw --shortcut FILE DESCRIPTION
                                      write the Start menu entry, a shortcut to the line above

`upshot dashboard next startup enable` copies this file beside the installed dashboard and starts it with
`pythonw.exe`, which has no console. Node.js has one, so this script starts it with the flag that gives
it none. The file imports only the Python standard library.
"""
from __future__ import annotations

import json
import os
import subprocess
import sys

FOLDER = os.path.dirname(os.path.abspath(__file__))
TITLE = "Upshot dashboard"
ERROR_ICON = 0x10


def inside(part: str) -> str:
    """The full path of a part of this folder. What is behind a link is not the dashboard's, so it is not run."""
    path = FOLDER
    for name in part.split(os.sep):
        path = os.path.join(path, name)
        if os.path.islink(path) or os.path.isjunction(path):
            raise OSError(f"{path} is a link")
    return path


def node(*arguments: str, wait: bool) -> subprocess.CompletedProcess[str] | None:
    """Start the Node.js that `enable` ran on, in an empty folder, with the home folder that holds this file."""
    with open(os.path.join(FOLDER, "startup.json"), encoding="utf-8") as file:
        state = json.load(file)
    command = [state["node"], *(inside(part.format(current=state["current"])) for part in arguments)]
    empty = inside("empty")
    os.makedirs(empty, exist_ok=True)
    settings = {
        "cwd": empty,
        "env": {**os.environ, "USERPROFILE": os.path.dirname(os.path.dirname(FOLDER))},
        "stdin": subprocess.DEVNULL,
        "creationflags": subprocess.CREATE_NO_WINDOW,
    }
    if wait:
        return subprocess.run(command, capture_output=True, encoding="utf-8", errors="replace", **settings)
    subprocess.Popen(command, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, **settings)
    return None


def open_page() -> int:
    """Open the page. A click that does nothing would be a riddle, so a failure shows a message."""
    try:
        result = node(os.path.join("versions", "{current}", "open.mjs"), wait=True)
        problem = result.stderr.strip() if result.returncode != 0 else None
    except (OSError, ValueError, KeyError):
        problem = "The dashboard cannot start. Ask your agent to run: upshot dashboard next startup status"
    if problem is None:
        return 0
    import ctypes

    ctypes.windll.user32.MessageBoxW(None, problem, TITLE, ERROR_ICON)
    return 1


def write_shortcut(file: str, description: str) -> None:
    """Let Windows write the shortcut, through its IShellLinkW interface. It takes every letter in a path."""
    import ctypes
    import uuid

    ole32 = ctypes.OleDLL("ole32")
    in_process = 1

    def identifier(text: str) -> ctypes.Array:
        return (ctypes.c_byte * 16).from_buffer_copy(uuid.UUID(text).bytes_le)

    def call(instance: ctypes.c_void_p, position: int, *arguments: object) -> None:
        """Call one method by its position in the interface. Windows reports a failure as an OSError."""
        table = ctypes.cast(instance, ctypes.POINTER(ctypes.POINTER(ctypes.c_void_p)))[0]
        types = [type(argument) for argument in arguments]
        ctypes.WINFUNCTYPE(ctypes.HRESULT, ctypes.c_void_p, *types)(table[position])(instance, *arguments)

    text = ctypes.c_wchar_p
    ole32.CoInitialize(None)
    link, stored = ctypes.c_void_p(), ctypes.c_void_p()
    ole32.CoCreateInstance(identifier("00021401-0000-0000-C000-000000000046"), None, in_process,
                           identifier("000214F9-0000-0000-C000-000000000046"), ctypes.byref(link))
    call(link, 20, text(sys.executable))  # SetPath
    call(link, 11, text(f'-I "{os.path.abspath(__file__)}" --open'))  # SetArguments
    call(link, 9, text(os.path.join(FOLDER, "empty")))  # SetWorkingDirectory
    call(link, 7, text(description))  # SetDescription
    call(link, 0, identifier("0000010B-0000-0000-C000-000000000046"), ctypes.pointer(stored))  # QueryInterface: IPersistFile
    call(stored, 6, text(os.path.abspath(file)), ctypes.c_int(1))  # Save


def main(arguments: list[str]) -> int:
    if not arguments:
        node("launcher.mjs", wait=False)
        return 0
    if arguments == ["--open"]:
        return open_page()
    if len(arguments) == 3 and arguments[0] == "--shortcut":
        write_shortcut(*arguments[1:])
        return 0
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
