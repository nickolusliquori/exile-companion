// Temporary: README pictures of the web version (1.76), printed as base64 chunks
const { chromium } = require(process.env.NPM_ROOT + "/playwright");
const path = require("path");
(async () => {
  const b = await chromium.launch();
  const url = "file://" + path.resolve("app/index.html");
  const W = (p, ms) => p.waitForTimeout(ms);
  const out = async (p, name) => { const s64 = (await p.screenshot({ type: "jpeg", quality: 80 })).toString("base64"); for (let i = 0; i * 3000 < s64.length; i++) console.log("IMG " + name + " " + i + " " + s64.slice(i * 3000, (i + 1) * 3000)); };
  const p = await b.newPage({ viewport: { width: 1600, height: 940 } }); p.on("pageerror", (e) => console.log("PAGEERROR " + e.message));
  await p.addInitScript(() => { try { localStorage.setItem("ec330.setupDone", "1"); } catch (e) {} });
  await p.goto(url); await W(p, 500); await p.evaluate("UI.mode='full';S.ui.mode='full';save();location.reload()"); await W(p, 3000);
  await p.evaluate("const h=document.getElementById('exampleHide');h&&h.click();document.querySelectorAll('dialog[open]').forEach(d=>d.close())");
  // Panels: the Levelling layout
  await p.evaluate(`dockSet(true,{cols:[{w:.36,rows:[{h:1,tabs:["campaign"],act:"campaign"}]},{w:.64,rows:[{h:.58,tabs:["build","trees"],act:"build"},{h:.42,tabs:["session"],act:"session"}]}]})`); await W(p, 4000);
  await p.evaluate("$('toast').hidden=true"); await out(p, "panels");
  // Contrast theme, with Build and Maps side by side
  await p.evaluate(`setTheme("contrast");dockSet(true,{cols:[{w:.5,rows:[{h:1,tabs:["build"],act:"build"}]},{w:.5,rows:[{h:1,tabs:["maps"],act:"maps"}]}]})`); await W(p, 3500);
  await p.evaluate("$('toast').hidden=true"); await out(p, "contrast");
  await p.evaluate(`setTheme("exile");dockSet(false)`); await W(p, 1500);
  // PoE 2: compare two builds and the build history (sample builds)
  await p.evaluate(async () => {
    document.querySelector("[data-game=poe2]").click(); await new Promise((r) => setTimeout(r, 1500));
    const P = await loadScriptOnce("poe2.js", "Poe2"); await loadScriptOnce("tree2data.js", "TREE2");
    const mk = (lvl, dps, life, es, nodes, ring, amu, gems) => `<PathOfBuilding2><Build level="${lvl}" className="Witch" ascendClassName="Infernalist"><PlayerStat stat="CombinedDPS" value="${dps}"/><PlayerStat stat="Life" value="${life}"/><PlayerStat stat="EnergyShield" value="${es}"/><PlayerStat stat="TotalEHP" value="${(life + es) * 3}"/><PlayerStat stat="Spirit" value="100"/></Build><Tree activeSpec="1"><Spec nodes="${nodes}"/></Tree><Skills activeSkillSet="1"><SkillSet id="1"><Skill enabled="true">${gems.map((g) => `<Gem nameSpec="${g}" enabled="true" level="20"/>`).join("")}</Skill></SkillSet></Skills><Items activeItemSet="1"><Item id="1">Rarity: UNIQUE\nBlackflame\nAmethyst Ring</Item><Item id="2">Rarity: UNIQUE\n${amu}\nGold Amulet</Item><ItemSet id="1"><Slot name="Ring 1" itemId="1"/><Slot name="Amulet" itemId="2"/></ItemSet></Items></PathOfBuilding2>`;
    const ids = TREE2.nodes.filter((n) => !n[6]).slice(0, 400).map((n) => n[0]);
    const a = mk(84, 812000, 3100, 900, ids.slice(0, 90).join(","), "Blackflame", "Astramentis", ["Fireball", "Fire Infusion", "Flame Wall"]);
    const c = mk(88, 1045000, 2850, 1400, ids.slice(5, 100).join(","), "Blackflame", "Choir of the Storm", ["Fireball", "Magnified Effect", "Flame Wall"]);
    store.set("xml.poe2", a); const before = P._test.pb(); store.set("xml.poe2", c); recordHistory("poe2", before, P._test.pb(), c, "imported");
    store.set("xml.poe2cmp", a); P.render(); showTab("build"); await new Promise((r) => setTimeout(r, 2500));
    document.getElementById("p2Cmp").scrollIntoView({ block: "start" }); window.scrollBy(0, -70);
  }); await W(p, 1500); await p.evaluate("$('toast').hidden=true"); await out(p, "p2-compare");
  // PoE 2 waystone search
  await p.evaluate(async () => { showTab("trading"); await new Promise((r) => setTimeout(r, 2500)); });
  for (const x of ["Temporal", "Enfeeble", "maximum Player", "Extra Fire"]) { const btn = await p.$(`[data-wsx*="${x}"][data-k="avoid"]`); if (btn) await btn.click(); await W(p, 200); }
  const wb = await p.$(`[data-wsx*="Evasive"][data-k="want"]`); if (wb) await wb.click();
  await p.fill("#wsTier", "15"); await p.dispatchEvent("#wsTier", "change"); await W(p, 500);
  await p.evaluate(() => { const e = document.getElementById("ttWay"); e.scrollIntoView({ block: "start" }); window.scrollBy(0, -70); }); await W(p, 500);
  await out(p, "waystone-search");
  await b.close();
})();
