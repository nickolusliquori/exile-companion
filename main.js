// Exile Companion desktop: main process.
// Windows: companion (main), overlay (click-through, always on top), price check popup.
"use strict";
const { app, BrowserWindow, WebContentsView, session, globalShortcut, ipcMain, clipboard, screen, shell, dialog, Menu, Notification, safeStorage, powerMonitor } = require("electron");
const { webHostAllowed, blockNavigation, mediaHostAllowed } = require("./lib/webhosts");
const fs = require("fs");
const path = require("path");
const { parseEvents, detectLogPaths, readTail, Tail } = require("./lib/logtail");
const { GGG } = require("./lib/ggg");
const { DiscordRPC } = require("./lib/discord");
const { createClipWatcher } = require("./lib/clip");
const { redact, sanitizeCfg } = require("./lib/diag");
const os = require("os");
const T0 = Date.now();
// Windows test run (GitHub Actions): EC_SMOKE=<report.json> opens every page and window in a throwaway profile,
// writes a report and quits. Nothing else changes; a normal start never sets it.
const SMOKE = /\.json$/i.test(process.env.EC_SMOKE || "") ? process.env.EC_SMOKE : "";
if (SMOKE) app.setPath("userData", path.join(os.tmpdir(), "ec-smoke-" + process.pid));
// local error/crash log (logs/app.log in the app's folder), redacted as it's written
const { createLog, startupGuard } = require("./lib/crashlog");
const REDACT_CTX = { home: os.homedir(), user: (() => { try { return os.userInfo().username; } catch (e) { return ""; } })() };
const LOG = createLog(path.join(app.getPath("userData"), "logs"), { redact: (s) => redact(s, REDACT_CTX) });
let SAFE = "", GUARD = null, T_READY = 0;

// recent background errors and warnings, for "Report a problem" (kept in memory only)
const DIAG = { errors: [], warnings: [] };
const diagPush = (list, msg) => { list.push({ t: Date.now(), m: String(msg).slice(0, 800) }); if (list.length > 30) list.shift(); LOG.write(list === DIAG.errors ? "error" : "warn", "main", msg); };
process.on("uncaughtException", (err) => { diagPush(DIAG.errors, (err && err.stack) || err); console.error(err); });
process.on("unhandledRejection", (err) => { diagPush(DIAG.errors, "Unhandled promise: " + ((err && err.stack) || err)); console.error(err); });

const { pathToFileURL } = require("url");
const APP_NAME = "Exile Companion";

/* ---------------- security: only our own pages may talk to the main process ---------------- */
const APP_URL = pathToFileURL(path.join(__dirname, "app")).href.toLowerCase();
const trusted = (e) => {
  const url = String((e.senderFrame && e.senderFrame.url) || "").toLowerCase();
  return url.startsWith(APP_URL);
};
{
  const _handle = ipcMain.handle.bind(ipcMain), _on = ipcMain.on.bind(ipcMain);
  ipcMain.handle = (ch, fn) => _handle(ch, (e, ...a) => { if (!trusted(e)) throw new Error("Blocked: untrusted sender"); return fn(e, ...a); });
  ipcMain.on = (ch, fn) => _on(ch, (e, ...a) => { if (!trusted(e)) return; return fn(e, ...a); });
}
const WEB_PARTITION = "persist:web";
const MEDIA_PARTITION = "persist:media";
app.on("web-contents-created", (_e, contents) => {
  // the in-app browser's pages live in their own session and get their own rules (see "in-app browser" below)
  if (contents.session === session.fromPartition(WEB_PARTITION) || contents.session === session.fromPartition(MEDIA_PARTITION)) { contents.on("will-attach-webview", (e) => e.preventDefault()); return; }
  // no new windows, no navigation away from the app, no embedded webviews
  contents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//i.test(url)) openLink(url); return { action: "deny" }; });
  contents.on("will-navigate", (e, url) => { if (!url.toLowerCase().startsWith(APP_URL)) { e.preventDefault(); if (/^https:\/\//i.test(url)) openLink(url); } });
  contents.on("will-attach-webview", (e) => e.preventDefault());
});
const VERSION = app.getVersion();

/* ---------------- config ---------------- */
const DEFAULTS = {
  inAppBrowser: true,           // open trade, wiki and poe.ninja links inside the app
  logPath: null,                // PoE1 Client.txt
  logPath2: null,               // PoE2 Client.txt
  game: "poe1",                 // "poe1" or "poe2": which game price checks, trade links and leagues use
  gameAuto: true,               // switch game automatically when the other game's Client.txt gets new lines
  leagueByGame: {},             // the inactive game's league settings ({league, lastChallenge, leaguePinned}) kept here
  league: null,                 // trade league id (of the active game), auto-detected when null
  contact: "",                  // optional email/handle sent in the User-Agent (GGG and poe.ninja ask for one)
  // Price checks run only when you press the price hotkey: GGG allows reading the clipboard once per manual key press,
  // so the app no longer watches the clipboard on a timer (the old "automatic on Ctrl+C" mode was removed in 1.22).
  priceHotkey: "Ctrl+D",          // price check: reads the clipboard once (press Ctrl+C on the item first)
  overlayHotkey: "Ctrl+Shift+O",  // show / hide overlay
  interactHotkey: "Ctrl+Shift+I", // make overlay clickable / click-through
  copyHotkey: "Ctrl+Shift+F",     // copy the overlay's current search string
  wikiHotkey: "Ctrl+Alt+W",       // open the wiki page for the item you last copied
  overlayFollow: true,            // overlays follow the game window and hide when you switch to another program
  overlayHover: true,             // hover an overlay button to click it (no click-mode hotkey needed)
  alertStyle: "auto",             // "auto": in-game alerts while you play, Windows notifications otherwise; "game"; "windows"
  overlayRel: {},                 // overlay positions relative to the game window
  pushMode: "off",                // away alerts to Discord/phone: "off", "away", "always" (the address itself is kept encrypted)
  pushAwayMin: 3,                 // "away" = the game hasn't had your attention (no input, or another window) for this many minutes
  pushKinds: { trades: true, whispers: false, alerts: true },
  overlayStyle: "hud",            // "hud": widgets placed over the game; "panel": the classic side panel; "both"
  hud: null,                      // widget layout: positions (fractions of the game window), size, see-through, where each shows
  infoHotkey: "Ctrl+Alt+D",       // item info: tiers, value, Path of Building and links, without a trade search
  pageHotkey: "Ctrl+Shift+P",     // next overlay page
  widgetHotkey: "Ctrl+Shift+Space", // overlay Tools page (stash searches, stopwatch, notes) in click mode
  cheatHotkey: "Ctrl+Shift+H",    // show / cycle / hide cheat sheets
  searchHotkey: "Ctrl+Alt+R",     // put the last stash search you copied back on the clipboard (1.76)
  pinHotkey: "Ctrl+Shift+B",      // show / hide the browser pinned over the game
  stashHotkey: "Ctrl+Shift+G",    // outline the latest trade's item on the stash grid
  stashBounds: null,              // where the stash grid sits on screen (set by lining it up once)
  mediaHotkey: "Ctrl+Shift+M",    // show / hide the media mini player
  mediaPlayHotkey: "",            // play / pause (mini player, or whatever plays in Windows)
  mediaClickHotkey: "",           // mini player click-through on / off
  mediaBounds: null,
  mediaOpacity: 1,
  mediaUrl: "https://www.youtube.com/",
  nowPlaying: true,               // show what plays in Windows (Windows media controls)
  pinBounds: null,
  pinOpacity: 1,
  streamEnabled: false,           // local page for OBS (Browser Source)
  streamPort: 47777,
  phoneEnabled: false,            // phone screen on your home network (needs the private link)
  phonePort: 47778,
  phoneKey: "",                   // the private part of the phone link (made on first use; "New link" replaces it)
  twitchEnabled: false,           // answer chat commands in your Twitch chat
  twitchChannel: "",              // chat to join (empty = the Twitch account linked to your GGG account, else the one you signed in with)
  gggTwitch: undefined,           // the Twitch account linked to your GGG account (from GGG's profile; a public name)
  twitchClientId: "",             // overrides the built-in client ID (only needed for your own Twitch app)
  twitchCmds: {},                 // { build: false, ... } turns single commands off
  twitchCustom: [],               // [{ name, text }] your own text commands
  twitchCooldown: 20,             // seconds before the same command answers again
  twitchModsOnly: false,          // only the broadcaster and moderators can use commands
  pobEnabled: true,               // Path of Building numbers in the price check (needs Path of Building Community installed)
  pobPath: "",                    // Path of Building's folder, if it isn't in a usual place
  pob2Path: "",                   // Path of Building for PoE 2's folder, if it isn't in a usual place
  overlayVisible: true,
  overlayOpacity: 0.92,
  overlayBounds: null,
  accountName: "",              // pathofexile.com account name incl. #1234 (for public-profile access)
  oauthClientId: "",            // your own GGG OAuth client ID (GGG isn't issuing new ones right now)
  oauthRedirect: "http://127.0.0.1:8080/callback",
  notify: { gems: true, acts: true, trades: true, milestones: true },
  discordAppId: "",
  discordEnabled: false,
};
const cfgPath = () => path.join(app.getPath("userData"), "config.json");
let cfg = { ...DEFAULTS };
function loadCfg() { try { cfg = { ...DEFAULTS, ...JSON.parse(fs.readFileSync(cfgPath(), "utf8")) }; } catch (e) { cfg = { ...DEFAULTS }; } if (SMOKE) cfg.legacyOverlays = true; if (typeof cfg.lastSearch === "string") lastSearch = cfg.lastSearch.slice(0, 250); }
// The in-game overlay panel, HUD widgets, alerts over the game, the pinned browser and the media player are put away
// (since 1.70): their code stays, but nothing opens them unless config.json has "legacyOverlays": true. The price check,
// stash highlight and cheat sheets are not affected. The Windows test turns them on so they keep being tested.
const overlaysOff = () => !cfg.legacyOverlays;
// a short message when there's no overlay to show it on: a Windows notification
function hint(msg) {
  if (overlayWin && !overlayWin.isDestroyed()) { overlayWin.webContents.send("overlay:toast", msg); return; }
  try { if (Notification.isSupported()) new Notification({ title: APP_NAME, body: msg, silent: true }).show(); } catch (e) { /* no notifications */ }
}
function saveCfg() { try { fs.mkdirSync(path.dirname(cfgPath()), { recursive: true }); fs.writeFileSync(cfgPath(), JSON.stringify(cfg, null, 2)); } catch (e) { console.error(e); } }

/* ---------------- windows ---------------- */
let mainWin = null, overlayWin = null, priceWin = null;
let overlayInteractive = false, lastOverlayData = null, lastPriceText = null;
const prefs = () => ({ preload: path.join(__dirname, "preload.js"), contextIsolation: true, nodeIntegration: false, sandbox: true });

function externalLinks(win) {
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//i.test(url)) openLink(url); return { action: "deny" }; });
  win.webContents.on("will-navigate", (e, url) => { if (!url.toLowerCase().startsWith(APP_URL)) { e.preventDefault(); if (/^https:\/\//i.test(url)) openLink(url); } });
}

const APP_ICON = path.join(__dirname, "app", "icon.png");
let splashWin = null;
function createSplash() {
  splashWin = new BrowserWindow({ width: 420, height: 300, frame: false, transparent: true, roundedCorners: false, resizable: false, movable: true, alwaysOnTop: true,
    skipTaskbar: true, show: false, icon: APP_ICON, webPreferences: prefs() });
  splashWin.loadFile(path.join(__dirname, "app", "splash.html"), { query: { v: VERSION } });
  splashWin.once("ready-to-show", () => splashWin && splashWin.show());
  splashWin.on("closed", () => { splashWin = null; });
}
function createMain() {
  const shownAt = Date.now();
  mainWin = new BrowserWindow({ width: 1240, height: 900, minWidth: 380, backgroundColor: "#0a0c11", title: APP_NAME, icon: APP_ICON, show: false, webPreferences: prefs() });
  mainWin.loadFile(path.join(__dirname, "app", "index.html"));
  // show the main window once it has painted; keep the splash up at least ~0.9s so it doesn't flash
  const reveal = () => setTimeout(() => {
    if (mainWin && !mainWin.isVisible()) mainWin.show();
    if (splashWin) splashWin.close();
  }, Math.max(0, 900 - (Date.now() - shownAt)));
  mainWin.once("ready-to-show", reveal);
  setTimeout(reveal, 8000); // never leave the user staring at a splash
  externalLinks(mainWin);
  mainWin.on("closed", () => { mainWin = null; app.quit(); });
}

/* the last stash search copied in the app (1.76), for the search hotkey; kept across restarts, at most 250 characters */
let lastSearch = "";
ipcMain.on("search:last", (e, t) => { const s = String(t || "").slice(0, 250); if (!s) return; lastSearch = s; cfg.lastSearch = s; saveCfg(); });

/* ---------------- Panels: a page popped out into its own window (1.73) ----------------
   The same app page with ?solo=<page>: just that page, no sidebar. Saved data is shared with the main window, so
   changes show up in both; live game events still go to the main window only (it saves what they change). */
const popWins = new Map();
ipcMain.handle("win:popout", (e, tab) => {
  const t = String(tab || "");
  if (!/^[a-z0-9]{2,20}$/.test(t) || !mainWin || e.sender !== mainWin.webContents) return false;
  const old = popWins.get(t);
  if (old && !old.isDestroyed()) { old.show(); old.focus(); return true; }
  const b = mainWin.getBounds();
  const w = new BrowserWindow({ width: Math.min(960, b.width), height: Math.min(900, b.height), x: b.x + 48, y: b.y + 48, minWidth: 380, minHeight: 300, backgroundColor: "#0a0c11", title: APP_NAME, icon: APP_ICON, autoHideMenuBar: true, webPreferences: prefs() });
  w.loadFile(path.join(__dirname, "app", "index.html"), { query: { solo: t }, hash: t });
  externalLinks(w); popWins.set(t, w);
  w.on("closed", () => popWins.delete(t));
  return true;
});

function defaultOverlayBounds() {
  const wa = screen.getPrimaryDisplay().workArea;
  const k = Math.min(2, Math.max(0.75, (+cfg.overlayScale || 100) / 100)), width = Math.round(340 * k), height = Math.min(wa.height - 160, Math.round(460 * k));
  return { width, height, x: wa.x + wa.width - width - 20, y: wa.y + 140 };
}
function createOverlay() {
  let b = cfg.overlayBounds || defaultOverlayBounds();
  // keep it on a connected screen
  const disp = screen.getDisplayMatching(b);
  if (!disp || b.x > disp.bounds.x + disp.bounds.width || b.y > disp.bounds.y + disp.bounds.height) b = defaultOverlayBounds();
  overlayWin = new BrowserWindow({
    ...b, frame: false, transparent: true, roundedCorners: false, resizable: true, alwaysOnTop: true, skipTaskbar: true,
    hasShadow: false, show: false, focusable: false, minWidth: 260, minHeight: 160, webPreferences: prefs(),
  });
  overlayWin.setAlwaysOnTop(true, "screen-saver");
  overlayWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  overlayWin.setIgnoreMouseEvents(true, { forward: true });
  overlayWin.setOpacity(cfg.overlayOpacity);
  overlayWin.loadFile(path.join(__dirname, "app", "overlay.html"));
  overlayWin.once("ready-to-show", () => { if (cfg.overlayVisible && panelOn() && overlaysShouldShow()) overlayWin.showInactive(); hudSync(); if (lastOverlayData) overlayWin.webContents.send("overlay:data", lastOverlayData); });
  let t = null;
  const remember = () => { clearTimeout(t); t = setTimeout(() => { if (overlayWin) { cfg.overlayBounds = overlayWin.getBounds(); if (!followingNow) rememberRel("overlay", cfg.overlayBounds); saveCfg(); } }, 400); };
  overlayWin.on("moved", remember); overlayWin.on("resized", remember);
  overlayWin.on("closed", () => { overlayWin = null; });
}
/* ---------------- immersive overlays: follow the game window, step aside on alt-tab, hover to click ----------------
   lib/gamewin.js asks Windows which window is in front and where the game window is. Nothing is read from the game. */
const { createGameWatch } = require("./lib/gamewin");
const push = require("./lib/push");
let GAMEWIN = { game: null, active: false, self: false, seen: false, rect: null }, overlaysShown = true, followingNow = false;
const followOn = () => cfg.overlayFollow !== false;
// show overlays unless you've switched to another program while the game is running
const overlaysShouldShow = () => !followOn() || !GAMEWIN.seen || GAMEWIN.active || GAMEWIN.self;
const toDip = (r) => { try { return process.platform === "win32" ? screen.screenToDipRect(null, r) : r; } catch (e) { return r; } };
function gameRect() { return GAMEWIN.rect ? toDip(GAMEWIN.rect) : null; }
// a window's place relative to the game window (fractions), so it moves with the game
function rememberRel(key, b) { const g = gameRect(); if (!g || !b) return; cfg.overlayRel = { ...(cfg.overlayRel || {}), [key]: { x: (b.x - g.x) / g.width, y: (b.y - g.y) / g.height } }; }
function placeRel(win, key) {
  const g = gameRect(), rel = cfg.overlayRel && cfg.overlayRel[key];
  if (!win || win.isDestroyed() || !g || !rel) return;
  const b = win.getBounds();
  const x = Math.round(g.x + rel.x * g.width), y = Math.round(g.y + rel.y * g.height);
  const nx = Math.min(Math.max(x, g.x), g.x + g.width - 40), ny = Math.min(Math.max(y, g.y), g.y + g.height - 40);
  if (nx !== b.x || ny !== b.y) { followingNow = true; win.setPosition(nx, ny); setTimeout(() => { followingNow = false; }, 600); }
}
function applyOverlayVisibility() {
  const show = overlaysShouldShow();
  if (show === overlaysShown) return;
  overlaysShown = show;
  if (overlayWin && !overlayWin.isDestroyed()) { if (show && cfg.overlayVisible && panelOn()) overlayWin.showInactive(); else if (!show) overlayWin.hide(); }
  if (!show) {
    if (priceWin && !priceWin.isDestroyed() && priceWin.isVisible() && !pricePinned) priceWin.hide();
    if (typeof stashWin !== "undefined" && stashWin && !stashWin.isDestroyed() && stashWin.isVisible() && !stashCal) stashWin.hide();
    if (typeof cheatWin !== "undefined" && cheatWin && !cheatWin.isDestroyed() && cheatWin.isVisible()) cheatWin.hide();
    if (toastWin && !toastWin.isDestroyed()) toastWin.hide();
  }
  if (typeof hudSync === "function") hudSync();
}
function onGameWindow(st) {
  const prevRect = GAMEWIN.rect;
  if ((GAMEWIN.active || GAMEWIN.self) && !(st.active || st.self)) gameAttentionAt = Date.now();
  GAMEWIN = st;
  sendMain("gamewin", { active: st.active, seen: st.seen, game: st.game });
  applyOverlayVisibility();
  if (followOn() && st.rect && JSON.stringify(st.rect) !== JSON.stringify(prevRect)) {
    placeRel(overlayWin, "overlay");
    if (typeof hudFollow === "function") hudFollow();
    placeToast();
  }
}
const gameWatch = createGameWatch({ onChange: onGameWindow });

/* HUD widgets: one see-through window the size of the game window; widgets sit on it where you put them */
let hudWin = null, hudEditing = false;
function hudBounds() { const g = gameRect(); if (g) return { x: g.x, y: g.y, width: g.width, height: g.height }; const d = screen.getPrimaryDisplay(); return { ...d.workArea }; }
function createHud() {
  hudWin = new BrowserWindow({ ...hudBounds(), frame: false, transparent: true, resizable: false, movable: false, alwaysOnTop: true, skipTaskbar: true, hasShadow: false, show: false, focusable: false, webPreferences: prefs() });
  hudWin.setAlwaysOnTop(true, "screen-saver");
  hudWin.setIgnoreMouseEvents(true, { forward: true });
  hudWin.loadFile(path.join(__dirname, "app", "hud.html"));
  hudWin.webContents.once("did-finish-load", () => { if (lastOverlayData) hudWin.webContents.send("overlay:data", lastOverlayData); if (lastNow) hudWin.webContents.send("media:now", lastNow); });
  hudWin.on("closed", () => { hudWin = null; hudEditing = false; });
}
function hudSync() {
  const want = !overlaysOff() && hudOn() && cfg.overlayVisible && (overlaysShouldShow() || hudEditing) && !SAFE;
  if (want && !hudWin) createHud();
  if (!hudWin || hudWin.isDestroyed()) return;
  if (want) { hudFollow(); if (!hudWin.isVisible()) hudWin.showInactive(); } else if (hudWin.isVisible()) hudWin.hide();
}
function hudFollow() { if (hudWin && !hudWin.isDestroyed()) { const b = hudBounds(), c = hudWin.getBounds(); if (b.x !== c.x || b.y !== c.y || b.width !== c.width || b.height !== c.height) hudWin.setBounds(b); } }
function setHudEdit(on) {
  hudEditing = !!on;
  if (hudEditing) { cfg.overlayVisible = true; if ((cfg.overlayStyle || "hud") === "panel") { cfg.overlayStyle = "both"; } saveCfg(); hudSync(); }
  if (!hudWin) return;
  hudWin.setIgnoreMouseEvents(!hudEditing, { forward: true });
  hudWin.setFocusable(hudEditing);
  if (hudEditing) { hudWin.showInactive(); hudWin.focus(); }
  sendMain("hud:editing", hudEditing);
}
/* PoE 2's own Build Planner reads .build files (GGG's documented JSON) from Documents/My Games/Path of Exile 2/BuildPlanner */
function plannerDir() { return path.join(app.getPath("documents"), "My Games", "Path of Exile 2", "BuildPlanner"); }
ipcMain.handle("planner:save", async (e, { name, text } = {}) => {
  try {
    const base = String(name || "build").replace(/\.build$/i, "").replace(/[^\w\- ·()]+/g, "").replace(/\s+/g, " ").trim().slice(0, 80) || "build";
    const body = String(text || "");
    if (body.length > 2e6) return { ok: false, error: "That build is too large." };
    const j = JSON.parse(body);
    if (!j || typeof j !== "object" || typeof j.name !== "string") return { ok: false, error: "That isn't a build file." };
    const dir = SMOKE && process.env.EC_SMOKE_PLANNER ? process.env.EC_SMOKE_PLANNER : plannerDir();
    await fs.promises.mkdir(dir, { recursive: true });
    const file = path.join(dir, base + ".build");
    await fs.promises.writeFile(file, JSON.stringify(j, null, 1), "utf8");
    return { ok: true, name: base + ".build", dir };
  } catch (err) { return { ok: false, error: "Couldn't save the build file: " + err.message }; }
});
ipcMain.handle("planner:open", () => { const d = plannerDir(); return fs.promises.mkdir(d, { recursive: true }).then(() => shell.openPath(d)).then(() => true, () => false); });
ipcMain.handle("hud:layout", () => cfg.hud || {});
ipcMain.on("hud:save", (e, l) => { if (l && typeof l === "object" && JSON.stringify(l).length < 20000) { cfg.hud = l; saveCfg(); } });
ipcMain.on("hud:hover", (e, on) => { if (hudWin && !hudWin.isDestroyed() && !hudEditing && cfg.overlayHover !== false) hudWin.setIgnoreMouseEvents(!on, { forward: true }); });
ipcMain.on("hud:edit", (e, on) => { if (!!on !== hudEditing) { if (e.sender === (hudWin && hudWin.webContents)) setHudEdit(on); else if (hudWin) { setHudEdit(on); hudWin.webContents.send("hud:editmode", !!on); } else { setHudEdit(on); setTimeout(() => hudWin && hudWin.webContents.send("hud:editmode", !!on), 900); } } });
ipcMain.on("hud:action", (e, a) => {
  if (a === "panel") { panelForced = !(overlayWin && overlayWin.isVisible()); if (!overlayWin) createOverlay(); if (panelForced) overlayWin.showInactive(); else overlayWin.hide(); }
  else if (a === "tools") toggleWidgets();
});
ipcMain.handle("gamewin:get", () => ({ ...GAMEWIN, follow: followOn(), hover: cfg.overlayHover !== false, alerts: cfg.alertStyle || "auto" }));

/* in-game alerts: a see-through strip at the top of the game window */
let toastWin = null;
function createToast() {
  toastWin = new BrowserWindow({ width: 440, height: 360, frame: false, transparent: true, resizable: false, alwaysOnTop: true, skipTaskbar: true, hasShadow: false, show: false, focusable: false, webPreferences: prefs() });
  toastWin.setAlwaysOnTop(true, "screen-saver");
  toastWin.setIgnoreMouseEvents(true, { forward: true });
  toastWin.loadFile(path.join(__dirname, "app", "toast.html"));
  toastWin.on("closed", () => { toastWin = null; });
  placeToast();
}
function placeToast() {
  if (!toastWin || toastWin.isDestroyed()) return;
  const g = gameRect() || screen.getPrimaryDisplay().workArea;
  toastWin.setPosition(Math.round(g.x + g.width / 2 - 220), Math.round(g.y + Math.min(80, g.height * 0.08)));
}
// alertStyle: "auto" (in game while you play, Windows notification otherwise), "game", "windows"
function wantGameAlert() { const s = cfg.alertStyle || "auto"; if (s === "windows" || SAFE || overlaysOff()) return false; if (s === "game") return true; return GAMEWIN.seen && (GAMEWIN.active || GAMEWIN.self); }
function gameAlert(a) {
  if (!a || (!a.title && !a.body)) return;
  if (!toastWin) createToast();
  const send = () => { placeToast(); toastWin.showInactive(); toastWin.webContents.send("toast:add", { title: String(a.title || "").slice(0, 80), body: String(a.body || "").slice(0, 240), kind: a.kind || "", seconds: a.seconds || 6, actions: (a.actions || []).slice(0, 2) }); };
  if (toastWin.webContents.isLoading()) toastWin.webContents.once("did-finish-load", send); else send();
}
ipcMain.on("toast:test", (e, a) => gameAlert({ title: (a && a.title) || "Exile Companion", body: (a && a.body) || "This is how alerts look over the game.", kind: (a && a.kind) || "trades", actions: [{ label: "Copy whisper", copy: "@Tester Hi" }] }));
ipcMain.on("toast:empty", () => { if (toastWin && !toastWin.isDestroyed()) toastWin.hide(); });
ipcMain.on("toast:hover", (e, on) => { if (toastWin && !toastWin.isDestroyed()) toastWin.setIgnoreMouseEvents(!on, { forward: true }); });
ipcMain.on("toast:action", (e, x) => { if (x && x.copy && typeof x.copy === "string") { ignoreClip(x.copy); clipWrite(x.copy.slice(0, 500)); } if (x && x.open === "main" && mainWin) { mainWin.show(); if (x.tab) mainWin.webContents.send("app:goto", x.tab); } });
ipcMain.on("overlay:hover", (e, on) => { if (overlayWin && !overlayWin.isDestroyed() && !overlayInteractive && cfg.overlayHover !== false) overlayWin.setIgnoreMouseEvents(!on, { forward: true }); });

function setOverlayInteractive(on) {
  if (!overlayWin) return;
  overlayInteractive = !!on;
  overlayWin.setIgnoreMouseEvents(!overlayInteractive, { forward: true });
  overlayWin.setFocusable(overlayInteractive);
  if (overlayInteractive && !overlayWin.isVisible()) overlayWin.showInactive();
  overlayWin.webContents.send("overlay:interactive", overlayInteractive);
  sendMain("overlay:interactive", overlayInteractive);
}
// Tools menu: opens the overlay on its Tools page in click mode; pressing the hotkey again leaves click mode
let widgetsOpen = false;
function toggleWidgets() {
  if (overlaysOff()) return;
  if (widgetsOpen && overlayWin && overlayWin.isVisible() && overlayInteractive) { widgetsOpen = false; setOverlayInteractive(false); if (panelForced && (cfg.overlayStyle || "hud") === "hud") { panelForced = false; overlayWin.hide(); } return; }
  panelForced = true;
  if (!overlayWin || !overlayWin.isVisible()) toggleOverlay(true);
  if (!overlayWin) return;
  overlayWin.webContents.send("overlay:page", "tools");
  widgetsOpen = true;
  setOverlayInteractive(true);
}
const panelOn = () => (cfg.overlayStyle || "hud") !== "hud" || panelForced;
const hudOn = () => (cfg.overlayStyle || "hud") !== "panel";
let panelForced = false;   // the HUD's Panel button opens the panel even in widget style
function toggleOverlay(force) {
  if (overlaysOff()) return;
  if (!overlayWin) createOverlay();
  const vis = overlayWin.isVisible() || !!(hudWin && hudWin.isVisible());
  const show = typeof force === "boolean" ? force : !(cfg.overlayVisible && vis);
  if (!show) panelForced = false;
  if (show && overlaysShouldShow() && panelOn()) overlayWin.showInactive(); else { overlayWin.hide(); setOverlayInteractive(false); }
  cfg.overlayVisible = show; saveCfg();
  hudSync();
  sendMain("overlay:visible", show);
}

function createPrice() {
  priceWin = new BrowserWindow({
    width: 400, height: 520, frame: false, resizable: true, alwaysOnTop: true, skipTaskbar: true, show: false,
    backgroundColor: "#0c0f15", webPreferences: prefs(),
  });
  priceWin.setAlwaysOnTop(true, "screen-saver");
  priceWin.loadFile(path.join(__dirname, "app", "price.html"));
  externalLinks(priceWin);
  priceWin.on("hide", () => { globalShortcut.unregister("Escape"); priceStopWatch(); });
  priceWin.on("closed", () => { priceWin = null; priceStopWatch(); });
}
/* Auto-hide (like Awakened PoE Trade's auto-hide mode): the price window closes when the mouse moves away from
   the item and the window. Pin it to keep it open. We only read the cursor position; nothing is sent to the game. */
let pricePinned = false, priceWatch = null;
function priceStopWatch() { clearInterval(priceWatch); priceWatch = null; }
function priceStartWatch(origin) {
  priceStopWatch();
  if (pricePinned || cfg.priceAutoHide === false || SMOKE) return;
  const started = Date.now();
  priceWatch = setInterval(() => {
    if (!priceWin || priceWin.isDestroyed() || !priceWin.isVisible()) return priceStopWatch();
    if (pricePinned || cfg.priceAutoHide === false) return priceStopWatch();
    if (Date.now() - started < 700) return;
    const p = screen.getCursorScreenPoint(), b = priceWin.getBounds(), m = 48;
    const inside = p.x >= b.x - m && p.x <= b.x + b.width + m && p.y >= b.y - m && p.y <= b.y + b.height + m;
    const far = Math.hypot(p.x - origin.x, p.y - origin.y) > 140;
    if (!inside && far) priceWin.hide();
  }, 150);
}
ipcMain.handle("price:pin", (e, on) => { if (typeof on === "boolean") pricePinned = on; if (pricePinned) priceStopWatch(); else if (priceWin && priceWin.isVisible()) priceStartWatch(screen.getCursorScreenPoint()); return { pinned: pricePinned, autoHide: cfg.priceAutoHide !== false }; });
ipcMain.handle("price:autohide", (e, on) => { if (typeof on === "boolean") { cfg.priceAutoHide = on; saveCfg(); } if (cfg.priceAutoHide === false) priceStopWatch(); return { pinned: pricePinned, autoHide: cfg.priceAutoHide !== false }; });
/* recent price checks: kept in memory only, gone when the app closes */
const clipHistory = [];
function itemTitle(text) {
  const l = String(text).replace(/\r/g, "").split("\n").map((x) => x.trim());
  const ri = l.findIndex((x) => x.startsWith("Rarity:"));
  if (ri < 0) return "Item";
  const a = l[ri + 1] || "", b = l[ri + 2] && l[ri + 2] !== "--------" ? l[ri + 2] : "";
  return b ? `${a} ${b}` : a;
}
function rememberItem(text) {
  const i = clipHistory.findIndex((h) => h.text === text);
  if (i >= 0) clipHistory.splice(i, 1);
  clipHistory.unshift({ text, title: itemTitle(text), rarity: (String(text).match(/^Rarity: (.+)$/m) || [])[1] || "", at: Date.now() });
  clipHistory.length = Math.min(clipHistory.length, 20);
  sendMain("clip:history", clipHistory.map(({ title, rarity, at }) => ({ title, rarity, at })));
}
function showPrice(text, reused, mode) {
  if (!priceWin) createPrice();
  sizePrice();
  lastPriceText = text;
  rememberItem(text);
  const pt = screen.getCursorScreenPoint();
  const wa = screen.getDisplayNearestPoint(pt).workArea;
  const [w, h] = priceWin.getSize();
  const x = Math.min(Math.max(wa.x, pt.x + 24), wa.x + wa.width - w);
  const y = Math.min(Math.max(wa.y, pt.y - 60), wa.y + wa.height - h);
  priceWin.setPosition(Math.round(x), Math.round(y));
  const send = () => priceWin.webContents.send("price:item", { text, league: cfg.league, game: cfg.game, reused: !!reused, mode: mode === "info" ? "info" : "price", pinned: pricePinned, autoHide: cfg.priceAutoHide !== false, account: (cfg.accountName || "") });
  if (priceWin.webContents.isLoading()) priceWin.webContents.once("did-finish-load", send); else send();
  priceWin.showInactive();
  priceStartWatch(pt);
  // Escape closes the popup while it is open (released again on hide)
  if (!globalShortcut.isRegistered("Escape")) globalShortcut.register("Escape", () => priceWin && priceWin.hide());
}
const sendMain = (ch, data) => { if (ch === "app:warning") diagPush(DIAG.warnings, data); if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send(ch, data); };

/* ---------------- hotkeys ---------------- */
function registerHotkeys() {
  globalShortcut.unregisterAll();
  const bind = (accel, fn, label) => {
    if (!accel) return;
    try { if (!globalShortcut.register(accel, fn)) sendMain("app:warning", `Hotkey ${accel} (${label}) is in use by another program.`); }
    catch (e) { sendMain("app:warning", `Hotkey "${accel}" (${label}) isn't valid.`); }
  };
  const ovl = !overlaysOff();
  if (ovl) bind(cfg.overlayHotkey, () => toggleOverlay(), "show/hide overlay");
  if (ovl) bind(cfg.interactHotkey, () => setOverlayInteractive(!overlayInteractive), "overlay interact");
  if (ovl) bind(cfg.copyHotkey, () => {
    const s = lastOverlayData && lastOverlayData.regex;
    if (s) { ignoreClip(s); clipWrite(s); overlayWin && overlayWin.webContents.send("overlay:toast", "Search copied: paste it with Ctrl+V"); }
  }, "copy search");
  bind(cfg.wikiHotkey, async () => {
    const cur = await clipRead();
    const txt = isItemText(cur) ? cur : lastPriceText;
    const u = txt && wikiUrlFor(txt);
    if (u) openLink(u); else hint("Copy an item in game first (Ctrl+C)");
  }, "wiki lookup");
  if (ovl) bind(cfg.widgetHotkey, () => toggleWidgets(), "tools menu");
  if (ovl) bind(cfg.pageHotkey, () => { if (!overlayWin) return; if (!overlayWin.isVisible()) { panelForced = true; toggleOverlay(true); } overlayWin.webContents.send("overlay:page", "next"); }, "overlay page");
  bind(cfg.cheatHotkey, () => cycleCheat(), "cheat sheets");
  // the last stash search you copied in the app, back on the clipboard: paste it in game with Ctrl+V (writes the clipboard only)
  bind(cfg.searchHotkey, () => { if (lastSearch) { clipboard.writeText(lastSearch); hint("Search copied again: paste it in the stash with Ctrl+V"); } else hint("Copy a search in the app first (Trading page or Maps)."); }, "last search");
  if (ovl) bind(cfg.pinHotkey, () => togglePin(), "pinned browser");
  bind(cfg.stashHotkey, () => { if (stashWin && stashWin.isVisible() && !stashCal) stashWin.hide(); else sendMain("stash:hotkey", true); }, "stash highlight");
  if (ovl) bind(cfg.mediaHotkey, () => toggleMedia(), "media player");
  if (ovl) bind(cfg.mediaPlayHotkey, () => mediaPlayPause(), "play / pause");
  if (ovl) bind(cfg.mediaClickHotkey, () => setMediaClickThrough(!mediaClickThrough), "media click-through");
  bind(cfg.infoHotkey, async () => {
    const txt = await clipRead();
    if (isItemText(txt)) showPrice(txt, false, "info"); else if (lastPriceText) showPrice(lastPriceText, true, "info");
    else hint("Hover an item in game and press Ctrl+C first");
  }, "item info");
  bind(cfg.priceHotkey, async () => {
    const txt = await clipRead();
    if (isItemText(txt)) showPrice(txt); else if (lastPriceText) showPrice(lastPriceText, true);
    else hint("Hover an item in game and press Ctrl+C first");
  }, "price check");
}

function wikiUrlFor(text) {
  const lines = text.replace(/\r/g, "").split("\n").map((l) => l.trim());
  const ri = lines.findIndex((l) => l.startsWith("Rarity:"));
  if (ri < 0) return null;
  const rarity = lines[ri].slice(7).trim().toLowerCase();
  const a = lines[ri + 1], b = lines[ri + 2] && lines[ri + 2] !== "--------" ? lines[ri + 2] : null;
  const name = rarity === "unique" || rarity === "gem" || rarity === "currency" || rarity === "divination card" ? a : rarity === "rare" ? b || a : a;
  return name ? (cfg.game === "poe2" ? "https://www.poe2wiki.net/wiki/" : "https://www.poewiki.net/wiki/") + encodeURIComponent(name.replace(/^(Superior|Synthesised) /, "").replace(/ /g, "_")) : null;
}

/* ---------------- stream page for OBS (local only) ---------------- */
const httpLib = require("http");
let streamServer = null, streamData = null;
function startStream() {
  if (streamServer) { streamServer.close(); streamServer = null; }
  if (!cfg.streamEnabled) { sendMain("stream:status", { ok: false, message: "Off" }); return; }
  streamServer = httpLib.createServer((req, res) => {
    if (req.url.startsWith("/data")) { res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" }); res.end(JSON.stringify({ overlay: lastOverlayData, stream: streamData })); return; }
    const font = /^\/fonts\/(Cinzel\.woff|SourceSans3\.ttf)$/.exec(req.url);
    if (font) { res.writeHead(200, { "Content-Type": font[1].endsWith(".ttf") ? "font/ttf" : "font/woff", "Cache-Control": "max-age=86400" }); res.end(fs.readFileSync(path.join(__dirname, "app", "fonts", font[1]))); return; }
    if (req.url === "/" || req.url.startsWith("/?")) { res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }); res.end(fs.readFileSync(path.join(__dirname, "app", "stream.html"))); return; }
    res.writeHead(404); res.end();
  });
  streamServer.on("error", (e) => sendMain("stream:status", { ok: false, message: `Port ${cfg.streamPort} is busy: pick another.` }));
  streamServer.listen(+cfg.streamPort || 47777, "127.0.0.1", () => sendMain("stream:status", { ok: true, url: `http://127.0.0.1:${+cfg.streamPort || 47777}/` }));
}

/* ---------------- phone screen (your home network, read-only) ----------------
   Off by default. Every request needs the private key from the link/QR code; only private network addresses are
   answered; nothing can be sent back to the app or the game. */
const { qrSvg } = require("./lib/qr");
let phoneServer = null, phoneState = { on: false };
function lanAddresses() {
  const out = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) for (const a of list || []) {
    if (a.family !== "IPv4" && a.family !== 4) continue; if (a.internal) continue;
    if (!/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address)) continue;
    out.push({ ip: a.address, name, virtual: /virtual|vethernet|vmware|vbox|hyper-v|wsl|docker|loopback|tailscale|zerotier/i.test(name) });
  }
  return out.sort((x, y) => (x.virtual - y.virtual) || ((/^192\.168\./.test(y.ip) ? 1 : 0) - (/^192\.168\./.test(x.ip) ? 1 : 0)));
}
const privateRemote = (addr) => /^(::ffff:)?(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(String(addr || "")) || addr === "::1";
function keyOk(given) {
  const a = Buffer.from(String(given || "")), b = Buffer.from(String(cfg.phoneKey || ""));
  return b.length >= 16 && a.length === b.length && require("crypto").timingSafeEqual(a, b);
}
function phoneStatus(extra) {
  const port = +cfg.phonePort || 47778, ips = lanAddresses();
  const urls = ips.map((x) => `http://${x.ip}:${port}/?k=${cfg.phoneKey}`);
  let qr = ""; try { if (urls[0]) qr = qrSvg(urls[0], { scale: 5, margin: 4 }); } catch (e) { /* ignore */ }
  return { on: !!phoneServer, enabled: !!cfg.phoneEnabled, port, urls, ips, qr, ...(extra || {}) };
}
function startPhone() {
  if (phoneServer) { try { phoneServer.close(); } catch (e) { /* ignore */ } phoneServer = null; }
  if (!cfg.phoneEnabled) { sendMain("phone:status", phoneStatus({ message: "Off" })); return; }
  if (!cfg.phoneKey || cfg.phoneKey.length < 16) { cfg.phoneKey = require("crypto").randomBytes(18).toString("base64url"); saveCfg(); }
  const sec = { "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "Cache-Control": "no-store", "X-Frame-Options": "DENY" };
  phoneServer = httpLib.createServer((req, res) => {
    if (req.method !== "GET" || !privateRemote(req.socket.remoteAddress)) { res.writeHead(403, sec); res.end(); return; }
    let u; try { u = new URL(req.url, "http://x"); } catch (e) { res.writeHead(400, sec); res.end(); return; }
    const font = /^\/fonts\/(Cinzel\.woff|SourceSans3\.ttf)$/.exec(u.pathname);
    if (font) { res.writeHead(200, { ...sec, "Content-Type": font[1].endsWith(".ttf") ? "font/ttf" : "font/woff", "Cache-Control": "max-age=86400" }); res.end(fs.readFileSync(path.join(__dirname, "app", "fonts", font[1]))); return; }
    if (!keyOk(u.searchParams.get("k"))) {
      res.writeHead(403, { ...sec, "Content-Type": u.pathname === "/data" ? "application/json" : "text/html; charset=utf-8" });
      res.end(u.pathname === "/data" ? "{}" : "<!DOCTYPE html><meta name=viewport content='width=device-width'><body style='font:16px system-ui;background:#0e0c0a;color:#eee;padding:20px'>This link isn't valid. Scan the QR code in Exile Companion (Desktop tools → Phone screen).</body>");
      return;
    }
    if (u.pathname === "/data") { res.writeHead(200, { ...sec, "Content-Type": "application/json" }); res.end(JSON.stringify({ overlay: lastOverlayData })); return; }
    if (u.pathname === "/") { res.writeHead(200, { ...sec, "Content-Type": "text/html; charset=utf-8" }); res.end(fs.readFileSync(path.join(__dirname, "app", "phone.html"))); return; }
    res.writeHead(404, sec); res.end();
  });
  phoneServer.on("error", (e) => { phoneServer = null; sendMain("phone:status", phoneStatus({ message: e.code === "EADDRINUSE" ? `Port ${cfg.phonePort} is busy: pick another.` : "Couldn't start: " + e.message })); });
  phoneServer.listen(+cfg.phonePort || 47778, "0.0.0.0", () => { LOG.info("phone", `phone screen on port ${+cfg.phonePort || 47778}`); sendMain("phone:status", phoneStatus()); });
}
ipcMain.handle("phone:status", () => phoneStatus());
ipcMain.on("phone:set", (e, o) => {
  if (!o || typeof o !== "object") return;
  if (typeof o.on === "boolean") cfg.phoneEnabled = o.on;
  if (o.port != null) { const p = Math.round(+o.port); if (p >= 1024 && p <= 65535) cfg.phonePort = p; }
  if (o.newKey) cfg.phoneKey = require("crypto").randomBytes(18).toString("base64url");
  saveCfg(); startPhone();
});

/* ---------------- Twitch chat commands ----------------
   Signs in with Twitch's device code flow (public client, no secret), keeps the token encrypted with the other
   secrets, joins your chat and answers !build, !level, !map, !deaths, !profit, !league, !commands and your own. */
const TWITCH_CLIENT_ID = "e1o36ijxp4mhz747xe4kw0jmbzatc1";   // Exile Companion's public Twitch client ID (a public client: not a secret)
const twitchLib = require("./lib/twitch");
let twitchWs = null, twitchState = { state: "off" }, twitchTimer = null, twitchBackoff = 1000, twitchCmdState = {}, twitchFlow = null;
const twitchClient = () => String(cfg.twitchClientId || TWITCH_CLIENT_ID || "").trim();
const twitchTokens = () => { try { const t = secretStore.get("twitch"); return t && typeof t === "object" ? t : null; } catch (e) { return null; } };
function twitchSend(st) { twitchState = { ...st, login: (twitchTokens() || {}).login || null, channel: twitchChannelName(), enabled: !!cfg.twitchEnabled, hasClient: !!twitchClient() }; sendMain("twitch:status", twitchState); }
const twitchChannelName = () => String(cfg.twitchChannel || cfg.gggTwitch || (twitchTokens() || {}).login || "").toLowerCase().replace(/^#/, "").replace(/[^a-z0-9_]/g, "").slice(0, 25);
async function twitchForm(url, data) {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(data).toString() });
  let j = null; try { j = await r.json(); } catch (e) { j = null; }
  return { status: r.status, data: j };
}
async function twitchValidate(access) {
  const r = await fetch("https://id.twitch.tv/oauth2/validate", { headers: { Authorization: "OAuth " + access } });
  if (r.status !== 200) return null; const j = await r.json(); return { login: j.login, expires: Date.now() + (+j.expires_in || 0) * 1000 };
}
async function twitchRefresh() {
  const t = twitchTokens(); if (!t || !t.refresh) return false;
  const r = await twitchForm("https://id.twitch.tv/oauth2/token", { client_id: twitchClient(), grant_type: "refresh_token", refresh_token: t.refresh });
  if (r.status !== 200 || !r.data || !r.data.access_token) { LOG.warn("twitch", `refresh failed (${r.status})`); return false; }
  secretStore.set("twitch", { ...t, access: r.data.access_token, refresh: r.data.refresh_token || t.refresh, expires: Date.now() + (+r.data.expires_in || 14000) * 1000 });
  return true;
}
// sign in: show a code, the user approves it on twitch.tv/activate, we poll for the token
async function twitchSignIn() {
  if (!twitchClient()) { twitchSend({ state: "error", message: "Twitch commands need the app's Twitch client ID (see Desktop tools → Twitch)." }); return; }
  if (twitchFlow) twitchFlow.cancelled = true;
  const flow = (twitchFlow = { cancelled: false });
  try {
    const r = await twitchForm("https://id.twitch.tv/oauth2/device", { client_id: twitchClient(), scopes: "chat:read chat:edit" });
    if (r.status !== 200 || !r.data || !r.data.device_code) { twitchSend({ state: "error", message: `Twitch didn't start the sign-in (${(r.data && r.data.message) || r.status}).` }); return; }
    const { device_code, user_code, verification_uri, expires_in, interval } = r.data;
    twitchSend({ state: "code", code: user_code, uri: verification_uri, until: Date.now() + (+expires_in || 1800) * 1000 });
    if (/^https:\/\/(www\.)?twitch\.tv\/activate/.test(verification_uri)) shell.openExternal(verification_uri);
    let wait = Math.max(5, +interval || 5) * 1000; const end = Date.now() + (+expires_in || 1800) * 1000;
    while (!flow.cancelled && Date.now() < end) {
      await sleep(wait); if (flow.cancelled) return;
      const t = await twitchForm("https://id.twitch.tv/oauth2/token", { client_id: twitchClient(), scopes: "chat:read chat:edit", device_code, grant_type: "urn:ietf:params:oauth:grant-type:device_code" });
      if (t.status === 200 && t.data && t.data.access_token) {
        const v = await twitchValidate(t.data.access_token);
        secretStore.set("twitch", { access: t.data.access_token, refresh: t.data.refresh_token, expires: Date.now() + (+t.data.expires_in || 14000) * 1000, login: v ? v.login : "" });
        LOG.info("twitch", "signed in"); cfg.twitchEnabled = true; saveCfg(); twitchFlow = null; twitchConnect(); return;
      }
      const msg = String((t.data && (t.data.message || t.data.error)) || "");
      if (/slow_down/.test(msg)) wait += 5000; else if (!/authorization_pending/.test(msg)) { twitchSend({ state: "error", message: `Sign-in stopped: ${msg || t.status}` }); twitchFlow = null; return; }
    }
    if (!flow.cancelled) twitchSend({ state: "error", message: "The sign-in code expired. Try again." });
  } catch (e) { twitchSend({ state: "error", message: "Couldn't reach Twitch: " + e.message }); }
}
function twitchClose() { clearTimeout(twitchTimer); twitchTimer = null; if (twitchWs) { const w = twitchWs; twitchWs = null; try { w.onclose = null; w.close(); } catch (e) { /* ignore */ } } }
async function twitchConnect() {
  twitchClose();
  if (!cfg.twitchEnabled) { twitchSend({ state: "off" }); return; }
  let t = twitchTokens(); if (!t) { twitchSend({ state: "signed-out" }); return; }
  if (typeof WebSocket !== "function") { twitchSend({ state: "error", message: "This version can't open a chat connection." }); return; }
  if (!t.expires || t.expires - Date.now() < 10 * 60e3) { if (!(await twitchRefresh())) { twitchSend({ state: "signed-out", message: "Twitch sign-in expired: sign in again." }); return; } t = twitchTokens(); }
  const channel = twitchChannelName(); if (!channel) { twitchSend({ state: "error", message: "No channel to join." }); return; }
  twitchSend({ state: "connecting" });
  const ws = (twitchWs = new WebSocket("wss://irc-ws.chat.twitch.tv:443"));
  let buf = "";
  ws.onopen = () => { ws.send("CAP REQ :twitch.tv/tags twitch.tv/commands"); ws.send("PASS oauth:" + t.access); ws.send("NICK " + (t.login || "justinfan" + Math.floor(Math.random() * 1e5))); ws.send("JOIN #" + channel); };
  ws.onmessage = async (ev) => {
    buf += String(ev.data); const lines = buf.split("\r\n"); buf = lines.pop();
    for (const line of lines) {
      if (!line) continue; const m = twitchLib.parseIrc(line);
      if (m.command === "PING") { ws.send("PONG :" + (m.trailing || "tmi.twitch.tv")); continue; }
      if (m.command === "001") { twitchBackoff = 1000; }
      if (m.command === "JOIN" && m.nick === t.login) { twitchSend({ state: "connected" }); LOG.info("twitch", "joined #" + channel); }
      if (m.command === "RECONNECT") { twitchClose(); twitchTimer = setTimeout(twitchConnect, 1000); return; }
      if (m.command === "NOTICE" && /authentication failed|improperly formatted auth/i.test(m.trailing || "")) {
        twitchClose(); if (await twitchRefresh()) twitchTimer = setTimeout(twitchConnect, 1000); else twitchSend({ state: "signed-out", message: "Twitch sign-in expired: sign in again." }); return;
      }
      if (m.command === "PRIVMSG") {
        const r = twitchLib.handleMessage(m, { overlay: lastOverlayData, stream: streamData }, { cmds: cfg.twitchCmds || {}, custom: cfg.twitchCustom || [], cooldown: cfg.twitchCooldown, modsOnly: cfg.twitchModsOnly, self: t.login }, twitchCmdState);
        if (r && twitchWs === ws) { ws.send(`${r.replyTo ? `@reply-parent-msg-id=${r.replyTo} ` : ""}PRIVMSG #${channel} :${r.text}`); sendMain("twitch:reply", { cmd: r.cmd, by: m.nick, text: r.text, t: Date.now() }); }
      }
    }
  };
  ws.onclose = () => { if (twitchWs !== ws) return; twitchWs = null; if (!cfg.twitchEnabled) return; twitchSend({ state: "connecting", message: "Reconnecting…" }); twitchTimer = setTimeout(twitchConnect, twitchBackoff); twitchBackoff = Math.min(60000, twitchBackoff * 2); };
  ws.onerror = () => { LOG.warn("twitch", "chat connection error"); };
}
ipcMain.handle("twitch:status", () => ({ ...twitchState, gggTwitch: cfg.gggTwitch || "", login: (twitchTokens() || {}).login || null, channel: twitchChannelName(), enabled: !!cfg.twitchEnabled, hasClient: !!twitchClient() }));
ipcMain.on("twitch:signin", () => { twitchSignIn(); });
ipcMain.on("twitch:cancel", () => { if (twitchFlow) twitchFlow.cancelled = true; twitchFlow = null; twitchSend({ state: twitchTokens() ? (cfg.twitchEnabled ? "connecting" : "off") : "signed-out" }); if (twitchTokens() && cfg.twitchEnabled) twitchConnect(); });
ipcMain.on("twitch:signout", () => { twitchClose(); secretStore.set("twitch", null); cfg.twitchEnabled = false; saveCfg(); twitchSend({ state: "signed-out" }); });
ipcMain.on("twitch:set", (e, o) => {
  if (!o || typeof o !== "object") return;
  const reconnect = ("enabled" in o) || ("channel" in o);
  if ("enabled" in o) cfg.twitchEnabled = !!o.enabled;
  if ("channel" in o) cfg.twitchChannel = String(o.channel || "").toLowerCase().replace(/^#/, "").replace(/[^a-z0-9_]/g, "").slice(0, 25);
  if ("cmds" in o && o.cmds && typeof o.cmds === "object") cfg.twitchCmds = Object.fromEntries(Object.keys(twitchLib.DEFAULT_CMDS).map((k) => [k, o.cmds[k] !== false]));
  if ("custom" in o && Array.isArray(o.custom)) cfg.twitchCustom = o.custom.map((c) => ({ name: String(c && c.name || "").toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 20), text: String(c && c.text || "").replace(/[\r\n]+/g, " ").slice(0, 400) })).filter((c) => c.name.length >= 2 && c.text && !(c.name in twitchLib.DEFAULT_CMDS)).slice(0, 20);
  if ("cooldown" in o) cfg.twitchCooldown = Math.max(5, Math.min(600, Math.round(+o.cooldown) || 20));
  if ("modsOnly" in o) cfg.twitchModsOnly = !!o.modsOnly;
  saveCfg(); if (reconnect) twitchConnect(); else twitchSend(twitchState);
});

/* ---------------- Path of Building numbers ----------------
   Runs the user's own Path of Building headless (bundled LuaJIT + pob/pob-server.lua, shipped as resources/pob)
   to answer "what does this item do to my build?" for the price check. One process, started when first needed
   (or warmed up shortly after start), stopped after 30 idle minutes. */
const pobLib = require("./lib/pob");
const POB_BUNDLE = app.isPackaged ? path.join(process.resourcesPath, "pob") : path.join(__dirname, "pobbuild");
// One state per game: PoE 1 uses Path of Building Community, PoE 2 uses Path of Building for PoE 2 (a separate
// install, with its own copies of the headless wrapper files in resources/pob/poe2). Each has its own build.
const PB = { poe1: { runner: null, xml: null, idle: null, warm: null }, poe2: { runner: null, xml: null, idle: null, warm: null } };
const pbGame = (g) => (g === "poe2" ? "poe2" : "poe1");
const pathKey = (g) => (pbGame(g) === "poe2" ? "pob2Path" : "pobPath");
const pobAvailable = (g) => process.platform === "win32" && fs.existsSync(path.join(POB_BUNDLE, "luajit.exe")) && fs.existsSync(path.join(POB_BUNDLE, "pob-server.lua"))
  && (pbGame(g) === "poe1" || fs.existsSync(path.join(POB_BUNDLE, "poe2", "HeadlessWrapper.lua")));
const pobDir = (g) => pobLib.findPob(process.env, cfg[pathKey(g)] || null, pbGame(g));
const pbName = (g) => (pbGame(g) === "poe2" ? "Path of Building for PoE 2" : "Path of Building");
function pobGetRunner(g) {
  g = pbGame(g); const st = PB[g];
  const dir = pobDir(g); if (!dir || !pobAvailable(g)) return null;
  if (st.runner && st.runner.pobDir !== dir) { st.runner.stop(); st.runner = null; }
  if (!st.runner) st.runner = new pobLib.PobRunner({ luajit: path.join(POB_BUNDLE, "luajit.exe"), scriptDir: POB_BUNDLE, helperDir: g === "poe2" ? path.join(POB_BUNDLE, "poe2") : POB_BUNDLE, pobDir: dir, log: (m) => LOG.info(g === "poe2" ? "pob2" : "pob", m) });
  return st.runner;
}
function pobStop(g) { const st = PB[pbGame(g)]; if (st.runner) { st.runner.stop(); st.runner = null; } }
function pobTouch(g) { const st = PB[pbGame(g)]; clearTimeout(st.idle); st.idle = setTimeout(() => { if (st.runner) { st.runner.stop(); LOG.info("pob", `${pbName(g)} stopped after 30 idle minutes`); } }, 30 * 60e3); }
function pobStatus(g) {
  g = pbGame(g || cfg.game); const st = PB[g];
  const one = (x) => ({ available: pobAvailable(x), dir: pobDir(x), picked: cfg[pathKey(x)] || "", running: !!(PB[x].runner && PB[x].runner.proc), skill: PB[x].runner ? PB[x].runner.skill : "", hasBuild: !!PB[x].xml });
  return { game: g, enabled: cfg.pobEnabled !== false, ...one(g), poe1: one("poe1"), poe2: one("poe2"), hasBuild: !!st.xml };
}
const POB_SLOTS = ["Helmet", "Body Armour", "Gloves", "Boots", "Belt", "Amulet", "Ring 1", "Ring 2", "Weapon 1", "Weapon 2", "Weapon 1 Swap", "Weapon 2 Swap", "Charm 1", "Charm 2", "Charm 3"];
async function pobCompare(text, want, game) {
  const g = pbGame(game || cfg.game), st = PB[g];
  if (cfg.pobEnabled === false) return { ok: false, off: true };
  const slots = Array.isArray(want) && want.length ? want.filter((x) => POB_SLOTS.includes(x)).slice(0, 3) : pobLib.slotsFor(text, g);
  if (!slots.length) return { ok: false, skip: true };
  if (!pobAvailable(g)) return { ok: false, unavailable: true };
  const r0 = pobGetRunner(g); if (!r0) return { ok: false, missing: true, game: g };
  if (!st.xml) return { ok: false, error: g === "poe2" ? "Import your PoE 2 build first (Build page, in PoE 2 mode)." : "Import your build first (Build page)." };
  pobTouch(g);
  try {
    const lb = await r0.ensureBuild(st.xml); if (!lb.ok) return { ok: false, error: `${pbName(g)} couldn't load your build: ` + (lb.error || "") };
    const r = await r0.request({ op: "compare", item: String(text).slice(0, 20000), slots });
    if (!r.ok) return { ok: false, error: r.error || `${pbName(g)} couldn't compare this item` };
    return { ok: true, game: g, summary: pobLib.summarize(r) };
  } catch (e) { LOG.warn("pob", e.message); return { ok: false, error: e.message }; }
}
// the build to compare against: a string (PoE 1, as before) or {game, xml}
ipcMain.on("pob:build", (e, arg) => {
  const g = arg && typeof arg === "object" ? pbGame(arg.game) : "poe1", xml = arg && typeof arg === "object" ? arg.xml : arg, st = PB[g];
  const x = typeof xml === "string" && xml.length < 4e6 && /<PathOfBuilding/i.test(xml) ? xml : null;
  if (x === st.xml) return; st.xml = x;
  clearTimeout(st.warm);
  // warm up only the game being played
  if (x && cfg.pobEnabled !== false && !SAFE && g === pbGame(cfg.game)) st.warm = setTimeout(() => { const r = pobGetRunner(g); if (r) { pobTouch(g); r.ensureBuild(st.xml).catch(() => {}); } }, 20000);
});
ipcMain.handle("pob:compare", (e, text, slots, game) => pobCompare(text, slots, game));
// the build's own numbers (PoE 2 build card)
ipcMain.handle("pob:stats", async (e, game) => {
  const g = pbGame(game || cfg.game), st = PB[g];
  if (cfg.pobEnabled === false) return { ok: false, off: true };
  if (!pobAvailable(g)) return { ok: false, unavailable: true };
  const r0 = pobGetRunner(g); if (!r0) return { ok: false, missing: true };
  if (!st.xml) return { ok: false, error: "no build" };
  pobTouch(g);
  try { const lb = await r0.ensureBuild(st.xml); if (!lb.ok) return { ok: false, error: lb.error || "couldn't load the build" }; const r = await r0.request({ op: "stats" }); return r; } catch (err) { return { ok: false, error: err.message }; }
});
// gem comparisons for the main skill (what each support adds, +1 level, best replacements for the weakest support). PoE 1.
async function pobGems() {
  const st = PB.poe1;
  if (cfg.pobEnabled === false) return { ok: false, off: true };
  if (!pobAvailable("poe1")) return { ok: false, unavailable: true };
  const r0 = pobGetRunner("poe1"); if (!r0) return { ok: false, missing: true };
  if (!st.xml) return { ok: false, error: "Import your build first (Build page)." };
  pobTouch("poe1");
  try {
    const lb = await r0.ensureBuild(st.xml); if (!lb.ok) return { ok: false, error: "Path of Building couldn't load your build: " + (lb.error || "") };
    return await r0.request({ op: "gems", max: 150 }, 180000);
  } catch (e) { return { ok: false, error: e.message }; }
}
ipcMain.handle("pob:gems", () => pobGems());
// node power on the tree (PoE 1): Path of Building tries each reachable notable and keystone
ipcMain.handle("pob:power", (e, game) => pobPower(game));
// node power for either game (PoE 2 since 1.72): the same report, worked out by that game's Path of Building
async function pobPower(game) {
  const g = game === "poe2" ? "poe2" : "poe1", st = PB[g];
  if (cfg.pobEnabled === false) return { ok: false, off: true };
  if (!pobAvailable(g)) return { ok: false, unavailable: true };
  const r0 = pobGetRunner(g); if (!r0) return { ok: false, missing: true, game: g };
  if (!st.xml) return { ok: false, error: g === "poe2" ? "Import your PoE 2 build first (Build page, in PoE 2 mode)." : "Import your build first (Build page)." };
  pobTouch(g);
  try {
    const lb = await r0.ensureBuild(st.xml); if (!lb.ok) return { ok: false, error: `${pbName(g)} couldn't load your build: ` + (lb.error || "") };
    return await r0.request({ op: "power", maxDist: 12, limit: 300 }, 240000);
  } catch (e) { return { ok: false, error: e.message }; }
}
ipcMain.handle("pob:status", (e, game) => pobStatus(game));
ipcMain.handle("pob:pick", async (e, game) => {
  const g = pbGame(game || cfg.game);
  const r = await dialog.showOpenDialog(mainWin, { title: `Choose your ${pbName(g)} folder (the one with Path of Building.exe)`, properties: ["openDirectory"] });
  if (r.canceled || !r.filePaths[0]) return { ...pobStatus(g), message: "" };
  if (!pobLib.isPobDir(r.filePaths[0])) return { ...pobStatus(g), message: "That folder doesn't look like Path of Building (no Launch.lua)." };
  if (pobLib.pobGame(r.filePaths[0]) !== g) return { ...pobStatus(g), message: g === "poe2" ? "That's Path of Building for PoE 1. Pick the PoE 2 one." : "That's Path of Building for PoE 2. Pick the PoE 1 one." };
  cfg[pathKey(g)] = r.filePaths[0]; saveCfg(); pobStop(g); return pobStatus(g);
});
ipcMain.on("pob:set", (e, o) => { if (o && typeof o.enabled === "boolean") { cfg.pobEnabled = o.enabled; saveCfg(); if (!o.enabled) { pobStop("poe1"); pobStop("poe2"); } } });

/* ---------------- clipboard helpers ----------------
   Electron 44+ made clipboard reads/writes return Promises; older versions return values directly.
   These work on both. */
const clipRead = async () => { try { const r = clipboard.readText(); return (r && typeof r.then === "function" ? await r : r) || ""; } catch (e) { return ""; } };
const clipWrite = async (t) => { try { const r = clipboard.writeText(String(t || "")); if (r && typeof r.then === "function") await r; } catch (e) { /* ignore */ } };

/* ---------------- clipboard watcher (price check on Ctrl+C) ---------------- */
// Reads the clipboard only. It never sends input to the game.
let clipTimer = null;
const isItemText = (t) => typeof t === "string" && /^Item Class: /m.test(t) && t.includes("--------") && /^Rarity: /m.test(t);
const clipWatch = createClipWatcher({ read: clipRead, write: clipWrite, isItem: isItemText, enabled: () => cfg.priceOnCopy, onItem: (t) => showPrice(t) });
// anything the app itself copies (searches, trade replies) must not look like a new copy from the game
const ignoreClip = (t) => clipWatch.expect(t);
// No background clipboard polling (GGG: clipboard reads only once per manual key press). Kept as a no-op for startup order.
async function startClipboardWatch() {}

/* ---------------- live log (PoE1 and PoE2) ---------------- */
// Both games write the same Client.txt format. We follow both files; whichever gets new lines is the game being played,
// and (with gameAuto on) the app switches to it. Only the log is read, never the game.
const GAMES = ["poe1", "poe2"];
const logKey = (g) => (g === "poe2" ? "logPath2" : "logPath");
const activeLog = () => cfg[logKey(cfg.game)] || null;
const gameName = (g) => (g === "poe2" ? "Path of Exile 2" : "Path of Exile");
const LEAGUE_KEYS = ["league", "lastChallenge", "leaguePinned", "leagueFellBack"];
function setGame(g, why) {
  g = g === "poe2" ? "poe2" : "poe1";
  if (g === cfg.game) return false;
  const by = { ...(cfg.leagueByGame || {}) };
  by[cfg.game] = Object.fromEntries(LEAGUE_KEYS.map((k) => [k, cfg[k] ?? null]));
  const next = by[g] || {};
  for (const k of LEAGUE_KEYS) cfg[k] = next[k] ?? (k === "leaguePinned" ? false : null);
  delete by[g];
  cfg.leagueByGame = by; cfg.game = g; saveCfg();
  LOG.info("game", `${g} (${why})`);
  const st = activeLog();
  sendMain("game:changed", { game: g, league: cfg.league, why, logPath: st });
  for (const w of [overlayWin, priceWin]) if (w && !w.isDestroyed()) w.webContents.send("game:changed", { game: g });
  detectLeague().then((l) => sendMain("game:changed", { game: g, league: l, why, logPath: st })).catch(() => {});
  return true;
}
const tails = {};
let tail = null; // the active game's tail (kept for code that only needs "is the log running")
function onLogText(g, text) {
  if (g !== cfg.game) {
    if (!cfg.gameAuto) return;
    // a real line from the other game: it was launched
    if (!/\[(INFO|DEBUG|WARN)/.test(text)) return;
    setGame(g, "log");
  }
  const ev = parseEvents(text);
      if (!ev.length) return;
      sendMain("log:events", ev);
      for (const e of ev) {
        if (e.type === "whisper" && e.dir === "in" && !e.trade) pushMaybe("whispers", `Whisper from ${e.name}`, e.text || "");
        if (e.type === "whisper" && e.dir === "in" && e.trade) notify({ kind: "trades", push: "trades", title: `Trade: ${e.name}`, body: `${e.trade.item} for ${e.trade.amount} ${e.trade.currency}${e.trade.tab ? ` (tab "${e.trade.tab}", left ${e.trade.left}, top ${e.trade.top})` : ""}` });
      }
      if (overlayWin && ev.some((e) => e.type === "whisper" || e.type === "join")) overlayWin.webContents.send("overlay:trades", ev.filter((e) => e.type === "whisper" || e.type === "join"));
}
function startLog() {
  for (const g of GAMES) { if (tails[g]) { tails[g].stop(); delete tails[g]; } }
  tail = null;
  let changed = false;
  for (const g of GAMES) {
    const k = logKey(g);
    if (!cfg[k]) { const found = detectLogPaths(undefined, g); if (found.length) { cfg[k] = found[0].path; changed = true; } }
  }
  if (changed) saveCfg();
  // first run with only PoE2 installed: start in PoE2
  if (cfg.gameAuto && !cfg.logPath && cfg.logPath2 && cfg.game !== "poe2") setGame("poe2", "only PoE2 found");
  for (const g of GAMES) {
    const file = cfg[logKey(g)];
    if (!file) continue;
    const t = new Tail(file, (text) => onLogText(g, text),
      (err) => { if (g === cfg.game) sendMain("log:status", { ok: false, message: `Can't read ${gameName(g)}'s Client.txt: ` + err.message }); });
    if (t.start()) tails[g] = t;
  }
  tail = tails[cfg.game] || null;
  if (!activeLog()) { sendMain("log:status", { ok: false, message: `${gameName(cfg.game)}'s Client.txt not found. Choose it under Settings → Desktop tools.` }); return; }
  if (tail) sendMain("log:status", { ok: true, path: activeLog(), game: cfg.game });
}


/* ---------------- encrypted secrets (OAuth tokens, POESESSID) ---------------- */
const secretPath = () => path.join(app.getPath("userData"), "secrets.json");
let secrets = {};       // what's on disk (encrypted when possible)
let secretCache = {};   // decrypted values, in memory only
let encOK = false;
// safeStorage: Electron 45 adds async methods and deprecates the sync ones (removed in 46). Use whichever exists.
const SS = {
  async available() {
    try { if (typeof safeStorage.isAsyncEncryptionAvailable === "function") return !!(await safeStorage.isAsyncEncryptionAvailable()); return safeStorage.isEncryptionAvailable(); }
    catch (e) { return false; }
  },
  async encrypt(text) { return Buffer.from(typeof safeStorage.encryptStringAsync === "function" ? await safeStorage.encryptStringAsync(text) : safeStorage.encryptString(text)); },
  async decrypt(buf) {
    if (typeof safeStorage.decryptStringAsync === "function") { const r = await safeStorage.decryptStringAsync(buf); return typeof r === "string" ? r : r && r.result; }
    return safeStorage.decryptString(buf);
  },
};
async function loadSecrets() {
  try { secrets = JSON.parse(fs.readFileSync(secretPath(), "utf8")); } catch (e) { secrets = {}; }
  encOK = await SS.available();
  secretCache = {};
  for (const [k, v] of Object.entries(secrets)) {
    try { secretCache[k] = JSON.parse(v.enc ? await SS.decrypt(Buffer.from(v.data, "base64")) : v.data); } catch (e) { /* unreadable: treat as missing */ }
  }
}
function saveSecrets() { try { fs.writeFileSync(secretPath(), JSON.stringify(secrets)); } catch (e) { console.error(e); } }
let secretWrites = Promise.resolve();
const canEncrypt = () => encOK;
const secretStore = {
  get(k) { return secretCache[k] == null ? null : secretCache[k]; },
  set(k, val) {
    if (val == null) delete secretCache[k]; else secretCache[k] = val;
    // persist in order; the in-memory value is usable immediately
    secretWrites = secretWrites.then(async () => {
      const cur = secretCache[k];
      if (cur == null) delete secrets[k];
      else { const s = JSON.stringify(cur); secrets[k] = encOK ? { enc: true, data: (await SS.encrypt(s)).toString("base64") } : { enc: false, data: s }; }
      saveSecrets();
    }).catch((e) => console.error(e));
  },
};
const gggUA = () => `OAuth ${cfg.oauthClientId || "exilecompanion"}/${VERSION} (contact: ${cfg.contact || "not provided"}) ExileCompanion`;
let ggg = null;
const acctArgs = (a = {}) => ({ account: a.account || cfg.accountName, session: secretStore.get("poesessid"), ...a });
function acctStatus() {
  const t = ggg.tokens();
  if (ggg.signedIn() && cfg.gggTwitch === undefined) gggProfile();   // signed in before this version: look once
  return { mode: ggg.mode(), signedIn: ggg.signedIn(), user: t && t.username, twitch: cfg.gggTwitch || "", refreshExpires: t && t.refresh_expires, hasSession: !!secretStore.get("poesessid"), accountName: cfg.accountName, encrypted: canEncrypt() };
}

/* ---------------- notifications ---------------- */
/* away alerts: your own Discord webhook or ntfy topic */
const pushLimit = push.createLimiter();
let gameAttentionAt = Date.now();
function awayMs() {
  let idle = 0; try { idle = powerMonitor.getSystemIdleTime() * 1000; } catch (e) {}
  const gone = GAMEWIN.seen && !GAMEWIN.active && !GAMEWIN.self ? Date.now() - gameAttentionAt : 0;
  return Math.max(idle, gone);
}
async function pushSend(msg, force) {
  const target = push.targetOf(secretStore.get("pushUrl"));
  if (!target) return { ok: false, error: "Add a Discord webhook or ntfy address first." };
  if (!force) { const t = pushLimit.take(); if (!t) return { ok: false, error: "held back" }; if (t.held) msg = { ...msg, body: `${msg.body || ""} (+${t.held} more since the last alert)` }; }
  const r = push.requestFor(target, msg);
  const ac = new AbortController(); const to = setTimeout(() => ac.abort(), 8000);
  try {
    const res = await fetch(r.url, { method: r.method, headers: { ...r.headers, "User-Agent": userAgent() }, body: r.body, redirect: "error", signal: ac.signal });
    return res.ok ? { ok: true, kind: target.kind } : { ok: false, error: `${target.kind === "discord" ? "Discord" : "ntfy"} answered ${res.status}.` };
  } catch (e) { return { ok: false, error: e.name === "AbortError" ? "No answer within 8 seconds." : "Couldn't send: " + e.message }; }
  finally { clearTimeout(to); }
}
function pushMaybe(tag, title, body) {
  if (SMOKE && !pushSmoke) return;
  if (!tag || !(cfg.pushKinds || {})[tag] || !push.shouldSend(cfg.pushMode, awayMs(), cfg.pushAwayMin)) return;
  pushSend({ title, body, tag }).then((r) => { if (!r.ok && r.error !== "held back") LOG.warn("push", "away alert: " + r.error); });
}
let pushSmoke = false;
ipcMain.handle("push:set", (e, url) => { const v = String(url || "").trim(); if (v && !push.targetOf(v)) return { ok: false, error: "That isn't a Discord webhook (https://discord.com/api/webhooks/…) or an ntfy topic address (https://ntfy.sh/your-topic)." }; secretStore.set("pushUrl", v || null); return pushStatus(); });
ipcMain.handle("push:status", () => pushStatus());
ipcMain.handle("push:test", () => pushSend({ title: "Exile Companion test", body: "Away alerts work. Trade requests will show up here while you're away from the game.", tag: "trades" }, true));
function pushStatus() { const t = push.targetOf(secretStore.get("pushUrl")); return { ok: true, has: !!t, kind: t ? t.kind : null, host: t ? new URL(t.url).hostname : null }; }

function notify({ title, body, kind, actions, push: pushTag }) {
  if (pushTag) pushMaybe(pushTag, title, body);
  if (kind && cfg.notify && cfg.notify[kind] === false) return;
  if (wantGameAlert()) { gameAlert({ title, body, kind, actions }); return; }
  if (!Notification.isSupported()) return;
  const n = new Notification({ title: title || APP_NAME, body: body || "", silent: false });
  n.on("click", () => { if (mainWin) { mainWin.show(); mainWin.focus(); } });
  n.show();
}

/* ---------------- Discord ---------------- */
let discord = null, lastActivity = null;
function startDiscord() {
  if (discord) { discord.close(); discord = null; }
  if (!cfg.discordEnabled || !cfg.discordAppId) { sendMain("discord:status", { ok: false, message: cfg.discordEnabled ? "Add your Discord application ID." : "Off" }); return; }
  discord = new DiscordRPC(cfg.discordAppId, (s) => sendMain("discord:status", s));
  discord.connect().then((ok) => { if (ok && lastActivity) discord.setActivity(lastActivity); });
}

/* ---------------- local loot filter files ---------------- */
// the game's own filter folder: Path of Exile 2 keeps its filters in a folder of its own
const filterDir = (g) => path.join(app.getPath("documents"), "My Games", pbGame(g || cfg.game) === "poe2" ? "Path of Exile 2" : "Path of Exile");
// PoE 2 reads loot filters from its own folder; the app only opens it in Explorer for you
ipcMain.handle("filters:open2", async () => { const d = path.join(app.getPath("documents"), "My Games", "Path of Exile 2"); if (!fs.existsSync(d)) return { ok: false, dir: d }; const err = await shell.openPath(d); return { ok: !err, dir: d }; });
function listFilters() {
  try { return fs.readdirSync(filterDir()).filter((f) => f.toLowerCase().endsWith(".filter")).map((f) => { const st = fs.statSync(path.join(filterDir(), f)); return { name: f, size: st.size, modified: st.mtimeMs }; }).sort((a, b) => b.modified - a.modified); }
  catch (e) { return []; }
}
const { safeFilterName } = require("./lib/files");

/* ---------------- currency exchange history cache ---------------- */
const cxDir = () => path.join(app.getPath("userData"), "cx-cache");
async function cxHour(id, realm) {
  realm = realm === "poe2" ? "poe2" : "";
  const f = path.join(cxDir(), `${realm ? realm + "-" : ""}${id || "first"}.json`);
  try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch (e) { /* not cached */ }
  const data = await ggg.currencyHour(id, realm);
  // only cache complete hours
  if (id && data && data.next_change_id && data.next_change_id !== id) { try { fs.mkdirSync(cxDir(), { recursive: true }); fs.writeFileSync(f, JSON.stringify(data)); } catch (e) { /* ignore */ } }
  return data;
}

/* ---------------- gear snapshot for "is this an upgrade?" ---------------- */
let gearSnapshot = null;


/* ---------------- cheat sheets (your own images over the game) ---------------- */
const cheatDir = () => path.join(app.getPath("userData"), "cheatsheets");
const listCheats = () => { try { return fs.readdirSync(cheatDir()).filter((f) => /\.(png|jpe?g|webp|gif)$/i.test(f)).sort(); } catch (e) { return []; } };
let cheatWin = null, cheatIdx = -1;
function cycleCheat() {
  const list = listCheats();
  if (!list.length) { overlayWin && overlayWin.webContents.send("overlay:toast", "Add cheat sheets under Settings → Desktop tools first"); return; }
  cheatIdx++;
  if (cheatIdx >= list.length) { cheatIdx = -1; if (cheatWin) cheatWin.hide(); return; }
  showCheatAt(list, cheatIdx);
}
// a cheat sheet by file name (automatic sheets): only names that exist in the cheat sheet folder
function showCheatFile(name) {
  const list = listCheats(), i = list.indexOf(String(name || ""));
  if (i < 0) return false;
  cheatIdx = i; showCheatAt(list, i); return true;
}
function hideCheat() { cheatIdx = -1; if (cheatWin && !cheatWin.isDestroyed()) cheatWin.hide(); }
function showCheatAt(list, idx) {
  const file = path.join(cheatDir(), list[idx]);
  const { nativeImage } = require("electron");
  const img = nativeImage.createFromPath(file); const sz = img.isEmpty() ? { width: 800, height: 600 } : img.getSize();
  const wa = screen.getPrimaryDisplay().workArea;
  const scale = Math.min(1, (wa.width * 0.85) / sz.width, (wa.height * 0.85) / sz.height);
  const w = Math.round(sz.width * scale), h = Math.round(sz.height * scale);
  if (!cheatWin) {
    cheatWin = new BrowserWindow({ width: w, height: h, frame: false, transparent: true, roundedCorners: false, alwaysOnTop: true, skipTaskbar: true, focusable: false, show: false, resizable: false, webPreferences: prefs() });
    cheatWin.setAlwaysOnTop(true, "screen-saver"); cheatWin.setIgnoreMouseEvents(true);
    cheatWin.on("closed", () => { cheatWin = null; });
  }
  cheatWin.setBounds({ x: Math.round(wa.x + (wa.width - w) / 2), y: Math.round(wa.y + (wa.height - h) / 2), width: w, height: h });
  cheatWin.loadFile(path.join(__dirname, "app", "cheat.html"), { query: { src: "file:///" + file.replace(/\\/g, "/"), label: `${list[idx]} (${idx + 1}/${list.length})` } });
  cheatWin.showInactive();
}

/* ---------------- backups ---------------- */
const backupDir = () => path.join(app.getPath("userData"), "backups");
function autoBackup(json) {
  fs.mkdirSync(backupDir(), { recursive: true });
  const name = `auto-${new Date().toISOString().slice(0, 10)}.json`;
  fs.writeFileSync(path.join(backupDir(), name), json);
  const autos = fs.readdirSync(backupDir()).filter((f) => f.startsWith("auto-")).sort();
  autos.slice(0, Math.max(0, autos.length - 7)).forEach((f) => { try { fs.unlinkSync(path.join(backupDir(), f)); } catch (e) { /* ignore */ } });
  return name;
}

/* ---------------- HTTP for the price checker (trade site + poe.ninja) ---------------- */
// poe.ninja isn't on this list on purpose: its prices come only from the hourly copy (poe.ninja asks desktop apps not to call it from players' PCs)
const ALLOWED_HOSTS = ["www.pathofexile.com", "pathofexile.com", "www.poewiki.net", "poewiki.net", "pobb.in", "pastebin.com"];
const cache = new Map(); // url -> {t, data}
const userAgent = () => `ExileCompanion/${VERSION} (+https://github.com/nickolusliquori/exile-companion; desktop companion for Path of Exile${cfg.contact ? "; contact: " + cfg.contact : ""})`;
let tradeBlockedUntil = 0;
const { createLimiter, groupOf } = require("./lib/ratelimit");
const tradeLimiter = createLimiter();
// how long the next trade request to this URL would wait (the price popup says so instead of looking stuck)
ipcMain.handle("trade:wait", (e, url) => {
  try { const u = new URL(String(url)); if (!u.hostname.endsWith("pathofexile.com")) return 0; return Math.max(0, tradeLimiter.waitFor(groupOf(u.href)), tradeBlockedUntil - Date.now()); } catch (err) { return 0; }
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let tradeQueue = Promise.resolve();
// poe.ninja: prices come only from the hourly copy in this repo's "prices" branch (lib/pricecache.js). poe.ninja's API
// rules ask desktop apps to go through their own backend, so the app never calls poe.ninja from your PC.
const priceCache = require("./lib/pricecache");
const PRICE_STATS = { cache: 0, old: 0, missing: 0, lastCacheAt: 0 };
const priceFiles = new Map(); // raw url -> {t, json}
async function fromPriceCache(url) {
  const raw = priceCache.cacheUrl(url);
  if (!raw) return null;
  let hit = priceFiles.get(raw);
  if (!hit || Date.now() - hit.t > 10 * 60e3) {
    try {
      let res = await fetch(raw, { headers: { "User-Agent": userAgent(), Accept: "application/json" } });
      // the hourly job replaces the branch in one push; a file can be missing for a moment while that happens
      if (res.status === 404) { await new Promise((r) => setTimeout(r, 1500)); res = await fetch(raw, { headers: { "User-Agent": userAgent(), Accept: "application/json" } }); }
      hit = { t: Date.now(), json: res.ok ? await res.json() : null };
    } catch (e) { hit = { t: Date.now() - 9 * 60e3, json: null }; } // offline: try again in a minute
    priceFiles.set(raw, hit);
    if (priceFiles.size > 300) priceFiles.delete(priceFiles.keys().next().value);
  }
  const data = priceCache.unwrap(hit.json);
  if (data == null) {
    // older than 3 hours: still the best there is; shown with its age
    const old = priceCache.unwrap(hit.json, Date.now(), priceCache.SHOW_OLD_MS);
    return old == null ? null : { status: 200, retryAfter: 0, data: old, rate: "", priceCache: hit.json.at, old: true };
  }
  PRICE_STATS.lastCacheAt = Math.max(PRICE_STATS.lastCacheAt, hit.json.at);
  return { status: 200, retryAfter: 0, data, rate: "", priceCache: hit.json.at };
}
async function http({ url, method = "GET", body = null, cacheMs = 0, text = false }) {
  const u = new URL(url);
  if (u.hostname === "poe.ninja") {
    const c = method === "GET" && !text ? await fromPriceCache(url) : null;
    if (c) { PRICE_STATS[c.old ? "old" : "cache"]++; return c; }
    PRICE_STATS.missing++;
    return { status: 503, retryAfter: 0, data: null, rate: "", error: "Prices for this league aren't in the hourly copy yet. They usually appear within an hour of a league starting." };
  }
  return httpDirect({ url, method, body, cacheMs, text });
}
async function httpDirect({ url, method = "GET", body = null, cacheMs = 0, text = false }) {
  const u = new URL(url);
  // league data published in this app's own GitHub repo (JSON only) is the one exception to the host list
  const repoData = u.hostname === "raw.githubusercontent.com" && u.pathname.startsWith("/nickolusliquori/exile-companion/main/data/") && u.pathname.endsWith(".json");
  if (u.protocol !== "https:" || (!ALLOWED_HOSTS.includes(u.hostname) && !repoData)) throw new Error("Host not allowed: " + u.hostname);
  const key = method + " " + url + (body ? JSON.stringify(body) : "");
  const hit = cache.get(key);
  if (cacheMs && hit && Date.now() - hit.t < cacheMs) return { ...hit.res, cached: true };
  const isTrade = u.hostname.endsWith("pathofexile.com");
  if (isTrade && Date.now() < tradeBlockedUntil) return { status: 429, retryAfter: Math.ceil((tradeBlockedUntil - Date.now()) / 1000), data: null };
  // trade requests go out one at a time, paced to stay under GGG's limits (waits longer than 20 s report "busy" instead)
  const group = isTrade ? groupOf(url) : null;
  if (isTrade) {
    const turn = tradeQueue.then(async () => {
      const w = tradeLimiter.waitFor(group);
      if (w > 20000) return w;
      if (w) await sleep(w);
      tradeLimiter.sent(group);
      return 0;
    });
    tradeQueue = turn.catch(() => 0);
    const tooLong = await turn;
    if (tooLong) return { status: 429, retryAfter: Math.ceil(tooLong / 1000), data: null };
  }
  const res = await fetch(url, {
    method, headers: { "User-Agent": userAgent(), "Accept": text ? "text/html,text/plain,*/*" : "application/json", ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null; try { data = text ? await res.text() : await res.json(); } catch (e) { data = null; }
  const retryAfter = +res.headers.get("retry-after") || 0;
  if (isTrade) tradeLimiter.learn(group, (h) => res.headers.get(h));
  if (isTrade && res.status === 429) tradeBlockedUntil = Date.now() + Math.max(retryAfter, 10) * 1000;
  const out = { status: res.status, retryAfter, data, rate: res.headers.get("x-rate-limit-ip-state") || "" };
  if (cacheMs && res.ok) cache.set(key, { t: Date.now(), res: out });
  return out;
}
// League: the newest softcore trade league, re-checked at start and every 6 hours. When a new challenge league
// appears (or the saved one has ended) the app switches to it and tells the main window, unless the user pinned one.
const { pickLeague } = require("./lib/league");
async function detectLeague() {
  try {
    const p2 = cfg.game === "poe2", game = cfg.game;
    const r = await http({ url: `https://www.pathofexile.com/api/${p2 ? "trade2" : "trade"}/data/leagues`, cacheMs: 3600e3 });
    if (game !== cfg.game) return cfg.league; // switched while waiting
    const list = ((r.data && r.data.result) || []).map((l) => ({ id: l.id, realm: l.realm }));
    const d = pickLeague(list, { current: cfg.league, lastChallenge: cfg.lastChallenge, pinned: !!cfg.leaguePinned, fellBack: !!cfg.leagueFellBack, realm: p2 ? "poe2" : "pc" });
    if (d.challenge && d.challenge !== cfg.lastChallenge) { cfg.lastChallenge = d.challenge; saveCfg(); }
    if (!!d.fellBack !== !!cfg.leagueFellBack) { cfg.leagueFellBack = !!d.fellBack; saveCfg(); }
    if (d.league && d.league !== cfg.league) {
      const from = cfg.league; cfg.league = d.league; saveCfg();
      if (from && d.fellBack) { sendMain("league", d.league); notify({ kind: "milestones", title: from + " has ended", body: "Price checks use " + d.league + " until the next league starts; the app switches to it on launch day." }); }
      else if (from) { sendMain("league:new", { from, to: d.league, reason: d.reason }); notify({ kind: "milestones", title: "New league: " + d.league, body: "Price checks and prices now use " + d.league + ". Open the app for a quick new-league checklist." }); }
    }
  } catch (e) { /* offline: keep what we have */ }
  return cfg.league;
}


/* ---------------- IPC ---------------- */
ipcMain.handle("cfg:get", () => ({ ...cfg, version: VERSION }));
ipcMain.handle("cfg:set", (e, patch) => {
  if (patch && "game" in patch) { patch = { ...patch }; const g = patch.game; delete patch.game; if (g !== cfg.game) setGame(g, "chosen"); }
  const before = { ...cfg };
  if (patch && "league" in patch && patch.league !== cfg.league) patch = { ...patch, leagueFellBack: false }; // the user chose it
  cfg = { ...cfg, ...patch }; saveCfg();
  if (["priceHotkey", "infoHotkey", "overlayHotkey", "interactHotkey", "copyHotkey", "wikiHotkey", "pageHotkey", "widgetHotkey", "cheatHotkey", "searchHotkey", "pinHotkey", "mediaHotkey", "mediaPlayHotkey", "mediaClickHotkey", "stashHotkey"].some((k) => before[k] !== cfg[k])) registerHotkeys();
  if (mediaWin && before.mediaOpacity !== cfg.mediaOpacity) mediaWin.setOpacity(Math.min(1, Math.max(0.3, +cfg.mediaOpacity || 1)));
  if (before.nowPlaying !== cfg.nowPlaying) { if (cfg.nowPlaying === false) { mediaBridge.stop(); broadcastNow({ off: true }); } else pollNow(); }
  if (pinWin && before.pinOpacity !== cfg.pinOpacity) pinWin.setOpacity(Math.min(1, Math.max(0.4, +cfg.pinOpacity || 1)));
  if (before.streamEnabled !== cfg.streamEnabled || before.streamPort !== cfg.streamPort) startStream();
  if (before.logPath !== cfg.logPath || before.logPath2 !== cfg.logPath2) startLog();
  if (before.overlayStyle !== cfg.overlayStyle) { panelForced = false; toggleOverlay(!!cfg.overlayVisible); }
  if (before.overlayFollow !== cfg.overlayFollow) { overlaysShown = !overlaysShown; applyOverlayVisibility(); hudSync(); }
  if (overlayWin && before.overlayOpacity !== cfg.overlayOpacity) overlayWin.setOpacity(cfg.overlayOpacity);
  if (before.discordAppId !== cfg.discordAppId || before.discordEnabled !== cfg.discordEnabled) startDiscord();
  // the old in-game overlays switched back on or put away again (Settings → Advanced)
  if (!!before.legacyOverlays !== !!cfg.legacyOverlays) {
    registerHotkeys();
    if (overlaysOff()) { for (const w of [overlayWin, hudWin, toastWin, pinWin, mediaWin]) if (w && !w.isDestroyed()) w.hide(); }
    else { if (!overlayWin) createOverlay(); toggleOverlay(!!cfg.overlayVisible); }
  }
  return { ...cfg };
});
ipcMain.handle("log:detect", (e, game) => detectLogPaths(undefined, game === "poe2" || game === "poe1" ? game : cfg.game));
ipcMain.handle("log:choose", async (e, game) => {
  const g = game === "poe2" || game === "poe1" ? game : cfg.game;
  const r = await dialog.showOpenDialog(mainWin, { title: `Choose ${gameName(g)}'s Client.txt`, properties: ["openFile"], filters: [{ name: "Client.txt", extensions: ["txt"] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  cfg[logKey(g)] = r.filePaths[0]; saveCfg(); startLog(); return cfg[logKey(g)];
});
ipcMain.handle("log:tail", (e, mb) => { const f = activeLog(); if (!f) return null; try { return readTail(f, Math.min(+mb || 20, 200)); } catch (err) { return { error: err.message }; } });
ipcMain.handle("game:get", () => ({ game: cfg.game, auto: cfg.gameAuto !== false, league: cfg.league, logs: { poe1: cfg.logPath || null, poe2: cfg.logPath2 || null } }));
ipcMain.handle("game:set", (e, g) => { setGame(g, "chosen"); return { game: cfg.game, league: cfg.league }; });
ipcMain.handle("http", (e, req) => http(req));
ipcMain.handle("league:detect", () => detectLeague());
ipcMain.on("overlay:publish", (e, data) => { lastOverlayData = data; if (overlayWin) overlayWin.webContents.send("overlay:data", data); if (hudWin && !hudWin.isDestroyed()) hudWin.webContents.send("overlay:data", data); });
ipcMain.on("overlay:action", (e, a) => {
  if (a && a.type === "copy" && a.text) { ignoreClip(a.text); clipWrite(a.text); overlayWin && overlayWin.webContents.send("overlay:toast", "Copied: paste it with Ctrl+V"); return; }
  if (a && a.type === "interactive") { setOverlayInteractive(a.value); return; }
  sendMain("overlay:action", a);
});
ipcMain.on("overlay:toggle", (e, v) => toggleOverlay(v));
ipcMain.on("overlay:interactive", (e, v) => setOverlayInteractive(v));
ipcMain.on("overlay:reset", () => { cfg.overlayBounds = null; saveCfg(); if (overlayWin) overlayWin.setBounds(defaultOverlayBounds()); });
ipcMain.on("price:close", () => priceWin && priceWin.hide());
// "Watch" in the price window: the main window keeps the watch list
ipcMain.on("watch:add", (e, w) => {
  if (!w || typeof w !== "object" || !w.query || typeof w.query !== "object") return;
  const s = JSON.stringify(w.query); if (s.length > 20000) return;
  sendMain("watch:add", { name: String(w.name || "").slice(0, 60), game: w.game === "poe2" ? "poe2" : "poe1", league: String(w.league || cfg.league || "").slice(0, 60), query: JSON.parse(s), sort: w.sort && typeof w.sort === "object" ? w.sort : { price: "asc" } });
  if (priceWin && !priceWin.isDestroyed()) priceWin.webContents.send("price:note", "Watching this search: you'll get an alert when new listings appear.");
});
ipcMain.on("price:test", (e, text) => showPrice(text));
ipcMain.on("clip:write", (e, t) => { ignoreClip(t); clipWrite(t); });
ipcMain.handle("diag:get", () => {
  const ctx = { home: os.homedir(), user: (() => { try { return os.userInfo().username; } catch (e) { return ""; } })() };
  const displays = screen.getAllDisplays().map((d) => `${d.size.width}x${d.size.height}@${d.scaleFactor}x`);
  const clean = (list) => list.map((x) => ({ t: x.t, m: redact(x.m, ctx) }));
  return {
    app: VERSION, packaged: app.isPackaged, electron: process.versions.electron, chrome: process.versions.chrome, node: process.versions.node,
    os: `${os.type()} ${os.release()} (${os.arch()})`, locale: app.getLocale(), displays,
    memoryMB: Math.round(process.memoryUsage().rss / 1048576), uptimeMin: Math.round(process.uptime() / 60),
    prices: { ...PRICE_STATS, ageMin: PRICE_STATS.lastCacheAt ? Math.round((Date.now() - PRICE_STATS.lastCacheAt) / 60e3) : null },
    cfg: sanitizeCfg(cfg, ctx), update: updateState && { state: updateState.state, version: updateState.version, message: updateState.message && redact(updateState.message, ctx) },
    log: { game: cfg.game, set: !!activeLog(), exists: !!(activeLog() && fs.existsSync(activeLog())), poe1: !!cfg.logPath, poe2: !!cfg.logPath2 },
    errors: clean(DIAG.errors), warnings: clean(DIAG.warnings), logTail: LOG.tail(60), safe: SAFE,
    redactCtx: { home: ctx.home, user: ctx.user },
  };
});
ipcMain.handle("diag:save", async (e, text) => {
  const body = String(text || "").slice(0, 1024 * 1024);
  const r = await dialog.showSaveDialog(mainWin, { title: "Save problem report", defaultPath: `exile-companion-report-${new Date().toISOString().slice(0, 10)}.txt`, filters: [{ name: "Text", extensions: ["txt"] }] });
  if (r.canceled || !r.filePath) return null;
  fs.writeFileSync(r.filePath, body, "utf8");
  return path.basename(r.filePath);
});
ipcMain.on("open:external", (e, url) => { if (typeof url === "string" && /^https:\/\/[^\s]+$/i.test(url) && url.length < 2048) openLink(url); });
// always the user's own browser (the "Open in my browser" button)
ipcMain.on("browser:external", (e, url) => { if (typeof url === "string" && /^https:\/\/[^\s]+$/i.test(url) && url.length < 2048) shell.openExternal(url); });



/* ---------------- in-app browser ----------------
   Web pages run in a WebContentsView inside the main window, in their own session ("persist:web"):
   no preload, sandboxed, no access to the app's IPC, secrets or files. Only allowlisted sites load;
   other links ask the user and open in their own browser. Downloads, pop-up windows and device
   permissions are blocked (except the trade site's "copy whisper" button, which needs clipboard write). */
let webView = null;
let webShown = false;
function webSession() { return session.fromPartition(WEB_PARTITION); }
// each kind of web view: its own session (cookies, sign-ins) and its own list of sites
const PROFILES = {
  web: { partition: WEB_PARTITION, allowed: webHostAllowed, perm: (perm, url) => perm === "clipboard-sanitized-write" && webHostAllowed(url) },
  media: { partition: MEDIA_PARTITION, allowed: mediaHostAllowed, perm: () => false },
};
const sessionsReady = new Set();
function prepareWebSession(profile) {
  profile = profile || PROFILES.web;
  if (sessionsReady.has(profile.partition)) return;
  sessionsReady.add(profile.partition);
  const ses = session.fromPartition(profile.partition);
  if (profile !== PROFILES.web) {
    ses.setPermissionRequestHandler((wc, perm, cb, details) => cb(profile.perm(perm, details && details.requestingUrl)));
    ses.setPermissionCheckHandler((wc, perm, origin) => profile.perm(perm, origin));
    ses.on("will-download", (e) => e.preventDefault());
    return;
  }
  // Keep Electron's own user agent: Cloudflare's human check (Turnstile) loops forever when the user agent
  // is rewritten to look like plain Chrome, because the other browser signals then don't match.
  ses.setPermissionRequestHandler((wc, perm, cb, details) => cb(perm === "clipboard-sanitized-write" && webHostAllowed(details && details.requestingUrl)));
  ses.setPermissionCheckHandler((wc, perm, origin) => perm === "clipboard-sanitized-write" && webHostAllowed(origin));
  ses.on("will-download", (e, item) => { e.preventDefault(); sendMain("browser:blocked", { url: item.getURL(), reason: "download" }); });
}
// a sandboxed web view on the shared "persist:web" session; send(channel, data) reports its state
function makeWebView(send, profile) {
  profile = profile || PROFILES.web;
  prepareWebSession(profile);
  const allowed = profile.allowed;
  const view = new WebContentsView({ webPreferences: { partition: profile.partition, contextIsolation: true, sandbox: true, nodeIntegration: false, webSecurity: true, spellcheck: false } });
  view.setBackgroundColor("#0e0c0a");
  const wc = view.webContents;
  // keep the page itself on allowlisted sites; frames inside it (e.g. Cloudflare's human check) are left alone
  const guard = (e, url, isMainFrame) => {
    const main = e && e.isMainFrame !== undefined ? e.isMainFrame : isMainFrame;
    const target = (e && e.url) || url;
    if (main !== false && !allowed(target)) { e.preventDefault(); if (/^https:\/\//i.test(target)) send("browser:blocked", { url: target }); }
  };
  wc.on("will-navigate", (e, url) => guard(e, url, true));                                         // main frame only
  wc.on("will-redirect", (e, url, isInPlace, isMainFrame) => guard(e, url, isMainFrame));            // fires for frames too
  wc.on("will-frame-navigate", (e) => guard(e, e.url, e.isMainFrame));
  wc.setWindowOpenHandler(({ url }) => { if (allowed(url)) wc.loadURL(url); else if (/^https:\/\//i.test(url)) send("browser:blocked", { url }); return { action: "deny" }; });
  const push = (extra) => {
    if (wc.isDestroyed()) return;
    const h = wc.navigationHistory;
    send("browser:state", { url: wc.getURL(), title: wc.getTitle(), canBack: h.canGoBack(), canForward: h.canGoForward(), loading: wc.isLoading(), ...(extra || {}) });
  };
  ["did-navigate", "did-navigate-in-page", "page-title-updated", "did-start-loading", "did-stop-loading"].forEach((ev) => wc.on(ev, () => push()));
  wc.on("did-fail-load", (e, code, desc, url, isMain) => { if (isMain && code !== -3) push({ error: `${desc} (${code})`, failedUrl: url }); });
  wc.on("render-process-gone", () => push({ error: "The page crashed. Press reload." }));
  return view;
}
function ensureWebView() {
  if (webView || !mainWin || mainWin.isDestroyed()) return webView;
  webView = makeWebView(sendMain);
  mainWin.contentView.addChildView(webView);
  webView.setVisible(false);
  return webView;
}
function webGo(url) {
  if (!webHostAllowed(url)) { if (/^https:\/\//i.test(String(url))) sendMain("browser:blocked", { url }); return false; }
  ensureWebView();
  if (webView) webView.webContents.loadURL(url).catch(() => {});
  return true;
}
// every "open this link" in the app goes through here
function openLink(url) {
  if (cfg.inAppBrowser !== false && webHostAllowed(url) && mainWin && !mainWin.isDestroyed()) {
    if (mainWin.isMinimized()) mainWin.restore();
    mainWin.show(); mainWin.focus();
    sendMain("browser:show", { url });
    webGo(url);
    return;
  }
  shell.openExternal(url);
}
ipcMain.handle("browser:go", (e, url) => webGo(String(url || "")));
ipcMain.on("browser:nav", (e, what) => {
  if (!webView) return;
  const wc = webView.webContents, h = wc.navigationHistory;
  if (what === "back" && h.canGoBack()) h.goBack();
  else if (what === "forward" && h.canGoForward()) h.goForward();
  else if (what === "reload") wc.reload();
  else if (what === "stop") wc.stop();
});
ipcMain.on("browser:bounds", (e, b) => {
  if (!b || !b.visible) { if (webView && webShown) { webView.setVisible(false); webShown = false; } return; }
  ensureWebView();
  if (!webView) return;
  const [cw, ch] = mainWin.getContentSize();
  // the page reports CSS pixels; scale by the app's zoom so the view lines up if the user zoomed (Ctrl +/-)
  const z = mainWin.webContents.getZoomFactor() || 1;
  const r = (v) => Math.max(0, Math.round((+v || 0) * z));
  const x = Math.min(r(b.x), cw), y = Math.min(r(b.y), ch);
  webView.setBounds({ x, y, width: Math.min(r(b.width), cw - x), height: Math.min(r(b.height), ch - y) });
  if (!webShown) { webView.setVisible(true); webShown = true; }
});
ipcMain.handle("browser:state", () => { if (!webView) return null; const wc = webView.webContents; return { url: wc.getURL(), title: wc.getTitle(), canBack: wc.navigationHistory.canGoBack(), canForward: wc.navigationHistory.canGoForward(), loading: wc.isLoading() }; });
ipcMain.handle("browser:clear", async () => {
  try { const ses = webSession(); await ses.clearStorageData(); await ses.clearCache(); if (webView) webView.webContents.loadURL("about:blank").catch(() => {}); return { ok: true }; }
  catch (err) { return { ok: false, error: err.message || String(err) }; }
});

/* ---------------- browser pinned over the game ----------------
   An always-on-top window with its own sandboxed view on the same web session, so sign-ins carry over.
   It only shows and hides: nothing is sent to the game. Esc (while the window has focus) hides it. */
let pinWin = null, pinView = null;
const PIN_BAR = 36;
const sendPin = (ch, data) => { if (pinWin && !pinWin.isDestroyed()) pinWin.webContents.send(ch === "browser:state" ? "pin:state" : ch === "browser:blocked" ? "pin:blocked" : ch, data); };
function layoutPin() { if (!pinWin || !pinView) return; const [w, h] = pinWin.getContentSize(); pinView.setBounds({ x: 0, y: PIN_BAR, width: w, height: Math.max(0, h - PIN_BAR) }); }
function createPin() {
  const b = cfg.pinBounds || (() => { const wa = screen.getPrimaryDisplay().workArea; return { width: 720, height: 640, x: wa.x + wa.width - 760, y: wa.y + 60 }; })();
  pinWin = new BrowserWindow({ ...b, minWidth: 380, minHeight: 260, frame: false, alwaysOnTop: true, skipTaskbar: true, show: false, backgroundColor: "#0e0c0a", title: "Exile Companion browser", icon: APP_ICON, webPreferences: prefs() });
  pinWin.setAlwaysOnTop(true, "screen-saver");
  pinWin.setOpacity(Math.min(1, Math.max(0.4, +cfg.pinOpacity || 1)));
  pinWin.loadFile(path.join(__dirname, "app", "pin.html"));
  externalLinks(pinWin);
  pinView = makeWebView(sendPin);
  pinWin.contentView.addChildView(pinView);
  pinView.webContents.on("before-input-event", (e, input) => { if (input.type === "keyDown" && input.key === "Escape") { e.preventDefault(); pinWin.hide(); } });
  layoutPin();
  pinWin.on("resize", layoutPin);
  const saveBounds = () => { if (pinWin && !pinWin.isDestroyed()) { cfg.pinBounds = pinWin.getBounds(); saveCfg(); } };
  pinWin.on("moved", saveBounds); pinWin.on("resized", saveBounds);
  pinWin.on("closed", () => { pinWin = null; pinView = null; });
}
function pinStartUrl(url) {
  if (url && webHostAllowed(url)) return url;
  const cur = pinView && pinView.webContents.getURL();
  if (cur && cur !== "about:blank") return null;
  const main = webView && webView.webContents.getURL();
  return main && webHostAllowed(main) ? main : "https://www.pathofexile.com/trade";
}
function togglePin(show, url) {
  if (overlaysOff()) return;
  if (!pinWin) createPin();
  const want = show === undefined ? !pinWin.isVisible() : !!show;
  if (!want) { pinWin.hide(); return false; }
  const u = pinStartUrl(url);
  if (u) pinView.webContents.loadURL(u).catch(() => {});
  pinWin.show(); pinWin.focus(); pinView.webContents.focus();
  return true;
}
ipcMain.handle("pin:toggle", (e, a) => togglePin(a && a.show, a && a.url));
ipcMain.on("pin:nav", (e, what) => {
  if (!pinView) return;
  const wc = pinView.webContents, h = wc.navigationHistory;
  if (what === "back" && h.canGoBack()) h.goBack();
  else if (what === "forward" && h.canGoForward()) h.goForward();
  else if (what === "reload") wc.reload();
  else if (what === "hide") pinWin.hide();
  else if (what === "app") { const u = wc.getURL(); pinWin.hide(); if (u && webHostAllowed(u)) openLink(u); }
});
ipcMain.handle("pin:go", (e, url) => { if (!pinView || !webHostAllowed(String(url || ""))) return false; pinView.webContents.loadURL(String(url)).catch(() => {}); return true; });
ipcMain.handle("pin:opacity", (e, v) => { cfg.pinOpacity = Math.min(1, Math.max(0.4, +v || 1)); saveCfg(); if (pinWin) pinWin.setOpacity(cfg.pinOpacity); return cfg.pinOpacity; });
/* ---------------- media: mini player over the game + "now playing" from Windows ----------------
   The mini player is a sandboxed view on its own session ("persist:media") limited to video and music sites
   without copy protection (YouTube, YouTube Music, Twitch…). Click-through lets clicks pass to the game. */
const { createMedia } = require("./lib/media");
const mediaBridge = createMedia();
let mediaWin = null, mediaView = null, mediaClickThrough = false, lastNow = null, nowTimer = null;
const MEDIA_BAR = 34;
const sendMedia = (ch, data) => { if (mediaWin && !mediaWin.isDestroyed()) mediaWin.webContents.send(ch === "browser:state" ? "media:view" : ch === "browser:blocked" ? "media:blocked" : ch, data); if (ch === "browser:state") pushPlayer(); };
function layoutMedia() { if (!mediaWin || !mediaView) return; const [w, h] = mediaWin.getContentSize(); mediaView.setBounds({ x: 0, y: MEDIA_BAR, width: w, height: Math.max(0, h - MEDIA_BAR) }); }
function createMediaWin() {
  const b = cfg.mediaBounds || (() => { const wa = screen.getPrimaryDisplay().workArea; return { width: 480, height: 304, x: wa.x + wa.width - 500, y: wa.y + wa.height - 330 }; })();
  mediaWin = new BrowserWindow({ ...b, minWidth: 260, minHeight: 170, frame: false, alwaysOnTop: true, skipTaskbar: true, show: false, backgroundColor: "#000000", title: "Exile Companion media", icon: APP_ICON, webPreferences: prefs() });
  mediaWin.setAlwaysOnTop(true, "screen-saver");
  mediaWin.setOpacity(Math.min(1, Math.max(0.3, +cfg.mediaOpacity || 1)));
  mediaWin.loadFile(path.join(__dirname, "app", "media.html"));
  externalLinks(mediaWin);
  mediaView = makeWebView(sendMedia, PROFILES.media);
  mediaView.setBackgroundColor("#000000");
  mediaWin.contentView.addChildView(mediaView);
  layoutMedia();
  mediaWin.on("resize", layoutMedia);
  const saveBounds = () => { if (mediaWin && !mediaWin.isDestroyed()) { cfg.mediaBounds = mediaWin.getBounds(); saveCfg(); } };
  mediaWin.on("moved", saveBounds); mediaWin.on("resized", saveBounds);
  mediaWin.on("show", pushPlayer); mediaWin.on("hide", pushPlayer);
  mediaWin.on("closed", () => { mediaWin = null; mediaView = null; mediaClickThrough = false; pushPlayer(); });
  mediaView.webContents.on("media-started-playing", pushPlayer);
  mediaView.webContents.on("media-paused", pushPlayer);
  mediaView.webContents.on("did-navigate", (e, url) => { if (mediaHostAllowed(url)) { cfg.mediaUrl = url; saveCfg(); } });
}
function toggleMedia(show, url) {
  if (overlaysOff()) return;
  if (!mediaWin) createMediaWin();
  const want = show === undefined ? !mediaWin.isVisible() : !!show;
  if (!want) { mediaWin.hide(); return false; }
  const cur = mediaView.webContents.getURL();
  const u = url && mediaHostAllowed(url) ? url : (!cur || cur === "about:blank") ? (mediaHostAllowed(cfg.mediaUrl) ? cfg.mediaUrl : "https://www.youtube.com/") : null;
  if (u) mediaView.webContents.loadURL(u).catch(() => {});
  // show without stealing focus from the game; click it to interact
  mediaWin.showInactive();
  return true;
}
function setMediaClickThrough(on) {
  mediaClickThrough = !!on && !!mediaWin;
  if (mediaWin) { mediaWin.setIgnoreMouseEvents(mediaClickThrough, { forward: true }); mediaWin.webContents.send("media:click", mediaClickThrough); }
  pushPlayer();
}
// controls run inside the player page itself (its own video element and buttons): nothing reaches the game
const PLAYER_JS = {
  state: `(()=>{const v=document.querySelector('video');return v?{has:true,paused:v.paused,volume:v.volume,muted:v.muted,time:v.currentTime,dur:isFinite(v.duration)?v.duration:0}:{has:false}})()`,
  toggle: `(()=>{const v=document.querySelector('video');if(!v)return false;if(v.paused)v.play();else v.pause();return true})()`,
  next: `(()=>{const b=document.querySelector('.ytp-next-button,ytmusic-player-bar .next-button,[aria-label="Next"],[data-a-target="player-skip-forward"]');if(b){b.click();return true}return false})()`,
  prev: `(()=>{const b=document.querySelector('.ytp-prev-button,ytmusic-player-bar .previous-button,[aria-label="Previous"]');if(b){b.click();return true}const v=document.querySelector('video');if(v){v.currentTime=0;return true}return false})()`,
};
async function playerState() {
  if (!mediaWin || !mediaView) return { open: false };
  const wc = mediaView.webContents;
  let v = { has: false };
  try { v = await wc.executeJavaScript(PLAYER_JS.state, true); } catch (e) { /* page busy */ }
  return { open: true, visible: mediaWin.isVisible(), url: wc.getURL(), title: wc.getTitle(), clickThrough: mediaClickThrough, opacity: mediaWin.getOpacity(), ...v, muted: wc.isAudioMuted() || !!v.muted };
}
let pushT = null;
function pushPlayer() { clearTimeout(pushT); pushT = setTimeout(async () => { const st = await playerState(); sendMain("media:player", st); if (mediaWin && !mediaWin.isDestroyed()) mediaWin.webContents.send("media:player", st); }, 120); }
async function playerCmd(cmd, arg) {
  if (!mediaView) return playerState();
  const wc = mediaView.webContents;
  try {
    if (cmd === "toggle" || cmd === "next" || cmd === "prev") await wc.executeJavaScript(PLAYER_JS[cmd], true);
    else if (cmd === "mute") wc.setAudioMuted(!wc.isAudioMuted());
    else if (cmd === "volume") { const v = Math.min(1, Math.max(0, +arg || 0)); await wc.executeJavaScript(`(()=>{const v=document.querySelector('video');if(v){v.volume=${v};v.muted=false}})()`, true); }
    else if (cmd === "back" && wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack();
    else if (cmd === "reload") wc.reload();
    else if (cmd === "hide") mediaWin.hide();
    else if (cmd === "click") setMediaClickThrough(!mediaClickThrough);
    else if (cmd === "opacity") { cfg.mediaOpacity = Math.min(1, Math.max(0.3, +arg || 1)); saveCfg(); mediaWin.setOpacity(cfg.mediaOpacity); }
  } catch (e) { /* page not ready */ }
  pushPlayer();
  return playerState();
}
// play/pause hotkey: the mini player if it's playing or open, otherwise whatever plays in Windows
async function mediaPlayPause() {
  if (mediaWin && mediaWin.isVisible()) return playerCmd("toggle");
  const r = await mediaBridge.command("toggle"); broadcastNow(r); return r;
}
function broadcastNow(r) {
  lastNow = r;
  sendMain("media:now", r);
  if (overlayWin && !overlayWin.isDestroyed()) overlayWin.webContents.send("media:now", r);
  if (hudWin && !hudWin.isDestroyed()) hudWin.webContents.send("media:now", r);
}
async function pollNow() {
  clearTimeout(nowTimer);
  if (cfg.nowPlaying === false) return;
  const active = (mainWin && !mainWin.isDestroyed() && mainWin.isVisible() && !mainWin.isMinimized()) || (overlayWin && !overlayWin.isDestroyed() && overlayWin.isVisible());
  if (active) { const r = await mediaBridge.now(); broadcastNow(r); if (r && r.error && /Windows only|doesn't offer/.test(r.error)) return; }
  nowTimer = setTimeout(pollNow, active ? 4000 : 10000);
}
ipcMain.handle("media:toggle", (e, a) => toggleMedia(a && a.show, a && a.url));
ipcMain.handle("media:go", (e, url) => { if (overlaysOff() || !mediaHostAllowed(String(url || ""))) return false; if (!mediaWin) createMediaWin(); mediaView.webContents.loadURL(String(url)).catch(() => {}); if (!mediaWin.isVisible()) mediaWin.showInactive(); return true; });
ipcMain.handle("media:player", (e, a) => playerCmd(a && a.cmd, a && a.arg));
ipcMain.handle("media:playerState", () => playerState());
ipcMain.handle("media:now", async () => { if (cfg.nowPlaying === false) return { off: true }; const r = await mediaBridge.now(); broadcastNow(r); return r; });
ipcMain.handle("media:cmd", async (e, c) => { const r = await mediaBridge.command(String(c)); broadcastNow(r); return r; });
app.on("will-quit", () => { mediaBridge.stop(); gameWatch.stop(); });

// "Craft lab" button in the price popup: hand the item to the main window's Craft lab
ipcMain.on("price:toCraft", (e, item) => {
  if (!mainWin || mainWin.isDestroyed() || !item || typeof item !== "object") return;
  const clean = { base: String(item.base || "").slice(0, 80), ilvl: +item.ilvl || null, flags: (Array.isArray(item.flags) ? item.flags : []).map(String).slice(0, 2),
    mods: (Array.isArray(item.mods) ? item.mods : []).slice(0, 20).map((m) => ({ text: String((m && m.text) || "").slice(0, 200), crafted: !!(m && m.crafted) })) };
  sendMain("craft:item", clean);
  if (priceWin && !priceWin.isDestroyed()) priceWin.hide();
  mainWin.show(); mainWin.focus();
});
// one-time hints from the main window, shown on the overlay (text only)
ipcMain.on("overlay:hint", (e, text) => {
  if (typeof text !== "string") return;
  if (wantGameAlert()) { gameAlert({ body: text, kind: /^Watch/.test(text) ? "watch" : /^(Trade|Global|Local|Party|Guild) ·/.test(text) ? "chat" : "" }); return; }
  // no overlay: watches and chat already raise their own Windows notification; anything else (a hotkey with nothing to do) gets one
  if (overlaysOff()) { if (!/^Watch|^(Trade|Global|Local|Party|Guild) ·/.test(text)) hint(text.slice(0, 220)); return; }
  if (overlayWin && !overlayWin.isDestroyed()) overlayWin.webContents.send("overlay:toast", text.slice(0, 220));
});
ipcMain.handle("clip:history", () => clipHistory.map(({ title, rarity, at }) => ({ title, rarity, at })));
ipcMain.on("clip:recheck", (e, i) => { const h = clipHistory[+i]; if (h) showPrice(h.text); });
ipcMain.on("clip:clear", () => { clipHistory.length = 0; sendMain("clip:history", []); });

/* ---------------- IPC: account, filters, notifications, discord ---------------- */
const wrap = (fn) => async (e, a) => { try { return { ok: true, data: await fn(a || {}) } } catch (err) { return { ok: false, error: err.message || String(err) }; } };
ipcMain.handle("acct:status", () => acctStatus());
ipcMain.handle("acct:setSession", (e, sess) => { const v = String(sess || "").trim().replace(/^POESESSID=/i, ""); secretStore.set("poesessid", v || null); return acctStatus(); });
ipcMain.handle("acct:login", wrap(async () => { await ggg.login({ clientId: cfg.oauthClientId, redirectUri: cfg.oauthRedirect }); await gggProfile(); return acctStatus(); }));
// the Twitch account linked to the GGG account becomes the default chat for Twitch commands (a public name, not a secret)
async function gggProfile() {
  try { const p = await ggg.profile(); const tw = p && p.twitch && p.twitch.name ? String(p.twitch.name).toLowerCase() : ""; if (cfg.gggTwitch !== tw) { cfg.gggTwitch = tw; saveCfg(); } } catch (e) { /* the profile is optional */ }
}
ipcMain.handle("acct:logout", () => { ggg.logout(); cfg.gggTwitch = ""; saveCfg(); return acctStatus(); });
ipcMain.handle("acct:chars", wrap((a) => ggg.characters(acctArgs(a))));
ipcMain.handle("acct:char", wrap((a) => ggg.character(acctArgs(a))));
ipcMain.handle("acct:stashList", wrap((a) => ggg.stashList(acctArgs(a))));
ipcMain.handle("acct:stashTab", wrap((a) => ggg.stashTab(acctArgs(a))));
ipcMain.handle("acct:leagueAccount", wrap((a) => ggg.leagueAccount(a.league)));
ipcMain.handle("acct:filters", wrap(() => ggg.filters()));
ipcMain.handle("acct:saveFilter", wrap((a) => ggg.saveFilter(a)));
ipcMain.handle("cx:hour", wrap((a) => cxHour(a.id, a.realm)));
ipcMain.handle("filter:list", () => ({ dir: filterDir(), files: listFilters() }));
ipcMain.handle("filter:read", wrap((a) => {
  const name = safeFilterName(a.name);
  if (!name) throw new Error("That isn't a .filter file.");
  const p = path.join(filterDir(), name);
  if (!fs.existsSync(p)) throw new Error(`Couldn't find ${name} in ${filterDir()}. Use Refresh, or Choose file… if it's somewhere else.`);
  return fs.readFileSync(p, "utf8");
}));
ipcMain.handle("filter:openFolder", wrap(async () => { fs.mkdirSync(filterDir(), { recursive: true }); const err = await shell.openPath(filterDir()); if (err) throw new Error(err); return filterDir(); }));
// open a filter that isn't in the game's folder (read-only; saving still goes to the game's folder)
ipcMain.handle("filter:choose", wrap(async () => {
  const r = await dialog.showOpenDialog(mainWin, { title: "Open a loot filter", defaultPath: filterDir(), properties: ["openFile"], filters: [{ name: "Loot filters", extensions: ["filter"] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  const p = r.filePaths[0];
  if (!/\.filter$/i.test(p)) throw new Error("Pick a .filter file.");
  if (fs.statSync(p).size > 20 * 1024 * 1024) throw new Error("That file is too big to be a loot filter.");
  return { name: path.basename(p), text: fs.readFileSync(p, "utf8"), dir: path.dirname(p) };
}));
// NeverSink's filters (MIT licence) straight from his GitHub: the stock file for the strictness you pick, saved under a
// name with its version so nothing you already have is overwritten
const NS_LEVELS = ["0-SOFT", "1-REGULAR", "2-SEMI-STRICT", "3-STRICT", "4-VERY-STRICT", "5-UBER-STRICT", "6-UBER-PLUS-STRICT"];
async function neverSinkFilter(level) {
  const lv = NS_LEVELS[Math.max(0, Math.min(6, +level || 0))], p2 = pbGame(cfg.game) === "poe2";
  const repo = p2 ? "NeverSink-Filter-for-PoE2/main" : "NeverSink-Filter/master", file = `NeverSink's filter${p2 ? " 2" : ""} - ${lv}.filter`;
  const url = `https://raw.githubusercontent.com/NeverSinkDev/${repo}/${encodeURIComponent(file)}`;
  const res = await fetch(url, { headers: { "User-Agent": userAgent() } });
  if (!res.ok) throw new Error(`GitHub answered ${res.status}. Try again later, or get the filter from filterblade.xyz.`);
  const text = await res.text();
  if (text.length < 20000 || !/NeverSink/.test(text.slice(0, 2000)) || !/^\s*(Show|Hide)\b/m.test(text)) throw new Error("That download doesn't look like NeverSink's filter, so it wasn't saved.");
  const ver = ((text.slice(0, 2000).match(/VERSION:\s*([\w.]+)/) || [])[1] || "").replace(/[^\w.]/g, "");
  const name = safeFilterName(`NeverSink's filter${p2 ? " 2" : ""} - ${lv}${ver ? " (" + ver + ")" : ""}.filter`);
  fs.mkdirSync(filterDir(), { recursive: true });
  const dest = path.join(filterDir(), name), same = fs.existsSync(dest) && fs.readFileSync(dest, "utf8") === text;
  if (!same) fs.writeFileSync(dest, text, "utf8");
  return { name, version: ver, dir: filterDir(), already: same, game: p2 ? "poe2" : "poe1" };
}
ipcMain.handle("filter:neversink", wrap((a) => neverSinkFilter(a && a.level)));

// News and patch notes for both games from Steam's public news feed (GGG posts its announcements there), kept for 30 minutes
const STEAM_APP = { poe1: 238960, poe2: 2694490 }, newsCache = {};
async function steamNews(game) {
  const g = game === "poe2" ? "poe2" : "poe1", hit = newsCache[g];
  if (hit && Date.now() - hit.t < 30 * 60e3) return hit.items;
  const url = `https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid=${STEAM_APP[g]}&count=12&maxlength=260&feeds=steam_community_announcements&format=json`;
  const res = await fetch(url, { headers: { "User-Agent": userAgent() } });
  if (!res.ok) throw new Error(`Steam's news answered ${res.status}.`);
  const j = await res.json();
  const strip = (s) => String(s || "").replace(/\[\/?[^\]]*\]/g, " ").replace(/<[^>]*>/g, " ").replace(/\{STEAM_CLAN_IMAGE\}\S*/g, " ").replace(/\s+/g, " ").trim();
  const items = ((j.appnews && j.appnews.newsitems) || []).map((n) => ({ title: strip(n.title).slice(0, 160), url: /^https:\/\//.test(n.url || "") ? n.url : "", date: (n.date || 0) * 1000, text: strip(n.contents).slice(0, 240),
    patch: /patch|hotfix|notes|\b\d+\.\d+\.\d+[a-z]?\b/i.test(n.title || "") })).filter((n) => n.title && n.url).slice(0, 8);
  newsCache[g] = { t: Date.now(), items };
  return items;
}
ipcMain.handle("news:get", wrap((a) => steamNews(a && a.game)));

ipcMain.handle("filter:write", wrap((a) => {
  const name = safeFilterName(a.name);
  if (!/^ExileCompanion/i.test(name) || !name.endsWith(".filter")) throw new Error("The app only writes filters named ExileCompanion….filter, so your own filters are never overwritten.");
  fs.mkdirSync(filterDir(), { recursive: true });
  fs.writeFileSync(path.join(filterDir(), name), a.text, "utf8");
  return path.join(filterDir(), name);
}));

ipcMain.handle("cheat:list", () => listCheats());
ipcMain.on("cheat:show", (e, name) => { if (typeof name === "string" && name.length < 260) showCheatFile(name); });
ipcMain.on("cheat:hide", () => hideCheat());
ipcMain.handle("cheat:add", async () => {
  const r = await dialog.showOpenDialog(mainWin, { title: "Add cheat sheet images", properties: ["openFile", "multiSelections"], filters: [{ name: "Images", extensions: ["png", "jpg", "jpeg", "webp", "gif"] }] });
  if (r.canceled) return listCheats();
  fs.mkdirSync(cheatDir(), { recursive: true });
  r.filePaths.forEach((f) => fs.copyFileSync(f, path.join(cheatDir(), path.basename(f))));
  return listCheats();
});
// removed sheets go to a trash folder first so the app can offer Undo; the trash is emptied on the next start
const cheatTrash = () => path.join(cheatDir(), ".trash");
ipcMain.handle("cheat:remove", (e, name) => {
  const base = path.basename(String(name));
  try { fs.mkdirSync(cheatTrash(), { recursive: true }); fs.renameSync(path.join(cheatDir(), base), path.join(cheatTrash(), base)); } catch (err) { /* ignore */ }
  cheatIdx = -1; if (cheatWin) cheatWin.hide(); return listCheats();
});
ipcMain.handle("cheat:restore", (e, name) => {
  const base = path.basename(String(name));
  try { fs.renameSync(path.join(cheatTrash(), base), path.join(cheatDir(), base)); } catch (err) { /* ignore */ }
  return listCheats();
});
// pause global hotkeys while the Settings page records a new key combination
ipcMain.on("hotkeys:suspend", (e, on) => { if (on) globalShortcut.unregisterAll(); else registerHotkeys(); });
ipcMain.handle("backup:save", wrap(async (json) => {
  const r = await dialog.showSaveDialog(mainWin, { title: "Save backup", defaultPath: path.join(app.getPath("documents"), `ExileCompanion-backup-${new Date().toISOString().slice(0, 10)}.json`), filters: [{ name: "Backup", extensions: ["json"] }] });
  if (r.canceled || !r.filePath) throw new Error("Cancelled");
  fs.writeFileSync(r.filePath, typeof json === "string" ? json : JSON.stringify(json));
  return r.filePath;
}));
ipcMain.handle("backup:open", wrap(async () => {
  const r = await dialog.showOpenDialog(mainWin, { title: "Restore backup", properties: ["openFile"], filters: [{ name: "Backup", extensions: ["json"] }] });
  if (r.canceled || !r.filePaths[0]) throw new Error("Cancelled");
  return fs.readFileSync(r.filePaths[0], "utf8");
}));
ipcMain.handle("backup:auto", wrap((json) => autoBackup(typeof json === "string" ? json : JSON.stringify(json))));
ipcMain.on("notify", (e, n) => notify(n));
ipcMain.on("discord:activity", (e, act) => { lastActivity = act; if (discord) discord.setActivity(act); });
ipcMain.on("discord:restart", () => startDiscord());
ipcMain.on("gear:publish", (e, g) => { gearSnapshot = g; });
ipcMain.on("stream:publish", (e, d) => { streamData = d; });
ipcMain.handle("gear:get", () => gearSnapshot);

/* ---------------- auto-update (GitHub Releases) ---------------- */
let updater = null, updateState = { state: "idle" };
function setupUpdater() {
  if (!app.isPackaged) { updateState = { state: "dev", message: "Updates are checked in the installed app." }; return; }
  try { updater = require("electron-updater").autoUpdater; } catch (e) { updateState = { state: "error", message: "Updater unavailable" }; return; }
  updater.autoDownload = true;
  updater.autoInstallOnAppQuit = true;
  updater.allowPrerelease = false;
  const send = (s) => { updateState = s; sendMain("update:status", s); };
  updater.on("checking-for-update", () => send({ state: "checking" }));
  updater.on("update-available", (i) => send({ state: "downloading", version: i.version }));
  updater.on("update-not-available", () => send({ state: "current", version: VERSION }));
  updater.on("download-progress", (p) => send({ state: "downloading", version: updateState.version, percent: Math.round(p.percent || 0) }));
  updater.on("update-downloaded", (i) => { send({ state: "ready", version: i.version }); notify({ title: "Exile Companion update ready", body: `Version ${i.version} installs when you restart the app.` }); });
  updater.on("error", (err) => send({ state: "error", message: String(err && err.message || err).slice(0, 200) }));
  const check = () => updater.checkForUpdates().catch(() => {});
  setTimeout(check, 8000);
  setInterval(check, 6 * 3600e3);
}
ipcMain.handle("update:status", () => ({ ...updateState, current: VERSION }));
ipcMain.handle("update:check", async () => { if (updater) { try { await updater.checkForUpdates(); } catch (e) { /* reported via events */ } } return { ...updateState, current: VERSION }; });
ipcMain.on("update:install", () => { if (updater && updateState.state === "ready") updater.quitAndInstall(false, true); });

/* ---------------- stability: log page errors and crashes, reload crashed windows ---------------- */
const RECOVER = new Map(); // page -> crash times
function pageName(wc) { try { const u = wc.getURL(); return u.toLowerCase().startsWith(APP_URL) ? path.basename(new URL(u).pathname) : new URL(u).hostname || "page"; } catch (e) { return "page"; } }
app.on("web-contents-created", (e, wc) => {
  const ours = () => { try { return wc.getURL().toLowerCase().startsWith(APP_URL); } catch (err) { return false; } };
  wc.on("console-message", (ev, ...a) => {
    const level = ev && ev.level !== undefined ? ev.level : a[0], msg = String(ev && ev.message !== undefined ? ev.message : a[1]);
    if ((level === "error" || level === 3) && ours() && !/net::ERR_|Failed to load resource/.test(msg)) {
      const src = ev && ev.sourceId ? ` (${path.basename(String(ev.sourceId))}:${ev.lineNumber})` : "";
      LOG.error(pageName(wc), msg + src);
    }
  });
  wc.on("preload-error", (ev, p, err) => LOG.error(pageName(wc), "preload: " + ((err && err.stack) || err)));
  wc.on("unresponsive", () => LOG.warn(pageName(wc), "stopped responding"));
  wc.on("responsive", () => LOG.info(pageName(wc), "responding again"));
  wc.on("render-process-gone", (ev, d) => {
    const name = pageName(wc);
    LOG.error(name, `crashed (${d.reason}, exit code ${d.exitCode})`);
    if (d.reason === "clean-exit" || app.isQuitting) return;
    const now = Date.now(), times = (RECOVER.get(name) || []).filter((t) => now - t < 5 * 60e3);
    times.push(now); RECOVER.set(name, times);
    if (times.length > 3) { LOG.error(name, "crashed 3 times in 5 minutes: not reloading again"); sendMain("app:warning", `The ${name} page keeps crashing. Try Settings → Restart in safe mode; details are in the log.`); return; }
    setTimeout(() => { if (!wc.isDestroyed()) { wc.reload(); LOG.info(name, "reloaded after crash"); } }, 1000);
    setTimeout(() => sendMain("app:warning", `The ${name.replace(/\.html$/, "")} window crashed and was reloaded. Details are in Settings → Open log folder.`), 2500);
  });
});
app.on("child-process-gone", (e, d) => { if (d.reason !== "clean-exit") LOG.error("app", `${d.type} process stopped (${d.reason}${d.name ? ", " + d.name : ""}, exit code ${d.exitCode})`); });
app.on("before-quit", () => { app.isQuitting = true; });

/* ---------------- stash grid: outline a trade's item over the stash tab ----------------
   A see-through, click-through window the user lines up with their stash once. It only draws; it never reads the screen. */
let stashWin = null, stashCal = null;
function defaultStashBounds() {
  const b = screen.getPrimaryDisplay().bounds, h = b.height, size = Math.round(h * 0.587);   // the game's stash grid at 16:9
  return { x: b.x + Math.round(h * 0.0157), y: b.y + Math.round(h * 0.1491), width: size, height: size };
}
function ensureStashWin() {
  if (stashWin && !stashWin.isDestroyed()) return stashWin;
  let b = cfg.stashBounds || defaultStashBounds();
  const disp = screen.getDisplayMatching(b); if (!disp || b.x > disp.bounds.x + disp.bounds.width || b.y > disp.bounds.y + disp.bounds.height) b = defaultStashBounds();
  stashWin = new BrowserWindow({ ...b, frame: false, transparent: true, resizable: false, alwaysOnTop: true, skipTaskbar: true, focusable: false, show: false, hasShadow: false,
    roundedCorners: false, backgroundColor: "#00000000", title: "Exile Companion stash grid", icon: APP_ICON, webPreferences: prefs() });
  stashWin.setAlwaysOnTop(true, "screen-saver"); stashWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  stashWin.setIgnoreMouseEvents(true);
  stashWin.loadFile(path.join(__dirname, "app", "stash.html"));
  stashWin.on("closed", () => { stashWin = null; stashCal = null; });
  return stashWin;
}
function sendStash(m) { const w = ensureStashWin(); const go = () => { if (!w.isDestroyed()) w.webContents.send("stash:show", m); }; if (w.webContents.isLoading()) w.webContents.once("did-finish-load", go); else go(); }
function stashHighlight(h) {
  if (stashCal) return;
  const w = ensureStashWin(); w.setIgnoreMouseEvents(true); w.setFocusable(false);
  sendStash({ mode: "hl", ...h }); w.showInactive();
}
function stashCalibrate() {
  const w = ensureStashWin(); stashCal = w.getBounds();
  w.setIgnoreMouseEvents(false); w.setFocusable(true); sendStash({ mode: "cal", n: 12 }); w.show(); w.focus();
}
function stashEndCal(keep) {
  const w = stashWin; if (!w || w.isDestroyed()) return;
  if (keep) { cfg.stashBounds = w.getBounds(); saveCfg(); } else if (stashCal) w.setBounds(stashCal);
  stashCal = null; w.setIgnoreMouseEvents(true); w.setFocusable(false); w.hide(); sendStash({ mode: "hide" });
  sendMain("stash:status", { calibrated: !!cfg.stashBounds });
}
const clip = (v, n) => String(v == null ? "" : v).slice(0, n);
ipcMain.on("stash:highlight", (e, h) => {
  if (!h || typeof h !== "object") return;
  const n = (v) => Math.max(1, Math.min(24, Math.round(+v) || 1));
  const quad = !!h.quad || +h.left > 12 || +h.top > 12;
  stashHighlight({ left: n(h.left), top: n(h.top), w: Math.min(2, n(h.w)), h: Math.min(4, n(h.h)), quad, item: clip(h.item, 120), price: clip(h.price, 40), buyer: clip(h.buyer, 40), seconds: Math.max(3, Math.min(120, +h.seconds || 20)) });
});
ipcMain.on("stash:calibrate", () => stashCalibrate());
ipcMain.on("stash:calibrated", (e, keep) => stashEndCal(!!keep));
ipcMain.on("stash:nudge", (e, m) => {
  if (!stashWin || stashWin.isDestroyed() || !stashCal || !m || typeof m !== "object") return;
  if (m.reset) { stashWin.setBounds(defaultStashBounds()); return; }
  const b = stashWin.getBounds(), k = (v) => Math.max(-50, Math.min(50, Math.round(+v) || 0)), ds = k(m.ds), size = Math.max(120, Math.min(4000, b.width + ds));
  stashWin.setBounds({ x: b.x + k(m.dx), y: b.y + k(m.dy), width: size, height: size });
});
ipcMain.on("stash:hide", () => { if (stashWin && !stashWin.isDestroyed() && !stashCal) { stashWin.hide(); sendStash({ mode: "hide" }); } });
ipcMain.handle("stash:status", () => ({ calibrated: !!cfg.stashBounds }));

// text size: the price popup grows with the app's text size; the overlay grows when its own text size changes
const PRICE_BASE = { width: 400, height: 520 };
function sizePrice() {
  if (!priceWin || priceWin.isDestroyed() || priceWin.isVisible()) return;
  const k = Math.min(2, Math.max(0.75, (+cfg.uiScale || 100) / 100)), wa = screen.getPrimaryDisplay().workArea;
  priceWin.setSize(Math.min(wa.width - 20, Math.round(PRICE_BASE.width * k)), Math.min(wa.height - 20, Math.round(PRICE_BASE.height * k)));
}
ipcMain.on("ui:scale", (e, s) => {
  const v = (x) => Math.min(200, Math.max(75, Math.round(+x) || 100));
  if (!s || typeof s !== "object") return;
  cfg.uiScale = v(s.main); cfg.overlayScale = v(s.overlay); saveCfg(); sizePrice();
  // tell the other windows straight away (1.76): reading the shared settings from another window could come back stale
  for (const w of [overlayWin, priceWin, hudWin, cheatWin, stashWin]) if (w && !w.isDestroyed()) w.webContents.send("ui:scale", { main: cfg.uiScale, overlay: cfg.overlayScale });
});
ipcMain.on("overlay:resize", (e, ratio) => {
  const r = +ratio; if (!overlayWin || overlayWin.isDestroyed() || !(r > 0.3 && r < 3)) return;
  const b = overlayWin.getBounds(), wa = screen.getDisplayMatching(b).workArea;
  const width = Math.min(wa.width, Math.max(200, Math.round(b.width * r))), height = Math.min(wa.height, Math.max(120, Math.round(b.height * r)));
  const nb = { x: Math.min(b.x, wa.x + wa.width - width), y: Math.min(b.y, wa.y + wa.height - height), width, height };
  overlayWin.setBounds(nb); cfg.overlayBounds = nb; saveCfg();
});
ipcMain.handle("app:safe", () => ({ safe: SAFE, fails: GUARD ? GUARD.fails : 0 }));
ipcMain.on("app:restart", (e, mode) => {
  if (GUARD) GUARD.reset();
  LOG.info("app", `restarting${mode === "safe" ? " in safe mode" : ""} at the user's request`);
  app.relaunch({ args: process.argv.slice(1).filter((a) => a !== "--safe-mode").concat(mode === "safe" ? ["--safe-mode"] : []) });
  app.exit(0);
});
ipcMain.on("log:open", () => { shell.openPath(LOG.dir); });

/* ---------------- Windows test run (see SMOKE above) ---------------- */
async function runSmoke() {
  const rep = { app: VERSION, electron: process.versions.electron, os: `${os.type()} ${os.release()} ${os.arch()}`, steps: [], warnings: [] };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const step = (name, ok, info) => { rep.steps.push({ name, ok: !!ok, info: info == null ? "" : String(info).slice(0, 600) }); LOG.info("smoke", `${ok ? "PASS" : "FAIL"} ${name}${info ? " · " + String(info).slice(0, 200) : ""}`); };
  const finish = (code) => {
    rep.errors = LOG.tail(400).filter((l) => / ERROR /.test(l));
    rep.ok = code === 0 && rep.steps.length > 0 && rep.steps.every((x) => x.ok) && !rep.errors.length;
    rep.log = LOG.tail(200);
    try { fs.writeFileSync(SMOKE, JSON.stringify(rep, null, 2)); } catch (e) { console.error(e); }
    try { mediaBridge.stop(); } catch (e) { /* ignore */ }
    app.exit(rep.ok ? 0 : 1);
  };
  const guard = setTimeout(() => { step("finished within 3 minutes", false); finish(2); }, 180e3);
  const run = async (name, fn) => { try { const r = await fn(); step(name, r === undefined ? true : r.ok !== false, r && r.info); } catch (e) { step(name, false, (e && e.stack) || e); } };
  const js = (wc, code) => Promise.race([wc.executeJavaScript(code, true), wait(30e3).then(() => { throw new Error("page didn't answer in 30 s"); })]);
  try {
    await wait(2000);
    await run("main window loads", () => ({ ok: mainWin && !mainWin.webContents.isCrashed(), info: mainWin.webContents.getURL().split("/").pop() }));
    await run("every page of the main window opens", async () => {
      const r = await js(mainWin.webContents, `(async()=>{UI.mode="full";if(typeof applyStarter==="function")applyStarter();const out=[],bad=[];
        for(const b of document.querySelectorAll('#tabs button[data-tab]')){if(b.hidden)continue;try{showTab(b.dataset.tab);await new Promise(r=>setTimeout(r,300));out.push(b.dataset.tab)}catch(e){bad.push(b.dataset.tab+': '+e.message)}}
        showTab('home');return {out,bad}})()`);
      return { ok: !r.bad.length && r.out.length >= 15, info: `${r.out.length} pages${r.bad.length ? " · " + r.bad.join(" | ") : ""}` };
    });
    await run("settings: theme, text size, contrast and colorblind options apply", async () => {
      const r = await js(mainWin.webContents, `(()=>{showTab('settings');setTheme('poe');setScale(125,true);UI.contrast=true;UI.cb=true;save();applyA11y();
        const h=document.documentElement,res=[h.dataset.theme,h.dataset.contrast,h.dataset.cb];setTheme('minimal');setScale(100,true);UI.contrast=false;UI.cb=false;save();applyA11y();showTab('home');return res})()`);
      return { ok: r.join() === "poe,high,1", info: r.join(", ") };
    });
    // the other windows
    toggleOverlay(true);
    createPin(); createMediaWin();
    await wait(5000);
    for (const [name, win] of [["overlay", overlayWin], ["price check", priceWin], ["pinned browser", pinWin], ["media player", mediaWin]]) {
      await run(`${name} window loads`, () => ({ ok: win && !win.isDestroyed() && !win.webContents.isCrashed() && !win.webContents.isLoading(), info: win && !win.isDestroyed() ? win.webContents.getURL().split("/").pop() : "missing" }));
    }
    await run("overlay shows the tools page", async () => { toggleWidgets(); await wait(800); const r = await js(overlayWin.webContents, "document.body.innerText.length"); toggleWidgets(); return { ok: r > 20, info: r + " characters of text" }; });
    await run("1.70: overlays put away by default: no overlay hotkeys, card or media page; price check, cheat sheet and stash keys stay", async () => {
      cfg.legacyOverlays = false; registerHotkeys();
      const keys = { overlay: globalShortcut.isRegistered(cfg.overlayHotkey), widgets: globalShortcut.isRegistered(cfg.widgetHotkey), price: globalShortcut.isRegistered(cfg.priceHotkey), cheat: globalShortcut.isRegistered(cfg.cheatHotkey), stash: globalShortcut.isRegistered(cfg.stashHotkey) };
      const before = overlayWin && !overlayWin.isDestroyed() && overlayWin.isVisible(); toggleOverlay(true); const after = !!(overlayWin && !overlayWin.isDestroyed() && overlayWin.isVisible() && !before);
      const ui = await js(mainWin.webContents, `(()=>{LIVE.cfg={...LIVE.cfg,legacyOverlays:false};renderDesktop();const r=[$("deskOverlay").innerHTML.trim()==="",$("mediaTabBtn").hidden,!HOTKEYS.filter(([k])=>OVL()||!OVL_KEYS.includes(k)).some(([k])=>k==="overlayHotkey"),!!document.querySelector("#side #tabs .navhd")];LIVE.cfg={...LIVE.cfg,legacyOverlays:true};renderDesktop();return r})()`);
      cfg.legacyOverlays = true; registerHotkeys();
      const ok = !keys.overlay && !keys.widgets && keys.price && keys.cheat && keys.stash && !after && Array.isArray(ui) && ui.every(Boolean);
      return { ok, info: JSON.stringify({ keys, overlayOpened: after, ui }) };
    });
    await run("1.72: PoE 2 weapon set passives read from the export and shown with a switch", async () => {
      const x = '<PathOfBuilding2><Build level="80" className="Witch" ascendClassName="Infernalist"/><Tree activeSpec="1"><Spec nodes="4,11578,48833,5564,44345"><WeaponSet1 nodes="5564"/><WeaponSet2 nodes="44345"/></Spec></Tree></PathOfBuilding2>';
      const r = await js(mainWin.webContents, `(async()=>{const P=await loadScriptOnce("poe2.js","Poe2");await loadScriptOnce("tree2data.js","TREE2");const old=store.get("xml.poe2");store.set("xml.poe2",${JSON.stringify(x)});
        const m=P._test.weaponSets();P.render();await new Promise(r=>setTimeout(r,300));const segs=[...document.querySelectorAll("[data-ws2]")].map(b=>b.textContent);store.set("xml.poe2",old||null);P.render();return {m,segs}})()`);
      const ok = !!(r && r.m && r.m["5564"] === 1 && r.m["44345"] === 2 && !r.m["4"] && r.segs.length === 3);
      return { ok, info: JSON.stringify(r).slice(0, 300) };
    });
    await run("1.73: Panels: two pages side by side, one popped out into its own window that shares saved data", async () => {
      const w = mainWin.webContents;
      const a = await js(w, `(()=>{dockSet(true,{cols:[{w:.5,rows:[{h:1,tabs:["build"],act:"build"}]},{w:.5,rows:[{h:1,tabs:["session"],act:"session"}]}]});
        return {on:dockOn(),secs:[...document.querySelectorAll("#dock section.tab.on")].map(s=>s.id),shown:tabShown("build")&&tabShown("session"),w:innerWidth}})()`);
      if (!a || !a.on || a.secs.length !== 2) { await js(w, "dockSet(false)"); return { ok: false, info: "panels: " + JSON.stringify(a) }; }
      // drop a page onto the right edge of the first panel: a new column
      const b = await js(w, `(()=>{dockPlace("progress",0,0,"right");dockRender();return DOCK.cols.map(c=>c.rows.map(r=>r.tabs.join("+")).join("/")).join("|")})()`);
      const popped = await js(w, `DESK.popOut("session")`); await wait(4000);
      const pw = popWins.get("session");
      let solo = null, sync = null;
      if (pw && !pw.isDestroyed()) {
        solo = await js(pw.webContents, `({solo:window.EC_SOLO,body:document.body.classList.contains("solo"),on:[...document.querySelectorAll("section.tab.on")].map(s=>s.id),side:getComputedStyle(document.getElementById("side")).display})`);
        await js(w, `S.smokeSync=${Date.now() % 100000};save()`); await wait(1200);
        sync = await js(pw.webContents, `S.smokeSync`) === await js(w, `S.smokeSync`);
        pw.close();
      }
      await js(w, "delete S.smokeSync;save();dockSet(false)"); await wait(400);
      const off = await js(w, `({on:dockOn(),dock:!!document.getElementById("dock"),inMain:document.querySelectorAll("main>section.tab").length})`);
      const ok = popped === true && b === "build|progress|session" && !!solo && solo.solo === "session" && solo.body && solo.on.join() === "tab-session" && solo.side === "none" && sync === true && !off.on && !off.dock;
      return { ok, info: JSON.stringify({ a, b, popped, solo, sync, off }).slice(0, 500) };
    });
    await run("1.74: build history with stat impact, PoE 2 compare, saved panel layouts, Contrast theme", async () => {
      const mk = (lvl, dps, life, nodes, ring, gem) => `<PathOfBuilding2><Build level="${lvl}" className="Witch" ascendClassName="Infernalist"><PlayerStat stat="CombinedDPS" value="${dps}"/><PlayerStat stat="Life" value="${life}"/></Build><Tree activeSpec="1"><Spec nodes="${nodes}"/></Tree><Skills activeSkillSet="1"><SkillSet id="1"><Skill enabled="true"><Gem nameSpec="${gem}" enabled="true" level="20"/></Skill></SkillSet></Skills><Items activeItemSet="1"><Item id="1">Rarity: UNIQUE\n${ring}\nGold Ring</Item><ItemSet id="1"><Slot name="Ring 1" itemId="1"/></ItemSet></Items></PathOfBuilding2>`;
      const r = await js(mainWin.webContents, `(async()=>{const P=await loadScriptOnce("poe2.js","Poe2");await loadScriptOnce("tree2data.js","TREE2");
        const keep={x:store.get("xml.poe2"),c:store.get("xml.poe2cmp"),h:store.get("hist.poe2"),d:store.get("dockSaved"),t:UI.theme};
        store.set("xml.poe2",${JSON.stringify(mk(70, 100000, 3000, "4,11578", "Blackflame", "Fireball"))});const a=P._test.pb();
        store.set("xml.poe2",${JSON.stringify(mk(75, 130000, 2700, "4,11578,48833", "Ming's Heart", "Fireball"))});const b=P._test.pb();
        store.set("hist.poe2",[]);recordHistory("poe2",a,b,store.get("xml.poe2"),"imported");const h=store.get("hist.poe2",[])[0];
        const cmp=P._test.cmpHtml(b,a);
        store.set("dockSaved",[{name:"Smoke",L:{cols:[{w:1,rows:[{h:1,tabs:["build"],act:"build"}]}]}}]);const mine=dockMine().map(x=>x.name);
        setTheme("contrast");const th=getComputedStyle(document.documentElement).getPropertyValue("--gold").trim();setTheme(keep.t||"exile");
        store.set("xml.poe2",keep.x||null);store.set("xml.poe2cmp",keep.c||null);store.set("hist.poe2",keep.h||[]);store.set("dockSaved",keep.d||[]);
        return {stats:h&&h.diff&&h.diff.stats,ring:h&&h.diff&&h.diff.gear,cmp:/−23%/.test(cmp)&&/Blackflame/.test(cmp)&&/Ming/.test(cmp),mine,th}})()`);
      const st = r && r.stats || [], dps = st.find((x) => x[0] === "DPS"), life = st.find((x) => x[0] === "Life");
      const ok = !!(dps && dps[1] === 100000 && dps[2] === 130000 && life && life[2] === 2700 && r.ring && r.ring.length === 1 && r.cmp && r.mine.join() === "Smoke" && /^#ffd400$/i.test(r.th));
      return { ok, info: JSON.stringify(r).slice(0, 400) };
    });
    await run("1.76: the last copied stash search is kept for its hotkey", async () => {
      const q = '"!mum p|tra f" "tier: (\\d{3,}|[2-9]\\d|1[5-9])"';
      await js(mainWin.webContents, `DESK.setLastSearch(${JSON.stringify(q)})`); await wait(400);
      const ok = lastSearch === q && cfg.lastSearch === q && globalShortcut.isRegistered(cfg.searchHotkey);
      return { ok, info: JSON.stringify({ lastSearch, key: cfg.searchHotkey, registered: globalShortcut.isRegistered(cfg.searchHotkey) }) };
    });
    // reading the game log: a stand-in Client.txt in the throwaway profile
    await run("game log: a new zone reaches the app", async () => {
      const f = path.join(app.getPath("userData"), "Client.txt");
      fs.writeFileSync(f, "2026/11/22 12:00:00 1 ab [INFO Client 1] Start\r\n");
      cfg.logPath = f; startLog(); await wait(1500);
      const t = "2026/11/22 12:00:05";
      fs.appendFileSync(f, `${t} 2 ab [DEBUG Client 1] Generating level 1 area "1_1_1" with seed 1\r\n${t} 3 ab [INFO Client 1] : You have entered The Twilight Strand.\r\n`);
      for (let i = 0; i < 20; i++) { await wait(500); const z = await js(mainWin.webContents, "LIVE.zone&&LIVE.zone.id"); if (z === "1_1_1") return { info: "zone 1_1_1 seen" }; }
      return { ok: false, info: "the zone never arrived" };
    });
    await run("immersive overlays: the window watcher runs, alt-tab hides the overlay, alerts show over the game", async () => {
      for (let i = 0; i < 30 && !gameWatch.alive(); i++) await wait(500);
      const alive = gameWatch.alive();
      if (!overlayWin) createOverlay();
      const wasVis = cfg.overlayVisible, wasStyle = cfg.overlayStyle; cfg.overlayVisible = true; cfg.overlayStyle = "both"; overlaysShown = !overlaysShown; applyOverlayVisibility();
      gameWatch._handle(JSON.stringify({ title: "Path of Exile", proc: "PathOfExileSteam", pid: 1, x: 100, y: 80, w: 1280, h: 720, min: false })); await wait(400);
      const inGame = overlayWin.isVisible();
      gameWatch._handle(JSON.stringify({ title: "Notepad", proc: "notepad", pid: 2, x: 0, y: 0, w: 800, h: 600, min: false })); await wait(400);
      const away = overlayWin.isVisible();
      gameWatch._handle(JSON.stringify({ title: "Path of Exile", proc: "PathOfExileSteam", pid: 1, x: 100, y: 80, w: 1280, h: 720, min: false })); await wait(400);
      const back = overlayWin.isVisible();
      gameAlert({ title: "Smoke alert", body: "over the game", kind: "trades" });
      let shown = "";
      for (let i = 0; i < 20; i++) { await wait(300); if (toastWin && toastWin.isVisible()) { shown = await js(toastWin.webContents, "document.getElementById('stack').innerText"); if (/Smoke alert/.test(shown)) break; } }
      const tb = toastWin ? toastWin.getBounds() : null;
      // leave things as they were: no game seen
      GAMEWIN = { game: null, active: false, self: false, seen: false, rect: null }; applyOverlayVisibility(); cfg.overlayVisible = wasVis; cfg.overlayStyle = wasStyle;
      if (overlayWin && !wasVis) overlayWin.hide();
      hudSync();
      return { ok: alive && inGame && !away && back && /Smoke alert/.test(shown), info: `watcher ${alive ? "running" : "NOT running"} · in game ${inGame} · alt-tab ${away ? "still shown" : "hidden"} · back ${back} · alert "${shown.replace(/\s+/g, " ")}" at ${tb ? tb.x + "," + tb.y : "-"}` };
    });
    await run("HUD widgets: sized to the game window, show the zone, hide on alt-tab, move mode", async () => {
      const wasVis = cfg.overlayVisible, wasStyle = cfg.overlayStyle;
      cfg.overlayStyle = "hud"; panelForced = false; toggleOverlay(true);
      lastOverlayData = { mode: "maps", town: false, game: "poe1", zone: { name: "Smoke Strand", lvl: 81, id: "MapWorldsStrand" }, char: { name: "S", level: 90 }, maps: { current: { name: "Smoke Strand", start: Date.now() - 60000, deaths: 0 }, session: { count: 3, avgMs: 200000, div: 2 } }, trades: [], pages: {} };
      const hudTest = lastOverlayData; // the game log can push its own zone meanwhile; keep sending the test one
      gameWatch._handle(JSON.stringify({ title: "Path of Exile", proc: "PathOfExileSteam", pid: 1, x: 120, y: 90, w: 1280, h: 720, min: false }));
      let txt = "";
      for (let i = 0; i < 30; i++) { await wait(300); if (hudWin && hudWin.isVisible()) { hudWin.webContents.send("overlay:data", hudTest); await wait(200); txt = await js(hudWin.webContents, "document.getElementById('layer').innerText"); if (/Smoke Strand/i.test(txt)) break; } }
      const b = hudWin ? hudWin.getBounds() : null, g = gameRect();
      const sized = !!(b && g && b.x === g.x && b.y === g.y && b.width === g.width && b.height === g.height);
      const panelHidden = !(overlayWin && overlayWin.isVisible());
      gameWatch._handle(JSON.stringify({ title: "Notepad", proc: "notepad", pid: 2, x: 0, y: 0, w: 800, h: 600, min: false })); await wait(400);
      const away = !!(hudWin && hudWin.isVisible());
      gameWatch._handle(JSON.stringify({ title: "Path of Exile", proc: "PathOfExileSteam", pid: 1, x: 120, y: 90, w: 1280, h: 720, min: false })); await wait(400);
      setHudEdit(true); hudWin.webContents.send("hud:editmode", true); await wait(500);
      const editOn = await js(hudWin.webContents, "document.body.classList.contains('edit')");
      setHudEdit(false); hudWin.webContents.send("hud:editmode", false); await wait(300);
      const editOff = !(await js(hudWin.webContents, "document.body.classList.contains('edit')"));
      GAMEWIN = { game: null, active: false, self: false, seen: false, rect: null }; cfg.overlayStyle = wasStyle; toggleOverlay(!!wasVis); applyOverlayVisibility();
      return { ok: /Smoke Strand/i.test(txt) && !/Act steps/.test(txt) && sized && panelHidden && !away && editOn && editOff, info: `text "${txt.replace(/\s+/g, " ").slice(0, 80)}" · bounds ${b ? [b.x, b.y, b.width, b.height].join(",") : "-"} vs game ${g ? [g.x, g.y, g.width, g.height].join(",") : "-"} · panel hidden ${panelHidden} · alt-tab ${away ? "still shown" : "hidden"} · move mode ${editOn}/${editOff}` };
    });
    await run("GGG's look: item pictures and tree art load from GGG's image server; PoE 2 Build Planner file", async () => {
      const w = mainWin.webContents;
      await js(w, "showTab('build');S.gearView='list';renderBuild();true"); await wait(400);
      let art = null;
      for (let i = 0; i < 20; i++) { await wait(500); art = await js(w, "(()=>{const im=[...document.querySelectorAll('#buildGear img.gart, #buildSkills img.gart')];return {n:im.length,ok:im.filter(i=>i.complete&&i.naturalWidth>0).length,rows:document.querySelectorAll('#buildGear .gslot').length,gems:document.querySelectorAll('#buildSkills img.gart').length,port:document.querySelectorAll('#buildchip .cport').length}})()"); if (art.n && art.ok === art.n && art.gems && art.port) break; }
      const tree = await js(w, "(async()=>{showTab('trees');await new Promise(r=>setTimeout(r,800));await tvEnsure();const d=TV.data.skill;TV.scale=0.4;const n=d.nodes.find(x=>x[3]==='n');const c=document.getElementById('tvCanvas');TV.ox=c.clientWidth/2-n[1]*TV.scale;TV.oy=c.clientHeight/2-n[2]*TV.scale;tvDraw();for(let i=0;i<30;i++){await new Promise(r=>setTimeout(r,300));const ok=Object.values(TVART.ok).filter(v=>v===1).length;if(ok>=3)return {sheets:ok,failed:Object.values(TVART.ok).filter(v=>v===-1).length}}return {sheets:Object.values(TVART.ok).filter(v=>v===1).length,failed:Object.values(TVART.ok).filter(v=>v===-1).length}})()");
      // a small PoE 2 build: GGG IDs for passives, skills with supports, a unique and a rare
      const xml = `<PathOfBuilding2><Build level="70" className="Ranger" ascendClassName="Deadeye"/><Tree activeSpec="1"><Spec nodes="4,30,999999999"/></Tree><Skills activeSkillSet="1"><SkillSet id="1"><Skill enabled="true"><Gem gemId="Metadata/Items/Gem/SkillGemAbyssalLivingBomb" nameSpec="Untether" enabled="true"/><Gem gemId="Metadata/Items/Gems/SupportGemConcentratedEffect" nameSpec="Concentrated Effect" enabled="true"/></Skill></SkillSet></Skills><Items activeItemSet="1"><Item id="1">Rarity: UNIQUE\nChoir of the Storm\nAmulet</Item><Item id="2">Rarity: RARE\nDoom Loop\nGold Ring\nItem Level: 80\n+80 to maximum Life\n+30% to Fire Resistance</Item><ItemSet id="1"><Slot name="Amulet" itemId="1"/><Slot name="Ring 1" itemId="2"/></ItemSet></Items></PathOfBuilding2>`;
      const tmp = fs.mkdtempSync(path.join(require("os").tmpdir(), "ec-planner-")); process.env.EC_SMOKE_PLANNER = tmp;
      const bf = await js(w, `(async()=>{await loadScriptOnce('poe2.js','Poe2');const ids=await loadScriptOnce('poe2ids.js','POE2IDS');const r=window.Poe2._test.buildFile(${JSON.stringify(xml)},ids,{name:'Smoke Deadeye'});const s=await DESK.saveBuildPlanner({name:r.file.name,text:JSON.stringify(r.file)});return {r,s}})()`);
      let back = null; try { back = JSON.parse(fs.readFileSync(path.join(tmp, "Smoke Deadeye.build"), "utf8")); } catch (e) {}
      delete process.env.EC_SMOKE_PLANNER;
      const f = back || {};
      // and back: the same file opened on the Build page (1.71)
      const rt = back ? await js(w, `(()=>{const r=window.Poe2._test.planToPob(${JSON.stringify(JSON.stringify(back))},window.POE2IDS);if(!r)return null;const b=parsePob(r.xml.replace(/<(\\/?)PathOfBuilding2\\b/g,"<$1PathOfBuilding"));return {p:r.passives,s:r.skills,u:r.uniques,asc:/ascendClassName="Deadeye"/.test(r.xml),ids:b&&b.specs&&b.specs[0]&&b.specs[0].ids.map(String),bad:window.Poe2._test.planToPob("not json",window.POE2IDS)}})()`) : null;
      const rtOk = !!(rt && rt.p === 2 && rt.s === 1 && rt.u === 1 && rt.asc && rt.ids && rt.ids.join() === "4,30" && rt.bad === null);
      const fileOk = f.ascendancy === "Ranger1" && JSON.stringify(f.passives) === JSON.stringify(["lightning14", "AscendancyRanger1Notable3"]) && f.skills && f.skills[0].support_skills[0] === "Metadata/Items/Gems/SupportGemConcentratedEffect"
        && f.inventory_slots && f.inventory_slots.some((x) => x.inventory_id === "Amulet1" && x.unique_name === "Choir of the Storm") && f.inventory_slots.some((x) => x.inventory_id === "Ring1" && /Gold Ring/.test(x.additional_text)) && bf.r.missing === 1 && rtOk;
      return { ok: art && art.n > 0 && art.ok === art.n && art.gems > 5 && art.port === 2 && tree.sheets >= 3 && !tree.failed && fileOk,
        info: `gear rows ${art && art.rows}, pictures ${art && art.ok}/${art && art.n} (gems ${art && art.gems}), portraits ${art && art.port} · tree sheets ${tree.sheets} loaded, ${tree.failed} failed · build file ${fileOk ? "ok" : JSON.stringify(f).slice(0, 300)}` };
    });
    await run("GGG's pictures: currency icons from GGG's trade data, map art, sockets on the paper doll, ascendancy art", async () => {
      const w = mainWin.webContents;
      const main = await js(w, "(async()=>{showTab('build');S.gearView='doll';renderBuild();await new Promise(r=>setTimeout(r,2500));const m=mapArt('Strand Map');const im=new Image();const ok=await new Promise(r=>{im.onload=()=>r(im.naturalWidth);im.onerror=()=>r(0);im.src=m});S.gearView='list';renderBuild();return {map:ok,socks:document.querySelectorAll('#buildGear .sock').length,asc:!!document.querySelector('#buildSummary .asc-bg')}})()");
      // reload the doll to count sockets while it's shown
      const socks = await js(w, "(async()=>{S.gearView='doll';renderBuild();await new Promise(r=>setTimeout(r,800));const n=document.querySelectorAll('#buildGear .sock').length;S.gearView='list';renderBuild();return n})()");
      let coin = { n: 0 };
      if (priceWin && !priceWin.isDestroyed()) coin = await js(priceWin.webContents, "(async()=>{try{await loadStatic()}catch(e){}const d=document.createElement('div');d.innerHTML=coin('divine')+coin('chaos');document.body.appendChild(d);await new Promise(r=>setTimeout(r,2500));const im=[...d.querySelectorAll('img.coin')];const r={n:im.length,ok:im.filter(i=>i.naturalWidth>0).length};d.remove();return r})()");
      return { ok: main.map > 0 && socks >= 6 && main.asc && coin.n === 2 && coin.ok === 2, info: `map art ${main.map}px · sockets on the doll ${socks} · ascendancy art ${main.asc} · currency icons ${coin.ok}/${coin.n}` };
    });
    await run("game-style tooltips: gems, passives, ascendancy tree, damage breakdown", async () => {
      const w = mainWin.webContents;
      const r = await js(w, `(async()=>{showTab('build');renderBuild();await loadScriptOnce('gemtips.js','GEMTIPS');const sk=currentSkills(viewB());const g=sk.find(x=>x.gems&&x.gems.length);const gt=g?gemTipHtml(g.gems[0],g):'';
        const dmg=document.getElementById('buildDamage');const dmgOk=!!dmg&&/Damage breakdown/.test(dmg.innerHTML);
        showTab('trees');await new Promise(r=>setTimeout(r,2500));const cv=document.getElementById('ascCanvas');
        return {gem:/th GEM/.test(gt)&&/tdesc|tm/.test(gt),gems:Object.keys(GEMTIPS.poe1).length,dmg:dmgOk,asc:!!cv&&cv.width>0,ascN:window.ASCTREE?Object.keys(ASCTREE.asc).length:0}})()`);
      return { ok: r.gem && r.dmg && r.asc && r.ascN > 15, info: `gem tooltip ${r.gem} (${r.gems} gems) · damage card ${r.dmg} · ascendancy tree ${r.asc} (${r.ascN} ascendancies)` };
    });
    await run("GGG's currency exchange: an hour of PoE 1 and PoE 2 markets (public, no sign-in)", async () => {
      const id = (Math.floor(Date.now() / 3600e3) - 3) * 3600;
      const p1 = await ggg.currencyHour(id);
      // an hour when PoE 2 was down (a launch, a patch) has no markets: look further back, up to a day
      let p2 = await ggg.currencyHour(id, "poe2"), back2 = 0;
      while (!(p2.markets || []).length && back2 < 24) { back2 += 3; await wait(1500); p2 = await ggg.currencyHour(id - back2 * 3600, "poe2"); }
      const n1 = (p1.markets || []).length, n2 = (p2.markets || []).length;
      const lgs2 = [...new Set((p2.markets || []).map((m) => m.league))], lg2 = lgs2.slice(0, 4).join(", ") + (lgs2.length > 4 ? ` and ${lgs2.length - 4} more` : "");
      const chal2 = lgs2.filter((l) => !/Standard|Hardcore|Early Access|\(PL\d+\)|SSF|Ruthless/i.test(l));   // the challenge league(s)
      const ex2 = (p2.markets || []).filter((m) => (m.market_pair || String(m.market_id || "").split("|")).includes("Metadata/Items/Currency/CurrencyAddModToRare")).length;
      // the PoE 2 loot filter takes its bases from the PoE 2 build
      const fx = '<PathOfBuilding2><Build level="90" className="Ranger" ascendClassName="Deadeye"/><Items activeItemSet="1"><Item id="1">Rarity: RARE\nDoom Loop\nGold Ring\nItem Level: 80</Item><Item id="2">Rarity: UNIQUE\nWanderlust\nWrapped Sandals</Item><ItemSet id="1"><Slot name="Ring 1" itemId="1"/><Slot name="Boots" itemId="2"/></ItemSet></Items></PathOfBuilding2>';
      const gb = await js(mainWin.webContents, `loadScriptOnce('poe2.js','Poe2').then(P=>JSON.stringify(P._test.goalBases(${JSON.stringify(fx)})))`);
      const gbo = JSON.parse(gb || "{}"), fOk = (gbo.rare || [])[0] === "Gold Ring" && (gbo.unique || [])[0] === "Wrapped Sandals";
      return { ok: n1 > 0 && n2 > 0 && ex2 > 0 && fOk, info: `PoE 2 filter bases ${fOk ? "read" : "WRONG " + gb}${back2 ? ` · PoE 2 had no markets in the newest hours, used ${back2} h earlier` : ""} · PoE 1 ${n1} markets · PoE 2 ${n2} markets (${ex2} against exalted) in ${lg2 || "no leagues"} · PoE 2 challenge league on the exchange: ${chal2.join(", ") || "none"}` };
    });
    await run("easy to find: setup starts with the game, long pages get On this page chips", async () => {
      const r = await js(mainWin.webContents, `(async()=>{const st=wizSteps().map(x=>x[0]).join(',');showTab('maps');await new Promise(r=>setTimeout(r,3200));const n=document.querySelectorAll('#tab-maps nav.secnav.auto button').length;showTab('home');return {st,n}})()`);
      return { ok: /^game,goal/.test(r.st) && r.n >= 4, info: `wizard ${r.st} · ${r.n} chips on Maps` };
    });
    await run("public sources: GGG's news on Steam, NeverSink's filters", async () => {
      const n1 = await steamNews("poe1"), n2 = await steamNews("poe2");
      const g0 = cfg.game, out = [];
      for (const g of ["poe1", "poe2"]) { cfg.game = g; const f = await neverSinkFilter(2); out.push(`${f.game} ${f.name}`); }
      cfg.game = g0;
      return { ok: n1.length > 0 && n2.length > 0 && out.length === 2, info: `news ${n1.length}+${n2.length} (latest: ${(n2[0] || {}).title || "-"}) · filters ${out.join(" / ")}` };
    });
    await run("away alerts: trade whispers go to your own address only when they should", async () => {
      const keep = { url: secretStore.get("pushUrl"), mode: cfg.pushMode, kinds: cfg.pushKinds, min: cfg.pushAwayMin }, realFetch = globalThis.fetch, sent = [];
      globalThis.fetch = async (url, o) => { sent.push({ url: String(url), body: JSON.parse(o.body), redirect: o.redirect }); return { ok: true, status: 200 }; };
      pushSmoke = true;
      try {
        const bad = await new Promise((r) => r(push.targetOf("https://example.com/a/b")));
        secretStore.set("pushUrl", "https://ntfy.sh/ec-smoke-test");
        cfg.pushKinds = { trades: true, whispers: false, alerts: true }; cfg.pushMode = "always";
        notify({ kind: "trades", push: "trades", title: "Trade: SmokeBuyer", body: "Headhunter for 100 divine" }); await wait(300);
        pushMaybe("whispers", "Whisper from Someone", "hi"); await wait(300);
        cfg.pushMode = "away"; cfg.pushAwayMin = 600; await wait(4200);
        notify({ kind: "trades", push: "trades", title: "Trade: NotAway", body: "x" }); await wait(300);
        cfg.pushMode = "off"; notify({ kind: "trades", push: "trades", title: "Trade: Off", body: "x" }); await wait(300);
        const one = sent.length === 1 && sent[0].url === "https://ntfy.sh/" && sent[0].body.topic === "ec-smoke-test" && /SmokeBuyer/.test(sent[0].body.title) && sent[0].redirect === "error";
        return { ok: !bad && one, info: `sent ${sent.length}: ${sent.map((x) => x.body.title).join(", ")} · bad address refused ${!bad}` };
      } finally {
        globalThis.fetch = realFetch; pushSmoke = false; secretStore.set("pushUrl", keep.url || null);
        cfg.pushMode = keep.mode; cfg.pushKinds = keep.kinds; cfg.pushAwayMin = keep.min;
      }
    });
    await run("market movers: rising and falling items from live poe.ninja prices", async () => {
      const r = await js(mainWin.webContents, "loadMarket(true).then(()=>{const a=marketMovers(MKT.P,{}),d=marketMovers(MKT.P,{span:'1d'});return {n:a.count,r:a.risers.length,f:a.fallers.length,d:d.count,top:(a.risers[0]||{}).name,cats:a.cats.length,err:MKT.err,html:(document.getElementById('deskMarket')||{}).innerHTML||''}}).catch(e=>({err:String(e)}))");
      return { ok: !!r && !r.err && r.n > 20 && r.r + r.f > 0 && r.cats > 2 && /Climbing/.test(r.html), info: r ? `${r.n} items, ${r.r} climbing / ${r.f} falling (24 h: ${r.d}), top riser ${r.top}, ${r.cats} categories${r.err ? " · " + r.err : ""}` : "no answer" };
    });
    await run("item info hotkey: the price window shows the item without a trade search", async () => {
      showPrice("Item Class: Rings\r\nRarity: Rare\r\nSmoke Coil\r\nGold Ring\r\n--------\r\nItem Level: 80\r\n--------\r\n+40 to maximum Life\r\n+30% to Fire Resistance\r\n", false, "info");
      let t = "";
      for (let i = 0; i < 60; i++) { await wait(500); t = await js(priceWin.webContents, "document.getElementById('main').innerText+' || '+document.getElementById('foot').textContent"); if (/Price check this/i.test(t)) break; }
      priceWin.hide();
      return { ok: /Price check this/i.test(t) && /Item info/.test(t) && !/Cheapest listed/i.test(t), info: t.replace(/\s+/g, " ").slice(-260) };
    });
    await run("trade history: whisper, buyer joins, Trade accepted is logged as a sale", async () => {
      await js(mainWin.webContents, "S.tradeLog=[];tradeCfg().sound=false;save()");
      const d0 = new Date(), p2 = (n) => String(n).padStart(2, "0");
      const T = `${d0.getFullYear()}/${p2(d0.getMonth() + 1)}/${p2(d0.getDate())} ${p2(d0.getHours())}:${p2(d0.getMinutes())}:0`;
      fs.appendFileSync(cfg.logPath, `${T}1 5 ab [INFO Client 1] @From SmokeBuyer: Hi, I would like to buy your Smoke Ring Gold Ring listed for 7 chaos in Standard (stash tab "S"; position: left 2, top 3)\r\n`);
      await wait(1200);
      fs.appendFileSync(cfg.logPath, `${T}3 6 ab [INFO Client 1] : SmokeBuyer has joined the area.\r\n${T}6 7 ab [INFO Client 1] : Trade accepted.\r\n`);
      let h = "";
      for (let i = 0; i < 20; i++) { await wait(500); h = await js(mainWin.webContents, "JSON.stringify(tradeLog().map(x=>[x.kind,x.item,x.amount,x.currency,x.who]))"); if (/SmokeBuyer/.test(h)) break; }
      const ui = await js(mainWin.webContents, "showTab('trading');renderHistory();$('deskHistory').innerText.slice(0,200)");
      await js(mainWin.webContents, "S.tradeLog=[];save()");
      return { ok: /\["sold","Smoke Ring Gold Ring",7,"chaos","SmokeBuyer"\]/.test(h) && /Trade history/i.test(ui), info: h + " · " + ui.replace(/\s+/g, " ").slice(0, 120) };
    });
    await run("chat scanner: a trade chat line with a keyword is caught", async () => {
      await js(mainWin.webContents, "Object.assign(chatCfg(),{on:true,words:['smoketestword'],ch:{trade:true},overlay:false,notify:false,sound:false,hits:[]});save()");
      fs.appendFileSync(cfg.logPath, "2026/11/22 12:00:09 4 ab [INFO Client 1] $<GLD> SmokeSeller: WTS smoketestword 5 chaos\r\n");
      for (let i = 0; i < 20; i++) { await wait(500); const h = await js(mainWin.webContents, "chatCfg().hits.map(x=>x.name).join()"); if (h === "SmokeSeller") return { info: "caught SmokeSeller" }; }
      return { ok: false, info: "no match arrived" };
    });
    // PoE 2: a line in PoE 2's Client.txt switches the app; then a real PoE 2 price check against GGG and poe.ninja
    await run("PoE 2: its game log switches the app, and a price check uses PoE 2's trade site", async () => {
      const f2 = path.join(app.getPath("userData"), "Client2.txt");
      fs.writeFileSync(f2, "2026/12/03 12:00:00 1 ab [INFO Client 1] Start\r\n");
      cfg.logPath2 = f2; cfg.gameAuto = true; startLog(); await wait(1500);
      fs.appendFileSync(f2, "2026/12/03 12:00:05 2 ab [INFO Client 1] : You have entered Clearfell.\r\n");
      let ui = "";
      for (let i = 0; i < 20 && cfg.game !== "poe2"; i++) await wait(500);
      for (let i = 0; i < 20; i++) { await wait(500); ui = await js(mainWin.webContents, "document.documentElement.dataset.game+'|'+$('brandSub').textContent+'|'+tabBtn('atlas').hidden"); if (/^poe2\|PoE 2 · .+\|true$/.test(ui)) break; }
      if (cfg.game !== "poe2" || !/^poe2\|PoE 2 · .+\|true$/.test(ui)) {
        let lg = ""; try { const r = await http({ url: "https://www.pathofexile.com/api/trade2/data/leagues" }); lg = `leagues ${r.status}: ${JSON.stringify((r.data && r.data.result) || r.data).slice(0, 300)}`; } catch (e) { lg = "leagues error " + e.message; }
        // GGG takes the PoE 2 trade leagues away during a patch (seen at 1.0.1): the switch worked, there's just no league to show
        if (cfg.game === "poe2" && /^poe2\|PoE 2\|true$/.test(ui) && /^leagues 200: \[\]$/.test(lg)) return { ok: true, info: `switched to PoE 2; GGG's trade site lists no PoE 2 leagues right now (patch or maintenance), so the rest of this step is skipped` };
        return { ok: false, info: `game ${cfg.game}, window ${ui}, cfg league ${cfg.league} · ${lg}` };
      }
      // the overlay follows PoE 2's route: Clearfell is Act 1, step 2 (the game writes the area line, then the name)
      fs.appendFileSync(f2, "2026/12/03 12:01:00 3 ab [DEBUG Client 1] Generating level 2 area \"G1_2\" with seed 7\r\n2026/12/03 12:01:01 4 ab [INFO Client 1] : You have entered Clearfell.\r\n");
      let ov = null; for (let i = 0; i < 25; i++) { await wait(400); ov = lastOverlayData; if (ov && ov.game === "poe2" && ov.campaign && ov.campaign.steps.some((x) => x.here)) break; }
      const ovOk = !!(ov && ov.mode === "campaign" && ov.campaign && ov.campaign.act === 1 && (ov.campaign.steps || []).some((s) => s.here && /Clearfell/.test(s.text)));
      if (!ovOk) { setGame("poe1", "smoke"); return { ok: false, info: "overlay in PoE 2: zone " + JSON.stringify(ov && ov.zone) + " · " + JSON.stringify(ov && { mode: ov.mode, act: ov.campaign && ov.campaign.act, here: ov.campaign && ov.campaign.steps.map((x) => x.here) }) }; }
      const ring = "Item Class: Rings\r\nRarity: Rare\r\nSmoke Knuckle\r\nGold Ring\r\n--------\r\nItem Level: 80\r\n--------\r\n+14% to [Resistances|Lightning Resistance]\r\n+19 to [Intelligence|Intelligence]\r\n";
      showPrice(ring);
      let out = "";
      const readOut = async () => { for (let i = 0; i < 60; i++) { await wait(1000); out = await js(priceWin.webContents, "document.getElementById('main').innerText+' || '+document.getElementById('foot').textContent"); if (/Cheapest listed|No listings|No matches|rate-limit|failed/i.test(out)) break; } };
      await readOut();
      // back-to-back test runs can meet GGG's rate limit: wait as told, then search once more
      if (/rate-limit/i.test(out)) { const sec = +((out.match(/again in (\d+)s/) || [])[1] || 30); await wait((sec + 3) * 1000); await js(priceWin.webContents, "document.getElementById('again')&&document.getElementById('again').click()"); await readOut(); }
      // 1.75: the price has a range, a confidence and an asking price; a verdict line; the loot filter line; What sets the price
      await wait(1500);
      let smart = await js(priceWin.webContents, "({listed:/Cheapest listed/i.test(document.getElementById('main').innerText),conf:!!document.querySelector('.pill.conf'),ask:/Ask .+ quick/i.test(document.getElementById('main').innerText),verdict:(document.querySelector('.verdict')||{}).className||'',flt:(document.querySelector('.flt')||{}).textContent||'',drv:!!document.getElementById('drivers')})");
      if (smart && smart.drv) {
        await js(priceWin.webContents, "document.getElementById('drivers').click()");
        for (let i = 0; i < 50; i++) { await wait(1000); const d = await js(priceWin.webContents, "DRV&&{busy:DRV.busy,rows:DRV.rows.length,errs:DRV.rows.filter(r=>r.err).map(r=>r.err)}"); smart.drvRun = d; if (d && !d.busy) break; }
      }
      const smartOk = !!smart && (!smart.listed || (smart.conf && smart.ask && /verdict (sell|vendor|wear)/.test(smart.verdict))) && /Loot filter/.test(smart.flt) && (!smart.drvRun || smart.drvRun.rows >= 1);
      if (!smartOk) { setGame("poe1", "smoke"); return { ok: false, info: "smarter price check: " + JSON.stringify(smart).slice(0, 400) }; }
      // currency: the live bulk exchange (ratio, stock, sellers)
      showPrice("Item Class: Stackable Currency\r\nRarity: Currency\r\nOrb of Alchemy\r\n--------\r\nStack Size: 10/20\r\n--------\r\n");
      let bulk = "";
      for (let i = 0; i < 40; i++) { await wait(1000); bulk = await js(priceWin.webContents, "document.getElementById('main').innerText"); if (/Best ratio|Nobody online|doesn't list|failed|rate-limiting|needs you signed in/i.test(bulk)) break; }
      // since Dec 29 2026 GGG's bulk exchange API needs a trade-site sign-in: the window has to say so and point to the site
      const bulkAuth = /needs you signed in/i.test(bulk) && /Open bulk exchange/i.test(bulk);
      if (!/Best ratio/i.test(bulk) && !bulkAuth) {
        // what the trade site actually answers, for both address forms and both status options
        const lgE = encodeURIComponent(cfg.league || "Standard"), dbg = [];
        for (const u of [`https://www.pathofexile.com/api/trade2/exchange/poe2/${lgE}`, `https://www.pathofexile.com/api/trade2/exchange/${lgE}`]) {
          for (const st of ["online", "any"]) {
            try { const r = await http({ url: u, method: "POST", body: { engine: "new", query: { status: { option: st }, have: ["exalted"], want: ["alch"] }, sort: { have: "asc" } } });
              const res = r.data && r.data.result; const first = res && (Array.isArray(res) ? res[0] : res[Object.keys(res)[0]]);
              dbg.push(`${u.includes("/poe2/") ? "poe2/" : "-"} ${st}: ${r.status} total ${r.data && r.data.total} keys ${r.data ? Object.keys(r.data).join(",") : "-"} first ${JSON.stringify(first || (r.data && r.data.error) || null).slice(0, 260)}`);
            } catch (err) { dbg.push(err.message); }
            await wait(2500);
          }
        }
        setGame("poe1", "smoke"); return { ok: false, info: "bulk exchange: " + bulk.replace(/\s+/g, " ").slice(0, 200) + " || " + dbg.join(" || ") };
      }
      const back = setGame("poe1", "smoke"); await wait(800);
      // a brand-new league (launch day) can have nothing listed yet: the search still has to reach PoE 2's trade site
      const fresh = /No listings|No matches/i.test(out) && /PoE2 · League/.test(out);
      const ok2 = fresh || (/Cheapest listed/i.test(out) && / ex\b/.test(out) && /exalted/i.test(out) && /PoE2 · League/.test(out));
      return { ok: ok2 && back && cfg.game === "poe1", info: `${ui} · overlay: Act 1 route, here at Clearfell${fresh ? " · NOTE: nothing listed yet in this league" : ""} · back to ${cfg.game} · 1.75: ${JSON.stringify(smart).slice(0, 300)} · price window: ${out.replace(/\s+/g, " ").slice(-700)} · bulk: ${bulkAuth ? "NOTE: GGG's bulk exchange needs a trade-site sign-in now; the window says so · " : ""}${(bulk.match(/Best ratio[\s\S]{0,40}/) || [""])[0].replace(/\s+/g, " ")}` };
    });
    // Windows media controls ("now playing"): must answer; nothing playing is fine
    await run("Windows media bridge answers", async () => {
      const r = await Promise.race([mediaBridge.now(), wait(25e3).then(() => ({ error: "no answer in 25 s" }))]);
      if (r && r.error && /doesn't offer/.test(r.error)) { rep.warnings.push("This Windows build has no media controls: " + r.error); return { info: r.error }; }
      return { ok: !(r && r.error), info: JSON.stringify(r) };
    });
    await run("text size: the overlay and price check follow their own settings", async () => {
      await js(mainWin.webContents, "UI.overlayScale=150;UI.scale=125;save();applyA11y();pushScale()");
      let o, p, m;
      for (let i = 0; i < 30; i++) {
        await wait(400);
        // the windows pick the sizes up from the shared settings (a "storage" event); if one was still loading when
        // that event fired, have it read the settings again, as it does whenever it opens
        if (i && i % 5 === 0) for (const wc of [overlayWin.webContents, priceWin.webContents]) { if (wc.isLoading()) await new Promise((r) => { wc.once("did-finish-load", r); setTimeout(r, 3000); }); await js(wc, "window.__applyA11y&&window.__applyA11y()"); }
        o = await js(overlayWin.webContents, "document.documentElement.style.zoom"); p = await js(priceWin.webContents, "document.documentElement.style.zoom"); m = await js(mainWin.webContents, "document.documentElement.style.zoom"); if (o === "1.5" && p === "1.25" && m === "1.25") break; }
      const zf = mainWin.webContents.getZoomFactor();
      await js(mainWin.webContents, "UI.overlayScale=100;UI.scale=100;save();applyA11y();pushScale()");
      return { ok: o === "1.5" && p === "1.25" && m === "1.25" && Math.abs(zf - 1) < 0.01, info: `main ${m}, price ${p}, overlay ${o}, Electron zoom ${zf}` };
    });
    await run("characters: a second character keeps its own progress", async () => {
      await js(mainWin.webContents, "S.campAct=7;S.logChar='SmokeMain';save();ensureChars();newChar('SmokeAlt')");
      await new Promise((r) => mainWin.webContents.once("did-finish-load", r)); await wait(1500);
      const alt = await js(mainWin.webContents, "({act:S.campAct||1,active:activeChar().name})");
      await js(mainWin.webContents, "S.campAct=3;save();switchChar(charList().list.find(x=>x.name!=='SmokeAlt').id)");
      await new Promise((r) => mainWin.webContents.once("did-finish-load", r)); await wait(1500);
      const main = await js(mainWin.webContents, "({act:S.campAct,active:activeChar().name,n:charList().list.length})");
      return { ok: alt.active === "SmokeAlt" && alt.act === 1 && main.act === 7 && main.n === 2, info: JSON.stringify({ alt, main }) };
    });
    await run("stash grid: highlight shows, line-up mode cancels back to where it was", async () => {
      stashHighlight({ left: 3, top: 2, w: 1, h: 1, quad: false, item: "Smoke test", price: "1 chaos", buyer: "", seconds: 5 }); await wait(1500);
      const shown = !!stashWin && stashWin.isVisible() && !stashWin.webContents.isCrashed() && /stash\.html$/.test(stashWin.webContents.getURL());
      const cells = await js(stashWin.webContents, "document.querySelectorAll('.cell').length");
      const before = JSON.stringify(stashWin.getBounds()); stashCalibrate(); await wait(500);
      stashWin.setBounds({ ...stashWin.getBounds(), x: stashWin.getBounds().x + 40 }); stashEndCal(false); await wait(300);
      const after = JSON.stringify(stashWin.getBounds());
      return { ok: shown && cells === 1 && before === after && !stashWin.isVisible(), info: `shown ${shown}, cells ${cells}, bounds kept ${before === after}` };
    });
    await run("phone screen: refuses without the key, serves with it", async () => {
      cfg.phoneEnabled = true; cfg.phonePort = 47790; startPhone(); await wait(1000);
      const get = (p) => new Promise((resolve) => { httpLib.get({ host: "127.0.0.1", port: 47790, path: p }, (r) => { let b = ""; r.on("data", (c) => (b += c)); r.on("end", () => resolve({ code: r.statusCode, body: b })); }).on("error", (e) => resolve({ code: 0, body: e.message })); });
      const no = await get("/data?k=wrong"), page = await get("/?k=" + cfg.phoneKey), data = await get("/data?k=" + cfg.phoneKey), st = phoneStatus();
      cfg.phoneEnabled = false; startPhone();
      const ok = no.code === 403 && page.code === 200 && /Exile Companion/.test(page.body) && data.code === 200 && JSON.parse(data.body).overlay && /^<svg/.test(st.qr || "<svg");
      return { ok, info: `no key ${no.code}, page ${page.code}, data ${data.code}, addresses ${st.urls.length}` };
    });
    await run("Twitch: chat connection opens (anonymous, read-only)", async () => {
      if (typeof WebSocket !== "function") return { ok: false, info: "no WebSocket" };
      const r = await new Promise((resolve) => {
        const ws = new WebSocket("wss://irc-ws.chat.twitch.tv:443"); const to = setTimeout(() => { try { ws.close(); } catch (e) { /* ignore */ } resolve("timeout"); }, 15000);
        ws.onopen = () => { ws.send("NICK justinfan" + Math.floor(10000 + Math.random() * 80000)); };
        ws.onmessage = (ev) => { const m = twitchLib.parseIrc(String(ev.data).split("\r\n")[0]); if (m.command === "001") { clearTimeout(to); ws.close(); resolve("welcome"); } };
        ws.onerror = () => { clearTimeout(to); resolve("error"); };
      });
      return { ok: r === "welcome", info: r };
    });
    await run("Twitch: the client ID can start a sign-in (code only, nothing approved)", async () => {
      if (!twitchClient()) return { ok: false, info: "no client ID" };
      const r = await twitchForm("https://id.twitch.tv/oauth2/device", { client_id: twitchClient(), scopes: "chat:read chat:edit" });
      return { ok: r.status === 200 && !!(r.data && r.data.user_code && r.data.device_code), info: r.status === 200 ? "Twitch gave a sign-in code" : `${r.status} ${(r.data && r.data.message) || ""}` };
    });
    await run("Path of Building numbers: compares a ring against the example build", async () => {
      if (!pobAvailable("poe1")) return { ok: false, info: "the Path of Building helper isn't in this build" };
      if (!process.env.EC_SMOKE_POB) return { info: "skipped (no Path of Building on this machine)" };
      cfg.pobPath = process.env.EC_SMOKE_POB; cfg.pobEnabled = true;
      PB.poe1.xml = await js(mainWin.webContents, "EXAMPLE_XML");
      const ring = "Item Class: Rings\nRarity: Rare\nTest Ring\nTwo-Stone Ring\n--------\nItem Level: 84\n--------\n+16% to Fire and Cold Resistances (implicit)\n--------\n+80 to maximum Life\n+45% to Lightning Resistance\n+35% to Cold Resistance\n";
      const t0 = Date.now(), r = await pobCompare(ring, null, "poe1"), first = Date.now() - t0;
      const t1 = Date.now(), r2 = await pobCompare(ring, null, "poe1"), second = Date.now() - t1;
      // a trade-site item (JSON) converted by the upgrade finder must read the same way
      const tradeText = await js(mainWin.webContents, "loadScriptOnce('upgrades.js','Upgrades').then(()=>Upgrades._test.apiItemText({frameType:2,name:'Smoke Loop',typeLine:'Two-Stone Ring',ilvl:84,implicitMods:['+16% to Fire and Cold Resistances'],explicitMods:['+80 to maximum Life','+45% to Lightning Resistance','+35% to Cold Resistance']},'Ring 1'))");
      const r3 = await pobCompare(tradeText, ["Ring 1"], "poe1");
      const tg = Date.now(), g = await pobGems(), gms = Date.now() - tg;
      rep.pobGems = g && g.ok ? { skill: g.skill, current: g.current, levelUp: g.levelUp, replace: g.replace, top: (g.candidates || []).slice(0, 5), tried: g.tried, ms: gms, restored: Math.abs((g.check || 0) - (g.base || 0)) < 0.01 } : g;
      const tp = Date.now(), pw = await pobPower(), pms = Date.now() - tp;
      if (!pw || !pw.ok || !(pw.nodes || []).length) step("Path of Building node power", false, JSON.stringify(pw).slice(0, 300));
      else { const best = pw.nodes.slice().sort((x, y) => y.dps - x.dps)[0]; step("Path of Building node power", true, `${pw.nodes.length} of ${pw.tried} reachable notables and keystones in ${pms} ms; best DPS node ${best.id} ${((best.dps / (pw.now.dps || 1) - 1) * 100).toFixed(1)}% (${best.dist} points)`); }
      pobStop("poe1");
      const b = r.ok && r.summary && r.summary.best, b3 = r3.ok && r3.summary && r3.summary.best;
      const same = b3 && Math.abs((b3.d.life || 0) - ((r.summary.all.find((x) => x.slot === "Ring 1") || {}).d || {}).life) < 0.5;
      const gOk = rep.pobGems && rep.pobGems.current && rep.pobGems.restored;
      if (!gOk) step("Path of Building gem comparison", false, JSON.stringify(rep.pobGems).slice(0, 300));
      else step("Path of Building gem comparison", true, `${rep.pobGems.skill}: ${rep.pobGems.current.length} supports valued, ${rep.pobGems.tried || 0} replacements tried in ${rep.pobGems.ms} ms; best ${(rep.pobGems.top[0] || {}).name || "–"} ${(((rep.pobGems.top[0] || {}).gain) || 0).toFixed(1)}%; build restored`);
      return { ok: !!b && r2.ok && /^Ring [12]$/.test(b.slot) && !!same, info: b ? `${b.slot}: DPS ${b.dpsPct.toFixed(1)}%, life ${Math.round(b.d.life)}, EHP ${b.ehpPct.toFixed(1)}% · first ${first} ms, then ${second} ms · trade item ${same ? "reads the same" : "DIFFERS: " + JSON.stringify(r3).slice(0, 160)}` : JSON.stringify(r).slice(0, 200) };
    });
    await run("Path of Building for PoE 2: a new build, its numbers, and a ring compared against it", async () => {
      if (!pobAvailable("poe2")) return { ok: false, info: "the PoE 2 helper files aren't in this build" };
      if (!process.env.EC_SMOKE_POB2) return { info: "skipped (no Path of Building for PoE 2 on this machine)" };
      cfg.pob2Path = process.env.EC_SMOKE_POB2; cfg.pobEnabled = true;
      const found = pobDir("poe2"); if (!found) return { ok: false, info: "not recognised as Path of Building for PoE 2: " + process.env.EC_SMOKE_POB2 };
      const r0 = pobGetRunner("poe2");
      const t0 = Date.now(), bl = await r0.request({ op: "blank" }, 120000), tb = Date.now() - t0;
      if (!bl.ok || !/<PathOfBuilding2/.test(bl.xml || "")) { pobStop("poe2"); return { ok: false, info: "blank build: " + (bl.error || "no XML").slice(0, 300) }; }
      // the build goes in the way the PoE 2 build page sends it
      await js(mainWin.webContents, `store.set("xml.poe2",${JSON.stringify(bl.xml)});loadScriptOnce("poe2.js","Poe2").then(P=>P.push())`); await wait(800);
      if (PB.poe2.xml !== bl.xml) { pobStop("poe2"); return { ok: false, info: "the build page didn't hand the build over" }; }
      const stats = await js(mainWin.webContents, `DESK.pobStats("poe2")`);
      const ring = "Item Class: Rings\nRarity: Rare\nSmoke Loop\nGold Ring\n--------\nItem Level: 80\n--------\n+80 to maximum Life\n+30% to Fire Resistance\n";
      const t1 = Date.now(), r = await pobCompare(ring, null, "poe2"), tc = Date.now() - t1;
      // a trade-site item (PoE 2 JSON with [Tag|Text] markup) converted by the upgrade finder
      const tradeText = await js(mainWin.webContents, `Poe2._test.apiItemText({frameType:2,rarity:"Rare",name:"Smoke Loop",typeLine:"Gold Ring",ilvl:80,explicitMods:[{description:"+80 to maximum [Life|Life]"},{description:"+30% to [Resistances|Fire Resistance]"}]},"Ring 1")`);
      const r3 = await pobCompare(tradeText, ["Ring 1"], "poe2");
      // passive power (1.72): Path of Building for PoE 2 rates the notables within reach of the class start
      const tp = Date.now(), pw = await pobPower("poe2"), tpw = Date.now() - tp;
      const powOk = !!(pw && pw.ok && pw.tried > 0 && Array.isArray(pw.nodes) && pw.nodes.length > 0);
      if (!powOk) { pobStop("poe2"); return { ok: false, info: "passive power: " + JSON.stringify(pw).slice(0, 300) }; }
      // the upgrade finder's real search on PoE 2's trade site, and Path of Building reading what came back
      setGame("poe2", "smoke"); await wait(3000);
      const up = await js(mainWin.webContents, `Poe2._test.search("Ring 1",20,null).then(r=>({ok:true,total:r.sr.data.total,ids:r.ids,n:r.list.length,text:r.list[0]?Poe2._test.apiItemText(r.list[0].item,"Ring 1"):""})).catch(e=>({ok:false,error:String(e.message||e)}))`);
      const r4 = up && up.text ? await pobCompare(up.text, ["Ring 1"], "poe2") : null;
      setGame("poe1", "smoke"); await wait(800);
      pobStop("poe2");
      const empty = up && up.ok && up.total === 0;   // a brand-new league can have no rings listed yet
      if (!up || !up.ok || (!empty && (!up.n || !(r4 && r4.ok)))) return { ok: false, info: "upgrade search: " + JSON.stringify(up).slice(0, 400) + " · PoB: " + JSON.stringify(r4).slice(0, 200) };
      const b = r.ok && r.summary && r.summary.best, b3 = r3.ok && r3.summary && r3.summary.best;
      const same = b && b3 && Math.abs((b3.d.life || 0) - ((r.summary.all.find((x) => x.slot === "Ring 1") || {}).d || {}).life) < 0.5;
      return { ok: !!b && b.d.life > 0 && b.d.fire > 0 && !!(stats && stats.ok) && !!same,
        info: `power: ${pw.nodes.length} of ${pw.tried} notables rated in ${tpw} ms · ` + (empty ? "NOTE: no rings listed yet in this league, so the trade-item compare was skipped · " : "") + (b ? `${b.slot}: life +${Math.round(b.d.life)}, fire +${Math.round(b.d.fire)}%, EHP ${b.ehpPct.toFixed(1)}% · blank build ${tb} ms, compare ${tc} ms · stats ${stats && stats.ok ? `${stats.class || "?"} level ${stats.level} life ${Math.round(stats.now.life)}` : JSON.stringify(stats).slice(0, 120)} · trade item ${same ? "reads the same" : "DIFFERS: " + JSON.stringify(r3).slice(0, 200)} · upgrade search: ${up.total} rings, top one ${r4 && r4.summary && r4.summary.best ? `life ${Math.round(r4.summary.best.d.life)}, EHP ${r4.summary.best.ehpPct.toFixed(1)}%` : "no change"}` : JSON.stringify(r).slice(0, 300)) };
    });
    await run("safe-mode state answers", () => ({ info: JSON.stringify({ safe: SAFE }) }));
  } catch (e) { step("test run", false, (e && e.stack) || e); }
  clearTimeout(guard);
  finish(0);
}

/* ---------------- app lifecycle ---------------- */
if (!app.requestSingleInstanceLock()) { app.quit(); }
else {
  app.on("second-instance", () => { if (mainWin) { if (mainWin.isMinimized()) mainWin.restore(); mainWin.focus(); } });
  if (process.platform === "win32") app.setAppUserModelId("app.exilecompanion.desktop");
  // safe mode: asked for (--safe-mode), or the last two starts never finished (crash or freeze while starting).
  // It turns off the overlay, price window, hotkeys, media, Discord, streaming and graphics acceleration.
  GUARD = startupGuard(path.join(app.getPath("userData"), "starting.json"));
  SAFE = process.argv.includes("--safe-mode") ? "asked" : GUARD.unsafe ? "crashed" : "";
  if (SAFE) app.disableHardwareAcceleration();
  LOG.info("app", `Exile Companion ${VERSION} starting · Electron ${process.versions.electron} · ${os.type()} ${os.release()}${SAFE ? ` · SAFE MODE (${SAFE === "asked" ? "asked for" : `last ${GUARD.fails} starts didn't finish`})` : ""}`);
  app.whenReady().then(async () => {
    T_READY = Date.now();
    loadCfg();
    await loadSecrets();
    const { session } = require("electron");
    // deny camera, microphone, location, etc. for every page
    session.defaultSession.setPermissionRequestHandler((wc, permission, cb) => cb(false));
    session.defaultSession.setPermissionCheckHandler(() => false);
    ggg = new GGG({ store: secretStore, userAgent: gggUA, openExternal: (u) => shell.openExternal(u) });
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      { label: "App", submenu: [{ role: "reload" }, { role: "toggleDevTools" }, { type: "separator" }, { role: "quit" }] },
      ...(overlaysOff() ? [] : [{ label: "Overlay", submenu: [
        { label: "Show / hide", click: () => toggleOverlay() },
        { label: "Click mode on / off", click: () => setOverlayInteractive(!overlayInteractive) },
        { label: "Reset position", click: () => { cfg.overlayBounds = null; saveCfg(); overlayWin && overlayWin.setBounds(defaultOverlayBounds()); } },
      ] }]),
    ]));
    try { fs.rmSync(path.join(app.getPath("userData"), "cheatsheets", ".trash"), { recursive: true, force: true }); } catch (e) { /* ignore */ }
    createSplash();
    createMain();
    if (!SAFE) {
      if (!overlaysOff()) createOverlay();
      createPrice();
      registerHotkeys();
      if (process.platform === "win32") gameWatch.start();
      startClipboardWatch();
      setTimeout(pollNow, 5000);
    }
    mainWin.webContents.once("did-finish-load", () => {
      LOG.info("startup", `ready in ${T_READY - T0} ms, main page loaded in ${Date.now() - T0} ms`);
      setTimeout(() => GUARD.started(), 10000);
      if (SMOKE) { runSmoke(); return; }
      startLog();
      setupUpdater();   // kept in safe mode so a fix can still arrive
      if (SAFE) return;
      detectLeague().then((l) => sendMain("league", l));
      setInterval(() => { detectLeague().then((l) => l && sendMain("league", l)).catch(() => {}); }, 6 * 3600e3);
      startDiscord(); startStream(); startPhone(); twitchConnect();
    });
  });
  app.on("will-quit", () => { LOG.info("app", "quit"); if (GUARD) GUARD.started(); /* a normal quit (or an update restart) is not a failed start */ globalShortcut.unregisterAll(); clearInterval(clipTimer); for (const t of Object.values(tails)) t.stop(); if (discord) discord.close(); if (streamServer) streamServer.close(); if (phoneServer) phoneServer.close(); twitchClose(); if (PB) { pobStop("poe1"); pobStop("poe2"); } });
  app.on("window-all-closed", () => app.quit());
}
