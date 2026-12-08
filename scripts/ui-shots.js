// Temporary helper for the "UI shots" workflow: prints screenshots of the web version as base64 chunks.
const { chromium } = require(process.env.NPM_ROOT + "/playwright");
const path = require("path");
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  p.on("pageerror", (e) => console.log("PAGEERROR " + e.message));
  const shot = async (name) => { const s64 = (await p.screenshot({ type: "jpeg", quality: 60 })).toString("base64"); for (let i = 0; i * 3000 < s64.length; i++) console.log("IMG " + name + " " + i + " " + s64.slice(i * 3000, (i + 1) * 3000)); console.log("IMGEND " + name); };
  await p.addInitScript(() => { try { localStorage.setItem("ec330.setupDone", "1"); } catch (e) {} });
  await p.goto("file://" + path.resolve("app/index.html")); await p.waitForTimeout(1500);
  const steps = [
    ["build", "showTab('build')"],
    ["build-item", "(()=>{const b=document.querySelector('#buildGear [data-insp]');b&&b.click()})()"],
    ["build-doll", "(()=>{document.querySelector('#buildGear [data-gv=doll]').click()})()"],
    ["tree-mid", "(async()=>{showTab('trees');await new Promise(r=>setTimeout(r,1500));const d=TV.data.skill;const g=G.specs[0];const ids=new Set(g.ids.map(Number));TV.scale=0.14;const n=d.nodes.find(x=>ids.has(x[0])&&x[3]==='n');const c=document.getElementById('tvCanvas');TV.ox=c.clientWidth/2-n[1]*TV.scale;TV.oy=c.clientHeight/2-n[2]*TV.scale;TV.sel=d.nodes.indexOf(n);renderTvSel();tvDraw()})()"],
    ["tree-close", "(()=>{const c=document.getElementById('tvCanvas');const cx=(c.clientWidth/2-TV.ox)/TV.scale,cy=(c.clientHeight/2-TV.oy)/TV.scale;TV.scale=0.42;TV.ox=c.clientWidth/2-cx*TV.scale;TV.oy=c.clientHeight/2-cy*TV.scale;tvDraw()})()"],
    ["progress", "showTab('progress')"],
    ["narrow-build", "(async()=>{showTab('build')})()", 1000],
  ];
  for (const [name, js, width] of steps) { if (width) await p.setViewportSize({ width, height: 900 }); try { await p.evaluate(js); } catch (e) { console.log("EVALERR " + name + " " + e.message); } await p.waitForTimeout(3500); await shot(name); }
  await b.close();
})();
