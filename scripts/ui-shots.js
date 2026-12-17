// Temporary: README pictures of the web version, printed as base64 chunks
const { chromium } = require(process.env.NPM_ROOT + "/playwright");
const path = require("path");
(async () => {
  const b = await chromium.launch();
  const url = "file://" + path.resolve("app/index.html");
  const W = (p, ms) => p.waitForTimeout(ms);
  const out = async (p, name) => { const s64 = (await p.screenshot({ type: "jpeg", quality: 80 })).toString("base64"); for (let i = 0; i * 3000 < s64.length; i++) console.log("IMG " + name + " " + i + " " + s64.slice(i * 3000, (i + 1) * 3000)); };
  { const p = await b.newPage({ viewport: { width: 1440, height: 900 } }); p.on("pageerror", (e) => console.log("PAGEERROR " + e.message));
    await p.goto(url); await W(p, 3000); await out(p, "wizard"); await p.close(); }
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } }); p.on("pageerror", (e) => console.log("PAGEERROR " + e.message));
  await p.addInitScript(() => { try { localStorage.setItem("ec330.setupDone", "1"); } catch (e) {} });
  await p.goto(url); await W(p, 500); await p.evaluate("UI.mode='full';S.ui.mode='full';save();location.reload()"); await W(p, 2500);
  await p.evaluate("const h=document.getElementById('exampleHide');h&&h.click();document.querySelectorAll('#toast').forEach(t=>t.hidden=true)");
  const go = async (t, name, js, ms) => { await p.evaluate(`showTab('${t}');scrollTo(0,0)`); await W(p, ms || 2500); if (js) { await p.evaluate(js); await W(p, 2000); } await p.evaluate("$('toast').hidden=true"); await out(p, name); };
  await go("home", "home");
  await go("build", "build");
  await go("build", "damage", "document.getElementById('buildDamage').scrollIntoView({block:'start'})");
  try { await p.evaluate("scrollTo(0,0)"); const g = p.locator("[data-gemtip]").first(); await g.scrollIntoViewIfNeeded(); await g.hover(); await W(p, 2000); await p.mouse.move(5, 5); await W(p, 200); await g.hover(); await W(p, 1500); await out(p, "gem-tip"); } catch (e) { console.log("EVALERR gemtip " + e.message); }
  await p.mouse.move(5, 5);
  await go("build", "build-doll", "document.querySelector('#buildGear [data-gv=doll]').click()");
  await p.evaluate("document.querySelector('#buildGear [data-gv=list]')&&document.querySelector('#buildGear [data-gv=list]').click()");
  await go("trees", "trees", "(()=>{const d=TV.data.skill;const g=G.specs[0];const ids=new Set(g.ids.map(Number));const i=d.nodes.findIndex(x=>ids.has(x[0])&&x[3]==='n');const n=d.nodes[i];const c=document.getElementById('tvCanvas');TV.scale=0.3;TV.ox=c.clientWidth/2-n[1]*TV.scale;TV.oy=c.clientHeight/2-n[2]*TV.scale;TV.sel=i;renderTvSel();tvDraw()})()");
  await go("progress", "progress");
  await go("campaign", "campaign");
  await go("maps", "maps");
  await go("league", "league");
  await go("craftlab", "craft-lab", "(async()=>{const b=document.getElementById('clBase');b.value='Vaal Regalia';b.dispatchEvent(new Event('change'));await new Promise(r=>setTimeout(r,1500));const cs=[...document.querySelectorAll('#clPool input[type=checkbox]')];const pick=(re)=>{const c=cs.find(x=>re.test((x.closest('label,tr,div')||x).textContent));if(c)c.click()};pick(/maximum Life/i);await new Promise(r=>setTimeout(r,600));pick(/Cold Resistance/i)})()", 5000);
  await go("craftlab", "emulator", "(async()=>{const e=document.querySelector('.emu');if(!e){console.log('EVALERR no emu');return}e.scrollIntoView({block:'start'});for(let i=0;i<3;i++){const o=[...document.querySelectorAll('.emu [data-op]')].find(x=>!x.disabled);if(o)o.click();await new Promise(r=>setTimeout(r,300))}e.scrollIntoView({block:'start'})})()");
  await go("trading", "trading");
  await b.close();
})();
