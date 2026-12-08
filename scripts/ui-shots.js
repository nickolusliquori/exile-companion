// Temporary helper for the "UI shots" workflow: prints screenshots of the web version as base64 chunks.
const { chromium } = require(process.env.NPM_ROOT + "/playwright");
const path = require("path");
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  p.on("pageerror", (e) => console.log("PAGEERROR " + e.message));
  const shot = async (name, clip) => { const s64 = (await p.screenshot({ type: "jpeg", quality: 62, clip })).toString("base64"); for (let i = 0; i * 3000 < s64.length; i++) console.log("IMG " + name + " " + i + " " + s64.slice(i * 3000, (i + 1) * 3000)); };
  await p.addInitScript(() => { try { localStorage.setItem("ec330.setupDone", "1"); } catch (e) {} });
  await p.goto("file://" + path.resolve("app/index.html")); await p.waitForTimeout(1500);
  const W = (ms) => p.waitForTimeout(ms);
  const ev = async (name, js) => { try { return await p.evaluate(js); } catch (e) { console.log("EVALERR " + name + " " + e.message); } };
  // build: damage breakdown and gear
  await ev("build", "showTab('build')"); await W(3000);
  await ev("dmg", "document.getElementById('buildDamage').scrollIntoView({block:'start'})"); await W(800); await shot("damage");
  await ev("top", "scrollTo(0,0)");
  // item tooltip (hover a gear row)
  try { const it = p.locator("#buildGear button.item[data-item]:visible").nth(2); await it.scrollIntoViewIfNeeded(); await it.hover(); await W(2500); await shot("item-tip"); } catch (e) { console.log("EVALERR itemtip " + e.message); }
  // weapon set II if the example has one
  console.log("WS " + await ev("ws", "!!document.querySelector('#buildGear [data-ws]')"));
  try { const g = p.locator("[data-gemtip]").first(); await g.scrollIntoViewIfNeeded(); await g.hover(); await W(3000); await p.mouse.move(5, 5); await W(200); await g.hover(); await W(1500); await shot("gem-tip"); } catch (e) { console.log("EVALERR gemtip " + e.message); }
  // gem inspector
  try { await p.locator("[data-gemtip]").first().click(); await W(2000); await shot("gem-insp"); } catch (e) { console.log("EVALERR geminsp " + e.message); }
  // tree: a notable selected, jewels, ascendancy
  await ev("tree", "(async()=>{showTab('trees');await new Promise(r=>setTimeout(r,2500));const d=TV.data.skill;const g=G.specs[0];const ids=new Set(g.ids.map(Number));const i=d.nodes.findIndex(x=>ids.has(x[0])&&x[3]==='n');const n=d.nodes[i];const c=document.getElementById('tvCanvas');TV.scale=0.3;TV.ox=c.clientWidth/2-n[1]*TV.scale;TV.oy=c.clientHeight/2-n[2]*TV.scale;TV.sel=i;renderTvSel();tvDraw()})()"); await W(4000); await shot("tree-sel");
  console.log("JEWELS " + await ev("jw", "JSON.stringify(tvJewels(TV.data.skill).map(j=>[j.it.name,j.it.radius]))"));
  await ev("jewel", "(()=>{const d=TV.data.skill,jw=tvJewels(d);const j=jw.find(x=>x.it.radius)||jw[0];if(!j)return;const n=d.nodes[j.i],c=document.getElementById('tvCanvas');TV.scale=0.16;TV.ox=c.clientWidth/2-n[1]*TV.scale;TV.oy=c.clientHeight/2-n[2]*TV.scale;tvDraw()})()"); await W(3500); await shot("tree-jewel");
  await ev("asc", "document.getElementById('tvAsc').scrollIntoView({block:'start'})"); await W(2500); await shot("ascendancy");
  // node power (desktop only): sample numbers in place of Path of Building
  await ev("power", "(async()=>{scrollTo(0,0);const d=TV.data.skill,g=G.specs[0],ids=new Set(g.ids.map(Number));let s=7;const rnd=()=>{s=(s*9301+49297)%233280;return s/233280};const m={};d.nodes.filter(n=>!ids.has(n[0])&&(n[3]==='n'||n[3]==='k')).slice(0,160).forEach(n=>m[n[0]]={id:n[0],dist:1+Math.floor(rnd()*6),dps:1e6*(1+rnd()*.12-.02),life:5000*(1+rnd()*.06-.01),ehp:3e4*(1+rnd()*.08)});TV.power={now:{dps:1e6,life:5000,ehp:3e4},nodes:m,tried:160};TV.powerM='dps';renderTrees();await new Promise(r=>setTimeout(r,1500));const c=document.getElementById('tvCanvas');const k=Object.values(m)[0];const n=d.nodes.find(x=>x[0]===k.id);TV.scale=0.13;TV.ox=c.clientWidth/2-n[1]*TV.scale;TV.oy=c.clientHeight/2-n[2]*TV.scale;tvDraw()})()"); await W(4000); await shot("node-power");
  await b.close();
})();
