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
    ["build-doll", "(()=>{showTab('build');S.gearView='doll';renderBuild()})()"],
    ["build-item", "(()=>{const b=document.querySelector('#buildGear [data-insp*=\"\"]');S.gearView='list';renderBuild();const x=[...document.querySelectorAll('#buildGear [data-insp]')].find(e=>/Gale|Body/i.test(e.textContent));x&&x.click()})()"],
    ["trades", "(()=>{showTab('trading');const lt=document.getElementById('liveTrading');if(lt)lt.hidden=false;STASHVIEW['sell']={items:[{x:2,y:4,w:2,h:3,icon:'https://web.poecdn.com/image/Art/2DItems/Armours/BodyArmours/BodyDexInt2C.png?scale=1',typeLine:'Sadist Garb',name:'Doom Shell'},{x:0,y:0,w:1,h:1,icon:'https://web.poecdn.com/image/Art/2DItems/Rings/Ring1.png?scale=1',typeLine:'Ring',name:''},{x:6,y:1,w:2,h:2,icon:'https://web.poecdn.com/image/Art/2DItems/Armours/Helmets/HelmetDexInt5.png?scale=1',typeLine:'Hat',name:''}],at:Date.now(),quad:false};TRADES.length=0;TRADES.push({name:'BuyerGuy',item:'Doom Shell Sadist Garb',amount:'3',currency:'divine',tab:'sell',left:4,top:6,t:Date.now(),joined:true});renderTrades();document.getElementById('deskTrades').scrollIntoView()})()"],
  ];
  for (const [name, js, width] of steps) { if (width) await p.setViewportSize({ width, height: 900 }); try { await p.evaluate(js); } catch (e) { console.log("EVALERR " + name + " " + e.message); } await p.waitForTimeout(3500); await shot(name); }
  await b.close();
})();
