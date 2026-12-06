// Where the Path of Exile window is and whether it's the window you're using, so the overlays can follow it and
// step aside when you alt-tab. One PowerShell process asks Windows for the foreground window (its title, process
// name and on-screen client area) a few times a second and prints a JSON line only when something changes.
// It only asks Windows about windows: it never reads the game's memory, files or screen, and never sends it input.
"use strict";
const { spawn } = require("child_process");

const SCRIPT = String.raw`
$ErrorActionPreference = 'SilentlyContinue'
Add-Type @"
using System; using System.Runtime.InteropServices; using System.Text;
public static class EcWin {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X, Y; }
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool ClientToScreen(IntPtr h, ref POINT p);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
}
"@
$last = ''; $lastPid = -1; $name = ''
[Console]::Out.WriteLine('{"ready":true}')
while ($true) {
  $h = [EcWin]::GetForegroundWindow()
  $sb = New-Object System.Text.StringBuilder 256
  [void][EcWin]::GetWindowText($h, $sb, 256)
  $pid2 = 0; [void][EcWin]::GetWindowThreadProcessId($h, [ref]$pid2)
  if ($pid2 -ne $lastPid) { $name = ''; try { $name = (Get-Process -Id $pid2).ProcessName } catch {}; $lastPid = $pid2 }
  $r = New-Object EcWin+RECT; [void][EcWin]::GetClientRect($h, [ref]$r)
  $p = New-Object EcWin+POINT; [void][EcWin]::ClientToScreen($h, [ref]$p)
  $o = [ordered]@{ title = $sb.ToString(); proc = $name; pid = $pid2; x = $p.X; y = $p.Y; w = $r.R; h = $r.B; min = [EcWin]::IsIconic($h) }
  $line = ($o | ConvertTo-Json -Compress)
  if ($line -ne $last) { [Console]::Out.WriteLine($line); $last = $line }
  Start-Sleep -Milliseconds 250
}
`;

// is this foreground window the game? Both games call their window "Path of Exile" / "Path of Exile 2".
function isGameWindow(o) {
  if (!o) return null;
  const t = String(o.title || "").trim(), p = String(o.proc || "");
  if (/^Path of Exile( 2)?$/.test(t) && /^PathOfExile/i.test(p)) return /2$/.test(t) ? "poe2" : "poe1";
  return null;
}

function createGameWatch({ platform = process.platform, spawnFn = spawn, selfPid = process.pid, onChange = () => {} } = {}) {
  let proc = null, buf = "", stopped = false, seenGame = false, alive = false;
  const state = { game: null, active: false, self: false, rect: null, seen: false };
  function handle(line) {
    let o; try { o = JSON.parse(line); } catch (e) { return; }
    if (o && o.ready) { alive = true; return; }
    if (!o) return;
    alive = true;
    const g = isGameWindow(o);
    const self = o.pid === selfPid || /^(electron|exile.?companion)$/i.test(String(o.proc || ""));
    if (g) { seenGame = true; state.game = g; if (!o.min && o.w > 100 && o.h > 100) state.rect = { x: o.x, y: o.y, width: o.w, height: o.h }; }
    state.active = !!g && !o.min;
    state.self = self;
    state.seen = seenGame;
    onChange({ ...state });
  }
  function start() {
    if (platform !== "win32" || proc || stopped) return false;
    try {
      const encoded = Buffer.from(SCRIPT, "utf16le").toString("base64");
      proc = spawnFn("powershell.exe", ["-NoLogo", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", encoded], { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    } catch (e) { proc = null; return false; }
    proc.stdout.setEncoding("utf8");
    proc.stdout.on("data", (d) => { buf += d; let i; while ((i = buf.indexOf("\n")) >= 0) { const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (l) handle(l); } });
    proc.on("exit", () => { proc = null; if (!stopped) setTimeout(start, 5000); });
    proc.on("error", () => { proc = null; });
    return true;
  }
  function stop() { stopped = true; if (proc) { try { proc.kill(); } catch (e) { /* gone */ } proc = null; } }
  return { start, stop, state: () => ({ ...state }), alive: () => alive, _handle: handle };
}

module.exports = { createGameWatch, isGameWindow };
