"""TEMPORARY. Compare the three per-user login methods on the Windows CI machine. Removed before review."""
import ctypes, ctypes.wintypes as w, json, os, subprocess, sys, time, threading
from pathlib import Path
assert os.environ.get("GITHUB_ACTIONS") == "true" and os.environ.get("RUNNER_ENVIRONMENT") == "github-hosted"
user32, kernel32 = ctypes.windll.user32, ctypes.windll.kernel32
S32 = Path(os.environ["SystemRoot"]) / "System32"
SEEN = {}
def image(pid):
    h = kernel32.OpenProcess(0x1000, False, pid)
    b, n = ctypes.create_unicode_buffer(1024), w.DWORD(1024)
    ok = kernel32.QueryFullProcessImageNameW(h, 0, b, ctypes.byref(n)) if h else 0
    if h: kernel32.CloseHandle(h)
    return os.path.basename(b.value) if ok else "?"
def windows():
    found = {}
    @ctypes.WINFUNCTYPE(w.BOOL, w.HWND, w.LPARAM)
    def each(h, _):
        if user32.IsWindowVisible(h):
            pid = w.DWORD(); user32.GetWindowThreadProcessId(h, ctypes.byref(pid))
            c, t = ctypes.create_unicode_buffer(200), ctypes.create_unicode_buffer(200)
            user32.GetClassNameW(h, c, 200); user32.GetWindowTextW(h, t, 200)
            found[h] = (image(pid.value), c.value, t.value)
        return True
    user32.EnumWindows(each, 0)
    return found
class Watch:
    def __enter__(self):
        self.before, self.new, self.on = windows(), {}, True
        self.t = threading.Thread(target=self.run); self.t.start(); return self
    def run(self):
        while self.on:
            for h, d in windows().items():
                if h not in self.before: self.new[h] = d
            time.sleep(0.01)
    def __exit__(self, *_): self.on = False; self.t.join()
def sh(*a, **k):
    r = subprocess.run([str(x) for x in a], capture_output=True, timeout=60, **k)
    out = (r.stdout + r.stderr).decode("utf-8", "replace").strip()
    return r.returncode, out[:1500]
session = w.DWORD(); kernel32.ProcessIdToSessionId(os.getpid(), ctypes.byref(session))
print("windows", sys.getwindowsversion(), "admin", ctypes.windll.shell32.IsUserAnAdmin(), "session", session.value, "user", os.environ["USERNAME"])
print("visible before:", list(windows().values())[:20])
node = subprocess.check_output(["node", "-p", "process.execPath"], text=True).strip()
pythonw = os.path.join(os.path.dirname(sys.executable), "pythonw.exe")
print(node, pythonw, os.path.exists(pythonw))
base = Path(os.environ["RUNNER_TEMP"]) / "login Zoë 日本" / ".upshot-dashboard" / "app"
(base / "empty").mkdir(parents=True)
out = base / "started.json"
(base / "launcher.mjs").write_text("import fs from 'node:fs'; import { spawnSync } from 'node:child_process';"
  "const git = spawnSync('git', ['--version'], { windowsHide: true }).status;"
  f"fs.writeFileSync({json.dumps(str(out))}, JSON.stringify({{ pid: process.pid, home: process.env.USERPROFILE, git, cwd: process.cwd() }})); setTimeout(() => {{}}, 6000);", encoding="utf-8")
(base / "login.pyw").write_bytes((Path(__file__).parents[2] / "server/startup/login.pyw").read_bytes())
(base / "startup.json").write_text(json.dumps({"node": node, "current": "x"}), encoding="utf-8")
def wait_started(limit=45):
    t = time.monotonic()
    while time.monotonic() - t < limit:
        if out.exists():
            time.sleep(0.3)
            d = out.read_text(encoding="utf-8"); out.unlink(); return round(time.monotonic() - t, 2), d
        time.sleep(0.05)
    return None
def trial(name, start):
    with Watch() as watch:
        r = start(); s = wait_started(); time.sleep(1)
    print(f"== {name}: start={r} started={s} windows={list(watch.new.values())}", flush=True)
    return s
with Watch() as watch:
    p = subprocess.Popen([node, "-e", "setTimeout(()=>{},3000)"], creationflags=subprocess.CREATE_NEW_CONSOLE); p.wait()
print("== control, node with its own console: windows=", list(watch.new.values()))
trial("node directly with no-window flag via pythonw", lambda: subprocess.Popen([pythonw, "-I", str(base / "login.pyw")]).wait())
with Watch() as watch:
    p = subprocess.Popen([str(S32 / "conhost.exe"), "--headless", node, str(base / "launcher.mjs")]); s = wait_started(10)
print("== conhost --headless:", s, p.poll(), list(watch.new.values()))
RUN = r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run"
line = f'"{pythonw}" -I "{base / "login.pyw"}"'
print("line length", len(line))
print("run before", sh(S32 / "reg.exe", "query", RUN), sh(S32 / "reg.exe", "query", RUN.replace("HKCU", "HKLM")))
print("reg add", sh(S32 / "reg.exe", "add", RUN, "/v", "Upshot dashboard", "/t", "REG_SZ", "/d", line, "/f"))
import winreg
with winreg.OpenKey(winreg.HKEY_CURRENT_USER, RUN[5:]) as k: print("value kept exactly:", winreg.QueryValueEx(k, "Upshot dashboard")[0] == line)
alt = lambda: subprocess.Popen([str(S32 / "runonce.exe"), "/AlternateShellStartup"]).pid
trial("Run key, fired by runonce /AlternateShellStartup", alt)
trial("Run key, its command line started as stored", lambda: subprocess.Popen(line).wait())
print("reg delete", sh(S32 / "reg.exe", "delete", RUN, "/v", "Upshot dashboard", "/f"))
startup = Path(os.environ["APPDATA"]) / r"Microsoft\Windows\Start Menu\Programs\Startup"
lnk = startup / "Upshot dashboard.lnk"
ps = f"$s=(New-Object -ComObject WScript.Shell).CreateShortcut($env:LNK); $s.TargetPath=$env:T; $s.Arguments=$env:A; $s.Save()"
print("WScript shortcut", sh("powershell", "-NoProfile", "-Command", ps, env={**os.environ, "LNK": str(lnk), "T": pythonw, "A": f'-I "{base / "login.pyw"}"'}), lnk.exists())
trial("Startup folder, fired by runonce /AlternateShellStartup", alt)
trial("Startup folder, shortcut opened by explorer", lambda: subprocess.Popen([os.environ["SystemRoot"] + r"\explorer.exe", str(lnk)]).pid)
lnk.unlink(missing_ok=True)
st = S32 / "schtasks.exe"
tr = f'\\"{pythonw}\\" -I \\"{base / "login.pyw"}\\"'
cmd = f'"{st}" /create /tn "Upshot probe" /sc onlogon /tr "{tr}" /f'
def raw(c):
    r = subprocess.run(c, capture_output=True, timeout=60); return r.returncode, (r.stdout + r.stderr).decode("utf-8", "replace").strip()
print("task create as admin", raw(cmd), "tr length", len(tr))
print(sh(st, "/query", "/tn", "Upshot probe", "/xml")[1])
trial("Scheduled task, run now", lambda: sh(st, "/run", "/tn", "Upshot probe"))
print("task delete", sh(st, "/delete", "/tn", "Upshot probe", "/f"))
# The same three with the rights of a standard user.
log = base / "limited.txt"
bat = base.parents[1].parent / "limited.cmd"
bat.write_text("\r\n".join(["@echo off", "chcp 65001>nul", f'cd /d "{base.parents[1].parent}"',
  "whoami /groups | findstr /c:\"S-1-5-32-544\" > limited.txt",
  "schtasks /create /tn \"Upshot limited\" /sc onlogon /tr \"pythonw.exe x\" /f >> limited.txt 2>&1",
  "echo schtasks onlogon %errorlevel% >> limited.txt",
  f"schtasks /create /tn \"Upshot limited 2\" /xml task.xml /f >> limited.txt 2>&1", "echo schtasks xml with this user as trigger %errorlevel% >> limited.txt",
  f'reg add {RUN} /v "Upshot limited" /d x /f >> limited.txt 2>&1', "echo reg %errorlevel% >> limited.txt",
  f'echo x> "{startup}\\upshot-limited.txt"', "echo startup folder %errorlevel% >> limited.txt",
  "echo done >> limited.txt", ""]), encoding="utf-8")
who = os.environ["USERDOMAIN"] + "\\" + os.environ["USERNAME"]
(bat.parent / "task.xml").write_text(f'''<?xml version="1.0" encoding="UTF-16"?><Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task"><Triggers><LogonTrigger><UserId>{who}</UserId></LogonTrigger></Triggers><Principals><Principal id="A"><UserId>{who}</UserId><LogonType>InteractiveToken</LogonType><RunLevel>LeastPrivilege</RunLevel></Principal></Principals><Settings><ExecutionTimeLimit>PT0S</ExecutionTimeLimit></Settings><Actions Context="A"><Exec><Command>pythonw.exe</Command></Exec></Actions></Task>''', encoding="utf-16")
print("runas", sh(S32 / "runas.exe", "/trustlevel:0x20000", f'cmd /c "{bat}"'))
for _ in range(100):
    t = (bat.parent / "limited.txt")
    if t.exists() and "done" in t.read_text("utf-8", "replace"): break
    time.sleep(0.2)
print(t.read_text("utf-8", "replace") if t.exists() else "no limited output")
for n in ("Upshot limited", "Upshot limited 2"): sh(st, "/delete", "/tn", n, "/f")
sh(S32 / "reg.exe", "delete", RUN, "/v", "Upshot limited", "/f"); (startup / "upshot-limited.txt").unlink(missing_ok=True)
