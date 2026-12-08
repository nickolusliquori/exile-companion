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
    ["skills", "(()=>{showTab('build');S.gearView='doll';renderBuild();document.getElementById('buildSkills').scrollIntoView()})()"],
  ];
  for (const [name, js, width] of steps) { if (width) await p.setViewportSize({ width, height: 900 }); try { await p.evaluate(js); } catch (e) { console.log("EVALERR " + name + " " + e.message); } await p.waitForTimeout(4000); await shot(name); }
  const out = async (name, el) => { const s64 = (await el.screenshot({ type: "jpeg", quality: 85 })).toString("base64"); for (let i = 0; i * 3000 < s64.length; i++) console.log("IMG " + name + " " + i + " " + s64.slice(i * 3000, (i + 1) * 3000)); };
  await p.evaluate(() => document.querySelector(".doll").scrollIntoView({ block: "center" })); await p.waitForTimeout(500);
  const doll = await p.$(".doll"); await out("rest", doll);
  const sock = await p.$('.dcell[aria-label^="Body Armour"] .sock'); await sock.hover(); await p.waitForTimeout(500); await out("hover", doll);
  await out("skillsel", await p.$("#buildSkills"));
  await b.close();
})();
