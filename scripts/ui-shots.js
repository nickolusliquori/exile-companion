// Temporary helper for the "UI shots" workflow: prints screenshots of the web version as base64 chunks.
const { chromium } = require(process.env.NPM_ROOT + "/playwright");
const path = require("path");
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  p.on("pageerror", (e) => console.log("PAGEERROR " + e.message));
  const shot = async (name) => { const s64 = (await p.screenshot({ type: "jpeg", quality: 60 })).toString("base64"); for (let i = 0; i * 3000 < s64.length; i++) console.log("IMG " + name + " " + i + " " + s64.slice(i * 3000, (i + 1) * 3000)); console.log("IMGEND " + name); };
  await p.addInitScript(() => { try { localStorage.setItem("ec330.setupDone", "1"); } catch (e) {} });
  await p.goto("file://" + path.resolve("app/index.html")); await p.waitForTimeout(1500);
  const steps = [
    ["list", "(()=>{showTab('build');S.gearView='list';renderBuild();const f=[...document.querySelectorAll('#buildGear .gslot')].find(e=>/Flask 1/i.test(e.textContent));f&&f.scrollIntoView({block:'center'})})()"],
    ["doll", "(()=>{showTab('build');S.gearView='doll';renderBuild()})()"],
  ];
  for (const [name, js, width] of steps) { if (width) await p.setViewportSize({ width, height: 900 }); try { await p.evaluate(js); } catch (e) { console.log("EVALERR " + name + " " + e.message); } await p.waitForTimeout(4000); await shot(name); }
  const el = await p.$(".doll"); let s64 = (await el.screenshot({ type: "jpeg", quality: 85 })).toString("base64"); for (let i = 0; i * 3000 < s64.length; i++) console.log("IMG dollel " + i + " " + s64.slice(i * 3000, (i + 1) * 3000));
  const bw = await p.$('.dcell[title^="Body Armour"]'); await bw.hover(); await p.waitForTimeout(400);
  s64 = (await el.screenshot({ type: "jpeg", quality: 85 })).toString("base64"); for (let i = 0; i * 3000 < s64.length; i++) console.log("IMG dollhover " + i + " " + s64.slice(i * 3000, (i + 1) * 3000));
  await bw.click(); await p.waitForTimeout(800); const ins = await p.$("#inspBuild .insp-art"); s64 = (await ins.screenshot({ type: "jpeg", quality: 85 })).toString("base64"); for (let i = 0; i * 3000 < s64.length; i++) console.log("IMG inspart " + i + " " + s64.slice(i * 3000, (i + 1) * 3000));
  await b.close();
})();
