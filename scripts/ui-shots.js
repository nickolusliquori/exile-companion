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
    ["skills", "(()=>{showTab('build');document.getElementById('buildSkills').scrollIntoView()})()"],
  ];
  for (const [name, js, width] of steps) { if (width) await p.setViewportSize({ width, height: 900 }); try { await p.evaluate(js); } catch (e) { console.log("EVALERR " + name + " " + e.message); } await p.waitForTimeout(5000); await shot(name); }
  const el = await p.$("#buildSkills"); const s64 = (await el.screenshot({ type: "jpeg", quality: 80 })).toString("base64"); for (let i = 0; i * 3000 < s64.length; i++) console.log("IMG skillsel " + i + " " + s64.slice(i * 3000, (i + 1) * 3000));
  const hd = await p.$("#buildchip"); const h64 = (await hd.screenshot({ type: "jpeg", quality: 80 })).toString("base64"); for (let i = 0; i * 3000 < h64.length; i++) console.log("IMG chips " + i + " " + h64.slice(i * 3000, (i + 1) * 3000));
  console.log("GEMIMG " + JSON.stringify(await p.evaluate(() => [...document.querySelectorAll("#buildSkills img")].map(i => [i.src.split("/").pop(), i.naturalWidth, i.naturalHeight, i.complete]))));
  await b.close();
})();
