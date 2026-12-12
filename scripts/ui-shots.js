const { chromium } = require(process.env.NPM_ROOT + "/playwright");
const path = require("path");
// a PoE 2 build written by hand for the picture (the passives are a connected walk on the real 1.0 tree)
const item = (r, n, b, mods) => `Rarity: ${r}\n${n}\n${b}\n--------\nItem Level: 80\n--------\n${mods.join("\n")}`;
const items = [["Weapon 1", item("RARE", "Storm Song", "Recurve Bow", ["+120% increased Physical Damage", "Adds 12 to 230 Lightning Damage", "+3 to Level of all Projectile Skills"])],
  ["Weapon 2", item("RARE", "Gale Hold", "Broadhead Quiver", ["+40% increased Projectile Speed", "+25% to Lightning Resistance"])],
  ["Helmet", item("RARE", "Dusk Visor", "Lace Hood", ["+85 to maximum Life", "+30% to Fire Resistance"])],
  ["Body Armour", item("RARE", "Gale Shroud", "Quilted Vest", ["+90 to maximum Life", "+20% to Lightning Resistance"])],
  ["Gloves", item("RARE", "Grip of Rain", "Suede Bracers", ["+60 to maximum Life", "Adds 3 to 40 Lightning Damage to Attacks"])],
  ["Boots", item("RARE", "Rift Tread", "Laced Boots", ["30% increased Movement Speed", "+70 to maximum Life"])],
  ["Amulet", item("UNIQUE", "Choir of the Storm", "Azure Amulet", ["+2 to Level of all Projectile Skills"])],
  ["Ring 1", item("RARE", "Storm Loop", "Sapphire Ring", ["+40% to Cold Resistance", "+55 to maximum Life"])],
  ["Ring 2", item("RARE", "Ember Coil", "Ruby Ring", ["+42% to Fire Resistance"])],
  ["Belt", item("RARE", "Cord of Ash", "Wide Belt", ["+90 to maximum Life"])]];
const xmlFor = (ids) => `<?xml version="1.0" encoding="UTF-8"?><PathOfBuilding2><Build level="78" className="Ranger" ascendClassName="Deadeye" mainSocketGroup="1"><PlayerStat stat="Life" value="2410"/><PlayerStat stat="EnergyShield" value="160"/><PlayerStat stat="TotalDPS" value="412000"/><PlayerStat stat="CombinedDPS" value="412000"/><PlayerStat stat="AverageHit" value="38500"/><PlayerStat stat="Speed" value="10.7"/><PlayerStat stat="CritChance" value="41.2"/><PlayerStat stat="CritMultiplier" value="3.1"/><PlayerStat stat="HitChance" value="96"/><PlayerStat stat="ManaCost" value="21"/><PlayerStat stat="FireResist" value="75"/><PlayerStat stat="ColdResist" value="75"/><PlayerStat stat="LightningResist" value="76"/><PlayerStat stat="ChaosResist" value="-4"/><PlayerStat stat="Spirit" value="160"/><PlayerStat stat="TotalEHP" value="18900"/></Build>
<Skills activeSkillSet="1"><SkillSet id="1"><Skill enabled="true" label="Main" mainActiveSkill="1"><Gem nameSpec="Lightning Arrow" skillId="LightningArrow" level="18" quality="20"/><Gem nameSpec="Martial Tempo" skillId="SupportMartialTempo" level="1"/><Gem nameSpec="Barrage" skillId="Barrage" level="16"/></Skill><Skill enabled="true" label="Buffs"><Gem nameSpec="Herald of Thunder" skillId="HeraldOfThunder" level="17"/><Gem nameSpec="Wind Dancer" skillId="WindDancer" level="15"/></Skill></SkillSet></Skills>
<Tree activeSpec="1"><Spec treeVersion="1_0" classId="2" ascendClassId="1" nodes="${ids.join(",")}"/></Tree>
<Items activeItemSet="1">${items.map(([s, t], i) => `<Item id="${i + 1}">${t}</Item>`).join("")}<ItemSet id="1">${items.map(([s], i) => `<Slot name="${s}" itemId="${i + 1}"/>`).join("")}</ItemSet></Items></PathOfBuilding2>`;
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 1000 } });
  p.on("pageerror", (e) => console.log("PAGEERROR " + e.message));
  const out = async (name, full) => { const s64 = (await p.screenshot({ type: "jpeg", quality: 70, fullPage: !!full })).toString("base64"); for (let i = 0; i * 3000 < s64.length; i++) console.log("IMG " + name + " " + i + " " + s64.slice(i * 3000, (i + 1) * 3000)); };
  await p.addInitScript(() => { try { localStorage.setItem("ec330.setupDone", "1"); } catch (e) {} });
  await p.goto("file://" + path.resolve("app/index.html")); await p.waitForTimeout(1500);
  // which picture addresses GGG serves for a PoE 2-only base (Lace Hood) and a PoE 2 gem
  for (const u of ["https://web.poecdn.com/image/Art/2DItems/Armours/Helmets/Basetypes/HelmetDex03.png?scale=1", "https://web.poecdn.com/image/Art/2DItems/Armours/Helmets/Basetypes/HelmetDex03.png", "https://web.poecdn.com/image/Art/2DItems/Gems/New/LightningArrowSkillGem.png?scale=1", "https://web.poecdn.com/image/Art/2DItems/Amulets/Uniques/ChoirOfTheStorm.png?scale=1", "https://web.poecdn.com/image/Art/2DItems/Armours/BodyArmours/BodyStrDexInt1C.png?scale=1"]) {
    try { const r = await fetch(u, { headers: { "User-Agent": "Mozilla/5.0" } }); console.log("PROBE " + r.status + " " + r.headers.get("content-type") + " " + u); } catch (e) { console.log("PROBE err " + e.message + " " + u); } }
  await p.evaluate("chooseGame('poe2')"); await p.waitForTimeout(1500);
  await p.evaluate("loadScriptOnce('tree2data.js','TREE2')"); await p.waitForTimeout(1500);
  // a connected walk of 110 passives from a notable west of the centre, plus four Deadeye notables
  const ids = await p.evaluate(`(()=>{const N=TREE2.nodes,adj=N.map(()=>[]);TREE2.edges.forEach(([a,b])=>{adj[a].push(b);adj[b].push(a)});
    let s=N.findIndex(n=>!n[6]&&n[1]<-2500&&n[1]>-4000&&Math.abs(n[2])<900);const seen=new Set([s]),q=[s];while(q.length&&seen.size<110){const i=q.shift();for(const j of adj[i])if(!seen.has(j)&&!N[j][6]){seen.add(j);q.push(j)}}
    const asc=N.map((n,i)=>i).filter(i=>N[i][6]==="Deadeye"&&N[i][3]==="n").slice(0,4);return [...seen,...asc].map(i=>N[i][0])})()`);
  console.log("IDS " + ids.length);
  await p.evaluate(`store.set("xml.poe2",${JSON.stringify(xmlFor(ids))});Poe2.render()`); await p.waitForTimeout(4000);
  await p.evaluate("showTab('build');scrollTo(0,0)"); await p.waitForTimeout(3000);
  console.log("CARDS " + await p.evaluate("['p2Gear','p2Skills','p2Dmg','p2Tree'].map(id=>id+':'+(document.getElementById(id)||{}).hidden+':'+((document.getElementById(id)||{}).innerText||'').slice(0,80).replace(/\\s+/g,' ')).join(' | ')"));
  await out("p2-build-top");
  await p.evaluate("document.getElementById('p2Gear').scrollIntoView({block:'start'})"); await p.waitForTimeout(800);
  const row = await p.evaluate("(()=>{const e=document.querySelector('#p2Gear [data-p2tip]');const r=e.getBoundingClientRect();return {x:r.x+60,y:r.y+15}})()");
  await p.mouse.move(row.x, row.y); await p.waitForTimeout(300); await p.mouse.move(row.x + 3, row.y + 2); await p.waitForTimeout(1500); await out("p2-gear-tip");
  const gem = await p.evaluate("(()=>{const e=document.querySelector('#p2Skills [data-p2tip]');const r=e.getBoundingClientRect();return {x:r.x+30,y:r.y+10}})()");
  await p.mouse.move(gem.x, gem.y); await p.waitForTimeout(300); await p.mouse.move(gem.x + 2, gem.y + 1); await p.waitForTimeout(2500); await out("p2-gem-tip");
  await p.mouse.move(5, 5);
  await p.evaluate("document.getElementById('p2Dmg').scrollIntoView({block:'start'})"); await p.waitForTimeout(800); await out("p2-dmg");
  await p.evaluate("document.getElementById('p2Tree').scrollIntoView({block:'start'})"); await p.waitForTimeout(1500); await out("p2-tree");
  // zoom into the lit passives and point at one
  const pt = await p.evaluate(`(()=>{const cv=document.getElementById('p2TreeCv'),r=cv.getBoundingClientRect(),T=Poe2._test.treeModel(Poe2._test.pb()),N=TREE2.nodes;const i=T.main.find(i=>T.on[i]&&N[i][3]==='n');return {x:r.x+N[i][1]*0+0,cx:r.x+r.width/2,cy:r.y+r.height/2,i}})()`);
  for (let z = 0; z < 4; z++) { await p.mouse.move(pt.cx, pt.cy); await p.mouse.wheel(0, -100); await p.waitForTimeout(150); }
  await p.waitForTimeout(800); await out("p2-tree-zoom");
  await b.close();
})();
