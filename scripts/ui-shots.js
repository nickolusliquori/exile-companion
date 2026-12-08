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
    ["skills", "(()=>{document.getElementById('buildSkills').scrollIntoView();const b=document.querySelector('#buildSkills [data-gem]');b&&b.click()})()"],
    ["history", "(()=>{const A=G;const xml=null;recordHistory('goal',null,G,null,'imported');const prev=JSON.parse(JSON.stringify(G));prev.level=88;recordHistory('goal',prev,G,null,'imported from pobb.in/abc');INSP.tab='history';renderInsp();window.scrollTo(0,0)})()"],
    ["tree-totals", "(async()=>{showTab('trees');await new Promise(r=>setTimeout(r,1500));TV.totOpen=true;renderTreeSide()})()"],
    ["search", "(async()=>{showTab('build');openSearch();document.getElementById('cmdkQ').value='trinity';cmdkRender()})()"],
  ];
  for (const [name, js, width] of steps) { if (width) await p.setViewportSize({ width, height: 900 }); try { await p.evaluate(js); } catch (e) { console.log("EVALERR " + name + " " + e.message); } await p.waitForTimeout(3500); await shot(name); }
  await b.close();
})();
