"""Start the dashboard's login entry the way Windows does, and report each window that shows meanwhile.

At sign-in, Windows reads every command line in the `Run` key and starts it as it is. This does the same with
the dashboard's line. `--control` starts a Node.js with a console instead, which proves that a window would be seen.
It runs only on the Windows CI machine, from `windows-login-processes.spec.ts`, and needs only the standard library.
"""
import ctypes
import ctypes.wintypes as types
import json
import os
import subprocess
import sys
import threading
import time
import winreg

RUN = r"Software\Microsoft\Windows\CurrentVersion\Run"
NAME = "Upshot dashboard"
user32 = ctypes.windll.user32


def visible_windows() -> dict[int, str]:
    found = {}

    @ctypes.WINFUNCTYPE(types.BOOL, types.HWND, types.LPARAM)
    def look(window, _):
        if user32.IsWindowVisible(window):
            kind, title = ctypes.create_unicode_buffer(200), ctypes.create_unicode_buffer(200)
            user32.GetClassNameW(window, kind, 200)
            user32.GetWindowTextW(window, title, 200)
            found[window] = f"{kind.value}: {title.value}"
        return True

    user32.EnumWindows(look, 0)
    return found


def main() -> None:
    assert os.environ.get("GITHUB_ACTIONS") == "true" and os.environ.get("RUNNER_ENVIRONMENT") == "github-hosted"
    seconds = float(sys.argv[1])
    before, seen, done = visible_windows(), {}, threading.Event()

    def watch() -> None:
        while not done.wait(0.01):
            seen.update({window: text for window, text in visible_windows().items() if window not in before})

    watcher = threading.Thread(target=watch)
    watcher.start()
    if sys.argv[2:] == ["--control"]:
        line = None
        subprocess.Popen(["node", "-e", f"setTimeout(() => {{}}, {seconds * 1000})"], creationflags=subprocess.CREATE_NEW_CONSOLE)
    else:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, RUN) as key:
            line = winreg.QueryValueEx(key, NAME)[0]
        subprocess.Popen(line)
    time.sleep(seconds)
    done.set()
    watcher.join()
    print(json.dumps({"line": line, "windows": list(seen.values())}))


main()
