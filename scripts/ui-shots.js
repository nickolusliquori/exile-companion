// Temporary helper for the "UI shots" workflow: prints screenshots of the web version as base64 chunks.
const { chromium } = require(process.env.NPM_ROOT + "/playwright");
const path = require("path");
(async () => {
  const b = await chromium.launch();
  const url = "file://" + path.resolve("app/index.html");
  const out = async (p, name, full) => { const s64 = (await p.screenshot({ type: "jpeg", quality: 70, fullPage: !!full })).toString("base64"); for (let i = 0; i * 3000 < s64.length; i++) console.log("IMG " + name + " " + i + " " + s64.slice(i * 3000, (i + 1) * 3000)); };
  const W = (p, ms) => p.waitForTimeout(ms);
  // the setup wizard's first step
  { const p = await b.newPage({ viewport: { width: 1440, height: 900 } }); p.on("pageerror", (e) => console.log("PAGEERROR " + e.message));
    await p.goto(url); await W(p, 3000); await out(p, "wizard");
    await p.click("[data-wzgame=poe2]"); await W(p, 1500); await out(p, "wizard-p2goal"); await p.close(); }
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } }); p.on("pageerror", (e) => console.log("PAGEERROR " + e.message));
  await p.addInitScript(() => { try { localStorage.setItem("ec330.setupDone", "1"); } catch (e) {} });
  await p.goto(url); await W(p, 500); await p.evaluate("UI.mode='full';S.ui.mode='full';save();location.reload()"); await W(p, 2500);
  await p.evaluate("const h=document.getElementById('exampleHide');h&&h.click()");
  const go = async (t, name, js, ms) => { await p.evaluate(`showTab('${t}');scrollTo(0,0)`); await W(p, ms || 3000); if (js) { await p.evaluate(js); await W(p, 2500); } await out(p, name); };
  await go("home", "home");
  await go("build", "build");
  // item tooltip: hover the first visible gear row
  { const bx = await p.evaluate("(()=>{const e=[...document.querySelectorAll('#buildGear [data-item]')].find(x=>x.offsetParent&&x.getBoundingClientRect().top>200);if(!e)return null;e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return {x:r.x+r.width/3,y:r.y+r.height/2}})()");
    if (bx) { await W(p, 800); await p.mouse.move(bx.x, bx.y); await W(p, 2500); await out(p, "item-tip"); } else console.log("EVALERR no item row"); }
  await p.mouse.move(5, 5);
  await go("build", "build-doll", "document.querySelector('#buildGear [data-gv=doll]').click()");
  await p.evaluate("document.querySelector('#buildGear [data-gv=list]')&&document.querySelector('#buildGear [data-gv=list]').click()");
  await go("trees", "trees", "(()=>{const d=TV.data.skill;const g=G.specs[0];const ids=new Set(g.ids.map(Number));const i=d.nodes.findIndex(x=>ids.has(x[0])&&x[3]==='n');const n=d.nodes[i];const c=document.getElementById('tvCanvas');TV.scale=0.3;TV.ox=c.clientWidth/2-n[1]*TV.scale;TV.oy=c.clientHeight/2-n[2]*TV.scale;TV.sel=i;renderTvSel();tvDraw()})()");
  await go("progress", "progress");
  await go("campaign", "campaign");
  await go("maps", "maps");
  await go("league", "league");
  await go("craftlab", "craft-lab", null, 5000);
  await go("filter", "loot-filter", null, 5000);
  await go("trading", "trading");
  await go("settings", "settings");
  await p.evaluate("chooseGame('poe2')"); await W(p, 2500);
  await go("build", "p2-build");
  await b.close();
})();
