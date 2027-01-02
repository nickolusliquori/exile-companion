// Repository checks: script syntax, Content-Security-Policy in every page, log parser behaviour.
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");

const root = path.join(__dirname, "..");
let failures = 0;
const pending = [];
const fail = (msg) => { console.error("✗ " + msg); failures++; };
const ok = (msg) => console.log("✓ " + msg);

for (const f of ["main.js", "preload.js", "lib/logtail.js", "lib/ggg.js", "lib/discord.js", "lib/clip.js", "lib/diag.js", "lib/files.js", "lib/webhosts.js", "lib/crashlog.js", "lib/qr.js", "lib/twitch.js", "lib/pob.js"]) {
  try { new vm.Script(fs.readFileSync(path.join(root, f), "utf8"), { filename: f }); ok(`${f} parses`); }
  catch (e) { fail(`${f}: ${e.message}`); }
}

const appDir = path.join(root, "app");
// index.html with its split-out scripts and styles put back in place, for checks that read the main window's code
const readIndex = () => fs.readFileSync(path.join(appDir, "index.html"), "utf8")
  .replace(/<script src="(js\/[\w.-]+\.js)"><\/script>/g, (m, f) => "<script>\n" + fs.readFileSync(path.join(appDir, f), "utf8") + "\n</script>")
  .replace(/<link rel="stylesheet" href="(css\/[\w.-]+\.css)">/g, (m, f) => "<style>\n" + fs.readFileSync(path.join(appDir, f), "utf8") + "\n</style>");
for (const f of fs.readdirSync(appDir).filter((x) => x.endsWith(".html"))) {
  const html = fs.readFileSync(path.join(appDir, f), "utf8");
  if (!/http-equiv="Content-Security-Policy"/.test(html)) fail(`${f}: missing Content-Security-Policy`);
  const re = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g;
  let m, i = 0;
  while ((m = re.exec(html))) {
    try { new vm.Script(m[1], { filename: `${f}#script${i}` }); } catch (e) { fail(`${f} script ${i}: ${e.message}`); }
    i++;
  }
  ok(`${f}: ${i} inline script(s) parse, CSP present`);
}
for (const f of fs.readdirSync(path.join(appDir, "js")).filter((x) => x.endsWith(".js"))) {
  try { const src = fs.readFileSync(path.join(appDir, "js", f), "utf8"); new vm.Script(src, { filename: "js/" + f }); assert(/^(\/\/[^\n]*\n)*"use strict";/.test(src), "starts with use strict"); ok(`app/js/${f} parses`); }
  catch (e) { fail(`app/js/${f}: ${e.message}`); }
}
{ // index.html loads every split script, in order, and nothing else is left over
  const h = fs.readFileSync(path.join(appDir, "index.html"), "utf8"), tags = [...h.matchAll(/<script src="js\/([\w.-]+)"><\/script>/g)].map((m) => m[1]);
  const files = fs.readdirSync(path.join(appDir, "js")).filter((x) => x.endsWith(".js")).sort();
  if (JSON.stringify(tags) !== JSON.stringify(files)) fail("index.html script tags don't match app/js: " + tags.join(",") + " vs " + files.join(","));
  else ok(`index.html loads all ${files.length} main-window scripts in order`);
}
for (const f of fs.readdirSync(appDir).filter((x) => x.endsWith(".js"))) {
  try { new vm.Script(fs.readFileSync(path.join(appDir, f), "utf8"), { filename: f }); ok(`app/${f} parses`); }
  catch (e) { fail(`app/${f}: ${e.message}`); }
}

// chat lines: channels, guild tags, and debug lines that only look like chat
try {
  const { parseEvents } = require(path.join(root, "lib", "logtail.js"));
  const T = "2026/11/22 12:00:00 1 ab ";
  const ev = parseEvents([
    T + "[INFO Client 9] $<GLD> Seller_1: WTS Mageblood 150 div",
    T + "[INFO Client 9] #Talker: anyone doing carries?",
    T + "[INFO Client 9] %Partyguy: ready",
    T + "[INFO Client 9] &Guildie: gz",
    T + "[INFO Client 9] LocalDude: hi",
    T + "[INFO Client 9] @From <ABC> Buyer: Hi, I would like to buy your Headhunter Leather Belt listed for 100 divine in Standard",
    T + "[INFO Client 9] : You have entered Hideout.",
    T + "[INFO Client 9] : AFK mode is now ON.",
    T + "[INFO Client 9] Connecting to instance server at 1.2.3.4:6112",
    T + "[DEBUG Client 9] Something: not chat",
    T + "[INFO Client 9] Got Instance Details from login server",
  ].join("\n"));
  const chats = ev.filter((e) => e.type === "chat");
  assert.strictEqual(chats.map((c) => c.ch + ":" + c.name).join(","), "trade:Seller_1,global:Talker,party:Partyguy,guild:Guildie,local:LocalDude", "chat channels: " + JSON.stringify(chats));
  assert.strictEqual(chats[0].text, "WTS Mageblood 150 div");
  assert(ev.some((e) => e.type === "whisper" && e.name === "Buyer") && ev.some((e) => e.type === "system"), "whispers and system lines unchanged");
  // "You have entered …" names the area (PoE 2's area IDs aren't in the app's table, so this is where the name comes from)
  assert(ev.some((e) => e.type === "scene" && e.name === "Hideout") && !ev.some((e) => e.type === "system" && /You have entered/.test(e.text)), "the area name arrives as a scene line");
  const td = parseEvents([T + "[INFO Client 9] : Trade accepted.", T + "[INFO Client 9] : Trade cancelled.", T + "[INFO Client 9] : Buyer has joined the area."].join("\n"));
  assert(td[0].type === "tradeDone" && td[1].type === "tradeCancel" && td[2].type === "join", "trade window results: " + JSON.stringify(td));
  // trade history: a sale is the buyer who joined, then Trade accepted; a purchase follows a seller you met
  const d6 = fs.readFileSync(path.join(root, "app", "js", "06-desktop.js"), "utf8");
  assert(/function onTradeAccepted\(at\)/.test(d6) && /e\.type==="tradeDone"/.test(d6) && /function watchTick\(\)/.test(d6) && /setInterval\(watchTick,45e3\)/.test(d6), "trade history and search watch are wired");
  assert(/tradeWait\(url\)[^;]*;if\(w>2000\)return/.test(d6), "search watch waits for room under the rate limit");
  ok("chat lines: trade, global, party, guild and local chat; debug lines aren't chat; trade accepted/cancelled");
} catch (e) { fail("chat lines: " + e.message); }

try {
  const { parseEvents, parseTrade } = require(path.join(root, "lib", "logtail.js"));
  const ev = parseEvents([
    '2026/11/20 20:00:00 1 a [DEBUG Client 1] Generating level 79 area "MapWorldsDig" with seed 9',
    "2026/11/20 20:00:05 1 a [INFO Client 1] : Zap (Deadeye) is now level 85",
    "2026/11/20 20:00:06 1 a [INFO Client 1] : Zap has been slain.",
    '2026/11/20 20:00:07 1 a [INFO Client 1] @From Buyer: Hi, I would like to buy your Hyrri\'s Ire Zodiac Leather listed for 95 chaos in Covens of Umbra (stash tab "~price"; position: left 3, top 7)',
    "2026/11/20 20:00:08 1 a [INFO Client 1] : You have died 12 times.",
  ].join("\n"));
  assert.deepStrictEqual(ev.map((e) => e.type), ["zone", "level", "death", "whisper", "system"]);
  assert.strictEqual(ev[0].id, "MapWorldsDig");
  assert.strictEqual(ev[1].level, 85);
  assert.strictEqual(ev[3].trade.amount, "95");
  assert.strictEqual(ev[3].trade.left, 3);
  assert.ok(parseTrade("Hi, I'd like to buy your 10 Divine Orb for my 1800 Chaos Orb in Covens of Umbra.").bulk);
  ok("log parser tests pass");
} catch (e) { fail("log parser: " + e.message); }

try {
  const { createClipWatcher } = require(path.join(root, "lib", "clip.js"));
  const item = "Item Class: Rings\r\nRarity: Rare\r\nDread Spiral\r\nVermillion Ring\r\n--------\r\nItem Level: 84";
  const isItem = (t) => /^Item Class: /m.test(t) && /^Rarity: /m.test(t);
  // Electron 33 returns text unchanged; Electron 44+ may turn \r\n into \n and drop a trailing break
  const models = { "as-is": (s) => s, normalising: (s) => s.replace(/\r\n/g, "\n").replace(/\n+$/, "") };
  pending.push((async () => {
    for (const [name, readBack] of Object.entries(models)) {
      for (const copied of [item, item + "\r\n"]) {
        let board = "", shown = 0;
        const w = createClipWatcher({ read: async () => readBack(board), write: async (t) => { board = t; }, isItem, onItem: () => shown++ });
        await w.prime();
        for (let i = 0; i < 4; i++) {
          board = copied;                       // the game's Ctrl+C
          for (let k = 0; k < 3; k++) await w.poll();
        }
        assert.strictEqual(shown, 4, `${name}: expected 4 price checks for 4 copies, got ${shown}`);
        board = "some chat text"; await w.poll();
        w.expect("search text"); board = "search text";
        assert.strictEqual(await w.poll(), false, "app's own copy must not trigger");
      }
    }
    ok("repeat price checks work with both clipboard behaviours");
  })().catch((e) => fail("clip: " + e.message)));
} catch (e) { fail("clip: " + e.message); }

// problem reports must never leak secrets or the Windows user name
try {
  const { redact, sanitizeCfg } = require(path.join(root, "lib", "diag.js"));
  const ctx = { home: "C:\\Users\\Nick", user: "Nick" };
  const sample = "Error at C:\\Users\\Nick\\AppData\\x.js; POESESSID=0123456789abcdef0123456789abcdef; Bearer abcdefghijkl123; mail nick@example.com; /home/nick/file";
  const r = redact(sample, ctx);
  for (const bad of ["Nick", "0123456789abcdef0123456789abcdef", "abcdefghijkl123", "nick@example.com", "/home/nick"]) if (r.includes(bad)) throw new Error("leaked " + bad + " in: " + r);
  const c = sanitizeCfg({ accountName: "Nick#1234", contact: "nick@example.com", logPath: "C:\\Users\\Nick\\Client.txt", priceOnCopy: true, poesessid: "x" }, ctx);
  if (c.accountName || c.contact || c.poesessid || /Nick/.test(JSON.stringify(c))) throw new Error("sanitizeCfg leaked: " + JSON.stringify(c));
  ok("problem reports redact secrets and user names");
} catch (e) { fail("diag: " + e.message); }

// craft lab engine: spawn weights, tiers, fossils and odds look sane on a known base
try {
  const ctx = { console, performance, Math, setTimeout, S: {}, save() {}, toast() {}, emptyBox: (m) => m, $: () => null, NINJA: null, DESK: null };
  ctx.window = ctx; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(appDir, "craftdata.js"), "utf8"), ctx);
  vm.runInContext(fs.readFileSync(path.join(appDir, "craftlab.js"), "utf8"), ctx);
  const T = ctx.CraftLab._test, b = T.baseByName("Vaal Regalia");
  assert(b, "Vaal Regalia missing");
  const rows = T.groupRows(T.makePool(b, 86, [], []));
  const life = rows.find((r) => r.grp === "IncreasedLife");
  assert(life && life.tiers.length >= 8, "life tiers missing");
  assert(T.groupRows(T.makePool(b, 86, ["shaper"], [])).length > rows.length, "influence adds no mods");
  const pri = ctx.CRAFTDATA.fossils.find((f) => f.n === "Pristine Fossil");
  assert(T.groupRows(T.makePool(b, 86, [], [pri])).find((r) => r.grp === "IncreasedLife").share > life.share * 2, "Pristine Fossil doesn't favour life");
  assert.strictEqual(T.norm("+98 to maximum Life"), T.norm("+(90-99) to maximum Life"));
  const fire = rows.find((r) => r.grp === "FireResistance");
  const m = T.methods({ base: b, ilvl: 86, infl: [], fossils: [], targets: [{ key: life.key, g: "p", grp: life.grp, minTier: 3 }, { key: fire.key, g: "s", grp: fire.grp, minTier: 3 }] }, { "Chaos Orb": 1 });
  const chaos = m.find((x) => x.name === "Chaos Orb spam");
  assert(chaos && chaos.p > 0.002 && chaos.p < 0.2, "chaos odds out of range: " + (chaos && chaos.p));
  // emulator operations and the simulator
  const T2 = ctx.CraftLab._test2, cx = T2.ctxFor({ base: b, ilvl: 86, infl: [] });
  const it = T2.blankItem(); T2.OPS.alch.run(it, cx, true);
  assert(it.r === "r" && it.mods.length >= 4 && it.mods.every((x) => x.text && !/\(\d/.test(x.text)), "alchemy should give a rare with rolled values");
  const n = it.mods.length; T2.OPS.annul.run(it); assert.strictEqual(it.mods.length, n - 1, "annulment removes one mod");
  const st2 = { base: b, ilvl: 86, infl: [], fossils: [], targets: [{ key: life.key, g: "p", grp: life.grp, minTier: 3 }, { key: fire.key, g: "s", grp: fire.grp, minTier: 3 }] };
  const sim = T2.simulateOnce(st2, cx, [{ a: "alch", u: "once" }, { a: "chaos", u: "all" }], { "Chaos Orb": 1 }, 400);
  assert(sim.ok && sim.cost > 0, "simulator should finish a chaos-spam plan");
  ok(`craft lab engine works (${ctx.CRAFTDATA.v}, ${Object.keys(ctx.CRAFTDATA.mods).length} mods)`);
} catch (e) { fail("craft lab: " + e.message); }

// main.js must start: load it with a stand-in for Electron in a separate process
try {
  const r = require("child_process").spawnSync(process.execPath, [path.join(__dirname, "load-main.js")], { encoding: "utf8", timeout: 20000 });
  if (r.status !== 0 || !/present\)/.test(r.stdout)) throw new Error((r.stderr || r.stdout || "no output").split("\n").slice(0, 6).join(" | "));
  ok("main.js starts (" + r.stdout.trim().split(":").pop().trim() + ")");
} catch (e) { fail("main.js startup: " + e.message); }

// main.js "app is ready" code, in normal and safe mode (stand-in Electron, temporary folder)
try {
  const os = require("os"), cp = require("child_process");
  const run = (dir, args = []) => { const r = cp.spawnSync(process.execPath, [path.join(__dirname, "load-main.js"), ...args], { encoding: "utf8", timeout: 20000, env: { ...process.env, EC_TEST_DIR: dir } });
    const line = (r.stdout || "").trim().split("\n").pop(); try { return JSON.parse(line); } catch (e) { throw new Error((r.stderr || r.stdout || "no output").slice(0, 300)); } };
  const d1 = fs.mkdtempSync(path.join(os.tmpdir(), "ec-ready-"));
  const n = run(d1); assert(n.ready && !n.safe && !n.noGpu, "normal start"); assert(!n.errors.length, "errors while starting: " + n.errors.join(" | "));
  const d2 = fs.mkdtempSync(path.join(os.tmpdir(), "ec-ready-"));
  const sm = run(d2, ["--safe-mode"]); assert(sm.safe && sm.noGpu && !sm.errors.length, "--safe-mode starts safe without errors: " + sm.errors.join(" | "));
  const d3 = fs.mkdtempSync(path.join(os.tmpdir(), "ec-ready-"));
  run(d3); run(d3); const third = run(d3); assert(third.safe, "two unfinished starts lead to safe mode");
  for (const d of [d1, d2, d3]) fs.rmSync(d, { recursive: true, force: true });
  ok("main.js ready code runs clean in normal and safe mode; safe mode follows two unfinished starts");
} catch (e) { fail("main.js ready/safe mode: " + e.message); }

// in-app browser: only allowlisted https sites open inside the app
try {
  const { webHostAllowed } = require(path.join(root, "lib", "webhosts.js"));
  for (const u of ["https://www.pathofexile.com/trade/search/Standard", "https://poe.ninja/economy", "https://www.poewiki.net/wiki/Headhunter", "https://pobb.in/abc"]) assert(webHostAllowed(u), "should allow " + u);
  for (const u of ["http://www.pathofexile.com/", "https://evil-pathofexile.com/", "https://pathofexile.com.evil.io/", "https://user:pw@poe.ninja/", "file:///C:/x", "javascript:alert(1)", "https://example.com/"]) assert(!webHostAllowed(u), "should block " + u);
  const { blockNavigation } = require(path.join(root, "lib", "webhosts.js"));
  assert(!blockNavigation("https://challenges.cloudflare.com/cdn-cgi/challenge-platform/x", false), "frames inside a page (Cloudflare's check) must not be blocked");
  assert(blockNavigation("https://example.com/", true), "the page itself leaving the allowlist is blocked");
  assert(blockNavigation("https://example.com/", undefined), "unknown frame type is treated as the page");
  assert(!blockNavigation("https://www.pathofexile.com/trade", true), "allowlisted page loads");
  const mainSrc = fs.readFileSync(path.join(root, "main.js"), "utf8");
  assert(/mediaView = makeWebView\(sendMedia, PROFILES\.media\)/.test(mainSrc), "the media player uses the guarded factory with its own site list");
  assert(/pinView = makeWebView\(sendPin\)/.test(mainSrc) && /webView = makeWebView\(sendMain\)/.test(mainSrc), "both web views use the same guarded factory");
  assert(!/clipHistory[^\n]*(saveCfg|writeFile|store)/.test(mainSrc), "clipboard history stays in memory");
  assert(!/setUserAgent\(/.test(fs.readFileSync(path.join(root, "main.js"), "utf8")), "don't rewrite the browser's user agent: Cloudflare's human check loops when it's changed");
  ok("in-app browser opens only allowlisted https sites; frames such as Cloudflare's check are left alone; user agent untouched");
} catch (e) { fail("web hosts: " + e.message); }

// filter file names: keep NeverSink's apostrophe, never allow folders or non-filter files
try {
  const { safeFilterName } = require(path.join(root, "lib", "files.js"));
  assert.strictEqual(safeFilterName("NeverSink's filter - 2-SEMI-STRICT.filter"), "NeverSink's filter - 2-SEMI-STRICT.filter");
  assert.strictEqual(safeFilterName("..\\..\\Windows\\evil.filter"), "evil.filter");
  assert.strictEqual(safeFilterName("../../etc/passwd"), "");
  assert.strictEqual(safeFilterName('bad<>:"|?*name.filter'), "badname.filter");
  ok("filter file names keep apostrophes and stay inside the filter folder");
} catch (e) { fail("filter names: " + e.message); }

// loot filter editor: parse, round trip, edits, evaluator and re-tiering on a small NeverSink-style filter
try {
  const ctx = { console, S: {}, save() {}, toast() {}, emptyBox: (m) => m, $: () => null, DESK: null };
  ctx.window = ctx; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(appDir, "filterlab.js"), "utf8"), ctx);
  const T = ctx.FilterLab._test;
  const text = [
    "#===", "# [[3900]] Currency - Regular Currency Tiering", "#===",
    'Show # %D5 $type->currency $tier->t1exalted', '\tClass == "Stackable Currency"', '\tBaseType == "Divine Orb" "Mirror of Kalandra"', "\tSetFontSize 45", "\tSetTextColor 255 0 0 255", "\tPlayAlertSound 6 300", "",
    'Show # %D4 $type->currency $tier->t2divine', '\tClass == "Stackable Currency"', '\tBaseType == "Orb of Annulment" "Exalted Orb"', "\tSetFontSize 45", "",
    'Show # $type->currency $tier->t4chaos', '\tClass == "Stackable Currency"', '\tBaseType == "Chaos Orb" "Orb of Alchemy" "Vaal Orb"', "\tSetFontSize 40", "",
    'Hide # $type->currency $tier->t9armour', '\tClass == "Stackable Currency"', '\tBaseType == "Armourer\'s Scrap"', "\tSetFontSize 30", "",
  ].join("\n");
  const m = T.parse(text);
  assert.strictEqual(m.blocks.length, 4, "should find 4 rules");
  assert.strictEqual(T.serialize(m), text, "an unedited filter must be written back unchanged");
  const ev = (mm, base) => T.evaluate(mm, { name: base, cls: "Stackable Currency", base });
  assert.strictEqual(ev(m, "Divine Orb").block.tags.tier, "t1exalted");
  assert.strictEqual(ev(m, "Armourer's Scrap").vis, "Hide");
  const m2 = T.build(text, [{ k: "vis", b: 3, v: "Show" }, { k: "act", b: 2, key: "PlayEffect", args: ["Red"] }, { k: "act", b: 0, key: "PlayAlertSound", args: null }], "");
  assert.strictEqual(ev(m2, "Armourer's Scrap").vis, "Show", "show/hide edit");
  assert.deepStrictEqual([...ev(m2, "Chaos Orb").style.effect], ["Red"], "beam edit");
  assert(!/PlayAlertSound 6/.test(T.serialize(m2)), "removed sound must be gone");
  const P = { cur: { "Divine Orb": 200, "Mirror of Kalandra": 90000, "Orb of Annulment": 40, "Exalted Orb": 30, "Chaos Orb": 1, "Orb of Alchemy": 150, "Vaal Orb": 1.5, "Armourer's Scrap": 0.02 }, ex: {}, items: {} };
  const plan = T.retierPlan(m, "currency", P);
  assert(plan.moves.some((x) => x.item === "Orb of Alchemy" && x.to.tags.tier !== "t4chaos"), "an expensive item should move up");
  assert(!plan.moves.some((x) => x.item === "Chaos Orb"), "Chaos Orb never moves");
  const m3 = T.build(text, plan.moves.map((x) => ({ k: "move", b: x.from.idx, to: x.to.idx, item: x.item })), "");
  assert.strictEqual(m3.failed, 0, "re-tier moves apply");
  assert.notStrictEqual(ev(m3, "Orb of Alchemy").block.tags.tier, "t4chaos", "moved item is styled by its new tier");
  assert(/^ExileCompanion-/.test(T.saveName("NeverSink's filter - 2-SEMI-STRICT.filter")), "saved name must start with ExileCompanion");
  ok("loot filter editor works (parse, round trip, edits, preview, re-tiering)");
} catch (e) { fail("loot filter: " + e.message); }

// trading tools: map search fragments, number rules, buyout notes
try {
  const ctx = { console, S: {}, save() {}, toast() {}, emptyBox: (m) => m, $: () => null, DESK: null };
  ctx.window = ctx; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(appDir, "mapmods.js"), "utf8"), ctx);
  vm.runInContext(fs.readFileSync(path.join(appDir, "tradetools.js"), "utf8"), ctx);
  const T = ctx.TradeTools._test, all = ctx.MAPMOD_DATA.mods;
  const chosen = all.filter((f) => /Thorns reflecting|cannot Regenerate|less Recovery Rate of Life|to all maximum Resistances/.test(f.x));
  assert(chosen.length >= 4, "map mods missing");
  const r = T.avoidTokens(chosen, all);
  assert(!r.missed.length, "every chosen mod gets a fragment");
  const norm = (t) => t.toLowerCase().replace(/[+-]?\d+(\.\d+)?/g, "#");
  assert(chosen.every((f) => f.v.every((v) => r.tokens.some((t) => norm(v).includes(t)))), "fragments hit every tier of a chosen mod");
  const clash = all.filter((f) => !chosen.includes(f)).concat(ctx.MAPMOD_DATA.names.map((n) => ({ v: [n] }))).filter((f) => f.v.some((v) => r.tokens.some((t) => norm(v).includes(t))));
  assert(!clash.length, "fragments must not hit other mods or map names: " + JSON.stringify(clash.slice(0, 3)));
  for (const n of [1, 9, 10, 85, 100, 250]) { const re = new RegExp("^" + T.geq(n) + "$"); for (let i = 0; i < 1100; i++) assert.strictEqual(re.test(String(i)), i >= n, `geq(${n}) wrong at ${i}`); }
  assert.strictEqual(T.noteFor(12.7, { div: 200 }, 5).text, "~b/o 12 chaos");
  assert(/divine$/.test(T.noteFor(450, { div: 200 }, 5).text), "large prices are noted in divines");
  assert.strictEqual(T.noteFor(0.5, { div: 200 }, 0), null, "items under 1 chaos get no note");
  // Gwennen: bases with a valuable unique, fragments that hit only those bases and no tooltip words
  const L = (name, baseType, c, extra) => ({ name, baseType, chaosValue: c, ...(extra || {}) });
  const lines = [L("Headhunter", "Leather Belt", 9000), L("Wurm's Molt", "Leather Belt", 1), L("Mageblood", "Heavy Belt", 20000), L("Bisco's Leash", "Heavy Belt", 2),
    L("Kaom's Heart", "Glorious Plate", 300), L("Tabula Rasa", "Simple Robe", 40), L("Belly of the Beast", "Full Wyrmscale", 15),
    L("Lifesprig", "Driftwood Wand", 1), L("Replica Headhunter", "Leather Belt", 500), L("Kaom's Heart", "Glorious Plate", 5000, { links: 6 }),
    L("Ventor's Gamble", "Gold Ring", 30), L("Andvarius", "Gold Ring", 5), L("Le Heup of All", "Iron Ring", 4), L("Relic Thing", "Simple Robe", 900, { detailsId: "relic-thing" })];
  const g = T.gwennenSearch(lines, { min: 100, mode: "any" });
  assert.strictEqual(JSON.stringify(g.picks.map((p) => p.base).sort()), JSON.stringify(["Glorious Plate", "Heavy Belt", "Leather Belt"]), "bases with a unique worth 100c+ (6-links, replicas, relics ignored): " + g.picks.map((p) => p.base));
  const allBases = [...new Set(lines.map((l) => l.baseType))];
  const re = new RegExp(g.strings[0].slice(1, -1), "i");
  for (const b of allBases) assert.strictEqual(re.test(b), ["Glorious Plate", "Heavy Belt", "Leather Belt"].includes(b), "search vs base " + b);
  for (const w of ["Armour: 553", "Item Class: Belts", "Rarity: Unique", "Unidentified", "Requires Level 68", "Chaos Orb"]) assert(!re.test(w), "search must not hit tooltip text: " + w);
  assert.strictEqual(JSON.stringify(T.gwennenSearch(lines, { min: 100, mode: "all" }).picks.map((p) => p.base)), '["Glorious Plate"]', "'every unique' mode");
  const sub = T.gwennenFragment("Ring", ["Gold Ring", "Iron Ring"]); assert(!sub.clean && sub.also.length === 2, "a base inside other bases' names is flagged");
  const many = Array.from({ length: 160 }, (_, i) => L("U" + i, "Base Number " + i + " Thing", i % 2 ? 1 : 500));
  const gm = T.gwennenSearch(many, { min: 100 }); assert(gm.strings.length > 1 && gm.strings.every((x) => x.length <= 250), "long lists split under the 250-character limit");
  const res = gm.strings.map((x) => new RegExp(x.slice(1, -1), "i"));
  for (let i = 0; i < 160; i++) assert.strictEqual(res.some((r) => r.test("Base Number " + i + " Thing")), i % 2 === 0, "split searches hit exactly the wanted bases (" + i + ")");
  // bulk selling: groups the same items (rares skipped), discount, readable post, chat line under 280 characters
  const grp = T.bulkGroups([{ name: "Chaos Shard", qty: 10, total: 5 }, { name: "Chaos Shard", qty: 5, total: 2.5 }, { name: "Divine Orb", qty: 2, total: 400 }, { name: "Rare Ring", qty: 1, total: 50, rare: true }, { name: "Junk", qty: 1, total: null }, { name: "Chaos Orb", qty: 40, total: 40 }]);
  assert.strictEqual(grp.map((g) => g.qty + "x " + g.name).join(","), "2x Divine Orb,15x Chaos Shard", "groups by name; rares, unpriced and Chaos Orbs skipped");
  const post = T.bulkPost(grp, { disc: 10, div: 200, league: "Umbra", ign: "Me", fmt: "tft" });
  assert(/^WTS Umbra \(bulk\)/.test(post) && /2x Divine Orb: 0\.9 div each \(1\.8 div\)/.test(post) && /Total: 1\.8 div, 10% under poe\.ninja \(1 div = 200c\)/.test(post) && /IGN: Me$/.test(post), "TFT post: " + post);
  const many2 = Array.from({ length: 60 }, (_, i) => ({ name: "Some Long Item Name " + i, qty: 3, each: 2, total: 6 }));
  const chat = T.bulkPost(many2, { disc: 0, div: 200, fmt: "chat" }); assert(chat.length <= 280 && /\+more/.test(chat), "chat line fits: " + chat.length);
  ok(`trading tools work (${all.length} map mod families, ${ctx.MAPMOD_DATA.names.length} map names; Gwennen search; bulk posts)`);
} catch (e) { fail("trading tools: " + e.message); }

// league tools: Thread costs, map return, Betrayal board
try {
  const ctx = { console, S: {}, save() {}, toast() {}, emptyBox: (m) => m, $: () => null, DESK: null };
  ctx.window = ctx; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(appDir, "league.js"), "utf8"), ctx);
  const L = ctx.LeagueTools._test;
  assert.strictEqual(L.MEMBERS.length, 17, "17 Syndicate members");
  assert.strictEqual(L.THREADS.length, 10, "10 Thread types");
  const pr = L.threadPrices({ cur: { "Legion Thread": 5 }, ex: { "Breach Thread": 2 } });
  assert.strictEqual(pr.Legion, 5); assert.strictEqual(pr.Breach, 2); assert.strictEqual(pr.Abyss, null);
  let r = L.planCost({ Legion: 4, Breach: 2 }, pr, {});
  assert.strictEqual(r.total, 6); assert.strictEqual(r.cost, 24); assert(!r.warn.length);
  r = L.planCost({ Legion: 4 }, pr, { free: 2, freeType: "Legion" });
  assert.strictEqual(r.cost, 10, "free Threads come off the cost");
  r = L.planCost({ Legion: 6, Breach: 3 }, pr, {});
  assert(r.warn.length === 1 && /cap of 8/.test(r.warn[0]), "over the cap warns");
  r = L.planCost({ Legion: 10 }, pr, { uv: true });
  assert(!r.warn.length, "Unwavering Vision allows 10 of one type");
  assert(L.planCost({ Legion: 4, Breach: 1 }, pr, { uv: true }).warn.some((w) => /one Thread type/.test(w)));
  assert.deepStrictEqual(Array.from(L.planCost({ Abyss: 1 }, pr, {}).missing), ["Abyss"]);
  const ret = L.mapReturn([{ strat: "Legion", profit: 100, threads: 4, dur: 360000 }, { strat: "Legion", profit: 60, threads: 4 }, { strat: "Harvest", profit: 30, threads: 0 }], 5);
  assert.strictEqual(ret[0].strat, "Legion"); assert.strictEqual(ret[0].avgProfit, 80); assert.strictEqual(ret[0].spend, 20); assert.strictEqual(ret[0].perChaos, 4);
  assert.strictEqual(ret[1].perChaos, null, "no Thread spend gives no ratio");
  for (const [k, p] of Object.entries(L.PRESETS)) for (const [m, d] of Object.entries(p.t)) { assert(L.MEMBERS.includes(m), k + ": unknown member " + m); assert("TFRI".includes(d)); }
  const adv = L.boardAdvice({ Rin: { d: "R", r: 3 }, Riker: { d: "T" }, Tora: { d: "F" } }, { Rin: "R", Riker: "F" });
  const by = Object.fromEntries(adv.map((a) => [a.m, a]));
  assert.strictEqual(by.Rin.ok, true); assert.strictEqual(by.Riker.ok, false); assert(/Fortification/.test(by.Riker.text));
  assert.strictEqual(by.Tora.ok, false, "a member blocking a wanted slot is flagged");
  assert(!/scarab/i.test(L.MEMBERS.map((m) => ["T", "F", "R", "I"].map((d) => L.reward(m, d)).join(" ")).join(" ")), "no Scarab rewards left in 3.30 table");
  assert(L.changed("Rin", "R") && L.changed("Aisling", "I") && !L.changed("Aisling", "R"));
  ok("league tools work (Thread costs, map return, Betrayal board)");
} catch (e) { fail("league tools: " + e.message); }

// build tools: timeless jewels (against the raw table), cluster notables, gem profit
try {
  const zlib = require("zlib");
  const ctx = { console, S: {}, save() {}, toast() {}, emptyBox: (m) => m, $: () => null, DESK: null, atob, DecompressionStream, Response, Blob, Uint8Array };
  ctx.window = ctx; vm.createContext(ctx);
  for (const f of ["timelessdata.js", "clusterdata.js", "buildtools.js"]) vm.runInContext(fs.readFileSync(path.join(appDir, f), "utf8"), ctx);
  const B = ctx.BuildTools._test, T = ctx.TIMELESS;
  assert.deepStrictEqual(Object.keys(T.jewels).sort(), ["Brutal Restraint", "Elegant Hubris", "Heroic Tragedy", "Lethal Pride", "Militant Faith"]);
  assert(B.seedOk(T.jewels["Elegant Hubris"], 2000) && B.seedOk(T.jewels["Elegant Hubris"], 160000) && !B.seedOk(T.jewels["Elegant Hubris"], 2010), "Elegant Hubris seeds step by 20");
  assert(!B.seedOk(T.jewels["Lethal Pride"], 9999) && B.seedOk(T.jewels["Lethal Pride"], 18000));
  assert.deepStrictEqual(Object.assign({}, B.parseTimeless("Carved to glorify 7253 new faithful converted by High Templar Avarius")), { jewel: "Militant Faith", seed: 7253, conq: "Avarius" });
  assert.strictEqual(B.parseTimeless("Commissioned 81320 coins to commemorate Cadiro").jewel, "Elegant Hubris");
  assert.strictEqual(B.parseTimeless("Commanded leadership over 10531 warriors under Akoya").conq, "Akoya");
  assert.strictEqual(B.parseTimeless("Adds 10 to 20 Fire Damage"), null);
  const kinds = {}; let checked = 0;
  for (const [name, j] of Object.entries(T.jewels)) {
    const raw = zlib.inflateSync(Buffer.from(j.data, "base64")); const size = (j.max - j.min) / j.step + 1;
    assert.strictEqual(raw.length, size * T.notables.length, name + " table size");
    for (let k = 0; k < 400; k++) {
      const r = (k * 7919) % T.notables.length, seed = j.min + j.step * ((k * 104729) % size);
      const res = B.lookup(T, raw, name, seed, T.notables[r]);
      const b = raw[r * size + (seed - j.min) / j.step], g = j.l2g[b] != null ? j.l2g[b] : b;
      assert.strictEqual(res.gid, g); assert(res.node && res.node.id, "result has a passive");
      (kinds[name] = kinds[name] || new Set()).add(res.kind); checked++;
    }
  }
  assert.deepStrictEqual([...kinds["Lethal Pride"]], ["add"], "Lethal Pride only adds stats to notables");
  assert.deepStrictEqual([...kinds["Elegant Hubris"]], ["replace"], "Elegant Hubris replaces notables");
  assert(Object.values(T.keystones).every((v) => v && v.n && v.s.length), "every conqueror has a named keystone");
  assert(!B.clusterSuggest({ elems: ["lightning"] }).some((x) => /Resistance/.test(x.name)), "only damage enchants are suggested");
  assert(Object.values(T.jewels).every((j) => j.trade.length === 3));
  pending.push((async () => {
    const r = await B.seedSearch(T, "Militant Faith", Object.keys(T.sockets).find((k) => T.sockets[k].length > 20), ["templar_notable_devotion"], null);
    assert(r.length && r[0].n >= r[r.length - 1].n, "seed search returns ranked seeds");
    ok(`build tools work (${checked} timeless lookups match the raw tables, ${ctx.CLUSTERDATA.notables.length} cluster notables, gem profit)`);
  })().catch((e) => fail("build tools (seed search): " + e.message)));
  const L = B.clusterNotables("affliction_lightning_damage");
  assert(L.length > 5 && L.some((n) => n.n === "Stormrider"), "lightning large cluster notables");
  const sumP = L.filter((n) => n.t === "P").reduce((a, n) => a + n.share, 0); assert(Math.abs(sumP - 1) < 1e-9, "prefix shares add up to 100%");
  assert(B.clusterSuggest({ elems: ["lightning"], minion: false, dot: false }).some((x) => x.name === "Lightning Damage" && x.size === "Large"));
  const gems = B.gemProfits({ "Arc": [{ variant: "1", chaosValue: 1, listingCount: 50 }, { variant: "20", chaosValue: 10, listingCount: 40 }, { variant: "20/20", chaosValue: 30, listingCount: 30 }, { variant: "21/20c", chaosValue: 200, listingCount: 30 }], "Thin": [{ variant: "1", chaosValue: 1, listingCount: 2 }, { variant: "20", chaosValue: 99, listingCount: 2 }] }, 0.5, 10);
  assert.strictEqual(gems.length, 1, "thin markets are filtered out");
  assert.strictEqual(gems[0].profit, 19, "best plan: level 1 to 20/20 with 20 Gemcutter's (30 - 1 - 10)");
  assert.deepStrictEqual(Object.assign({}, B.gemVariant({ variant: "21/20c", chaosValue: 5 })), { lvl: 21, q: 20, c: true, price: 5, n: 0 });
} catch (e) { fail("build tools: " + e.message); }

// look and feel: three themes, early theme script, motion and sound settings
try {
  const css = fs.readFileSync(path.join(appDir, "theme.css"), "utf8"), html = readIndex();
  for (const t of ["minimal", "modern"]) assert(css.includes(`html[data-theme="${t}"]{`), "colour set for " + t);
  assert(/<link rel="stylesheet" href="theme.css">/.test(html), "theme stylesheet linked");
  assert(html.indexOf("document.documentElement.dataset.theme=t") < html.indexOf("<body"), "theme applied before the page paints");
  assert(/prefers-reduced-motion: reduce/.test(html) && /html\.no-motion|html:not\(\.no-motion\)/.test(css), "animations respect reduce motion");
  const { THEMES } = { THEMES: (html.match(/const THEMES=(\[.*?\]\]);/) || [])[1] };
  assert(THEMES && ["minimal", "modern", "poe"].every((k) => THEMES.includes(`"${k}"`)), "settings offer all three themes");
  assert(!/new Audio\(|\.mp3|\.wav/.test(html), "sounds are synthesized, no audio files");
  ok("look and feel: 3 themes, applied before paint, motion respects Windows settings, sounds synthesized");
} catch (e) { fail("look and feel: " + e.message); }

// trade rate limiter and upgrade finder
pending.push((async () => { try {
  const { createLimiter, parseRules, groupOf } = require(path.join(root, "lib", "ratelimit.js"));
  assert.deepStrictEqual(parseRules("8:10:60,15:60:120"), [{ max: 8, period: 10 }, { max: 15, period: 60 }]);
  assert.strictEqual(groupOf("https://www.pathofexile.com/api/trade/search/Standard"), "trade-search");
  assert.strictEqual(groupOf("https://www.pathofexile.com/api/trade/fetch/a,b?query=x"), "trade-fetch");
  let t = 0; const L = createLimiter({ now: () => t });
  L.learn("trade-search", (h) => ({ "x-rate-limit-rules": "Ip", "x-rate-limit-ip": "5:10:60,15:60:120" })[h]);
  for (let i = 0; i < 4; i++) { assert.strictEqual(L.waitFor("trade-search"), 0, "first requests go straight out"); L.sent("trade-search"); t += 100; }
  const w = L.waitFor("trade-search"); assert(w > 9000 && w <= 10100, "waits for the 10 s window before the 5th: " + w);
  t += w; assert.strictEqual(L.waitFor("trade-search"), 0, "free again after the window");
  for (let i = 0; i < 20; i++) { t += L.waitFor("trade-search"); L.sent("trade-search"); }
  const recent = L._groups.get("trade-search").sent.filter((x) => t - x < 60000).length; assert(recent <= 14, "never more than max-1 in the 60 s window: " + recent);
  assert.strictEqual(L.waitFor("trade-fetch"), 0, "groups are paced separately");

  const ctx = { console, S: {}, save() {}, toast() {}, emptyBox: (m) => m, $: () => null, DESK: null };
  ctx.window = ctx; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(appDir, "upgrades.js"), "utf8"), ctx);
  const U = ctx.Upgrades._test;
  const w1 = U.defaultWeights({ esBased: false, elems: ["lightning"], minion: false }, { res: { fire: 75, cold: 60, lightning: 75, chaos: -30 } }, "Lightning Arrow Mirage Archer Elemental Damage with Attacks");
  assert(w1.life && !w1.es && w1.coldRes > w1.fireRes, "uncapped resistances weigh more");
  assert(w1.atkSpeed && w1.addsLightning && !w1.castSpeed, "attack build gets attack stats");
  const w2 = U.defaultWeights({ esBased: true, elems: ["cold"], minion: false }, { res: {} }, "Frostbolt Controlled Destruction Spell Echo");
  assert(w2.es && w2.castSpeed && w2.incCold && !w2.atkSpeed, "spell ES build gets spell stats");
  const ring = { implicits: [{ text: "+20 to maximum Energy Shield" }], mods: [{ text: "+70 to maximum Life" }, { text: "+40 to Strength" }, { text: "+12% to all Elemental Resistances" }, { text: "+30% to Fire and Cold Resistances" }, { text: "Adds 10 to 50 Lightning Damage to Attacks" }, { text: "+15% to Cold and Chaos Resistances" }] };
  const sc = U.score(U.itemLines(ring), { life: 1, fireRes: 1, coldRes: 1, lightningRes: 1, chaosRes: 1, addsLightning: 2 }, "Ring 1");
  assert.strictEqual(sc.parts.life, 90, "life includes half of strength");
  assert.deepStrictEqual([sc.parts.fireRes, sc.parts.coldRes, sc.parts.lightningRes, sc.parts.chaosRes], [42, 57, 12, 15], "resistances count dual and all-res mods");
  assert.strictEqual(sc.parts.addsLightning, 30, "added damage uses the average");
  assert.strictEqual(sc.total, 90 + 42 + 57 + 12 + 15 + 60);
  assert.strictEqual(U.score(["30% increased Movement Speed"], { move: 2 }, "Gloves").total, 0, "movement speed only counts on boots");
  const { q, used } = U.query({ life: "pseudo.pseudo_total_life", fireRes: "pseudo.x" }, { life: 1, fireRes: 1.2, move: 2 }, "Helmet", "armour.helmet", 120.4, 3);
  assert.strictEqual(used, 2, "only stats with a trade id and allowed on the slot are searched");
  assert.strictEqual(q.query.stats[0].type, "weight"); assert.strictEqual(q.query.stats[0].value.min, 120);
  assert.strictEqual(q.query.filters.trade_filters.filters.price.max, 3);
  const P = { div: 200, cur: { "Exalted Orb": 10 } };
  const ranked = U.rank([{ item: { name: "A", typeLine: "Ring", explicitMods: ["+80 to maximum Life"] }, listing: { price: { amount: 1, currency: "divine" } } }, { item: { name: "B", typeLine: "Ring", explicitMods: ["+60 to maximum Life"] }, listing: { price: { amount: 20, currency: "chaos" } } }, { item: { name: "C", typeLine: "Ring", explicitMods: ["+10 to maximum Life"] }, listing: { price: { amount: 1, currency: "chaos" } } }], { life: 1 }, "Ring 1", 40, P);
  assert.deepStrictEqual(ranked.map((r) => r.name), ["B Ring", "A Ring"], "ranked by gain per divine; worse items dropped");
  assert.strictEqual(U.toChaos({ amount: 3, currency: "exalted" }, P), 30);
  // trade item JSON -> Ctrl+C-style text for Path of Building
  const txt = U.apiItemText({ frameType: 2, name: "Doom Loop", typeLine: "Two-Stone Ring", ilvl: 84, influences: { shaper: true }, fractured: true,
    properties: [{ name: "Quality", values: [["+20%", 1]] }], sockets: [{ group: 0, sColour: "R" }, { group: 0, sColour: "G" }, { group: 1, sColour: "B" }],
    enchantMods: ["Enchanted thing"], implicitMods: ["+16% to Fire and Cold Resistances"], fracturedMods: ["+80 to maximum Life"], explicitMods: ["+45% to Lightning Resistance"], craftedMods: ["+20 to Strength"], corrupted: true }, "Ring 1");
  assert.strictEqual(txt, ["Item Class: Rings", "Rarity: Rare", "Doom Loop", "Two-Stone Ring", "--------", "Quality: +20%", "Item Level: 84", "Sockets: R-G B", "Shaper Item", "Fractured Item",
    "--------", "Enchanted thing (enchant)", "+16% to Fire and Cold Resistances (implicit)", "--------", "+80 to maximum Life (fractured)", "+45% to Lightning Resistance", "+20 to Strength (crafted)", "--------", "Corrupted"].join("\n"), "item text:\n" + txt);
  assert(/^Item Class: Belts\nRarity: Unique\nHeadhunter\nLeather Belt/.test(U.apiItemText({ frameType: 3, name: "Headhunter", typeLine: "Leather Belt" }, "Belt")), "unique");
  // ranking by Path of Building: value = DPS% + 0.7 EHP% per divine; worse items dropped
  ctx.DESK = { pobCompare: async (text) => { const life = /\+(\d+) to maximum Life/.exec(text); const v = life ? +life[1] : 0;
    return { ok: true, summary: { skill: "LA", best: { slot: "Ring 1", dpsPct: v / 10 - 3, ehpPct: v / 20, d: { life: v } } } }; } };
  const L2 = (life, amount) => ({ id: "i" + life, item: { frameType: 2, name: "R", typeLine: "Two-Stone Ring", explicitMods: [`+${life} to maximum Life`] }, listing: { price: { amount, currency: "divine" }, whisper: "@x hi" } });
  const pr = await U.pobRank([L2(80, 4), L2(60, 1), L2(10, 1)], "Ring 1", { div: 200, cur: { "Divine Orb": 200 } });
  assert.strictEqual(pr.list.map((r) => r.id).join(","), "i60,i80", "sorted by value per divine, worse item dropped: " + JSON.stringify(pr.list.map((r) => [r.id, r.gain, r.perDiv])));
  assert(pr.checked === 3 && pr.skill === "LA" && Math.abs(pr.list[1].gain - (5 + 0.7 * 4)) < 1e-9, "values");
  ctx.DESK = null;
  ok("trade requests are paced by GGG's rules; upgrade finder scores, searches and ranks correctly (also by Path of Building)");
} catch (e) { fail("upgrade finder: " + e.message); } })());

// media: mini player sites and the Windows "now playing" bridge (with a stand-in for PowerShell)
try {
  const { mediaHostAllowed, webHostAllowed } = require(path.join(root, "lib", "webhosts.js"));
  for (const u of ["https://www.youtube.com/watch?v=x", "https://music.youtube.com/", "https://www.twitch.tv/x", "https://accounts.google.com/signin"]) assert(mediaHostAllowed(u), "player allows " + u);
  for (const u of ["https://www.netflix.com/", "https://www.hulu.com/", "https://music.apple.com/", "https://web.stremio.com/", "https://www.pathofexile.com/trade", "http://www.youtube.com/"]) assert(!mediaHostAllowed(u), "player blocks " + u);
  assert(!webHostAllowed("https://www.youtube.com/"), "the Path of Exile browser doesn't open media sites");
  const { createMedia, appName } = require(path.join(root, "lib", "media.js"));
  assert.strictEqual(createMedia({ platform: "linux" }).now instanceof Function, true);
  const { EventEmitter } = require("events");
  let fake, written = [], args = null;
  const spawnFn = (cmd, a) => { args = a; fake = new EventEmitter(); fake.stdout = new EventEmitter(); fake.stdout.setEncoding = () => {}; fake.stderr = new EventEmitter();
    fake.stdin = { write: (x) => { written.push(x.trim()); const c = x.trim();
      setTimeout(() => fake.stdout.emit("data", c === "quit" ? "" : JSON.stringify({ app: "Spotify.exe", title: "Song", artist: "Band", status: c === "toggle" ? "Paused" : "Playing", canNext: true, canPrev: true }) + "\r\n"), 5); } };
    fake.kill = () => {}; setTimeout(() => fake.stdout.emit("data", '{"ready":true}\r\n'), 1); return fake; };
  const M = createMedia({ platform: "win32", spawnFn });
  pending.push((async () => {
    const a = await M.now(); assert.strictEqual(a.title, "Song"); assert.strictEqual(a.appName, "Spotify"); assert.strictEqual(a.status, "Playing");
    const b = await M.command("toggle"); assert.strictEqual(b.status, "Paused");
    const c = await M.command("rm -rf"); assert(c.error, "unknown commands are refused");
    assert(args.includes("-EncodedCommand") && !written.some((w) => w.length > 20), "script goes in encoded; stdin only carries short commands");
    assert(!written.includes("rm -rf"));
    M.stop();
    ok("media: player limited to non-DRM sites; Windows now-playing bridge answers, controls and refuses unknown commands");
  })().catch((e) => fail("media bridge: " + e.message)));
  assert.strictEqual(createMedia({ platform: "darwin" }) && appName("AppleInc.AppleMusicWin_x!App"), "Apple Music");
} catch (e) { fail("media: " + e.message); }

// index.html: nothing at the top level uses DESK before it is declared (that stops the whole page)
try {
  const html = readIndex();
  const at = html.indexOf("const DESK=");
  const before = html.slice(0, at).split("\n").filter((l) => /^(if\s*\(\s*DESK|DESK\.|addEventListener\([^)]*DESK)/.test(l));
  assert(at > 0 && !before.length, "top-level DESK use before its declaration: " + before.map((l) => l.slice(0, 60)).join(" | "));
  for (const name of ["UI", "GAME"]) {
    const decl = html.indexOf(`const ${name}=`); assert(decl > 0, name + " declared");
    const early = html.slice(0, decl).split("\n").filter((l) => new RegExp(`^(if\\s*\\(\\s*!?${name}\\.|${name}\\.[a-z]+\\s*=)`).test(l));
    assert(!early.length, `top-level ${name} use before its declaration: ` + early.map((l) => l.slice(0, 60)).join(" | "));
  }
  ok("index.html declares DESK, UI and GAME before any top-level use");
} catch (e) { fail("index.html load order: " + e.message); }

// league data published in the repo (data/league.json): valid, not older than the built-in copy, and applied safely
try {
  const ctx = { console, S: {}, save() {}, toast() {}, emptyBox: (m) => m, $: () => null, DESK: null };
  ctx.window = ctx; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(appDir, "league.js"), "utf8"), ctx);
  const L = ctx.LeagueTools._test;
  const pub = JSON.parse(fs.readFileSync(path.join(root, "data", "league.json"), "utf8"));
  assert(L.validData(pub), "data/league.json has the expected shape");
  assert(pub.v >= L.BUILT_V, `data/league.json (${pub.v}) is not older than the app's built-in data (${L.BUILT_V})`);
  const clone = () => JSON.parse(JSON.stringify(pub));
  let bad = clone(); bad.threads = "Legion"; assert(!L.validData(bad), "threads must be a list");
  bad = clone(); bad.syn.Rin.R = { html: "<b>" }; assert(!L.validData(bad), "rewards must be text");
  bad = clone(); bad.presets.x = { name: "X", t: { Nobody: "R" } }; assert(!L.validData(bad), "presets only name real members");
  bad = clone(); bad.v = "yesterday"; assert(!L.validData(bad), "version must be a date");
  const older = clone(); older.v = "2026-01-01"; assert(!L.applyData(older), "older data is ignored");
  const newer = clone(); newer.v = "2099-01-01"; newer.threads = newer.threads.concat(["Delve"]); newer.syn.Rin.R = "Updated reward";
  assert(L.applyData(newer, "test"), "newer valid data is applied");
  assert(L.cur().THREADS.includes("Delve") && L.reward("Rin", "R") === "Updated reward", "the page uses the new data");
  ok(`league data: data/league.json (${pub.v}) is valid; newer data applies, bad or older data is ignored`);
} catch (e) { fail("league data: " + e.message); }

// trade companion hints and vendor recipe sets (functions pulled out of index.html into a sandbox)
try {
  const html = readIndex();
  const cut = (from, to) => { const a = html.indexOf(from), b = html.indexOf(to, a + 1); assert(a > 0 && b > a, "section " + from); return html.slice(a, b); };
  const fam = cut("const BASE_FAMILY=", "\nfunction stashFinds");
  const code = fam + "\n" + cut("/* ---------- trades (log whispers) ----------", "/* ---------- reminders (notifications) ---------- */");
  const ctx = { console, S: {}, fmt: (v) => String(Math.round(v)), stripTags: (x) => x, esc: (x) => x, $: () => null, ACCT: {}, DESK: null };
  vm.createContext(ctx);
  vm.runInContext(code + "\n;this.__t={recipeSets,recipeSlot,fairHint,tradeCmds,fillReply,quadTab,latestStashTrade,TRADES,chatRules,chatMatch};", ctx);
  const T = ctx.__t;
  // stash highlight: quad tabs by name, and the latest trade with a position (a buyer who has arrived comes first)
  ctx.S.quadTabs = ["Sell"]; assert(T.quadTab("sell") && !T.quadTab("Dump"), "quad tabs by name, any case");
  T.TRADES.push({ name: "a", t: 1, tab: "x", left: 1, top: 1 }, { name: "b", t: 3, tab: "x", left: 2, top: 2 }, { name: "c", t: 2, tab: "x", left: 3, top: 3, joined: true }, { name: "d", t: 9 });
  assert.strictEqual(T.latestStashTrade().name, "c", "a buyer in your hideout comes first"); T.TRADES.length = 0;
  // chat scanner rules
  const R = T.chatRules(["Mageblood -wtb", "carry", "/\\bmirror (service|tier)\\b/", "/[broken/"]);
  const C = { on: true, ch: { trade: true, global: true }, ignore: ["Spammer"] };
  const m = (ch, name, text) => T.chatMatch({ type: "chat", ch, name, text }, C, R);
  assert.strictEqual(m("trade", "A", "WTS Mageblood 150 div"), "Mageblood");
  assert.strictEqual(m("trade", "A", "WTB mageblood"), null, "-word excludes");
  assert.strictEqual(m("global", "B", "selling CARRY for uber elder"), "carry", "any case");
  assert.strictEqual(m("global", "B", "mirror service open"), "/\\bmirror (service|tier)\\b/", "regex keywords");
  assert.strictEqual(m("local", "B", "carry"), null, "channels you didn't pick are skipped");
  assert.strictEqual(m("trade", "Spammer", "carry"), null, "ignored names");
  ctx.S.logChar = "Me"; assert.strictEqual(m("trade", "Me", "carry"), null, "your own messages"); ctx.S.logChar = null;
  assert.strictEqual(T.chatMatch({ type: "chat", ch: "trade", name: "A", text: "carry" }, { ...C, on: false }, R), null, "off means off");
  const P = { cur: { "Chaos Orb": 1, "Divine Orb": 200 }, ex: { "Divine Orb": 200 }, items: { "Headhunter": [{ chaosValue: 3000 }] } };
  assert.strictEqual(T.fairHint({ dir: "in", bulk: true, item: "10 Divine Orb", amount: "1500", currency: "Chaos Orb" }, P).cls, "bad", "bulk offer 25% under is flagged");
  assert.strictEqual(T.fairHint({ dir: "in", bulk: true, item: "1 Divine Orb", amount: "205", currency: "Chaos Orb" }, P).cls, "", "fair bulk offer");
  assert(/under poe.ninja/.test(T.fairHint({ dir: "in", item: "Headhunter Leather Belt", amount: "5", currency: "divine" }, { ...P, items: { "Headhunter Leather Belt": [{ chaosValue: 3000 }] } }).text), "underpriced listing is flagged");
  assert.strictEqual(T.fairHint({ dir: "in", item: "Some Rare", amount: "5", currency: "chaos" }, P), null, "no hint without a market price");
  assert.strictEqual(T.fillReply("@{name} {item} for {price}", { name: "Bob", item: "Doom Loop", amount: "3", currency: "divine" }), "@Bob Doom Loop for 3 divine");
  assert(T.tradeCmds({ dir: "out", name: "Seller", item: "X" }).some(([l, c]) => c === "/hideout Seller"), "buying gets a hideout button");
  const W = (name, ilvl, unid, extra) => ({ slot: name, ilvl, unid: !!unid, ...(extra || {}) });
  const full = (ilvl, unid) => ["helmet", "body", "gloves", "boots", "belt", "amulet", "ring", "ring", "weapon2"].map((s) => W(s, ilvl, unid));
  let r = T.recipeSets([...full(65, true), ...full(80, false)]);
  assert.strictEqual(r.chaos.length, 1); assert.strictEqual(r.regal.length, 1); assert(r.chaos[0].unid && !r.regal[0].unid);
  r = T.recipeSets(full(70, false).filter((x) => x.slot !== "gloves"));
  assert.strictEqual(r.sets.length, 0); assert.deepStrictEqual(Array.from(r.missing), ["gloves"]);
  r = T.recipeSets([...full(70).filter((x) => x.slot !== "weapon2"), W("weapon1", 70), W("shield", 70)]);
  assert.strictEqual(r.sets.length, 1, "one-hander plus shield counts as the weapon");
  r = T.recipeSets(full(55));
  assert.strictEqual(r.sets.length, 0, "below item level 60 doesn't count");
  assert.strictEqual(T.recipeSlot({ baseType: "Two-Stone Ring" }), "ring");
  assert.strictEqual(T.recipeSlot({ baseType: "Thicket Bow", properties: [{ name: "Bow" }] }), "weapon2");
  assert.strictEqual(T.recipeSlot({ baseType: "Vaal Regalia", w: 2, h: 3, properties: [{ name: "Energy Shield" }] }), "body");
  ok("trade companion price hints and quick replies; chaos/regal recipe sets counted correctly");
} catch (e) { fail("trade companion / recipes: " + e.message); }

// GGG developer guidelines: no background clipboard polling, required disclaimer shown, no credentials in code
try {
  const mainSrc = fs.readFileSync(path.join(root, "main.js"), "utf8"), html = readIndex();
  assert(!/setInterval\([^)]*clip/i.test(mainSrc) && !/clipWatch\.poll\(/.test(mainSrc), "the clipboard is never read on a timer");
  assert(/bind\(cfg\.priceHotkey[\s\S]{0,80}clipRead\(\)/.test(mainSrc), "price checks read the clipboard from the hotkey");
  assert(html.includes("This product isn't affiliated with or endorsed by Grinding Gear Games in any way."), "GGG's disclaimer is shown in the app");
  assert(/oauthClientId: ""/.test(mainSrc) && !/client_secret/.test(mainSrc + fs.readFileSync(path.join(root, "lib", "ggg.js"), "utf8")), "no OAuth client id or secret is shipped in code");
  ok("GGG guidelines: clipboard read once per key press, disclaimer shown, no credentials in code");
} catch (e) { fail("GGG guidelines: " + e.message); }

// new leagues: league picker, and data/game.json (patch label, strategies, tips, map-mod wording) validated and applied safely
try {
  const { pickLeague } = require(path.join(root, "lib", "league.js"));
  const L = (ids) => ids.map((id) => ({ id, realm: "pc" }));
  assert.strictEqual(pickLeague(L(["Umbra", "Hardcore Umbra", "Standard", "Hardcore"]), {}).league, "Umbra", "first run picks the softcore challenge league");
  assert.strictEqual(pickLeague(L(["Ashes", "Hardcore Ashes", "Standard"]), { current: "Umbra", lastChallenge: "Umbra" }).league, "Ashes", "an ended league moves to the new one");
  // between leagues (GGG lists only Standard and Hardcore): park on Standard, then take up the next league when it launches
  const gap = pickLeague(L(["Standard", "Hardcore"]), { current: "Runes of Aldur", lastChallenge: "Runes of Aldur" });
  assert(gap.league === "Standard" && gap.fellBack, "an ended league with nothing new parks on Standard");
  assert.strictEqual(pickLeague(L(["Standard", "Hardcore"]), { current: "HC Runes of Aldur", lastChallenge: "Runes of Aldur" }).league, "Hardcore", "hardcore players park on Hardcore");
  assert.strictEqual(pickLeague(L(["Standard", "Hardcore"]), {}).league, "Standard", "first run between leagues uses Standard");
  assert.strictEqual(pickLeague(L(["Forbidden Rites", "Hardcore Forbidden Rites", "Standard", "Hardcore"]), { current: "Standard", lastChallenge: "Runes of Aldur", fellBack: true }).league, "Forbidden Rites", "the next league is taken up after parking");
  assert.strictEqual(pickLeague(L(["Forbidden Rites", "Standard"]), { current: "Standard", lastChallenge: "Runes of Aldur", fellBack: false }).league, "Standard", "someone who chose Standard stays there");
  assert.strictEqual(pickLeague(L(["Ashes", "Umbra", "Standard"]), { current: "Umbra", lastChallenge: "Umbra" }).reason, "launched", "a new launch is followed");
  assert.strictEqual(pickLeague(L(["Ashes", "Standard"]), { current: "Standard", lastChallenge: "Umbra" }).league, "Standard", "a deliberate Standard choice is kept");
  assert.strictEqual(pickLeague(L(["Ashes", "Standard"]), { current: "Umbra", lastChallenge: "Umbra", pinned: true }).league, "Umbra", "a pinned league is kept");
  assert.strictEqual(pickLeague(L(["SSF Ashes", "Ruthless Ashes", "Ashes"]), {}).league, "Ashes", "SSF and Ruthless are skipped");
  assert.strictEqual(pickLeague([], { current: "Umbra" }).league, "Umbra", "offline or empty list keeps the current league");
  const html = readIndex();
  const grab = (from, to) => { const a = html.indexOf(from), b = html.indexOf(to, a + 1); assert(a > 0 && b > a, "section " + from); return html.slice(a, b); };
  const tables = ["MAPMODS", "STRATS", "PROGRESS"].map((n) => { const a = html.indexOf(`const ${n}=[`); return html.slice(a, html.indexOf("\n];", a) + 3); }).join("\n");
  const mod = grab("/* ---------- game data: patch label", "// announcements from data/game.json");
  const ctx = { console, S: {}, LIVE: { cfg: {} }, $: () => null, document: { title: "" }, DESK: null, store: { get: () => null, set() {} }, renderAll() {} };
  vm.createContext(ctx);
  vm.runInContext(tables + "\n" + mod + "\n;this.__g={GAME,validGame,applyGame,STRATS,PROGRESS,MAPMODS};", ctx);
  const G = ctx.__g;
  const pub = JSON.parse(fs.readFileSync(path.join(root, "data", "game.json"), "utf8"));
  assert(G.validGame(pub), "data/game.json has the expected shape");
  assert(pub.v >= G.GAME.v, "data/game.json is not older than the built-in data");
  assert.strictEqual(pub.strats.length, G.STRATS.length, "data/game.json has every built-in strategy");
  const c = () => JSON.parse(JSON.stringify(pub));
  let bad = c(); bad.patch = "next"; assert(!G.validGame(bad), "patch must look like 3.31");
  bad = c(); bad.strats[0].threads = { Legion: "<img>" }; assert(!G.validGame(bad), "thread counts must be numbers");
  bad = c(); bad.notices = [{ id: "x", title: "Hi", body: "B", level: "script" }]; assert(!G.validGame(bad), "notice levels are limited");
  bad = c(); bad.mapmods.physref = { label: { a: 1 } }; assert(!G.validGame(bad), "map-mod text must be text");
  const next = c(); next.v = "2099-01-01"; next.patch = "3.31"; next.name = "Next League"; next.strats[0].name = "Legion (3.31)"; next.progressTips.p6 = "New tip"; next.mapmods.physref.frag = "reflect phys";
  next.notices = [{ id: "331", title: "3.31 is live", body: "Data is being updated.", level: "info" }];
  assert(G.applyGame(next, "test"), "newer valid data applies");
  assert.strictEqual(G.GAME.patch, "3.31"); assert.strictEqual(G.STRATS[0].name, "Legion (3.31)");
  assert.strictEqual(G.PROGRESS.find((p) => p.id === "p6").tip, "New tip"); assert.strictEqual(G.MAPMODS.find((m) => m.id === "physref").frag, "reflect phys");
  assert.strictEqual(typeof G.MAPMODS.find((m) => m.id === "physref").when, "function", "map-mod rules keep their build checks");
  const old = c(); old.v = "2000-01-01"; assert(!G.applyGame(old), "older data is ignored");
  assert(!/<title>Exile Companion 3\.30<\/title>/.test(html) || /document\.title=`Exile Companion \$\{GAME\.patch\}`/.test(html), "window title follows the game data");
  ok("new leagues: league picker follows launches (unless pinned); data/game.json valid, newer data applies, bad or older data is ignored");
} catch (e) { fail("new leagues: " + e.message); }

// data pipeline: sources.json matches the version labels inside the shipped data; keep-if-same restores label-only changes
try {
  const src = JSON.parse(fs.readFileSync(path.join(root, "data", "sources.json"), "utf8"));
  const label = (f, v) => { const s = fs.readFileSync(path.join(appDir, f), "utf8"); const m = s.match(new RegExp('"v":"([^"]+)"')); return m && m[1]; };
  assert.strictEqual(label("treedata.js"), src.skilltree, "treedata.js version matches data/sources.json");
  assert.strictEqual(label("atlasdata.js"), src.atlastree, "atlasdata.js version matches");
  assert.strictEqual(label("craftdata.js"), src.repoe, "craftdata.js version matches");
  assert.strictEqual(label("mapmods.js"), src.repoe, "mapmods.js version matches");
  assert.strictEqual(label("poe2ids.js"), `${src.repoe2} / ${src.pob2Tree}`, "poe2ids.js version matches");
  assert(/record the versions the shipped files really carry/.test(fs.readFileSync(path.join(root, "scripts", "update-data.sh"), "utf8")), "the data update writes sources.json from the shipped files' labels");
  assert.strictEqual(label("classart.js"), src.skilltree, "classart.js version matches");
  assert(String(label("itemart.js")).endsWith(" / " + src.repoe2), "itemart.js version matches");
  for (const s of ["scripts/update-data.sh", "scripts/trees.py", "scripts/keep-if-same.py", ".github/workflows/data-update.yml"]) assert(fs.existsSync(path.join(root, s)), s + " exists");
  const wf = fs.readFileSync(path.join(root, ".github", "workflows", "data-update.yml"), "utf8");
  assert(/schedule:/.test(wf) && /npm run check/.test(wf) && /gh pr create/.test(wf), "weekly workflow runs the checks and opens a pull request");
  assert(!/uses: [^@\s]+@(v\d|main|master)\b/.test(wf), "workflow actions are pinned to commits");
  const { execFileSync } = require("child_process");
  const tmp = fs.mkdtempSync(path.join(require("os").tmpdir(), "kis-")); fs.mkdirSync(path.join(tmp, "b"));
  fs.writeFileSync(path.join(tmp, "b", "x.js"), 'window.X={"v":"1","a":1};\n'); fs.writeFileSync(path.join(tmp, "x.js"), 'window.X={"v":"2","a":1};\n');
  fs.writeFileSync(path.join(tmp, "b", "y.js"), 'window.Y={"v":"1","a":1};\n'); fs.writeFileSync(path.join(tmp, "y.js"), 'window.Y={"v":"2","a":2};\n');
  try { execFileSync("python3", [path.join(root, "scripts", "keep-if-same.py"), path.join(tmp, "b"), path.join(tmp, "x.js"), path.join(tmp, "y.js")], { stdio: "pipe" });
    assert(fs.readFileSync(path.join(tmp, "x.js"), "utf8").includes('"v":"1"'), "a label-only change is put back");
    assert(fs.readFileSync(path.join(tmp, "y.js"), "utf8").includes('"v":"2"'), "a real change is kept");
    const zlib = require("zlib"), raw = Buffer.from("same table");
    fs.writeFileSync(path.join(tmp, "b", "z.js"), "window.Z=" + JSON.stringify({ v: "1", j: { a: { data: zlib.deflateSync(raw, { level: 9 }).toString("base64") } } }) + ";\n");
    fs.writeFileSync(path.join(tmp, "z.js"), "window.Z=" + JSON.stringify({ v: "2", j: { a: { data: zlib.deflateSync(raw, { level: 1 }).toString("base64") } } }) + ";\n");
    execFileSync("python3", [path.join(root, "scripts", "keep-if-same.py"), path.join(tmp, "b"), path.join(tmp, "z.js")], { stdio: "pipe" });
    assert(fs.readFileSync(path.join(tmp, "z.js"), "utf8").includes('"v":"1"'), "the same table compressed differently counts as unchanged");
  } catch (e) { if (e.code === "ENOENT") console.log("  (python3 not found: keep-if-same not exercised)"); else throw e; }
  ok("data pipeline: data/sources.json matches the shipped data; weekly workflow pinned and checked; label-only changes are ignored");
} catch (e) { fail("data pipeline: " + e.message); }

// crash log and safe-mode guard
try {
  const os = require("os");
  const { createLog, startupGuard } = require(path.join(root, "lib/crashlog"));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ec-log-"));
  const L = createLog(dir, { maxBytes: 300, redact: (s) => s.replace(/secret/g, "[x]") });
  L.error("index.html", "boom secret"); L.error("index.html", "boom secret"); L.error("index.html", "boom secret"); L.info("app", "next");
  const lines = L.tail(10);
  assert(lines.some((l) => /ERROR index.html: boom \[x\]/.test(l)), "log line written and redacted");
  assert(lines.some((l) => /repeated 2 more times/.test(l)), "repeats collapsed");
  for (let i = 0; i < 20; i++) L.warn("t", "line " + i);
  assert(fs.existsSync(path.join(dir, "app.old.log")) && fs.statSync(path.join(dir, "app.log")).size < 400, "log rotates");
  assert(L.tail(5).length === 5 && /line 19/.test(L.tail(1)[0]), "tail returns newest last");
  const gf = path.join(dir, "starting.json");
  let g = startupGuard(gf); assert(!g.unsafe && g.fails === 0, "first start is normal");
  g = startupGuard(gf); assert(g.fails === 1 && !g.unsafe, "one unfinished start");
  g = startupGuard(gf); assert(g.unsafe, "two unfinished starts -> safe mode");
  g.started(); g = startupGuard(gf); assert(!g.unsafe && g.fails === 0, "a finished start resets");
  const bad = createLog(path.join(gf, "nope"), {}); bad.error("x", "y"); assert(Array.isArray(bad.tail()), "an unusable log folder never throws");
  fs.rmSync(dir, { recursive: true, force: true });
  ok("crash log: redaction, repeats, rotation; safe mode after two unfinished starts");
} catch (e) { fail("crash log: " + e.message); }

// accessibility options reach every app window; good/bad colors come from variables so colorblind mode applies
try {
  for (const f of ["index.html", "price.html", "overlay.html"]) {
    const h = (f === "index.html" ? readIndex() : fs.readFileSync(path.join(root, "app", f), "utf8"));
    assert(h.includes('html[data-cb="1"][data-cb]') && h.includes("window.__applyA11y"), f + " has the accessibility options");
    assert(!/#71c27a(22|66)|#e0584b(22|66)|style="color:#(71c27a|e0584b)"/.test(h), f + " hardcodes good/bad colors");
  }
  const h = readIndex();
  assert(/class="skip" href="#main"/.test(h) && /<main id="main"/.test(h), "skip link");
  for (const f of ["index.html", "price.html", "overlay.html"]) assert(/d\.setZoom\(1\);h\.style\.zoom=/.test((f === "index.html" ? readIndex() : fs.readFileSync(path.join(root, "app", f), "utf8"))), f + " uses CSS zoom and resets Electron zoom");
  assert(fs.readFileSync(path.join(root, "app", "overlay.html"), "utf8").includes("u.overlayScale"), "overlay has its own text size");
  const rel = fs.readFileSync(path.join(root, ".github/workflows/release.yml"), "utf8");
  assert(rel.indexOf("smoke-windows.ps1") > 0 && rel.indexOf("smoke-windows.ps1") < rel.indexOf("gh release create"), "release runs the Windows test before publishing");
  // a saved state with parts missing still gets every default
  const m = h.match(/const S_DEFAULT=[\s\S]*?return s\}\)\(\);/); assert(m, "state loader found");
  const run = (saved) => vm.runInNewContext(m[0] + ";S", { store: { get: () => saved } });
  for (const saved of [null, {}, { ui: { scale: 125 } }, { progress: null, session: { maps: "x" } }, [1, 2]]) { const st = run(saved); assert(st.progress && typeof st.progress === "object" && Array.isArray(st.session.maps), "defaults for " + JSON.stringify(saved)); }
  assert(run({ progress: { p1: true }, divine: 200 }).progress.p1 === true && run({ divine: 200 }).divine === 200, "keeps saved values");
  ok("accessibility options in all windows, colors via variables, skip link; damaged saves get defaults");
} catch (e) { fail("accessibility: " + e.message); }

// characters: per-character keys never include shared (economy, settings) data; other characters' log events aren't recorded
try {
  const h = readIndex();
  const m = h.match(/const CHAR_KEYS=\[([^\]]+)\]/); assert(m, "CHAR_KEYS found");
  const keys = m[1].replace(/["\s]/g, "").split(",");
  for (const shared of ["ui", "divine", "netWorth", "trade", "tradeSaved", "sales", "watch", "league", "hints", "tourDone", "unlocked"]) assert(!keys.includes(shared), shared + " must stay shared");
  for (const own of ["progress", "campAct", "have", "atlasHashes", "mapsDone", "logChar", "session"]) assert(keys.includes(own), own + " must be per character");
  assert(/e\.type==="level"&&charFromLog\(e\.name\)\)\{/.test(h), "level events of another character are skipped");
  assert(!/\bprompt\(/.test(h.replace(/aria-label="[^"]*"/g, "")), "no window.prompt (Electron doesn't support it)");
  ok("characters: per-character data only, other characters' log events skipped, no prompt()");
} catch (e) { fail("characters: " + e.message); }

// fonts are bundled: no page loads anything from Google, and the license files ship with them
try {
  for (const f of fs.readdirSync(path.join(root, "app")).filter((x) => x.endsWith(".html"))) {
    const h = (f === "index.html" ? readIndex() : fs.readFileSync(path.join(root, "app", f), "utf8"));
    assert(!/fonts\.(googleapis|gstatic)\.com/.test(h), f + " still loads Google Fonts");
  }
  for (const f of ["Cinzel.woff", "SourceSans3.ttf", "OFL-Cinzel.txt", "OFL-SourceSans3.txt"]) assert(fs.statSync(path.join(root, "app", "fonts", f)).size > 1000, f);
  ok("fonts bundled (no Google Fonts requests), with their licenses");
} catch (e) { fail("fonts: " + e.message); }

// PoE 1 / PoE 2: logs, leagues, rate-limit groups, and a full PoE 2 price check against recorded API shapes
pending.push((async () => {
  try {
    const { candidateLogPaths } = require("../lib/logtail");
    const two = candidateLogPaths({}, "poe2"), one = candidateLogPaths({});
    assert(two.every((p) => /Path of Exile 2[\\/]/.test(p)) && one.every((p) => !/Path of Exile 2/.test(p)), "each game looks in its own folders");
    const { pickLeague } = require("../lib/league");
    const L2 = [{ id: "Forbidden Rites", realm: "poe2" }, { id: "HC Forbidden Rites", realm: "poe2" }, { id: "Standard", realm: "poe2" }];
    assert(pickLeague(L2, { realm: "poe2" }).league === "Forbidden Rites" && pickLeague(L2, {}).league === null, "PoE 2 leagues are read from the poe2 realm only");
    const { groupOf } = require("../lib/ratelimit");
    assert(groupOf("https://www.pathofexile.com/api/trade2/search/poe2/X") === "trade2-search" && groupOf("https://www.pathofexile.com/api/trade2/fetch/a") === "trade2-fetch" && groupOf("https://www.pathofexile.com/api/trade/search/X") === "trade-search", "PoE 2 trade requests are paced on their own");
    const m = fs.readFileSync(path.join(root, "main.js"), "utf8");
    assert(/function setGame\(/.test(m) && /cfg\.leagueByGame = by/.test(m) && /game: cfg\.game, reused/.test(m) && /api\/\$\{p2 \? "trade2" : "trade"\}\/data\/leagues/.test(m), "main keeps a league per game and tells the price check which game");
    const idx = readIndex();
    assert(/id="gameSwitch"/.test(idx) && /function applyGameMode\(/.test(idx) && /POE1_ONLY_TABS/.test(idx), "top-bar switch and PoE 1-only pages");

    // run price.html's script in a sandbox with recorded PoE 2 responses
    const h = fs.readFileSync(path.join(root, "app", "price.html"), "utf8").replace(/\r\n/g, "\n");
    const code = h.slice(h.indexOf('<script>\n"use strict";') + 8, h.lastIndexOf("</script>"));
    const els = {};
    const el = (id) => els[id] || (els[id] = { id, innerHTML: "", textContent: "", className: "", dataset: {}, style: {}, attrs: {}, querySelectorAll: () => [], onclick: null, setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k] ?? null; }, classList: { toggle() {}, add() {}, remove() {} } });
    const calls = [];
    const rings = [{ amount: 1, currency: "alch" }, { amount: 2, currency: "exalted" }, { amount: 1, currency: "divine" }];
    const http = async ({ url, method, body }) => {
      calls.push({ url, method, body });
      if (/poe\.ninja\/poe2\/api\/economy\/leagues/.test(url)) return { status: 200, data: [{ id: "Forbidden Rites", name: "Forbidden Rites" }] };
      if (/poe\.ninja\/poe2\/api\/economy\/exchange\/current\/overview.*type=Currency/.test(url)) return { status: 200, data: { core: { primary: "divine", secondary: "chaos", rates: { exalted: 400, chaos: 12.5 }, items: [{ id: "divine", name: "Divine Orb" }, { id: "exalted", name: "Exalted Orb" }, { id: "alch", name: "Orb of Alchemy" }] }, lines: [{ id: "exalted", primaryValue: 0.0025 }, { id: "alch", primaryValue: 0.01, sparkline: { totalChange: 7 } }] } };
      if (/poe\.ninja\/poe2\/api\/economy\/exchange/.test(url)) return { status: 200, data: { core: { primary: "divine", rates: { chaos: 12.5 }, items: [] }, lines: [] } };
      if (/poe\.ninja\/poe2\/api\/economy\/stash\/current\/item\/overview.*UniqueAccessories/.test(url)) return { status: 200, data: { core: { primary: "divine", rates: { chaos: 12.5 } }, lines: [{ name: "The Gnashing Sash", baseType: "Wide Belt", primaryValue: 2 }] } };
      if (/\/api\/trade2\/data\/stats/.test(url)) return { status: 200, data: { result: [{ id: "explicit", entries: [{ id: "explicit.stat_328541901", text: "# to Intelligence" }, { id: "explicit.stat_1671376347", text: "#% to Lightning Resistance" }, { id: "explicit.stat_736967255", text: "#% increased Chaos Damage" }] }, { id: "implicit", entries: [{ id: "implicit.stat_3917489142", text: "#% increased Rarity of Items found" }] }] } };
      if (/\/api\/trade2\/data\/static/.test(url)) return { status: 200, data: { result: [{ id: "Currency", entries: [{ id: "alch", text: "Orb of Alchemy" }, { id: "exalted", text: "Exalted Orb" }] }] } };
      if (/\/api\/trade2\/exchange\/poe2\/Forbidden%20Rites$/.test(url)) return { status: 200, data: { id: "EX1", total: 2, result: { a: { listing: { indexed: new Date().toISOString(), account: { name: "Seller#1", lastCharacterName: "SellChar", online: { status: "afk" } }, whisper: "hi", offers: [{ exchange: { currency: "exalted", amount: 9 }, item: { currency: "alch", amount: 3, stock: 120 } }] } }, b: { listing: { account: { name: "Other#2" }, offers: [{ exchange: { currency: "exalted", amount: 5 }, item: { currency: "alch", amount: 1, stock: 4 } }] } } } } };
      if (/\/api\/trade2\/search\/poe2\/Forbidden%20Rites$/.test(url)) return { status: 200, data: { id: "Q1", total: 3, result: ["a", "b", "c"] } };
      if (/\/api\/trade2\/fetch\/a,b,c\?query=Q1$/.test(url)) return { status: 200, data: { result: rings.map((p) => ({ listing: { price: { type: "~b/o", ...p }, account: { name: "x" }, indexed: new Date().toISOString() }, item: {} })) } };
      return { status: 404, data: null };
    };
    let onItem = null; const opened = [];
    const D = { http, onPriceItem: (cb) => { onItem = cb; }, closePrice() {}, openExternal: (u) => opened.push(u), detectLeague: async () => "Forbidden Rites", tradeWait: async () => 0, pobCompare: async () => { throw new Error("PoB must not run for PoE 2 yet"); } };
    const ctx = { window: { exileDesktop: D }, document: { getElementById: el, addEventListener() {}, documentElement: { style: {}, dataset: {} }, querySelectorAll: () => [] }, console, setTimeout, clearTimeout, URLSearchParams, Date, Math, JSON, Promise, encodeURIComponent, localStorage: { getItem: () => null, setItem() {} } };
    ctx.window.document = ctx.document; ctx.window.localStorage = ctx.localStorage;
    vm.runInNewContext(code, ctx);
    assert(typeof onItem === "function", "price window listens for items");
    const wait = async (re) => { for (let i = 0; i < 100; i++) { await new Promise((r) => setTimeout(r, 10)); if (re.test(el("main").innerHTML)) return true; } return false; };
    const ring = "Item Class: Rings\nRarity: Rare\nOblivion Knuckle\nGold Ring\n--------\nRequires: Level 33\n--------\nItem Level: 80\n--------\n11% increased [ItemRarity|Rarity of Items] found (implicit)\n--------\n20% increased [Chaos] Damage\n+19 to [Intelligence|Intelligence]\n+14% to [Resistances|Lightning Resistance]\n";
    onItem({ text: ring, league: "Forbidden Rites", game: "poe2" });
    assert(await wait(/Cheapest listed/), "PoE 2 rare gets listings: " + el("main").innerHTML.slice(0, 200));
    const search = calls.find((c) => c.method === "POST");
    assert(search && /\/api\/trade2\/search\/poe2\//.test(search.url), "searches the PoE 2 trade site");
    const ids = JSON.stringify(search.body);
    assert(/explicit\.stat_328541901/.test(ids) && /explicit\.stat_1671376347/.test(ids), "PoE 2 mod text (with [Tag|Text] markup) matches trade stats: " + ids);
    const html = el("main").innerHTML;
    // 1 alch = 0.01 div = 4 ex; listings shown in exalted orbs (the three come from one seller, so the price is their cheapest: 2 ex)
    assert(/>2 ex</.test(html) && /<td>4<\/td>/.test(html) && /≈ exalted/.test(html), "PoE 2 prices shown in exalted orbs: " + html.replace(/<[^>]+>/g, " ").slice(0, 300));
    assert(calls.some((c) => /poe\.ninja\/poe2\//.test(c.url)) && !calls.some((c) => /poe\.ninja\/poe1\//.test(c.url) || /\/api\/trade\//.test(c.url)), "no PoE 1 requests in PoE 2 mode");
    // unique belt: poe.ninja PoE 2 value (2 div = 800 ex)
    onItem({ text: "Item Class: Belts\nRarity: Unique\nThe Gnashing Sash\nWide Belt\n--------\nItem Level: 80\n", league: "Forbidden Rites", game: "poe2" });
    assert(await wait(/poe\.ninja value/), "PoE 2 unique gets a poe.ninja value");
    assert(/800 ex/.test(el("main").innerHTML), "unique value converted from divines: " + el("main").innerHTML.replace(/<[^>]+>/g, " ").slice(0, 200));
    // currency
    onItem({ text: "Item Class: Stackable Currency\nRarity: Currency\nOrb of Alchemy\n--------\nStack Size: 3/20\n--------\n", league: "Forbidden Rites", game: "poe2" });
    assert(await wait(/bulk/), "PoE 2 currency uses the exchange rate");
    assert(/12 ex/.test(el("main").innerHTML), "3 alchs = 12 ex: " + el("main").innerHTML.replace(/<[^>]+>/g, " ").slice(0, 200));
    for (let i = 0; i < 50 && !/Best ratio/.test(el("main").innerHTML); i++) await new Promise((r) => setTimeout(r, 10));
    const bh = el("main").innerHTML;
    const ex = calls.find((c) => /\/api\/trade2\/exchange\//.test(c.url));
    assert(ex && ex.body.query.want[0] === "alch" && ex.body.query.have[0] === "exalted", "bulk exchange asks for alchs paid in exalted orbs: " + JSON.stringify(ex && ex.body));
    assert(/Best ratio/.test(bh) && />3 exalted</.test(bh) && /SellChar/.test(bh) && /dot afk/.test(bh) && />120</.test(bh), "bulk offers show the ratio (9 ex for 3 = 3 each), stock, seller and AFK dot: " + bh.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 300));
    // the first search used the remembered listing type and PoE 2's filter groups
    assert(search.body.query.status.option === "available", "PoE 2 searches instant buyout + in person by default: " + search.body.query.status.option);
    calls.length = 0;
    onItem({ text: "Item Class: Rings\nRarity: Normal\nGold Ring\n--------\nItem Level: 82\n--------\n", league: "Forbidden Rites", game: "poe2" });
    for (let i = 0; i < 80 && !calls.some((c) => c.method === "POST"); i++) await new Promise((r) => setTimeout(r, 10));
    const nb = calls.find((c) => c.method === "POST");
    assert(nb && nb.body.query.filters.type_filters.filters.ilvl.min === 82 && !(nb.body.query.filters.misc_filters && nb.body.query.filters.misc_filters.filters.ilvl), "PoE 2 item level goes in the type filters: " + JSON.stringify(nb && nb.body.query.filters));
    await wait(/Cheapest listed/);
    assert(/class="chip on"[^>]*><button[^>]*data-ft="base"|data-ft="ilvl"/.test(el("main").innerHTML) && /id="oListing"/.test(el("main").innerHTML) && /One per seller/.test(el("main").innerHTML), "filter chips and trade options are shown");
    ok("PoE 1 / PoE 2: own log folders, leagues and rate limits; PoE 2 price check uses trade2 and poe.ninja PoE 2, priced in exalted orbs");
  } catch (e) { fail("PoE 1 / PoE 2: " + e.message); }
})());

// hourly price cache and Path of Building for PoE 2
try {
  const pc = require("../lib/pricecache");
  assert(pc.cachePath("https://poe.ninja/poe2/api/economy/exchange/current/overview?league=Forbidden%20Rites&type=Currency") === "poe2/forbidden-rites/exchange/Currency.json", "PoE 2 exchange path");
  assert(pc.cachePath("https://poe.ninja/poe1/api/economy/stash/current/item/overview?league=Hardcore%20Covens&type=SkillGem") === "poe1/hardcore-covens/item/SkillGem.json", "PoE 1 item path");
  assert(pc.cachePath("https://poe.ninja/poe1/api/economy/leagues") === "poe1/leagues.json" && pc.cachePath("https://poe.ninja/poe1/api/economy/stash/current/item/overview?league=X&type=Nope") === null && pc.cachePath("https://poe.ninja/poe1/builds") === null, "only known endpoints are cached");
  assert(pc.unwrap({ at: Date.now() - 60e3, data: [1] })[0] === 1 && pc.unwrap({ at: Date.now() - 4 * 3600e3, data: [1] }) === null && pc.unwrap(null) === null, "stale copies are ignored");
  // every poe.ninja request the app makes is one the cache holds
  const used = new Set();
  const srcs = ["app/price.html", "app/js/06-desktop.js", "app/js/07-features.js", "app/tradetools.js"].map((f) => fs.readFileSync(path.join(root, f), "utf8")).join("\n");
  for (const m of srcs.matchAll(/(?:for\(const (?:t|type) of |const (?:EX1|types|EXTRA_ITEM_TYPES)=)(\[[^\]]+\])/g)) { try { JSON.parse(m[1]).forEach((t) => used.add(t)); } catch (e) { /* not a type list */ } }
  const all = new Set(Object.values(pc.ENDPOINTS).flatMap((g) => Object.values(g).flat()));
  const missing = [...used].filter((t) => /^[A-Z]/.test(t) && !all.has(t) && !["Rings", "Amulets"].includes(t));
  assert(!missing.length, "types the app asks for but the cache doesn't save: " + missing.join(", "));
  const m = fs.readFileSync(path.join(root, "main.js"), "utf8");
  const blk = m.slice(m.indexOf('if (u.hostname === "poe.ninja") {'), m.indexOf("return httpDirect({ url, method"));
  assert(/fromPriceCache\(url\)/.test(blk) && !/httpDirect\(/.test(blk) && /status: 503/.test(blk), "poe.ninja prices come only from the hourly copy");
  assert(!/ALLOWED_HOSTS = \[[^\]]*"poe\.ninja"/.test(m), "poe.ninja isn't a host the app may call");
  const cj = fs.readFileSync(path.join(root, "scripts", "cache-prices.js"), "utf8");
  assert(/If-None-Match/.test(cj) && /contact: https:\/\/github\.com\/nickolusliquori\/exile-companion\/issues/.test(cj), "the hourly job uses conditional requests and names a contact");
  const pick = new Function(fs.readFileSync(path.join(root, "app", "js", "06-desktop.js"), "utf8").match(/function ninjaPick\([\s\S]*?\n\}/)[0] + "; return ninjaPick;")();
  const L1 = [{ id: "Covens", name: "Covens" }, { id: "Covens HC", name: "Hardcore Covens" }, { id: "Standard", name: "Standard" }, { id: "Hardcore", name: "Hardcore" }];
  assert(pick(L1, "Covens") === "Covens" && pick(L1, "SSF Covens") === "Covens" && pick(L1, "HC SSF Covens") === "Covens HC" && pick(L1, "Ruthless Covens") === "Covens" && pick(L1, "SSF Standard") === "Standard" && pick(L1, "Hardcore") === "Hardcore", "SSF and Ruthless use their trade league's prices");
  const wf = fs.readFileSync(path.join(root, ".github", "workflows", "prices.yml"), "utf8");
  assert(/actions: write/.test(wf) && /gh workflow run prices\.yml/.test(wf) && /if: always\(\) && github\.ref == 'refs\/heads\/main'/.test(wf) && /-s queued/.test(wf), "the price job starts its own next run");
  assert(/cron:/.test(wf) && /contents: write/.test(wf) && /git push -qf .* prices/.test(wf) && !/GITHUB_TOKEN\s*:/.test(wf.replace(/secrets\.GITHUB_TOKEN/g, "")), "hourly workflow publishes a one-commit prices branch");

  const pob = require("../lib/pob");
  assert(pob.pobCandidates({ APPDATA: "A" }, null, "poe2").some((d) => /Path of Building Community \(PoE2\)$/.test(d)) && !pob.pobCandidates({ APPDATA: "A" }).some((d) => /PoE2/.test(d)), "each game looks for its own Path of Building");
  const tmp = fs.mkdtempSync(path.join(require("os").tmpdir(), "pob2-"));
  fs.mkdirSync(path.join(tmp, "Modules")); fs.writeFileSync(path.join(tmp, "Launch.lua"), 'APP_NAME = "Path of Building (PoE2)"\n');
  assert(pob.pobGame(tmp) === "poe2" && pob.isPobDir(tmp, "poe2") && !pob.isPobDir(tmp, "poe1") && pob.findPob({}, tmp, "poe2") === tmp && pob.findPob({}, tmp, "poe1") === null, "PoE 2 installs are told apart from PoE 1 ones");
  assert(pob.slotsFor("Item Class: Quarterstaves\n", "poe2")[0] === "Weapon 1" && pob.slotsFor("Item Class: Foci\n", "poe2")[0] === "Weapon 2" && pob.slotsFor("Item Class: Charms\n", "poe2")[0] === "Charm 1" && pob.slotsFor("Item Class: Rings\n", "poe2").length === 2, "PoE 2 item classes map to slots");
  for (const f of ["HeadlessWrapper.lua", "_SimpleGraphic.def.lua", "LICENSE-PathOfBuilding-PoE2.md"]) assert(fs.existsSync(path.join(root, "pob", "poe2", f)), "pob/poe2/" + f);
  assert(/pobbuild\\poe2/.test(fs.readFileSync(path.join(root, "scripts", "pob", "build-pob-runtime.cmd"), "utf8")), "the PoE 2 helper files are packaged");
  const lua = fs.readFileSync(path.join(root, "pob", "pob-server.lua"), "utf8");
  assert(/function handlers\.stats/.test(lua) && /function handlers\.blank/.test(lua) && /spirit = num\(o\.Spirit\)/.test(lua), "server answers stats and blank builds, reports spirit");
  // PoE 2 build page: trade JSON reads like Ctrl+C text
  const code = fs.readFileSync(path.join(root, "app", "poe2.js"), "utf8");
  const w = {};
  vm.runInNewContext(code, { window: w, document: { getElementById: () => null }, S: {}, store: { get: () => null }, DESK: null, LIVE: {} });
  const t = w.Poe2._test.apiItemText({ frameType: 2, rarity: "Rare", name: "Doom Loop", typeLine: "Gold Ring", ilvl: 80, implicitMods: ["11% increased [ItemRarity|Rarity of Items] found"], runeMods: [{ description: "+10% to [Resistances|Cold Resistance]" }], explicitMods: [{ description: "+80 to maximum [Life|Life]" }, "+19 to [Intelligence|Intelligence]"], properties: [{ name: "[Quality]", values: [["+20%", 1]] }] }, "Ring 1");
  assert(t.startsWith("Item Class: Rings\nRarity: Rare\nDoom Loop\nGold Ring\n--------\n") && /11% increased Rarity of Items found \(implicit\)/.test(t) && /\+10% to Cold Resistance \(rune\)/.test(t) && /\n\+80 to maximum Life\n\+19 to Intelligence\n$/.test(t) && !/\[/.test(t), "PoE 2 trade item text: " + JSON.stringify(t));
  const wv = w.Poe2._test.weightsFor("Boots", { life: 100, es: 3000 });
  assert(wv.es === 1 && wv.life < 1 && wv.ms > 0, "energy shield builds weigh ES first; boots value movement speed");
  ok("price cache: every poe.ninja request the app makes is cached hourly and read first; Path of Building for PoE 2: install found, slots, server ops, trade items read like Ctrl+C text");
} catch (e) { fail("price cache / PoB PoE 2: " + e.message); }

// GGG's look: tree art from GGG's sprite sheets, item pictures from GGG's image server, PoE 2 Build Planner IDs
try {
  const load = (f, v) => { const w = {}; new Function("window", fs.readFileSync(path.join(appDir, f), "utf8"))(w); return w[v]; };
  for (const [f, v] of [["treedata.js", "SKILLTREE"], ["atlasdata.js", "ATLASTREE"]]) {
    const d = load(f, v), A = d.art;
    assert(A && A.ni.length === d.nodes.length, f + ": every node has its icon entry");
    assert(Object.values(A.sheets).every((zs) => zs.length === A.z.length && zs.every(([u]) => /^https:\/\/web\.poecdn\.com\/image\/passive-skill\//.test(u))), f + ": sprite sheets come from GGG's image server");
    assert(A.c.frame && A.c.frame[0].PSSkillFrame && A.c.groupBackground[0].PSGroupBackground1, f + ": frames and group backgrounds are there");
    const masteries = d.nodes.map((n, i) => [n, i]).filter(([n]) => n[3] === "m");
    assert(masteries.every(([, i]) => A.ma[i]), f + ": masteries have their icons");
  }
  const IA = load("itemart.js", "ITEMART");
  for (const [g, base, uni] of [["poe1", "Sadist Garb", "Headhunter"], ["poe2", "Golden Mantle", "Choir of the Storm"]]) {
    assert(IA[g].b[base] && IA[g].u[uni], g + ": known bases and uniques have pictures");
    assert(Object.values(IA[g].b).every(([p, w, h]) => !/^Art\/|\.dds$/.test(p) && w >= 1 && h >= 1 && w <= 4 && h <= 4), g + ": paths are short and sizes fit the inventory");
  }
  const ids = load("poe2ids.js", "POE2IDS");
  assert(Object.keys(ids.p).length > 3000 && ids.p["4"] === "lightning14" && ids.a.Deadeye === "Ranger1", "PoE 2 passive and ascendancy IDs");
  const p2 = fs.readFileSync(path.join(appDir, "poe2.js"), "utf8");
  const inv = JSON.parse(p2.match(/const INV=(\{[^}]+\})/)[1]);
  assert(Object.values(inv).every((v) => /^(Weapon1|Offhand1|Helm1|BodyArmour1|Gloves1|Boots1|Amulet1|Ring1|Ring2|Belt1)$/.test(v)), "only the main inventory IDs go into a .build file");
  const r2 = fs.readFileSync(path.join(appDir, "js", "02-render.js"), "utf8");
  assert(/const ART_BASE="https:\/\/web\.poecdn\.com\/image\/Art\/2DItems\/"/.test(r2) && /onerror/.test(r2), "item pictures come from GGG and fall back to slot icons");
  const m = fs.readFileSync(path.join(root, "main.js"), "utf8");
  assert(/"My Games", "Path of Exile 2", "BuildPlanner"/.test(m) && /JSON\.parse\(body\)/.test(m), "build files go to the game's documented folder and must be valid JSON");
  ok("GGG's look: tree sprites and frames, item pictures for PoE 1 and PoE 2, PoE 2 Build Planner IDs");
} catch (e) { fail("GGG's look: " + e.message); }

// 1.52: gem pictures and colours, class portraits, tree totals, build history
try {
  const load = (f, v) => { const w = {}; new Function("window", fs.readFileSync(path.join(appDir, f), "utf8"))(w); return w[v]; };
  const IA = load("itemart.js", "ITEMART"), CA = load("classart.js", "CLASSART");
  assert(IA.poe1.g["Lightning Arrow"][1] === "g" && IA.poe1.g["Mirage Archer"] && IA.poe1.g["Trinity"][1] === "b" && /^Gems\//.test(IA.poe1.g["Grace"][0]), "PoE 1 gems: picture and colour, supports also without \"Support\"");
  assert(Object.keys(IA.poe2.g).length > 300 && Object.values(IA.poe2.g).every(([, c]) => /^[rgbw]$/.test(c)), "PoE 2 gems have a colour");
  assert(CA.asc.Deadeye && CA.cls.Ranger && Object.values({ ...CA.asc, ...CA.cls }).every(([u]) => /^https:\/\/web\.poecdn\.com\/image\/passive-skill\//.test(u)), "portraits come from GGG's tree sprite sheets");
  const f7 = fs.readFileSync(path.join(appDir, "js", "07-features.js"), "utf8");
  const tt = new Function("stripTags", f7.match(/function treeTotals\([\s\S]*?\n\}/)[0] + "; return treeTotals;")((x) => x);
  const d = { nodes: [[1, 0, 0, "s", "a", "+10% to Fire Resistance"], [2, 0, 0, "s", "b", "+12% to Fire Resistance\n5% increased maximum Life"], [3, 0, 0, "m", "m", "+50% to Fire Resistance"], [4, 0, 0, "n", "c", "Adds 3 to 6 Fire Damage"], [5, 0, 0, "n", "d", "Adds 2 to 4 Fire Damage"]] };
  const tot = tt(d, new Set([1, 2, 3, 4, 5]));
  assert(tot[0].text === "+22% to Fire Resistance" && tot[0].n === 2, "same lines add up: " + JSON.stringify(tot[0]));
  assert(tot.some((x) => x.text === "Adds 5 to 10 Fire Damage") && !tot.some((x) => /\+50%|72%/.test(x.text)), "ranges add up per number; masteries aren't counted");
  const c1 = fs.readFileSync(path.join(appDir, "js", "01-core.js"), "utf8");
  const helpers = `function currentSpec(b){return b.spec}function currentSlots(b){return b.slots}function currentSkills(b){return b.skills}`;
  const bd = new Function(helpers + c1.match(/function buildDiff\([\s\S]*?\n\}/)[0] + "; const diffEmpty=" + c1.match(/const diffEmpty=([^;]+);/)[1] + "; return {buildDiff, diffEmpty};")();
  const A = { level: 80, spec: { ids: ["1", "2"] }, slots: [{ name: "Helmet", itemId: 1 }], items: { 1: { name: "Old Hat" } }, skills: [{ gems: [{ name: "Arc", level: 18 }, { name: "Trinity", level: 20 }] }] };
  const B = { level: 82, spec: { ids: ["2", "3"] }, slots: [{ name: "Helmet", itemId: 1 }], items: { 1: { name: "Devoto's Devotion" } }, skills: [{ gems: [{ name: "Arc", level: 20 }, { name: "Grace", level: 20 }] }] };
  const df = bd.buildDiff(A, B);
  assert(JSON.stringify(df.level) === "[80,82]" && df.passAdd[0] === 3 && df.passRem[0] === 1 && df.gear[0][2] === "Devoto's Devotion" && df.gemAdd[0] === "Grace" && df.gemRem[0] === "Trinity" && df.gemLvl[0][2] === 20, "the diff sees level, passives, gear and gems");
  assert(bd.diffEmpty(bd.buildDiff(A, A)), "an unchanged re-import records nothing");
  assert(/hist\.\"\+slot|"hist\."\+slot/.test(c1) && /kept>5/.test(c1), "history keeps a few exports and is per slot");
  ok("1.52: gem pictures and colours, class portraits from GGG's sheets, tree totals add up, build history diff");
} catch (e) { fail("1.52 visuals: " + e.message); }

// 1.53: GGG's pictures everywhere: currency icons, sockets and links, stash grid, map and card art, ascendancy art
try {
  const load = (f, v) => { const w = {}; new Function("window", fs.readFileSync(path.join(appDir, f), "utf8"))(w); return w[v]; };
  const IA = load("itemart.js", "ITEMART"), CA = load("classart.js", "CLASSART");
  assert(/^Maps\//.test(IA.poe1.m["Strand Map"]) && /^Divination\//.test(IA.poe1.m["The Doctor"]) && IA.poe2.m["Waystone (Tier 1)"], "map, waystone and card pictures");
  assert(CA.big.Deadeye && CA.big.Deadeye[3] > 300, "a large ascendancy portrait for the Build header");
  const d6 = fs.readFileSync(path.join(appDir, "js", "06-desktop.js"), "utf8");
  const ic = new Function("esc", "fmt", "isP2", "moneyTxt", d6.slice(d6.indexOf("const POECDN="), d6.indexOf("/* ---------- prices from poe.ninja")) + "; return {pIcons, iconOf, moneyHtml};")((x) => String(x), (n) => String(Math.round(n)), () => false, (c) => c + "c");
  const P = { div: 200, cur: {}, items: { "Headhunter": [{ icon: "https://web.poecdn.com/gen/image/x/HH.png" }], "map:Strand": [{ icon: "https://evil.example/x.png" }] } };
  ic.pIcons(P, { currencyDetails: [{ name: "Divine Orb", tradeId: "divine", icon: "https://web.poecdn.com/gen/image/d.png" }, { name: "Chaos Orb", tradeId: "chaos", icon: "https://web.poecdn.com/gen/image/c.png" }] });
  ic.pIcons(P, { core: { items: [{ id: "exalted", name: "Exalted Orb", image: "/gen/image/e.png" }] }, items: [{ id: "x", name: "Bad", image: "https://evil.example/b.png" }] });
  assert(ic.iconOf(P, "Headhunter") && ic.iconOf(P, "Exalted Orb") === "https://web.poecdn.com/gen/image/e.png" && !ic.iconOf(P, "Bad") && !ic.iconOf(P, "Strand"), "pictures only from GGG's image server");
  assert(/<img class="coin" src="https:\/\/web\.poecdn\.com\/gen\/image\/d\.png"/.test(ic.moneyHtml(400, P)) && /c\.png/.test(ic.moneyHtml(50, P)), "amounts carry the currency's own icon");
  // sockets: PoB's "Sockets:" line and GGG's sockets array both become "R-G-B B"
  const c1 = fs.readFileSync(path.join(appDir, "js", "01-core.js"), "utf8");
  assert(/it\.sockets=m\[1\]/.test(c1), "Path of Building sockets are read");
  const api = new Function("stripTags", "FRAME", d6.match(/function apiItem\([\s\S]*?\n\}/)[0] + "; return apiItem;")((x) => x, {});
  assert.strictEqual(api({ typeLine: "Vaal Regalia", w: 2, h: 3, sockets: [{ group: 0, sColour: "R" }, { group: 0, sColour: "G" }, { group: 1, sColour: "B" }] }, "1").sockets, "R-G B", "GGG's sockets keep their link groups");
  const r2 = fs.readFileSync(path.join(appDir, "js", "02-render.js"), "utf8");
  const sk = new Function("esc", "gemArt", "currentSkills", r2.slice(r2.indexOf("function socketsOf("), r2.indexOf("function artHtml(")) + "; return {socketsOf, linksOf, socketsHtml, socketGems};")((x) => String(x), (n) => ({ url: null, col: { Arc: "b", Trinity: "b", "Lightning Arrow": "g", Grace: "g", Herald: "r" }[n] || "w" }), (b) => b.skills);
  assert(sk.linksOf({ sockets: "G-G-G-G-B-R" }) === 6 && sk.linksOf({ sockets: "R-G B-B" }) === 2 && sk.linksOf({}) === 0, "link counts");
  const h6 = sk.socketsHtml({ sockets: "R-G-B-B-B-B" }, 2, 3);
  assert((h6.match(/class="sock /g) || []).length === 6 && (h6.match(/class="slink /g) || []).length === 5, "six sockets, five links");
  // which gem goes where: by colour and order from the build, exactly from GGG's data for a synced character
  const bld = { skills: [{ slot: "Body Armour", gems: [{ name: "Arc", level: 20, quality: 20 }, { name: "Lightning Arrow", level: 21, quality: 0 }, { name: "Herald", level: 1 }] }, { slot: "Helmet", gems: [{ name: "Grace" }] }] };
  const sg2 = sk.socketGems(bld, "Body Armour", { sockets: "R-G-B" });
  assert(sg2[0].name === "Herald" && sg2[1].name === "Lightning Arrow" && sg2[2].name === "Arc", "gems placed by colour: " + JSON.stringify(sg2.map((g) => g && g.name)));
  const ex = sk.socketGems(bld, "Body Armour", { sockets: "R-G", socketed: [{ socket: 1, name: "Grace", level: 20 }] });
  assert(!ex[0] && ex[1].name === "Grace", "a synced item uses GGG's socket numbers");
  const hg = sk.socketsHtml({ sockets: "R-G" }, 2, 1, [{ name: "Herald", level: 20, quality: 20 }]);
  assert(/data-g="Herald · level 20 · 20%"/.test(hg) && /data-g="Empty socket"/.test(hg), "hover labels name the gem");
  // stash grid: the whispered cell finds the item covering it
  const sg = d6.slice(d6.indexOf("function stashGridHtml("), d6.indexOf("function tradeLi("));
  const STASHVIEW = { sell: { items: [{ x: 2, y: 4, w: 2, h: 3, icon: "https://web.poecdn.com/x.png", typeLine: "Vaal Regalia", name: "Doom Shell" }], at: Date.now(), quad: false } };
  const gh = new Function("STASHVIEW", "quadTab", "esc", "stripTags", "POECDN", "tabByName", "DESK", sg + "; return stashGridHtml;")(STASHVIEW, () => false, (x) => String(x), (x) => x, /^https:\/\/web\.poecdn\.com\//, () => null, null);
  const g1 = gh({ tab: "sell", left: 4, top: 6 });
  assert(/Doom Shell/.test(g1) && (g1.match(/sgi on/g) || []).length === 1, "the whispered cell lights up the item covering it");
  assert(/--n:12/.test(gh({ tab: "other", left: 1, top: 1 })), "a tab without items still shows the cell");
  ok("1.53: GGG's pictures for currency, uniques and maps; sockets and links; stash grid; map, card and ascendancy art");
} catch (e) { fail("1.53 visuals: " + e.message); }

// 1.54: game-style tooltips for gems and passives, ascendancy tree, jewels, damage breakdown, node power
try {
  const u9 = fs.readFileSync(path.join(appDir, "js", "09-ui.js"), "utf8");
  const tips = new Function("esc", "stripTags", "isP2", "loadScriptOnce", "window",
    "let GEMTIPS_P=null,tipFor=null;const GEMTIPS=window.GEMTIPS;" + u9.slice(u9.indexOf("function gemTipHtml("), u9.indexOf("function tipItemFor(")) + "; return {gemTipHtml, passiveTipHtml};")(
    (x) => String(x), (x) => x, () => false, () => Promise.resolve(), { GEMTIPS: { poe1: { Fireball: ["Projectile, Spell", "Unleashes a ball of fire.", ["25% chance to Ignite"], 750] } } });
  const gt = tips.gemTipHtml({ name: "Fireball", level: 20, quality: 20 }, { label: "Main", slot: "Weapon 1" });
  assert(/th GEM/.test(gt) && /Projectile, Spell/.test(gt) && /0\.75 sec/.test(gt) && /25% chance to Ignite/.test(gt) && /In Main \(Weapon 1\)/.test(gt), "gem tooltip: " + gt);
  assert(/<div>Support<\/div>/.test(tips.gemTipHtml({ name: "Added Fire Damage Support", level: 1 })), "supports are labelled");
  const pt = tips.passiveTipHtml([1, 0, 0, "k", "Resolute Technique", "Your hits can't be evaded\nNever deal critical strikes"], "Allocated", "#0f0");
  assert(/th KEYSTONE/.test(pt) && (pt.match(/class="tm"/g) || []).length === 2 && /Allocated/.test(pt), "keystone tooltip");
  // GGG's tooltip art is protected, so the frames are CSS
  const css = fs.readFileSync(path.join(appDir, "css", "app.css"), "utf8");
  assert(!/poecdn\.com\/protected/.test(css + u9), "no protected GGG art");
  // data files
  const gtxt = fs.readFileSync(path.join(appDir, "gemtips.js"), "utf8"), G2 = {}; new Function("window", gtxt)(G2);
  assert(Object.keys(G2.GEMTIPS.poe1).length > 500 && Object.keys(G2.GEMTIPS.poe2).length > 500, "gem tooltip data for both games");
  const atxt = fs.readFileSync(path.join(appDir, "ascdata.js"), "utf8"), A2 = {}; new Function("window", atxt)(A2);
  const asc = A2.ASCTREE.asc, an = Object.keys(asc);
  assert(an.length >= 19 && an.includes("Necromancer") && asc.Necromancer.nodes.length > 10 && /^https:\/\/web\.poecdn\.com\//.test(A2.ASCTREE.sheet[0]), "ascendancy trees from GGG's export");
  // jewel radius is read from the item text
  const c1 = fs.readFileSync(path.join(appDir, "js", "01-core.js"), "utf8");
  assert(/Radius:/.test(c1) && /it\.radius=/.test(c1), "jewel radius is parsed");
  const f7 = fs.readFileSync(path.join(appDir, "js", "07-features.js"), "utf8");
  const JR = new Function(f7.match(/const JEWEL_R=\{[^}]*\};/)[0] + "return JEWEL_R;")();
  assert(JR.large === 1500 && JR.medium === 1200 && JR.small === 800, "jewel radii");
  // damage breakdown
  const r2 = fs.readFileSync(path.join(appDir, "js", "02-render.js"), "utf8");
  const dh = new Function("fmt", "DESK", r2.match(/function damageHtml\([\s\S]*?\n\}/)[0] + "; return damageHtml;")((v) => String(Math.round(v)), null);
  const d1 = dh({ stats: { TotalDPS: 1000, IgniteDPS: 500, AverageHit: 200, Speed: 5, CritChance: 50, CombinedDPS: 1500 } });
  assert(/class="dbar"/.test(d1) && /Hit 67%/.test(d1) && /Ignite 33%/.test(d1) && /Average hit/.test(d1), "damage breakdown bar and rows");
  assert(/headline numbers/.test(dh({ stats: { CombinedDPS: 10 } })), "thin exports explain why");
  // weapon set II
  assert(/data-ws/.test(r2) && /S\.weaponSet/.test(r2), "weapon set switch");
  // node power: PoB handler, IPC and preload
  const lua = fs.readFileSync(path.join(__dirname, "..", "pob", "pob-server.lua"), "utf8");
  assert(/function handlers\.power/.test(lua) && /addNodes = add/.test(lua), "Path of Building power handler");
  assert(/ipcMain\.handle\("pob:power"/.test(fs.readFileSync(path.join(__dirname, "..", "main.js"), "utf8")) && /pobPower:/.test(fs.readFileSync(path.join(__dirname, "..", "preload.js"), "utf8")), "node power is wired up");
  const pg = new Function("TV", f7.match(/function powerGain\(p\)\{[^\n]*\}/)[0] + ";" + f7.match(/function powerTop\(n\)\{[^\n]*\}/)[0] + "; return {powerGain, powerTop};");
  const TVx = { powerM: "dps", power: { now: { dps: 1000, life: 5000 }, nodes: { 1: { id: 1, dist: 1, dps: 1100, life: 5000 }, 2: { id: 2, dist: 4, dps: 1200, life: 5000 }, 3: { id: 3, dist: 1, dps: 990, life: 5000 } } } };
  const pw = pg(TVx);
  assert(Math.abs(pw.powerGain(TVx.power.nodes[1]) - 10) < 1e-9, "gain is a percentage");
  const top = pw.powerTop(5).map((x) => x.p.id);
  assert(top[0] === 1 && top[1] === 2 && !top.includes(3), "best per point first, losses left out: " + top);
  ok("1.54: gem and passive tooltips, ascendancy trees, jewel radii, damage breakdown, weapon sets, node power");
} catch (e) { fail("1.54 visuals: " + e.message); }

// 1.55: PoE 2 on GGG's currency exchange and filter upload; the Twitch channel linked to the GGG account
pending.push((async () => { try {
  const { GGG } = require("../lib/ggg");
  const calls = [], hdr = { get: () => null };
  const fetchImpl = async (url, o = {}) => { calls.push({ url, body: o.body ? JSON.parse(o.body) : null }); return { ok: true, status: 200, headers: hdr, json: async () => (/profile/.test(url) ? { name: "x#1", twitch: { name: "SomeStreamer" } } : /item-filter/.test(url) ? { filter: { id: "f1" } } : { next_change_id: 1, markets: [] }) }; };
  const st = { oauth: { access_token: "t", expires: Date.now() + 3600e3 } };
  const g = new GGG({ store: { get: (k) => st[k], set: (k, v) => { st[k] = v; } }, userAgent: () => "test", openExternal: () => {}, fetchImpl });
  await g.currencyHour(1700000000, "poe2"); await g.currencyHour(1700000000); await g.currencyHour(null, "poe2");
  assert.deepStrictEqual(calls.map((c) => c.url), ["https://web.poecdn.com/api/currency-exchange/poe2/1700000000", "https://web.poecdn.com/api/currency-exchange/1700000000", "https://web.poecdn.com/api/currency-exchange/poe2"], "currency exchange realm goes before the hour");
  await g.saveFilter({ name: "Exile Companion", text: "Show", realm: "poe2" }); await g.saveFilter({ id: "f1", name: "Exile Companion", text: "Show" });
  const fb = calls.filter((c) => /item-filter/.test(c.url));
  assert(fb[0].body.realm === "poe2" && fb[1].body.realm === "pc" && /item-filter\/f1\?validate=true$/.test(fb[1].url), "filters upload to the game they're for");
  assert((await g.profile()).twitch.name === "SomeStreamer", "profile read");
  const mj = fs.readFileSync(path.join(__dirname, "..", "main.js"), "utf8");
  assert(/cfg\.twitchChannel \|\| cfg\.gggTwitch \|\|/.test(mj) && /"Path of Exile 2" : "Path of Exile"/.test(mj) && /cxHour\(a\.id, a\.realm\)/.test(mj), "main wiring");
  // prices against exalted orbs in PoE 2, chaos in PoE 1
  const d6 = fs.readFileSync(path.join(appDir, "js", "06-desktop.js"), "utf8");
  const cs = new Function(d6.match(/const CX_EX=[^\n]*\n/)[0] + d6.match(/const CX_BASES=[^\n]*\n/)[0] + d6.match(/function cxSeries\([\s\S]*?\n\}/)[0] + "; return {cxSeries, CX_BASES};")();
  const EX = "Metadata/Items/Currency/CurrencyAddModToRare", DIV = "Metadata/Items/Currency/CurrencyModValues", CH = "Metadata/Items/Currency/CurrencyRerollRare";
  const hours = [1, 2].map((h) => ({ id: h * 3600, markets: [{ league: "Dawn", market_id: `${EX}|${DIV}`, volume_traded: { [EX]: 400 * h, [DIV]: 1 } }, { league: "Dawn", market_pair: [CH, EX], volume_traded: { [EX]: 10, [CH]: 20 } }, { league: "Other", market_pair: [EX, "R"], volume_traded: { [EX]: 9, R: 9 } }, { league: "Dawn", market_pair: ["chaos", "exalted"], volume_traded: { chaos: 30, exalted: 1 } }] }));
  const o2 = cs.cxSeries(hours, "Dawn", cs.CX_BASES.poe2);
  assert(o2.base === EX && o2.rows[0].k === DIV && o2.rows[0].pts[1].v === 800 && Math.abs(o2.rows.find((r) => r.k === CH).pts[0].v - 0.5) < 1e-9 && !o2.rows.some((r) => r.k === "R"), "PoE 2 prices in exalted: " + JSON.stringify(o2.rows.map((r) => r.k)));
  assert(cs.cxSeries(hours, "Dawn", cs.CX_BASES.poe1).rows[0].k === "exalted", "PoE 1 prices in chaos");
  assert(/const gems=p2\?\[\]/.test(d6) && /if\(!p2\) L\.push\("# Campaign helpers/.test(d6), "PoE 2 filter rules skip gems and links");
  const ids = {}; new Function("window", fs.readFileSync(path.join(appDir, "poe2ids.js"), "utf8"))(ids);
  assert(ids.POE2IDS.n["Currency/CurrencyAddModToRare"] === "Exalted Orb" && ids.POE2IDS.n["Currency/CurrencyModValues"] === "Divine Orb", "PoE 2 item names for the exchange");
  ok("1.55: PoE 2 currency exchange (in exalted) and filter upload; GGG-linked Twitch channel");
} catch (e) { fail("1.55 API: " + e.message); } })());

// 1.56: easy to find: the setup asks which game, long pages get "On this page" chips, the PoE 2 filter sits on the PoE 2 Build page
try {
  const u9 = fs.readFileSync(path.join(appDir, "js", "09-ui.js"), "utf8"), w8 = fs.readFileSync(path.join(appDir, "js", "08-wiring.js"), "utf8");
  assert(/\[\["game","Your game"\],\["goal","Goal build"\]\]/.test(u9) && /data-wzgame/.test(u9) && /P\.importBuild\(\$\("wzCode"\)\.value\)/.test(u9), "the wizard asks which game and imports PoE 2 builds");
  assert(/const AUTO_SECNAV=\[/.test(w8) && /function autoSecnav\(name\)/.test(w8), "long pages get On this page chips");
  const d6 = fs.readFileSync(path.join(appDir, "js", "06-desktop.js"), "utf8");
  assert(/el=\$\(p2\?"p2Filter":"shopFilter"\)/.test(d6) && /id="p2Filter"/.test(fs.readFileSync(path.join(appDir, "poe2.js"), "utf8")), "the PoE 2 loot filter is on the PoE 2 Build page");
  // every picture the README shows is in the repository
  const readme = fs.readFileSync(path.join(__dirname, "..", "README.md"), "utf8");
  const pics = [...new Set(readme.match(/docs\/screenshots\/[\w-]+\.jpg/g) || [])];
  const missing = pics.filter((f) => !fs.existsSync(path.join(__dirname, "..", f)));
  assert(pics.length >= 10 && !missing.length, "README pictures: " + missing.join(", "));
  ok("1.56: setup asks which game; On this page chips; PoE 2 loot filter on its Build page; README pictures present");
} catch (e) { fail("1.56 findability: " + e.message); }

// 1.57: news from Steam, NeverSink's filters from GitHub
try {
  const mj = fs.readFileSync(path.join(__dirname, "..", "main.js"), "utf8");
  assert(/STEAM_APP = \{ poe1: 238960, poe2: 2694490 \}/.test(mj) && /feeds=steam_community_announcements/.test(mj), "news from GGG's Steam announcements");
  assert(/raw\.githubusercontent\.com\/NeverSinkDev\/\$\{repo\}/.test(mj) && /NeverSink-Filter-for-PoE2\/main/.test(mj) && /if \(!same\) fs\.writeFileSync/.test(mj), "NeverSink's filters, saved without overwriting");
  assert(!/poeprices/.test(mj + fs.readFileSync(path.join(appDir, "price.html"), "utf8")), "poeprices.info is gone (its domain is for sale): never call it");
  ok("1.57: Steam news, NeverSink's filters");
} catch (e) { fail("1.57 sources: " + e.message); }

// 1.58: PoE 2's zone-by-zone campaign route for 1.0
try {
  const src = fs.readFileSync(path.join(appDir, "poe2.js"), "utf8");
  const C = new Function(src.slice(src.indexOf("const CAMP2=["), src.indexOf("const K2=")) + ";return {CAMP2,ZONE2ACT};")();
  assert(C.CAMP2.length === 6 && C.CAMP2.map((a) => a.act).join() === "1,2,3,4,5,6", "six acts");
  // every one of 1.0's 96 campaign zones is on the route, once
  const zones = C.CAMP2.flatMap((a) => a.steps.flatMap((x) => x.z || []));
  assert(zones.length === 96 && new Set(zones).size === 96, "96 zones: " + zones.length);
  assert(C.ZONE2ACT["oriath harbour"].act === 5 && C.ZONE2ACT["nexus of nightmare"].act === 6 && C.ZONE2ACT["the riverbank"].act === 1, "zone lookup");
  assert(C.CAMP2.every((a) => a.steps.filter((x) => x.k === "boss").length === 1 && a.steps[a.steps.length - 1].k === "boss"), "each act ends with its boss");
  assert(C.CAMP2[4].town === "The Hideaway" && C.CAMP2[5].town === "All That Remains", "1.0 towns");
  // 1.0: two Books of Specialisation (or other +2 rewards) in every act, 24 weapon set passive points in all
  assert(C.CAMP2.every((a) => a.steps.filter((x) => /\+2 weapon set passive points/.test(x.t)).length === 2), "two point rewards in each act");
  assert(/\+40 Spirit/.test(C.CAMP2[4].steps.map((x) => x.t).join()), "Act 5's Gemcrust Skull");
  // the overlay's next steps
  const ov = new Function("S", src.slice(src.indexOf("const CAMP2=["), src.indexOf("const K2=")) + src.match(/function campHere\(name\)\{[^\n]*\}/)[0] + ";" + src.slice(src.indexOf("function campOverlay("), src.indexOf("P2.campOverlay=")) + ";return campOverlay;");
  const S1 = { p2: { camp: { "5-0": true, "5-1": true } } }, o1 = ov(S1)("The Grand Arena");
  assert(o1.act === 5 && o1.steps[0].here && /Grand Arena/.test(o1.steps[0].text) && o1.steps[0].key === "p2:5-3" && o1.steps.length <= 4, "overlay starts at your step: " + JSON.stringify(o1.steps[0]));
  const o2 = ov({ p2: { camp: { "1-0": true } } })(null);
  assert(o2.act === 1 && o2.steps[0].key === "p2:1-1", "no zone: the first open act");
  const all = {}; for (let a = 1; a <= 6; a++) for (let i = 0; i < 12; i++) all[a + "-" + i] = true;
  assert(ov({ p2: { camp: all } })(null) === null && ov({ p2: { camp: all } })("Oriath Harbour").act === 5, "a finished campaign leaves the overlay to maps, unless you walk back in");
  ok("1.58: PoE 2 1.0 campaign route, 6 acts and 96 zones, on the overlay too");
} catch (e) { fail("1.58 PoE 2 route: " + e.message); }

// 1.60: the PoE 2 Build page draws gear, skills, damage and the passive tree
try {
  const w = {}; new Function("window", fs.readFileSync(path.join(appDir, "tree2data.js"), "utf8"))(w);
  const T = w.TREE2, N = T.nodes;
  assert(N.length > 4000 && T.edges.length > 5000 && /Path of Building for PoE 2/.test(T.v), "PoE 2 tree data: " + N.length);
  const zo = N.find((n) => n[4] === "Zealot's Oath");
  assert(zo && zo[3] === "k" && /Energy Shield does not Recharge/.test(zo[5]), "keystones carry their text");
  assert(T.edges.every(([a, b]) => N[a][6] === N[b][6]), "no lines between the tree and an ascendancy");
  assert(new Set(N.filter((n) => n[6]).map((n) => n[6])).size >= 19, "ascendancy passives kept for the list");
  const [x0, y0, x1, y1] = T.b; assert(x1 - x0 > 10000 && y1 - y0 > 10000, "bounds");
  const src = fs.readFileSync(path.join(appDir, "poe2.js"), "utf8"), u9 = fs.readFileSync(path.join(appDir, "js", "09-ui.js"), "utf8");
  assert(/replace\(\/<\(\\\/\?\)PathOfBuilding2\\b\/g,"<\$1PathOfBuilding"\)/.test(src) && /id="p2Tree"/.test(src) && /P2\.tipHtml=/.test(src), "PoE 2 build read with the PoE 1 reader; cards and tooltips");
  assert(/\[data-p2tip\]/.test(u9) && /el\.dataset\.p2tip/.test(u9), "the shared tooltip answers PoE 2 cards");
  // the Lua reader the generator uses
  const out = require("child_process").execFileSync("python3", ["-c", "import sys;sys.path.insert(0,'scripts');import lualite,json;print(json.dumps(lualite.parse('return { a={ [1]=\"x\", [2]=-3.5 }, [\"b c\"]=true, d={ 1, 2 }, e=nil }')))"], { cwd: path.join(__dirname, "..") }).toString();
  assert.deepStrictEqual(JSON.parse(out), { a: { 1: "x", 2: -3.5 }, "b c": true, d: [1, 2], e: null }, "lualite: " + out);
  ok("1.60: PoE 2 Build page: tree data, tooltips, Lua reader");
} catch (e) { fail("1.60 PoE 2 build page: " + e.message); }

// 1.61: PoE 2 waystone mods judged for your build
try {
  const src = fs.readFileSync(path.join(appDir, "poe2.js"), "utf8");
  const grab = (re) => src.match(re)[0];
  const W = new Function("currentSkills", "window", grab(/const CURSES2=[^\n]*\n/) + grab(/function traits2\(b\)\{[\s\S]*?\n\}/) + src.slice(src.indexOf("const W2RULES=["), src.indexOf("// handed to the price check")) + ";return {traits2,waystoneAvoid,W2RULES};");
  const mk = (stats, gems) => ({ stats, gems });
  const cs = (b) => [{ gems: b.gems.map((name) => ({ name, enabled: true })) }];
  const w = { GEMTIPS: { poe2: { "Lightning Arrow": ["Attack, Projectile, Lightning"] } } };
  const M = W(cs, w);
  // every rule matches a mod line from 1.0's waystones (RePoE 1.0.0.4)
  const lines = ["-4% maximum Player Resistances", "Players have 25% less Recovery Rate of Life and Energy Shield", "25% less effect of Curses on Monsters", "+22% Monster Elemental Resistances",
    "Monster Damage Penetrates 7% Elemental Resistances", "Monsters deal 7% of Damage as Extra Chaos", "Monsters have 100% increased Critical Hit Chance", "Monsters take 17% reduced Extra Damage from Critical Hits",
    "Monsters Break Armour equal to 18% of Physical Damage dealt", "Monsters have 15% increased Accuracy Rating", "Monsters have 12% increased Attack, Cast and Movement Speed", "Monsters have 55% increased Stun Buildup",
    "Monsters have 16% chance to Poison on Hit", "Monsters have 7% chance to inflict Bleeding on Hit", "Area has patches of Ignited Ground", "Monster have 70% increased Elemental Ailment Application",
    "Players gain 22% reduced Flask Charges", "Players have 18% less Cooldown Recovery Rate", "Players and their Minions deal no damage for 3 out of every 10 seconds", "Monsters deal 7% of Damage as Extra Fire"];
  const unmatched = M.W2RULES.filter(([frag]) => frag !== "patches of chilled ground" && frag !== "patches of shocked ground" && !/extra (cold|lightning)/.test(frag) && !["marked for death", "mana siphoning ground", "grasping vine", "less movement and skill speed for each time"].includes(frag) && !lines.some((l) => l.toLowerCase().includes(frag)));
  assert(!unmatched.length, "rules that match no 1.0 mod: " + unmatched.map((r) => r[0]));
  const caster = M.waystoneAvoid(mk({ Life: 2400, TotalEHP: 9000, ChaosResist: -20, CritChance: 55, Evasion: 9000, Armour: 100 }, ["Lightning Arrow", "Despair"]));
  const lv = (l, f) => (l.find((x) => x.frag === f) || {}).level;
  assert(lv(caster, "less effect of curses on monsters") === "danger" && lv(caster, "extra chaos") === "danger" && lv(caster, "reduced extra damage from critical hits") === "danger" && lv(caster, "accuracy rating") === "warn" && !lv(caster, "break armour") && lv(caster, "monster elemental resistances") === "warn", "judged for a cursing, critting evasion build");
  const tank = M.waystoneAvoid(mk({ Life: 5000, TotalEHP: 40000, ChaosResist: 30, CritChance: 5, Armour: 20000, Evasion: 100 }, ["Boneshatter"]));
  assert(!lv(tank, "less effect of curses on monsters") && lv(tank, "extra chaos") === "warn" && lv(tank, "break armour") === "warn" && lv(tank, "less recovery rate of life") === "warn", "and for an armour build without curses");
  const ph = fs.readFileSync(path.join(appDir, "price.html"), "utf8");
  assert(/localStorage\.getItem\("ec330\.w2avoid"\)/.test(ph) && /const avoid=way\?w2Avoid\(\)/.test(ph), "the price check uses the build's list");
  ok("1.61: PoE 2 waystone mods for your build");
} catch (e) { fail("1.61 waystones: " + e.message); }

// immersive overlays: game window detection (Windows answers only about windows; nothing from the game)
try {
  const { createGameWatch, isGameWindow } = require("../lib/gamewin");
  assert(isGameWindow({ title: "Path of Exile", proc: "PathOfExileSteam" }) === "poe1" && isGameWindow({ title: "Path of Exile 2", proc: "PathOfExile_x64" }) === "poe2"
    && isGameWindow({ title: "Path of Exile - Wiki", proc: "chrome" }) === null && isGameWindow({ title: "Path of Exile", proc: "notepad" }) === null, "only the game's own window counts");
  const seen = [];
  const w = createGameWatch({ platform: "linux", selfPid: 42, onChange: (s) => seen.push(s) });
  w._handle(JSON.stringify({ title: "Notepad", proc: "notepad", pid: 5, x: 0, y: 0, w: 800, h: 600, min: false }));
  assert(seen[0].seen === false && seen[0].active === false, "before the game is seen nothing hides");
  w._handle(JSON.stringify({ title: "Path of Exile 2", proc: "PathOfExileSteam", pid: 9, x: 10, y: 20, w: 1920, h: 1080, min: false }));
  assert(seen[1].active && seen[1].game === "poe2" && seen[1].rect.width === 1920 && seen[1].rect.y === 20, "game in front, with its client area");
  w._handle(JSON.stringify({ title: "Discord", proc: "Discord", pid: 11, x: 0, y: 0, w: 900, h: 700, min: false }));
  assert(seen[2].seen && !seen[2].active && !seen[2].self && seen[2].rect.width === 1920, "alt-tabbed: game seen but not in front; its last place is kept");
  w._handle(JSON.stringify({ title: "Price check", proc: "Exile Companion", pid: 42, x: 0, y: 0, w: 400, h: 520, min: false }));
  assert(seen[3].self, "our own windows don't count as leaving the game");
  const src = fs.readFileSync(path.join(root, "lib", "gamewin.js"), "utf8");
  assert(!/ReadProcessMemory|OpenProcess|SendInput|keybd_event|BitBlt|CopyFromScreen|PrintWindow/.test(src), "the watcher only asks about windows: no memory, input or screen access");
  const m = fs.readFileSync(path.join(root, "main.js"), "utf8");
  assert(/function overlaysShouldShow|const overlaysShouldShow/.test(m) && /ipcMain\.on\("overlay:hover"/.test(m) && /function gameAlert\(/.test(m) && /if \(wantGameAlert\(\)\) \{ gameAlert/.test(m), "overlay follows the game, hover to click, in-game alerts");
  const t = fs.readFileSync(path.join(root, "app", "toast.html"), "utf8");
  assert(/D\.onToast\(add\)/.test(t) && /prefers-reduced-motion/.test(t), "alert window listens and respects reduced motion");
  ok("immersive overlays: only the game's window counts, alt-tab hides, our own windows keep them, no memory/input/screen access");
} catch (e) { fail("immersive overlays: " + e.message); }

// away alerts: only real Discord webhooks / ntfy topics, nobody pinged, rate limited, "away" honoured
try {
  const P = require(path.join(root, "lib", "push.js"));
  const d = P.targetOf("https://discord.com/api/webhooks/123456789012345678/abcdefghijklmnopqrstuvwxyz_-123");
  assert(d && d.kind === "discord", "discord webhook");
  assert(P.targetOf("https://ntfy.sh/exile-abc123").topic === "exile-abc123", "ntfy topic");
  assert(P.targetOf("https://push.example.org/mytopic").kind === "ntfy", "self-hosted ntfy");
  for (const bad of ["http://ntfy.sh/x", "https://discord.com/channels/1/2", "https://evil.com/a/b", "https://user:pw@ntfy.sh/x", "javascript:alert(1)", "https://ntfy.sh/x?y=1", ""]) assert(!P.targetOf(bad), "refuses " + bad);
  const r = JSON.parse(P.requestFor(d, { title: "Trade: Bob", body: "@everyone Headhunter for 100 divine", tag: "trades" }).body);
  assert(r.allowed_mentions && r.allowed_mentions.parse.length === 0 && r.content.length <= 2000, "discord pings nobody");
  const n = JSON.parse(P.requestFor(P.targetOf("https://ntfy.sh/t1"), { title: "T", body: "x".repeat(5000), tag: "trades" }).body);
  assert(n.topic === "t1" && n.message.length <= P.MAX_TEXT && n.priority === 4, "ntfy body capped");
  assert(P.shouldSend("always", 0, 3) && !P.shouldSend("off", 1e9, 3) && !P.shouldSend("away", 60e3, 3) && P.shouldSend("away", 200e3, 3), "modes");
  let t = 0; const L = P.createLimiter({ gapMs: 4000, perHour: 3, now: () => t });
  assert(L.take() && !L.take(), "gap"); t = 5000; const x = L.take(); assert(x && x.held === 1, "held counted");
  t = 10000; L.take(); t = 15000; assert(!L.take(), "hourly cap"); t = 3700e3; assert(L.take(), "cap resets");
  const m = fs.readFileSync(path.join(root, "main.js"), "utf8");
  assert(/redirect: "error"/.test(m) && /secretStore\.set\("pushUrl"/.test(m) && !/cfg\.pushUrl/.test(m), "address only in the encrypted store, no redirects");
  const dg = require(path.join(root, "lib", "diag.js"));
  assert(!/abcdefghij/.test(dg.redact("https://discord.com/api/webhooks/123456789012345678/abcdefghijklmnopqrstuvwxyz", {})), "problem reports hide webhooks");
  ok("away alerts: Discord/ntfy addresses checked, nobody pinged, rate limited, kept out of reports");
} catch (e) { fail("away alerts: " + e.message); }

// market movers: rising and falling from poe.ninja's 7-day history
try {
  const src = fs.readFileSync(path.join(root, "app", "js", "06-desktop.js"), "utf8");
  const js = src.slice(src.indexOf("function marketCat("), src.indexOf("const MKT="));
  const trendOf = (l) => { const s = l && (l.sparkLine || l.sparkline); return s && typeof s.totalChange === "number" ? { ch: s.totalChange, data: (s.data || []).filter((v) => v != null) } : null; };
  const f = new Function("trendOf", js + "; return {marketMovers, dayChange, marketCat};")(trendOf);
  assert(Math.abs(f.dayChange([0, 0, 0, 0, 0, 10, 21]) - 10) < 1e-9, "day change from the last two points");
  assert(f.marketCat("UniqueArmour") === "Uniques" && f.marketCat("DivinationCard") === "Divination cards" && f.marketCat("SoulCores") === "Soul cores");
  const P = { game: "poe1", div: 200, cur: { "Divine Orb": 200, "Orb of Alchemy": 0.5, "Exalted Orb": 15 }, ex: { "The Doctor": 900 },
    trend: { "Divine Orb": { ch: 4, data: [0, 1, 2, 4] }, "Orb of Alchemy": { ch: 80, data: [0, 80] }, "Exalted Orb": { ch: -12, data: [0, -12] }, "The Doctor": { ch: 30, data: [0, 30] } },
    tmeta: { "Divine Orb": { cat: "Currency", n: 900 }, "Exalted Orb": { cat: "Currency", n: 3 }, "The Doctor": { cat: "Divination cards" } },
    items: { "Headhunter": [{ chaosValue: 9000, __type: "UniqueAccessory", listingCount: 40, sparkLine: { totalChange: -20, data: [0, -20] } }],
             "Tabula Rasa": [{ chaosValue: 10, links: 6, __type: "UniqueArmour", sparkLine: { totalChange: 50, data: [0, 50] } }], "map:Strand": [{ chaosValue: 9 }] } };
  const m = f.marketMovers(P, {});
  assert.deepStrictEqual(m.risers.map((r) => r.name), ["The Doctor", "Divine Orb"], "risers: cheap and thin items left out");
  assert.deepStrictEqual(m.fallers.map((r) => r.name), ["Headhunter"], "fallers: needs enough listings");
  assert.deepStrictEqual(f.marketMovers(P, { cat: "Uniques" }).risers, [], "category filter");
  ok("market movers: 24 h and 7-day change, cheap and thinly traded items left out, category filter");
} catch (e) { fail("market movers: " + e.message); }

// HUD widgets: where each widget shows, layout defaults, saved layout stays small, edit mode is the only clickable state
try {
  const h = fs.readFileSync(path.join(root, "app", "hud.html"), "utf8").replace(/\r\n/g, "\n");
  const js = h.slice(h.indexOf("const WIDGETS="), h.indexOf("function body("));
  const f = new Function(js.replace("let data=null", "var data=null") + "; return {WIDGETS, CTX, ctxOf, lay, get L(){return L}, setL(v){L=v}};")();
  assert.strictEqual(f.ctxOf({ mode: "campaign", town: false }), "campaign");
  assert.strictEqual(f.ctxOf({ mode: "maps", town: false }), "maps");
  assert.strictEqual(f.ctxOf({ mode: "poe2", town: false }), "maps");
  assert.strictEqual(f.ctxOf({ mode: "campaign", town: true }), "town");
  f.setL({ widgets: { zone: { x: 0.5, y: 0.5, scale: 1.2, opacity: 0.7, show: { campaign: 0, maps: 1, town: 0 } } } });
  const l = f.lay();
  assert(l.widgets.zone.x === 0.5 && l.widgets.zone.scale === 1.2 && l.widgets.zone.show.campaign === 0, "saved places are kept");
  assert(f.WIDGETS.every(([id]) => l.widgets[id] && l.widgets[id].x >= 0 && l.widgets[id].x < 1 && l.widgets[id].y >= 0 && l.widgets[id].y < 1), "every widget gets a place on screen");
  assert(JSON.stringify(l).length < 20000, "layout fits the save limit");
  assert(/D\.hudHover\(v\)/.test(h) && /closest\("button"\)/.test(h) && /prefers-reduced-motion/.test(h), "hover to click on buttons only; reduced motion");
  const m = fs.readFileSync(path.join(root, "main.js"), "utf8");
  assert(/function createHud\(/.test(m) && /function hudSync\(/.test(m) && /function hudFollow\(/.test(m) && /hudWin\.setIgnoreMouseEvents\(true, \{ forward: true \}\)/.test(m) && /focusable: false/.test(m), "HUD window is click-through and never takes focus");
  assert(/JSON\.stringify\(l\)\.length < 20000/.test(m), "main caps the saved layout");
  assert(/p\.town=/.test(fs.readFileSync(path.join(root, "app", "js", "06-desktop.js"), "utf8")), "payload says when you're in town");
  ok("HUD widgets: per-place layouts, saved places kept, click-through except buttons and edit mode");
} catch (e) { fail("HUD widgets: " + e.message); }

// price popup: a newer check makes older ones stale; inside check() every render goes through the guard
try {
  const h = fs.readFileSync(path.join(root, "app", "price.html"), "utf8");
  const k = h.indexOf("async function check(text){"), e = h.indexOf('$("close").onclick', k), body = h.slice(k, e);
  assert(/const g=\+\+GEN,live=\(\)=>g===GEN,R=st=>renderIf\(g,st\)/.test(body), "check() numbers itself");
  const bare = [...body.matchAll(/(?<![\w.])render\(/g)].map((m) => body.slice(m.index - 40, m.index + 20));
  assert(bare.every((x) => /parseItem\(text\)\}catch|if\(LAST_STATE\)render/.test(x)), "unguarded render in check(): " + bare.join(" | "));
  assert(/PBX=r&&!r\.skip&&!r\.off\?r:null;if\(LAST_STATE\)render/.test(body) && /if\(!live\(\)\)return;PBX=/.test(body), "Path of Building result only lands on the current check");
  assert(/if\(g!==GEN\)throw new Error\(STALE\)/.test(h) && /reused/.test(h), "stale trade requests stop; re-shown items aren't searched again");
  assert(/ipcMain\.handle\("trade:wait"/.test(fs.readFileSync(path.join(root, "main.js"), "utf8")), "rate-limit wait is reported");
  ok("price popup: newer checks win, stale ones stop, no repeat search without a new item");
} catch (e) { fail("price popup: " + e.message); }

// QR code for the phone link: the same grids that were checked by decoding them with OpenCV
try {
  const { qrMatrix, qrSvg } = require(path.join(root, "lib", "qr.js"));
  const h = (m) => require("crypto").createHash("sha256").update(m.map((r) => r.map((x) => (x ? 1 : 0)).join("")).join("\n")).digest("hex").slice(0, 16);
  const cases = [["http://192.168.1.23:47778/?k=Abc123XyZ987Qwe456Rt", 33, "347e6883ff7b3134"], ["http://192.168.100.200:47778/?k=" + "x".repeat(60), 41, "f235e0cb4835adf2"]];
  for (const [t, n, hash] of cases) { const m = qrMatrix(t); assert.strictEqual(m.length, n, "size"); assert.strictEqual(h(m), hash, "grid changed for " + t.slice(0, 30)); }
  assert(/^<svg [^>]*viewBox/.test(qrSvg("hi")), "svg");
  let threw = false; try { qrMatrix("x".repeat(400)); } catch (e) { threw = true; } assert(threw, "too-long text is refused");
  ok("QR code encoder matches the decoded reference grids");
} catch (e) { fail("QR code: " + e.message); }

// Twitch: IRC parsing (tags, replies), command replies, switches, mods-only, cooldowns, no answering ourselves
try {
  const T = require(path.join(root, "lib", "twitch.js"));
  const m = T.parseIrc("@badges=moderator/1;id=abc-1;display-name=Viewer\\sOne;mod=1 :viewer!viewer@viewer.tmi.twitch.tv PRIVMSG #me :!build please");
  assert(m.command === "PRIVMSG" && m.nick === "viewer" && m.tags.id === "abc-1" && m.tags["display-name"] === "Viewer One" && m.trailing === "!build please" && m.params[0] === "#me", "IRC parse: " + JSON.stringify(m));
  assert.strictEqual(T.parseIrc("PING :tmi.twitch.tv").command, "PING");
  const d = { overlay: { char: { name: "MyRanger", level: 94 }, eta: "1h 20m", zone: { name: "Cemetery", lvl: 83 }, maps: { current: { name: "Cemetery", tier: 16, deaths: 2 }, session: { count: 14, avgMs: 245000, div: 3.4 } }, pages: { session: { net: 152.3 } } },
    stream: { cls: "Deadeye", skill: "Lightning Arrow", link: "https://pobb.in/abc", deaths: 3, league: "Umbra" } };
  const say = (c, o) => T.replyFor(c, d, o || {});
  assert.strictEqual(say("build"), "Deadeye, Lightning Arrow · https://pobb.in/abc");
  assert.strictEqual(say("level"), "MyRanger is level 94, next level in about 1h 20m.");
  assert.strictEqual(say("map"), "Cemetery (tier 16), 2 deaths.");
  assert.strictEqual(say("deaths"), "3 deaths this session.");
  assert(/^14 maps this session, 4 min each on average, about 3\.4 divine\/hour · net worth 152\.3 divine\.$/.test(say("profit")), say("profit"));
  assert.strictEqual(say("commands", { custom: [{ name: "discord", text: "x" }] }), "Commands: !build !level !map !deaths !profit !league !discord");
  const msg = (text, extra) => T.parseIrc(`@id=m1${extra || ""} :v!v@v PRIVMSG #me :${text}`);
  const st = {}; let now = 1e9;
  assert.strictEqual(T.handleMessage(msg("!map"), d, {}, st, now).text, "Cemetery (tier 16), 2 deaths.");
  assert.strictEqual(T.handleMessage(msg("!map"), d, {}, st, now + 3000), null, "cooldown");
  assert(T.handleMessage(msg("!level"), d, {}, st, now + 3000), "other commands still answer");
  assert.strictEqual(T.handleMessage(msg("!level"), d, {}, st, now + 3500), null, "1.5 s between any replies / cooldown");
  assert.strictEqual(T.handleMessage(msg("!deaths"), d, { cmds: { deaths: false } }, {}, now), null, "switched off");
  assert.strictEqual(T.handleMessage(msg("!build"), d, { modsOnly: true }, {}, now), null, "mods only: viewer ignored");
  assert(T.handleMessage(msg("!build", ";mod=1"), d, { modsOnly: true }, {}, now), "mods only: mod answered");
  assert.strictEqual(T.handleMessage(msg("!build"), d, { self: "v" }, {}, now), null, "never answers itself");
  assert.strictEqual(T.handleMessage(msg("!discord"), d, { custom: [{ name: "discord", text: "Join\nus" }] }, {}, now).text, "Join us", "custom commands, newlines removed");
  assert.strictEqual(T.handleMessage(msg("hello !build"), d, {}, {}, now), null, "only messages that start with a command");
  assert.strictEqual(T.handleMessage(msg("!unknown"), d, {}, {}, now), null);
  ok("Twitch: chat parsing, replies, switches, mods-only, cooldowns");
} catch (e) { fail("Twitch: " + e.message); }

// Path of Building numbers: slots by item class, finding the install, the background-process protocol, summaries
pending.push((async () => {
  try {
    const os = require("os"), L = require(path.join(root, "lib", "pob.js"));
    const sl = (c) => L.slotsFor(`Item Class: ${c}\nRarity: Rare\nX`).join(",");
    assert.strictEqual(sl("Rings"), "Ring 1,Ring 2"); assert.strictEqual(sl("Body Armours"), "Body Armour"); assert.strictEqual(sl("Bows"), "Weapon 1");
    assert.strictEqual(sl("Quivers"), "Weapon 2"); assert.strictEqual(sl("Jewels"), ""); assert.strictEqual(sl("Stackable Currency"), "");
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ec-pob-")), inst = path.join(tmp, "Roaming", "Path of Building Community");
    fs.mkdirSync(path.join(inst, "Modules"), { recursive: true }); fs.writeFileSync(path.join(inst, "Launch.lua"), "");
    assert.strictEqual(L.findPob({ APPDATA: path.join(tmp, "Roaming") }), inst, "finds the usual install folder");
    assert.strictEqual(L.findPob({ APPDATA: path.join(tmp, "nope") }), null);
    assert.strictEqual(L.findPob({}, inst), inst, "a picked folder");
    // a stand-in for pob-server.lua: same line protocol, with Path of Building-style noise on stdout
    const bundle = path.join(tmp, "bundle"); fs.mkdirSync(bundle);
    fs.writeFileSync(path.join(bundle, "pob-server.lua"), `
      process.stdout.write("Loading main script...\\n@@EC {\\"ok\\":true,\\"ready\\":true}\\n");
      let buf = ""; process.stdin.on("data", (d) => { buf += d; const ls = buf.split("\\n"); buf = ls.pop();
        for (const l of ls) { const r = JSON.parse(l); let o;
          if (r.op === "load") o = { ok: true, skill: "Lightning Arrow", now: { dps: 100 } };
          else if (r.op === "compare") o = { ok: true, skill: "Lightning Arrow", now: { dps: 100, life: 1000, ehp: 2000, fire: 75 }, slots: r.slots.map((s, i) => ({ slot: s, current: "Old " + s, with: { dps: 100 + i * 20, life: 950 + i * 100, ehp: 2100, fire: 75 } })) };
          else if (r.op === "slow") continue;
          process.stdout.write("Processing tree...\\n@@EC " + JSON.stringify({ ...o, id: r.id }) + "\\n"); } });`);
    const run = new L.PobRunner({ luajit: process.execPath, scriptDir: bundle, pobDir: inst });
    const lb = await run.ensureBuild("<PathOfBuilding/>"); assert(lb.ok && run.skill === "Lightning Arrow", "loads the build");
    assert((await run.ensureBuild("<PathOfBuilding/>")).ok, "same build isn't loaded twice");
    const cmp = await run.request({ op: "compare", item: "x", slots: ["Ring 1", "Ring 2"] });
    const sum = L.summarize(cmp);
    assert(sum.best.slot === "Ring 2" && Math.abs(sum.best.dpsPct - 20) < 1e-9 && sum.best.d.life === 50 && sum.best.current === "Old Ring 2", "best slot first: " + JSON.stringify(sum.best));
    const slow = await run.request({ op: "slow" }, 300); assert(!slow.ok && /in time/.test(slow.error), "a request that never answers times out");
    run.stop();
    assert.strictEqual(L.summarize({ ok: false }), null);
    fs.rmSync(tmp, { recursive: true, force: true });
    ok("Path of Building numbers: slots, finding the install, background process protocol, summaries");
  } catch (e) { fail("Path of Building numbers: " + e.message); }
})());

// 1.70: the in-game overlays are put away unless config.json turns them back on; the new layout and look are the default
try {
  const m = fs.readFileSync(path.join(root, "main.js"), "utf8"), html = fs.readFileSync(path.join(root, "app/index.html"), "utf8");
  assert(/const overlaysOff = \(\) => !cfg\.legacyOverlays;/.test(m), "one switch for the old overlays");
  assert(!/legacyOverlays\s*:\s*true/.test(m.slice(m.indexOf("const DEFAULTS"), m.indexOf("const DEFAULTS") + 6000)), "off by default");
  assert(/if \(SMOKE\) cfg\.legacyOverlays = true;/.test(m), "the Windows test still runs them");
  assert(/if \(!overlaysOff\(\)\) createOverlay\(\);\s*\n\s*createPrice\(\);/.test(m), "no overlay window at start; the price check still opens");
  for (const fn of ["toggleOverlay", "toggleWidgets", "togglePin", "toggleMedia"]) assert(new RegExp("function " + fn + "\\([^)]*\\) \\{\\r?\\n  if \\(overlaysOff\\(\\)\\) return;").test(m), fn + " does nothing while they're put away");
  for (const k of ["overlayHotkey", "interactHotkey", "copyHotkey", "widgetHotkey", "pageHotkey", "pinHotkey", "mediaHotkey", "mediaPlayHotkey", "mediaClickHotkey"]) assert(new RegExp("if \\(ovl\\) bind\\(cfg\\." + k + "\\b").test(m), k + " isn't registered while they're put away");
  for (const k of ["priceHotkey", "infoHotkey", "wikiHotkey", "cheatHotkey", "stashHotkey"]) assert(new RegExp("\\n\\s*bind\\(cfg\\." + k + "\\b").test(m), k + " still works");
  assert(/wantGameAlert\(\) \{[^}]*overlaysOff\(\)\) return false;/.test(m), "alerts go to Windows notifications instead");
  assert(/<aside id="side">[\s\S]*id="tabs"[\s\S]*<\/aside>/.test(html) && (html.match(/class="navhd"/g) || []).length === 4, "pages in a sidebar under four headings");
  assert(/\["exile",("contrast",)?"minimal","modern","poe"\]/.test(html), "the new look is the default");
  ok("1.70: in-game overlays put away (price check, stash highlight, cheat sheets kept); sidebar layout and new look");
} catch (e) { fail("1.70 overlays / layout: " + e.message); }

// 1.71: a .build file from the game's own Build Planner opens on the PoE 2 Build page; 1.0.0c reset notes
try {
  const p2 = fs.readFileSync(path.join(root, "app/poe2.js"), "utf8");
  assert(/function planToPob\(text,ids\)/.test(p2) && /if\(\/\^\\\{\/\.test\(input\)\)/.test(p2), "planner files go through planToPob");
  assert(/xml:planner\(\)\?"":xml\(\)/.test(p2) && /\|\|planner\(\)\)return;/.test(p2), "Path of Building isn't given a planner build");
  assert(/id="p2File" accept="\.build/.test(p2), "a file picker for .build files");
  assert(/ids\.has\("16433"\)/.test(p2) && /ids\.has\("10048"\)/.test(p2), "1.0.0c reset notes");
  assert(/ids\.has\("18849"\)\|\|ids\.has\("39640"\)/.test(p2) && /has\("Multitrap"\)/.test(p2) && /has\("Cobra Lash"\)/.test(p2), "1.0.1 notes");
  ok("1.71: Build Planner files open on the PoE 2 Build page; 1.0.0c reset notes");
} catch (e) { fail("1.71 planner import: " + e.message); }

// 1.72: PoE 2 weapon sets on the tree, passive power for PoE 2, weapons/charms compared against every slot they fit
try {
  const p2 = fs.readFileSync(path.join(root, "app/poe2.js"), "utf8"), m = fs.readFileSync(path.join(root, "main.js"), "utf8"), pre = fs.readFileSync(path.join(root, "preload.js"), "utf8");
  assert(/WeaponSet\(\\d\)/.test(p2) && /data-ws2/.test(p2), "weapon set passives and their switch");
  assert(/DESK\.pobPower\("poe2"\)/.test(p2) && /async function pobPower\(game\)/.test(m) && /pobPower: \(game\) =>/.test(pre), "PoE 2 passive power");
  const pob = require(path.join(root, "lib/pob.js"));
  assert(pob.slotsFor("Item Class: Charms\n", "poe2").length === 3 && pob.slotsFor("Item Class: Crossbows\n", "poe2").join() === "Weapon 1,Weapon 1 Swap", "every slot an item fits");
  const sm = pob.summarize({ ok: true, now: { dps: 100, ehp: 100 }, slots: [{ slot: "Weapon 1", current: "A", with: { dps: 110, ehp: 100 } }, { slot: "Weapon 1 Swap", current: "", with: { dps: 300, ehp: 100 } }] });
  assert(sm && sm.all.length === 1 && sm.best.slot === "Weapon 1", "an empty weapon swap isn't compared against");
  const pr = fs.readFileSync(path.join(root, "app/price.html"), "utf8");
  assert(/if\(r\.status===401\)/.test(pr) && /if\(bulkNeedsAuth\(\)\)/.test(pr), "a bulk exchange that needs a sign-in is explained, then left alone for a day");
  ok("1.72: PoE 2 weapon sets, passive power, weapons and charms compared against every slot; bulk exchange sign-in handled");
} catch (e) { fail("1.72: " + e.message); }

// 1.73: Panels (a dockable layout) and pop-out windows
try {
  const d = fs.readFileSync(path.join(root, "app/js/11-dock.js"), "utf8"), html = fs.readFileSync(path.join(root, "app/index.html"), "utf8"), w = fs.readFileSync(path.join(root, "app/js/08-wiring.js"), "utf8"), m = fs.readFileSync(path.join(root, "main.js"), "utf8");
  assert(/<script src="js\/11-dock\.js"><\/script>/.test(html), "the panels script is loaded");
  assert(/if\(typeof dockOn==="function"&&dockOn\(\)\)\{if\(dockOpen\(name\)\)return\}/.test(w) && /function renderPage\(name\)/.test(w), "pages open in panels and draw on their own");
  assert(/host\.querySelectorAll\("section\.tab"\)\.forEach\(dockPark\);\s*host\.innerHTML="";/.test(d), "pages are moved out before the panels are rebuilt");
  assert(/const DOCK_OFF=\["browser","media"\]/.test(d) && /DOCK_MAX_COLS=3,DOCK_MAX_ROWS=3/.test(d), "limits");
  assert(/ipcMain\.handle\("win:popout"/.test(m) && /\/\^\[a-z0-9\]\{2,20\}\$\/\.test\(t\)/.test(m) && /e\.sender !== mainWin\.webContents/.test(m), "pop-outs: a page name only, from the main window only");
  assert(/renderAll\(\)\{if\(window\.exileDesktop&&!window\.EC_SOLO\)/.test(w), "a pop-out doesn't publish to the overlay, Discord or the phone");
  ok("1.73: Panels and pop-out windows");
} catch (e) { fail("1.73 panels: " + e.message); }

// 1.74: stat impact in the build history, PoE 2 history and compare, saved panel layouts, Contrast theme
try {
  const core = fs.readFileSync(path.join(root, "app/js/01-core.js"), "utf8"), p2 = fs.readFileSync(path.join(root, "app/poe2.js"), "utf8"), d = fs.readFileSync(path.join(root, "app/js/11-dock.js"), "utf8"), th = fs.readFileSync(path.join(root, "app/theme.css"), "utf8"), html = fs.readFileSync(path.join(root, "app/index.html"), "utf8");
  assert(/d\.stats=\(typeof STAT_IMPACT!=="undefined"\?STAT_IMPACT:\[\]\)\.map/.test(core) && /function statImpactHtml\(st\)/.test(core) && /!\(d\.stats&&d\.stats\.length\)/.test(core), "stat impact recorded and shown");
  assert(/recordHistory\("poe2"/.test(p2) && /histHtml\("poe2"\)/.test(p2), "PoE 2 history");
  assert(/function cmpHtml\(a,o\)/.test(p2) && /const CMP_KEY="xml\.poe2cmp"/.test(p2), "PoE 2 compare");
  assert(/function dockMine\(\)/.test(d) && /store\.set\("dockSaved",l\.slice\(0,12\)\)/.test(d), "saved layouts, 12 at most");
  assert(/html\[data-theme="contrast"\]\{/.test(th) && /\["exile","contrast","minimal","modern","poe"\]/.test(html), "Contrast theme");
  ok("1.74: stat impact in history, PoE 2 history and compare, saved layouts, Contrast theme");
} catch (e) { fail("1.74: " + e.message); }

// 1.75: a smarter price (bait left out, range, confidence, asking price), a verdict, what sets the price, the loot filter rule
try {
  const pr = fs.readFileSync(path.join(root, "app/price.html"), "utf8");
  const src = pr.match(/const medOf=[\s\S]*?\nfunction summarize\(listings\)\{[\s\S]*?\n\}/)[0];
  const sm = new Function("toChaos", src + "; return summarize;")((l) => l.amount);
  const L = (seller, amount, id) => ({ seller, amount, id, mine: false });
  // a lure at 1 among sellers asking 20-30, and one seller listing the same ring five times at 21
  const ls = [L("lure", 1, "a"), L("s1", 20, "b"), L("s2", 21, "c"), L("s2", 21, "c2"), L("s2", 21, "c3"), L("s3", 22, "d"), L("s4", 24, "e"), L("s5", 25, "f"), L("s6", 26, "g"), L("s7", 28, "h"), L("s8", 30, "i")];
  const r = sm(ls);
  assert(r.bait.join() === "a" && r.min === 20 && r.typical === 22 && r.n === 8 && r.conf === "high" && r.quick === 20, "bait left out, each seller once: " + JSON.stringify(r));
  assert(sm([L("x", 5, "1"), L("y", 50, "2")]).conf === "low" && sm([L("x", 5, "1"), L("y", 50, "2")]).bait.length === 0, "too few sellers: nothing called bait, low confidence");
  assert(/async function sideSearch\(query\)/.test(pr) && /function priceDrivers\(state\)/.test(pr) && /const r=await sideSearch\(queryFor\(item,F,groups\)\)/.test(pr), "What sets the price uses side searches that keep the main one");
  assert(/function verdictHtml\(state\)/.test(pr) && /h\+=verdictHtml\(state\)/.test(pr), "the verdict line");
  assert(/<script src="filtermatch\.js"><\/script>/.test(pr) && /loadFilterRule\(\);/.test(pr), "the loot filter line");
  const FM = require(path.join(root, "app/filtermatch.js"));
  const flt = `Show # $type->currency $tier->s\n  BaseType == "Divine Orb"\n  SetFontSize 45\n  SetTextColor 255 0 0 255\n  PlayAlertSound 6 300\n\nHide # $type->currency $tier->low\n  Class == "Stackable Currency"\n  BaseType "Transmutation"\n  AreaLevel >= 65\n\nShow\n  Rarity Rare\n  TwiceCorrupted True\n  SetFontSize 20\n\nShow\n  Class "Rings"\n  Rarity >= Rare\n  ItemLevel >= 82\n  SetBorderColor 0 240 190\n`;
  const B = FM.parseFilter(flt);
  const m1 = FM.matchItem(B, { cls: "Stackable Currency", base: "Divine Orb", rarity: "normal" });
  const m2 = FM.matchItem(B, { cls: "Stackable Currency", base: "Orb of Transmutation", rarity: "normal" });
  const m3 = FM.matchItem(B, { cls: "Rings", base: "Gold Ring", rarity: "rare", ilvl: 84 });
  const m4 = FM.matchItem(B, { cls: "Rings", base: "Gold Ring", rarity: "rare", ilvl: 70 });
  assert(m1.block && m1.block.line === 1 && FM.looks(m1).PlayAlertSound[0] === "6", "a Divine Orb: the first rule, with its sound");
  assert(m2.block && m2.block.kind === "Hide" && m2.unsure.join() === "AreaLevel", "a Transmutation: hidden, if the area level fits");
  assert(m3.block && m3.block.line === 17 && FM.looks(m3).SetBorderColor.join() === "0,240,190", "a rare ring: not the twice-corrupted rule; the ring rule");
  assert(m4.block === null, "a low ring: no rule");
  ok("1.75: bait left out of prices, confidence and asking price, verdict, what sets the price, the loot filter rule");
} catch (e) { fail("1.75: " + e.message); }

// 1.76: the waystone search is built from the game's waystone mods; text size reaches the other windows directly
try {
  const sb = { window: {}, S: {}, DESK: null, document: { getElementById: () => null }, console };
  sb.window = sb; vm.createContext(sb);
  vm.runInContext(fs.readFileSync(path.join(root, "app/waystone2.js"), "utf8"), sb);
  vm.runInContext(fs.readFileSync(path.join(root, "app/tradetools.js"), "utf8"), sb);
  const W = sb.WAYSTONE2, T = sb.TradeTools._test;
  assert(W && W.mods.length >= 25 && W.mods.some((f) => /Temporal Chains/.test(f.x)), "waystone mods from the game data: " + (W && W.mods.length));
  const all = W.mods, fam = (re) => all.filter((f) => re.test(f.x));
  const avoid = fam(/Temporal|Enfeeble|maximum Player Res|less Recovery|Extra Fire|Armoured/), want = fam(/Evasive/);
  const st = { avoid: avoid.map((f) => f.x), want: want.map((f) => f.x), min: { rar: 30 }, tier: 15, corrupt: "no", custom: "" };
  const r = T.waySearch(st);
  assert(r.text.length <= 250 && !r.missed.length, "fits the search box: " + r.text);
  const toks = (r.text.match(/"!([^"]+)"/) || [])[1].split("|");
  const txt = (f) => f.v.join(" / ").toLowerCase().replace(/[+-]?\d+(\.\d+)?/g, "#");
  // every piece hits only mods you avoid (never a mod you didn't pick, nor the waystone's own lines), and every avoided mod is hit
  toks.forEach((t) => { assert(t.length >= 5, "pieces of 5+ letters: " + t); all.forEach((f) => { if (txt(f).includes(t)) assert(st.avoid.includes(f.x), `"${t}" would also hide ${f.x}`); }); assert(!T.WAY_LINES.some((l) => l.includes(t)), `"${t}" is on every waystone`); });
  avoid.forEach((f) => assert(toks.some((t) => f.v.every((v) => txt({ v: [v] }).includes(t))), "avoided in every tier: " + f.x));
  assert(/"tier: \(\\d\{3,\}\|\[2-9\]\\d\|1\[5-9\]\)"/.test(r.text) && /"!corrupted"/.test(r.text), "tier 15+ and not corrupted: " + r.text);
  const m = fs.readFileSync(path.join(root, "main.js"), "utf8"), pr = fs.readFileSync(path.join(root, "app/price.html"), "utf8"), ov = fs.readFileSync(path.join(root, "app/overlay.html"), "utf8");
  assert(/searchHotkey: "Ctrl\+Alt\+R"/.test(m) && /bind\(cfg\.searchHotkey/.test(m) && /ipcMain\.on\("search:last"/.test(m) && /\.slice\(0, 250\)/.test(m), "the last-search hotkey");
  assert(/w\.webContents\.send\("ui:scale"/.test(m) && /dd\.onUiScale\(function\(s\)\{window\.__scaleNow=s;A\(\)\}\)/.test(pr) && /dd\.onUiScale/.test(ov), "text size sent to the other windows");
  ok("1.76: waystone search from the game's mods, last-search hotkey, text size sent directly");
} catch (e) { fail("1.76: " + e.message); }

Promise.all(pending).then(() => {
  if (failures) { console.error(`\n${failures} check(s) failed`); process.exit(1); }
  console.log("\nAll checks passed");
});
