const { chromium } = require(process.env.NPM_ROOT + "/playwright");
const path = require("path");
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 1000 } });
  p.on("pageerror", (e) => console.log("PAGEERROR " + e.message));
  const out = async (name) => { const s64 = (await p.screenshot({ type: "jpeg", quality: 70 })).toString("base64"); for (let i = 0; i * 3000 < s64.length; i++) console.log("IMG " + name + " " + i + " " + s64.slice(i * 3000, (i + 1) * 3000)); };
  await p.addInitScript(() => { try { localStorage.setItem("ec330.setupDone", "1"); } catch (e) {} });
  await p.goto("file://" + path.resolve("app/index.html")); await p.waitForTimeout(1500);
  await p.evaluate("chooseGame('poe2')"); await p.waitForTimeout(2000);
  await p.evaluate("LIVE.zone={name:'The Cisterns',lvl:55,id:'G5_3'};S.logInfo={name:'Smoke',level:56};S.p2=S.p2||{};S.p2.camp={'5-0':true,'5-1':true};showTab('guide2')"); await p.waitForTimeout(2500);
  await out("p2-route");
  await p.evaluate("document.querySelector('[data-c2act=\"1\"]').click()"); await p.waitForTimeout(800);
  await out("p2-route-a1");
  await b.close();
})();
