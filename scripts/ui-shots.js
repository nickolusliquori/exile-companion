// Temporary helper for the "UI shots" workflow: prints screenshots of the web version as base64 chunks.
const { chromium } = require(process.env.NPM_ROOT + "/playwright");
const path = require("path");
(async () => {
  const b = await chromium.launch();
  const url = "file://" + path.resolve("app/index.html");
  const out = async (p, name, full) => { const s64 = (await p.screenshot({ type: "jpeg", quality: 55, fullPage: !!full })).toString("base64"); for (let i = 0; i * 3000 < s64.length; i++) console.log("IMG " + name + " " + i + " " + s64.slice(i * 3000, (i + 1) * 3000)); };
  // 1. a brand-new user
  { const p = await b.newPage({ viewport: { width: 1440, height: 900 } }); p.on("pageerror", (e) => console.log("PAGEERROR " + e.message));
    await p.goto(url); await p.waitForTimeout(3000); await out(p, "new-1"); 
    console.log("TEXT new " + (await p.evaluate("document.body.innerText.slice(0,1500)")).replace(/\s+/g, " "));
    await p.close(); }
  // 2. starter mode after setup
  { const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
    await p.addInitScript(() => { try { localStorage.setItem("ec330.setupDone", "1"); } catch (e) {} });
    await p.goto(url); await p.waitForTimeout(500);
    await p.evaluate("UI.mode='starter';save();location.reload()"); await p.waitForTimeout(3000); await out(p, "starter-home");
    console.log("NAV starter " + await p.evaluate("[...document.querySelectorAll('#groups button,#tabs button')].filter(b=>b.offsetParent).map(b=>b.textContent.trim()).join(' | ')"));
    await p.close(); }
  // 3. every page with all pages showing
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } }); p.on("pageerror", (e) => console.log("PAGEERROR " + e.message));
  await p.addInitScript(() => { try { localStorage.setItem("ec330.setupDone", "1"); } catch (e) {} });
  await p.goto(url); await p.waitForTimeout(500); await p.evaluate("UI.mode='full';save();location.reload()"); await p.waitForTimeout(2500);
  const tabs = await p.evaluate("[...document.querySelectorAll('#tabs button')].filter(b=>!b.hidden).map(b=>b.dataset.tab)");
  for (const t of tabs) {
    await p.evaluate(`showTab('${t}');scrollTo(0,0)`); await p.waitForTimeout(2500); await out(p, "p-" + t, true);
    const cards = await p.evaluate(`[...document.querySelectorAll('#tab-${t} .card h2, #tab-${t} h2')].filter(h=>h.offsetParent).map(h=>h.textContent.trim().slice(0,40))`);
    const h = await p.evaluate("document.documentElement.scrollHeight");
    console.log(`CARDS ${t} (${h}px): ${[...new Set(cards)].join(" | ")}`);
  }
  // 4. PoE 2 mode
  await p.evaluate("chooseGame('poe2')"); await p.waitForTimeout(2500);
  console.log("NAV poe2 " + await p.evaluate("[...document.querySelectorAll('#tabs button')].filter(b=>!b.hidden).map(b=>b.dataset.g+':'+b.textContent.trim()).join(' | ')"));
  for (const t of ["home", "build", "shop", "trees", "campaign", "guide2", "trading"]) { await p.evaluate(`showTab('${t}');scrollTo(0,0)`); await p.waitForTimeout(2000); await out(p, "p2-" + t); }
  await b.close();
})();
