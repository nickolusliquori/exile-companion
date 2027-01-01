// Exile Companion: PoE 2 build page (loaded on demand in PoE 2 mode).
// Your PoE 2 build (a Path of Building for PoE 2 code or pobb.in link), its numbers from Path of Building for PoE 2,
// and an upgrade finder that searches PoE 2's trade site and ranks the results with Path of Building.
// Uses the main window's globals (S, store, DESK, LIVE, esc, toast, decodePob, fetchPobLink, ninjaPrices, save).
"use strict";
(function(){
const P2={};window.Poe2=P2;
const $=id=>document.getElementById(id);
const KEY="xml.poe2";
const SLOTS=[["Helmet","armour.helmet","Helmets"],["Body Armour","armour.chest","Body Armours"],["Gloves","armour.gloves","Gloves"],["Boots","armour.boots","Boots"],["Belt","accessory.belt","Belts"],["Amulet","accessory.amulet","Amulets"],["Ring 1","accessory.ring","Rings"],["Ring 2","accessory.ring","Rings"]];
const st=()=>{S.p2=S.p2||{};S.p2.up=S.p2.up||{slot:"Ring 1",max:5,res:{}};return S.p2};
const xml=()=>store.get(KEY,null);
const num=v=>{const n=parseFloat(v);return isFinite(n)?n:0};
const big=n=>{n=+n||0;const a=Math.abs(n);return a>=1e6?(n/1e6).toFixed(a>=1e7?1:2)+"M":a>=1e4?Math.round(n/1e3)+"k":a>=1e3?(n/1e3).toFixed(1)+"k":Math.round(n)+""};
const untag=t=>String(t||"").replace(/\[([^\]|]+)\|([^\]]+)\]/g,"$2").replace(/\[([^\]|]+)\]/g,"$1");

/* ---------- the build ---------- */
// what the Path of Building export says about itself (works without Path of Building installed)
function summary(x){
  if(!x)return null;
  const d=new DOMParser().parseFromString(x,"text/xml");const b=d.querySelector("Build");if(!b)return null;
  const stat={};d.querySelectorAll("Build > PlayerStat").forEach(p=>{stat[p.getAttribute("stat")]=num(p.getAttribute("value"))});
  let skill="";
  const groups=[...d.querySelectorAll("Skills Skill")].filter(s=>s.getAttribute("enabled")!=="false");
  const mi=num(b.getAttribute("mainSocketGroup"))||1,g=groups[mi-1]||groups[0];
  if(g){const gem=[...g.querySelectorAll("Gem")].find(x=>!/Support/i.test(x.getAttribute("skillId")||"")&&x.getAttribute("enabled")!=="false");if(gem)skill=gem.getAttribute("nameSpec")||""}
  return {level:num(b.getAttribute("level"))||null,cls:b.getAttribute("className")||"",asc:(b.getAttribute("ascendClassName")||"").replace(/^None$/,""),skill,stat,poe2:/<PathOfBuilding2/.test(x)};
}
// a build from the game's Build Planner has no gear or numbers for Path of Building to work with, so PoB isn't given it
function push(){if(DESK&&DESK.pobBuild)DESK.pobBuild({game:"poe2",xml:planner()?"":xml()||""})}
const pl=(n,w)=>`${n} ${w}${n===1?"":"s"}`;
const planner=()=>!!(S.p2&&S.p2.src==="planner"&&xml());
P2.push=push;
P2.importBuild=(x)=>importBuild(x);
// the history of PoE 2 imports (1.74): the same list as PoE 1's, with what each import did to the numbers
function hist2(before,how){try{const after=pb();if(after&&typeof recordHistory==="function")recordHistory("poe2",before,after,xml(),how)}catch(e){}}
// a code, link or Build Planner file turned into a PoE 2 export, without keeping it (for comparing)
async function decodeAny(input){
  input=String(input||"").trim();if(!input)throw new Error("Paste a Path of Building for PoE 2 code or a pobb.in link first.");
  if(/^\{/.test(input)){const ids=await loadScriptOnce("poe2ids.js","POE2IDS"),r=planToPob(input,ids);if(!r)throw new Error("That file isn't a Build Planner build (.build).");return r.xml}
  if(DESK&&/^https?:\/\//i.test(input))input=await fetchPobLink(input);
  const x=await decodePob(input);
  if(!/<PathOfBuilding2/.test(x))throw new Error("That's a PoE 1 build. Compare it with another PoE 2 build.");
  return x;
}
async function importBuild(input){
  input=String(input||"").trim();if(!input)throw new Error("Paste a Path of Building for PoE 2 code or a pobb.in link first.");
  if(/^\{/.test(input)){   // a .build file from the game's own Build Planner (GGG's JSON)
    const ids=await loadScriptOnce("poe2ids.js","POE2IDS"),r=planToPob(input,ids);
    if(!r)throw new Error("That file isn't a Build Planner build (.build).");
    if(!r.passives&&!r.skills)throw new Error("That Build Planner file has no passives or skills the app knows.");
    const before=pb();store.set(KEY,r.xml);hist2(before,"Build Planner file");const p=st();p.src="planner";p.plan={name:r.name,missing:r.missing,passives:r.passives,skills:r.skills,uniques:r.uniques};
    p.link=r.link;p.stats=null;save();push();if(typeof P2.renderHome==="function")P2.renderHome();return r;
  }
  let link=null;
  if(DESK&&/^https?:\/\//i.test(input)){link=input.slice(0,200);input=await fetchPobLink(input)}
  const x=await decodePob(input);
  if(!/<PathOfBuilding2/.test(x))throw new Error("That's a PoE 1 build (from Path of Building Community). Export from Path of Building for PoE 2 instead.");
  const before=pb();store.set(KEY,x);hist2(before,link?"from a link":"imported");const p=st();p.link=link;p.stats=null;p.src=null;p.plan=null;save();push();if(typeof P2.renderHome==="function")P2.renderHome();
}
let STATS_BUSY=false;
async function loadStats(){
  if(STATS_BUSY||!DESK||!DESK.pobStats||!xml()||planner())return;STATS_BUSY=true;
  try{const r=await DESK.pobStats("poe2");st().stats=r&&r.ok?{now:r.now,skill:r.skill,level:r.level,cls:r.class,asc:r.ascendancy,at:Date.now()}:{error:r&&(r.missing?"missing":r.unavailable?"unavailable":r.off?"off":r.error)||"no answer",at:Date.now()};save()}catch(e){}
  STATS_BUSY=false;renderBuild();renderHome();
}
function statBox(k,v,cls){return `<div class="stat"><div class="k">${esc(k)}</div><div class="v num${cls?" "+cls:""}">${v}</div></div>`}
function renderBuild(){
  const el=$("p2BuildCard");if(!el)return;const x=xml(),p=st(),s=summary(x);
  if(!x||!s){
    el.innerHTML=`<h2>${typeof svgIcon==="function"?svgIcon("user","ico-h"):""}Your PoE 2 build</h2>
      <p class="small" style="margin:0">Paste a <b>Path of Building for PoE 2</b> code${DESK?" or a pobb.in link":""}. The price check then shows what each PoE 2 item does to this build, and the upgrade finder below ranks trade listings by it.</p>
      <textarea id="p2In" rows="4" placeholder="Path of Building for PoE 2 code${DESK?" or pobb.in link":""}" style="width:100%"></textarea>
      <div class="row"><button class="btn primary" id="p2Go">Import</button><button class="btn ghost" id="p2Open" title="A .build file from the game's own Build Planner (Documents\\My Games\\Path of Exile 2\\BuildPlanner)">Open a Build Planner file…</button><input type="file" id="p2File" accept=".build,.json,application/json" hidden><span class="small err" id="p2Err"></span></div>
      <p class="small muted" style="margin:0">No Path of Building? Open a build from the game's own Build Planner instead (passive tree screen). You get its passives, skills and uniques; damage and defences need a Path of Building export.</p>`;
    $("p2Go").onclick=async()=>{const e=$("p2Err");e.textContent="";try{await importBuild($("p2In").value);toast("PoE 2 build imported");render();loadStats()}catch(err){e.textContent=err.message||String(err)}};
    $("p2Open").onclick=()=>$("p2File").click();
    $("p2File").onchange=async ev=>{const f=ev.target.files&&ev.target.files[0],e=$("p2Err");e.textContent="";if(!f)return;
      if(f.size>2e6){e.textContent="That file is too big to be a Build Planner build.";return}
      try{await importBuild(await f.text());toast("Build Planner build opened");render()}catch(err){e.textContent=err.message||String(err)}};
    return;
  }
  const L=p.stats&&p.stats.now?p.stats.now:null,ps=s.stat;
  const v=(live,saved)=>live!=null?live:saved;
  const life=v(L&&L.life,ps.Life),es=v(L&&L.es,ps.EnergyShield),dps=v(L&&L.dps,ps.FullDPS||ps.CombinedDPS||ps.TotalDPS),ehp=v(L&&L.ehp,ps.TotalEHP),spirit=v(L&&L.spirit,ps.Spirit);
  const res=k=>{const r=v(L&&L[k.toLowerCase()],ps[k+"Resist"]);return r==null?"–":`<span class="${r>=75?"good":r<0?"bad":"warn"}">${Math.round(r)}%</span>`};
  const err=p.stats&&p.stats.error;
  el.innerHTML=`<h2>${typeof svgIcon==="function"?svgIcon("user","ico-h"):""}Your PoE 2 build</h2>
    <div class="row"><b>${esc((p.stats&&p.stats.asc)||s.asc||(p.stats&&p.stats.cls)||s.cls||"PoE 2 character")}</b><span class="muted">${s.level?`Level ${s.level}`:""}${(p.stats&&p.stats.skill)||s.skill?` · ${esc((p.stats&&p.stats.skill)||s.skill)}`:""}</span>${p.link?`<span class="pill">${esc(p.link.replace(/^https?:\/\//,"").slice(0,40))}</span>`:""}</div>
    ${planner()?"":`<div class="stats">${statBox("DPS",dps?big(dps):"–")}${statBox("Life",life?big(life):"–")}${statBox("Energy shield",es?big(es):"–")}${statBox("EHP",ehp?big(ehp):"–")}${statBox("Spirit",spirit?Math.round(spirit):"–")}</div>
    <div class="row small">Fire ${res("Fire")} · Cold ${res("Cold")} · Lightning ${res("Lightning")} · Chaos ${res("Chaos")}</div>`}
    <div class="banner small" id="p2Patch" hidden></div>
    <p class="small muted" style="margin:0">${planner()?`From the game's Build Planner${p.plan&&p.plan.name?` (<b>${esc(p.plan.name)}</b>)`:""}: ${p.plan?`${pl(p.plan.passives,"passive")}, ${pl(p.plan.skills,"skill")}${p.plan.uniques?`, ${pl(p.plan.uniques,"unique")}`:""}`:"passives and skills"}${p.plan&&p.plan.missing?`, ${pl(p.plan.missing,"passive")} from a newer tree left out`:""}. For damage, defences, price-check comparisons and the upgrade finder, open it in Path of Building for PoE 2 (0.27 or newer opens .build files) and paste the code here with Replace.`:L?"Numbers from your Path of Building for PoE 2, just now.":err==="missing"?"Numbers saved in the export. Install Path of Building for PoE 2 (or pick its folder under Desktop tools) for live numbers, price-check comparisons and the upgrade finder.":err==="off"?"Path of Building numbers are turned off (Desktop tools).":err&&err!=="unavailable"?"Path of Building for PoE 2: "+esc(err):"Numbers saved in the export."}</p>
    <div class="row"><button class="btn small" id="p2Plan"${planner()?" hidden":""} title="Writes a .build file the game's own Build Planner reads: your passives, skills and gear hints, shown in game">Send to the game's Build Planner</button><button class="btn ghost small" id="p2Replace">Replace</button><button class="btn ghost small" id="p2Remove">Remove</button>${DESK&&DESK.pobStats?`<button class="btn ghost small" id="p2Refresh">Recalculate</button>`:""}</div>
    <p id="p2PlanMsg" class="small muted" style="margin:0"${planner()?" hidden":""}>The game's Build Planner (passive tree screen) can show this build's passives, skills and gear while you play.</p>`;
  {const n=patchNotes(),box=$("p2Patch");if(box){box.hidden=!n.length;box.innerHTML=n.length?`${n.map(t=>`<div>${t}</div>`).join("")}<button class="btn ghost small" id="p2PatchOk">Got it</button>`:"";
    const ok=$("p2PatchOk");if(ok)ok.onclick=()=>{const q=st();q.seen100c=1;q.seen101=1;save();box.hidden=true}}}
  $("p2Replace").onclick=()=>{store.set(KEY,null);render()};
  $("p2Plan").onclick=exportPlanner;
  $("p2Remove").onclick=()=>{store.set(KEY,null);const q=st();q.stats=null;q.link=null;save();push();render()};
  const rf=$("p2Refresh");if(rf)rf.onclick=()=>{rf.disabled=true;loadStats()};
}

/* ---------- the build's gear, skills, damage and passive tree, drawn like the PoE 1 Build page ---------- */
// the PoE 2 export read with the same reader as PoE 1 (same layout, different root element)
let PB=null,PBX=null;
function pb(){const x=xml();if(!x)return null;if(PBX===x)return PB;PBX=x;PB=null;
  try{PB=parsePob(x.replace(/<(\/?)PathOfBuilding2\b/g,"<$1PathOfBuilding"))}catch(e){console.warn("PoE 2 build",e)}return PB}
let ART2_P=null;
function needArt(){
  if(window.ITEMART&&window.GEMTIPS&&window.TREE2)return true;
  if(!ART2_P)ART2_P=Promise.all([loadScriptOnce("itemart.js","ITEMART"),loadScriptOnce("gemtips.js","GEMTIPS"),loadScriptOnce("tree2data.js","TREE2")]).then(()=>{T2=null;renderDetails()}).catch(()=>{});
  return false;
}
const RCOL={NORMAL:"#c8c8c8",MAGIC:"#8888ff",RARE:"#ffff77",UNIQUE:"#af6025"};
function gearHtml(b){
  const slots=currentSlots(b),by={};slots.forEach(s=>{by[s.name]=s.itemId});
  const rows=GEAR_SLOTS.map(([slot,glyph])=>{const id=by[slot],it=id&&b.items[id];if(!it)return "";
    // GGG's image server has no PoE 2 item art (checked Dec 2026: PoE 2 paths answer 404), so the slot's icon stands in
    const r=String(it.rarity||"NORMAL").toUpperCase(),gl=`<span class="g2pic g2gl" style="color:${RCOL[r]||"inherit"}">${typeof svgIcon==="function"?svgIcon(glyph):""}</span>`;
    return `<li class="g2row" data-p2tip="i:${esc(id)}" tabindex="0">${gl}<span><b style="color:${RCOL[r]||"inherit"}">${esc(it.name||it.base)}</b>${it.base&&it.base!==it.name?`<span class="muted small"> ${esc(it.base)}</span>`:""}<span class="muted small" style="display:block">${esc(slot)}</span></span></li>`}).join("");
  return rows?`<ul class="g2gear">${rows}</ul>`:`<p class="small muted" style="margin:0">This build has no gear in it.</p>`;
}
function skillsHtml(b){
  const sk=currentSkills(b);
  const gs=sk.map((g,gi)=>g.gems.length?`<div class="g2grp"><div class="small muted">${esc(g.label||g.slot||"Skill "+(gi+1))}</div><div class="g2gems">${g.gems.map((gem,ji)=>{const a=gemArt(gem.name);
    return `<span class="g2gem${gem.enabled===false?" off":""}" data-p2tip="g:${gi}:${ji}" tabindex="0"><i class="g2dot gc-${a&&a.col||"w"}" aria-hidden="true"></i><span>${esc(gem.name)}</span></span>`}).join("")}</div></div>`:"").join("");
  return gs||`<p class="small muted" style="margin:0">This build has no skills in it.</p>`;
}
// the passive tree: Path of Building for PoE 2's layout (app/tree2data.js), your passives lit up
let T2=null;const TV2={scale:0,ox:0,oy:0,ws:0,power:null,powerM:"dps",powerBusy:false,powerErr:null};
// PoE 2 weapon sets: Path of Building for PoE 2 lists passives that only count with weapon set 1, 2 (or 3) under
// <WeaponSet1 nodes="…"/> inside the Spec. Everything else is shared by every set.
const WS_COL={1:"#ef8a6a",2:"#6aa8f8",3:"#7fd39a"};
function weaponSets(){
  const x=xml();if(!x)return {};
  try{const d=new DOMParser().parseFromString(x.replace(/<(\/?)PathOfBuilding2\b/g,"<$1PathOfBuilding"),"text/xml");
    const t=d.querySelector("Tree"),specs=t?[...t.children].filter(e=>e.tagName==="Spec"):[],sp=specs[(+(t&&t.getAttribute("activeSpec"))||1)-1]||specs[0],m={};
    if(sp)[...sp.children].forEach(e=>{const k=/^WeaponSet(\d)$/.exec(e.tagName);if(k)String(e.getAttribute("nodes")||"").split(",").forEach(id=>{if(id.trim())m[id.trim()]=+k[1]})});
    return m}catch(e){return {}}
}
function treeModel(b){
  if(!window.TREE2||!b)return null;const sp=currentSpec(b);const ids=new Set((sp&&sp.ids||[]).map(Number));
  if(T2&&T2.b===b)return T2;
  const N=TREE2.nodes,on=N.map(n=>ids.has(n[0])),wm=weaponSets(),ws=N.map(n=>wm[n[0]]||0);
  if(T2&&T2.b!==b)TV2.power=null;
  T2={b,on,ws,sets:[1,2,3].filter(k=>ws.some((v,i)=>v===k&&on[i])),main:N.map((n,i)=>i).filter(i=>!N[i][6]),asc:N.map((n,i)=>i).filter(i=>N[i][6]&&on[i]),
    pts:N.filter((n,i)=>on[i]&&!n[6]).length,nk:N.filter((n,i)=>on[i]&&!n[6]&&n[3]==="n").length,ks:N.filter((n,i)=>on[i]&&n[3]==="k")};
  return T2;
}
function drawTree(){
  const cv=$("p2TreeCv");if(!cv||!T2)return;const N=TREE2.nodes,dpr=devicePixelRatio||1,W=cv.clientWidth,H=cv.clientHeight;
  if(cv.width!==W*dpr){cv.width=W*dpr;cv.height=H*dpr}
  const [x0,y0,x1,y1]=TREE2.b;if(!TV2.scale){TV2.scale=Math.min(W/(x1-x0),H/(y1-y0))*0.95;TV2.ox=W/2-(x0+x1)/2*TV2.scale;TV2.oy=H/2-(y0+y1)/2*TV2.scale}
  const c=cv.getContext("2d"),k=TV2.scale,X=n=>n[1]*k+TV2.ox,Y=n=>n[2]*k+TV2.oy;
  c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,W,H);
  c.lineWidth=Math.max(0.6,2.2*k*10);
  const sh=i=>T2.on[i]&&(!TV2.ws||!T2.ws[i]||T2.ws[i]===TV2.ws);   // allocated and in the weapon set being looked at
  const col=i=>T2.ws[i]?WS_COL[T2.ws[i]]:"#d7b46a";
  c.strokeStyle="rgba(140,130,115,.28)";c.beginPath();
  for(const [a,b2] of TREE2.edges){const A=N[a],B=N[b2];if(A[6])continue;if(sh(a)&&sh(b2))continue;c.moveTo(X(A),Y(A));c.lineTo(X(B),Y(B))}c.stroke();
  for(const k of [0,1,2,3]){c.strokeStyle=k?WS_COL[k]:"#d7b46a";c.beginPath();
    for(const [a,b2] of TREE2.edges){const A=N[a],B=N[b2];if(A[6]||!sh(a)||!sh(b2))continue;if(Math.max(T2.ws[a],T2.ws[b2])!==k)continue;c.moveTo(X(A),Y(A));c.lineTo(X(B),Y(B))}c.stroke()}
  const R={s:28,n:48,k:72,j:44,c:60,m:40};
  for(const i of T2.main){const n=N[i],r=Math.max(1.2,R[n[3]]*k),on=sh(i);
    c.beginPath();c.arc(X(n),Y(n),r,0,Math.PI*2);
    c.fillStyle=on?(T2.ws[i]?col(i):n[3]==="k"?"#ffd98a":n[3]==="n"?"#e8c06a":"#c9a45c"):(n[3]==="k"?"#4a4336":n[3]==="n"?"#3b352c":"#2a2722");c.fill();
    if(n[3]==="j"){c.strokeStyle=on?"#9fd3ff":"#53687a";c.lineWidth=Math.max(1,6*k);c.stroke()}}
  drawPower(c,X,Y,k);
}
/* passive power: what each reachable notable or keystone would add, from your own Path of Building for PoE 2 (desktop) */
function powerGain(p){const P=TV2.power,m=TV2.powerM,now=P&&P.now&&P.now[m];return now&&p?(p[m]-now)/now*100:null}
function powerTop(n){const P=TV2.power;if(!P)return [];return Object.values(P.nodes).map(p=>({p,g:powerGain(p)})).filter(x=>x.g>0.05).sort((a,b)=>b.g/b.p.dist-a.g/a.p.dist).slice(0,n)}
function drawPower(c,X,Y,k){
  if(!TV2.power||!window.TREE2)return;const top=powerTop(300),max=Math.max(0.1,...top.map(x=>x.g)),N=TREE2.nodes;
  if(!TV2.idx){TV2.idx={};N.forEach((n,i)=>TV2.idx[n[0]]=i)}
  top.forEach(({p,g},j)=>{const i=TV2.idx[p.id];if(i==null)return;const n=N[i],x=X(n),y=Y(n),t=Math.sqrt(g/max),r=Math.max(8,(n[3]==="k"?110:80)*k);
    const gr=c.createRadialGradient(x,y,r*.25,x,y,r);gr.addColorStop(0,`rgba(255,${Math.round(205-150*t)},60,${.3+.5*t})`);gr.addColorStop(1,"rgba(255,140,60,0)");
    c.fillStyle=gr;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();
    if(j<10){c.fillStyle="#ffd38a";c.font="600 11px "+getComputedStyle(document.body).fontFamily;c.textAlign="center";c.fillText(`+${g.toFixed(g<10?1:0)}%`,x,y+r*.6+10)}});
}
async function loadPower(){
  if(TV2.powerBusy||!DESK||!DESK.pobPower)return;TV2.powerBusy=true;TV2.powerErr=null;renderDetails();
  try{const r=await DESK.pobPower("poe2");
    if(r&&r.ok){const m={};(r.nodes||[]).forEach(n=>m[n.id]=n);TV2.power={now:r.now,nodes:m,tried:r.tried};
      if(!TV2.idx&&window.TREE2){TV2.idx={};TREE2.nodes.forEach((n,i)=>TV2.idx[n[0]]=i)}}
    else TV2.powerErr=r&&(r.off?"Path of Building is turned off in Settings.":r.unavailable||r.missing?"Set up Path of Building for PoE 2 in Build tools first.":r.error)||"Couldn't work it out."}
  catch(e){TV2.powerErr=e.message}
  TV2.powerBusy=false;renderDetails();
}
function treeHit(mx,my){if(!T2)return -1;const N=TREE2.nodes,k=TV2.scale;let best=-1,bd=1e9;
  for(const i of T2.main){const n=N[i],dx=n[1]*k+TV2.ox-mx,dy=n[2]*k+TV2.oy-my,d=dx*dx+dy*dy;if(d<bd){bd=d;best=i}}
  return bd<Math.max(64,Math.pow(60*k,2))?best:-1}
function treeHtml(b){
  const m=treeModel(b);if(!m)return `<p class="small muted" style="margin:0">Loading the PoE 2 passive tree…</p>`;
  const N=TREE2.nodes;
  const cnt=k=>m.on.filter((o,i)=>o&&m.ws[i]===k&&!N[i][6]).length;
  const wsSeg=m.sets.length?`<div class="seg" role="group" aria-label="Weapon set">${[[0,"All"],...m.sets.map(k=>[k,`Set ${k} · ${cnt(k)}`])].map(([k,l])=>`<button aria-pressed="${TV2.ws===k}" data-ws2="${k}"${k?` style="box-shadow:inset 0 -2px 0 ${WS_COL[k]}"`:""}>${l}</button>`).join("")}</div>`:"";
  const canPow=!!(DESK&&DESK.pobPower)&&!planner(),P=TV2.power;
  const pow=canPow?`<span class="row" style="gap:6px">${P?`<div class="seg" role="group" aria-label="Power shows">${[["dps","Damage"],["life","Life"],["ehp","Effective HP"]].map(([k,l])=>`<button aria-pressed="${TV2.powerM===k}" data-pm2="${k}">${l}</button>`).join("")}</div><button class="btn ghost small" id="p2PowOff">Hide power</button>`
    :`<button class="btn small" id="p2Pow"${TV2.powerBusy?" disabled":""} title="Path of Building for PoE 2 works out what each reachable notable and keystone would add">${TV2.powerBusy?"Working it out…":"Show passive power"}</button>`}${TV2.powerErr?`<span class="small err">${esc(TV2.powerErr)}</span>`:""}</span>`:"";
  const best=P?powerTop(5):[];
  return `<div class="row small"><span class="pill gold">${m.pts} passives</span><span class="pill">${m.nk} notables</span>${m.ks.map(n=>`<span class="pill">${esc(n[4])}</span>`).join("")}${wsSeg}${pow}<span class="muted">Drag to move, scroll to zoom, point at a passive for what it does.</span></div>
    ${m.sets.length?`<p class="small muted" style="margin:0">Coloured passives only count with their weapon set: <span style="color:${WS_COL[1]}">set 1</span>, <span style="color:${WS_COL[2]}">set 2</span>${m.sets.includes(3)?`, <span style="color:${WS_COL[3]}">set 3</span>`:""}. Gold ones count for every set.</p>`:""}
    ${best.length?`<p class="small" style="margin:0"><b>Best next passives</b> (${TV2.powerM==="dps"?"damage":TV2.powerM==="life"?"life":"effective HP"} per point): ${best.map(({p,g})=>{const i=TV2.idx&&TV2.idx[p.id],n=i!=null&&TREE2.nodes[i];return n?`<span class="g2gem" data-p2tip="p:${i}" tabindex="0"><span>${esc(n[4])} <b style="color:var(--good)">+${g.toFixed(1)}%</b> <span class="muted">${p.dist} pt</span></span></span>`:""}).join("")}</p>`:P?`<p class="small muted" style="margin:0">None of the ${P.tried} notables within reach would raise that.</p>`:""}
    <canvas id="p2TreeCv" class="p2tree" aria-label="Your PoE 2 passive tree"></canvas>
    ${m.asc.length?`<div class="row small"><b>Ascendancy:</b>${m.asc.filter(i=>N[i][3]==="n").map(i=>`<span class="g2gem" data-p2tip="p:${i}" tabindex="0"><span>${esc(N[i][4])}</span></span>`).join("")||'<span class="muted">small passives only</span>'}</div>`:""}`;
}
let T2RO=null;
function bindTree(){
  document.querySelectorAll("[data-ws2]").forEach(b=>b.onclick=()=>{TV2.ws=+b.dataset.ws2;renderDetails()});
  document.querySelectorAll("[data-pm2]").forEach(b=>b.onclick=()=>{TV2.powerM=b.dataset.pm2;renderDetails()});
  {const a=$("p2Pow");if(a)a.onclick=loadPower;const o=$("p2PowOff");if(o)o.onclick=()=>{TV2.power=null;renderDetails()}}
  const cv=$("p2TreeCv");if(!cv)return;drawTree();let drag=null;
  // drawn again whenever it gets its size (the page may be hidden when it's built)
  if(T2RO)T2RO.disconnect();if(window.ResizeObserver){T2RO=new ResizeObserver(()=>drawTree());T2RO.observe(cv)}
  cv.onwheel=e=>{e.preventDefault();const r=cv.getBoundingClientRect(),mx=e.clientX-r.left,my=e.clientY-r.top,f=e.deltaY<0?1.2:1/1.2,s=Math.min(0.6,Math.max(0.01,TV2.scale*f));
    TV2.ox=mx-(mx-TV2.ox)*s/TV2.scale;TV2.oy=my-(my-TV2.oy)*s/TV2.scale;TV2.scale=s;drawTree()};
  cv.onpointerdown=e=>{drag={x:e.clientX,y:e.clientY,ox:TV2.ox,oy:TV2.oy};cv.setPointerCapture(e.pointerId)};
  cv.onpointerup=()=>{drag=null};
  cv.onpointermove=e=>{if(drag){TV2.ox=drag.ox+e.clientX-drag.x;TV2.oy=drag.oy+e.clientY-drag.y;drawTree();return}
    const r=cv.getBoundingClientRect(),i=treeHit(e.clientX-r.left,e.clientY-r.top);
    if(i<0){if(typeof hideTip==="function")hideTip();return}
    const pw=TV2.power&&TV2.power.nodes[TREE2.nodes[i][0]],g=pw&&powerGain(pw);
    tipEl.innerHTML=passiveTipHtml(TREE2.nodes[i],T2.on[i]?(T2.ws[i]?`Allocated · weapon set ${T2.ws[i]}`:"Allocated"):g!=null?`${g>=0?"+":""}${g.toFixed(1)}% ${TV2.powerM==="dps"?"damage":TV2.powerM==="life"?"life":"effective HP"} for ${pw.dist} point${pw.dist===1?"":"s"}`:"",T2.on[i]?(T2.ws[i]?WS_COL[T2.ws[i]]:"var(--good)"):g>0?"var(--good)":"");tipEl.hidden=false;placeTip(e.clientX,e.clientY)};
  cv.onpointerleave=()=>{if(typeof hideTip==="function")hideTip()};
}
// the tooltip for anything on these cards (the shared tooltip calls this for [data-p2tip])
P2.tipHtml=key=>{const b=pb();if(!b)return "";const [t,a,c]=String(key).split(":");
  if(t==="i"){const it=b.items[a];return it?itemTipHtml(it):""}
  if(t==="g"){const g=currentSkills(b)[+a],gem=g&&g.gems[+c];return gem?gemTipHtml(gem,g):""}
  if(t==="p"&&window.TREE2){const n=TREE2.nodes[+a];return n?passiveTipHtml(n,"Allocated","var(--good)"):""}
  return ""};
function renderDetails(){
  const b=xml()?pb():null,ids=["p2Gear","p2Skills","p2Dmg","p2Tree","p2Cmp","p2Hist"];
  if(!b){ids.forEach(id=>{const e=$(id);if(e){e.innerHTML="";e.hidden=true}});return}
  ids.forEach(id=>{const e=$(id);if(e)e.hidden=false});
  needArt();
  const ic=n=>typeof svgIcon==="function"?svgIcon(n,"ico-h"):"";
  const g=$("p2Gear");if(g)g.innerHTML=`<h2>${ic("helmet")}Gear</h2>${gearHtml(b)}`;
  const s=$("p2Skills");if(s)s.innerHTML=`<h2>${ic("gem")}Skills</h2>${skillsHtml(b)}`;
  renderCmp(b);
  const hi=$("p2Hist");if(hi&&typeof histHtml==="function"){hi.innerHTML=`<h2>${ic("clock")}Build history</h2>${histHtml("poe2")}`;
    hi.querySelectorAll("[data-hr]").forEach(x=>x.onclick=()=>{const e=store.get("hist.poe2",[])[+x.dataset.hr];if(!e||!e.xml)return;const before=pb();store.set(KEY,e.xml);const p=st();p.stats=null;p.src=null;p.plan=null;save();push();hist2(before,"restored");toast("Went back to the version from "+new Date(e.at).toLocaleString());render();loadStats()})}
  const d=$("p2Dmg");if(d)d.innerHTML=planner()?`<h2>Damage breakdown</h2><p class="small muted" style="margin:0">A Build Planner file has no damage numbers. Open it in Path of Building for PoE 2 and import that instead.</p>`:typeof damageHtml==="function"?damageHtml(b):"";
  const t=$("p2Tree");if(t){t.innerHTML=`<h2>${ic("tree")}Passive tree</h2>${treeHtml(b)}`;bindTree()}
}

/* ---------- the game's own Build Planner: write a .build file (GGG's documented format) ---------- */
// PoB slot names -> GGG's inventory IDs. Only the main equipment slots: a wrong ID could stop the file loading.
const INV={"Weapon 1":"Weapon1","Weapon 2":"Offhand1","Helmet":"Helm1","Body Armour":"BodyArmour1","Gloves":"Gloves1","Boots":"Boots1","Amulet":"Amulet1","Ring 1":"Ring1","Ring 2":"Ring2","Belt":"Belt1"};
function buildFile(x,ids,opt){
  const d=new DOMParser().parseFromString(x,"text/xml"),b=d.querySelector("Build");if(!b)throw new Error("That doesn't look like a Path of Building export.");
  const o=opt||{};const cls=b.getAttribute("className")||"",asc=(b.getAttribute("ascendClassName")||"").replace(/^None$/,"");
  const out={name:String(o.name||`${asc||cls||"PoE 2"} build`).slice(0,80)};
  if(o.author)out.author=String(o.author).slice(0,60);
  if(o.link&&/^https:\/\//.test(o.link))out.link=o.link;
  out.description=`From Path of Building for PoE 2, via Exile Companion${b.getAttribute("level")?` (level ${b.getAttribute("level")})`:""}.`;
  if(asc&&ids.a[asc])out.ascendancy=ids.a[asc];
  // passives: the active tree, by GGG's passive IDs
  const tree=d.querySelector("Tree"),specs=tree?[...tree.querySelectorAll("Spec")]:[];
  const spec=specs[(+(tree&&tree.getAttribute("activeSpec"))||1)-1]||specs[0];
  const nodes=spec?(spec.getAttribute("nodes")||"").split(",").map(s=>s.trim()).filter(Boolean):[];
  const pas=[],miss=[];nodes.forEach(h=>{const id=ids.p[h];if(id)pas.push(id);else miss.push(h)});
  if(pas.length)out.passives=pas;
  // skills: each enabled group's active gem with its supports, using the gem IDs PoB already stores
  const sets=[...d.querySelectorAll("Skills > SkillSet")];const skRoot=d.querySelector("Skills");
  const act=sets.length?(sets.find(s=>s.getAttribute("id")===(skRoot&&skRoot.getAttribute("activeSkillSet")))||sets[0]):skRoot;
  const skills=[];
  (act?[...act.querySelectorAll(":scope > Skill")]:[]).forEach(sk=>{
    if(sk.getAttribute("enabled")==="false")return;
    const gems=[...sk.querySelectorAll("Gem")].filter(g=>g.getAttribute("enabled")!=="false"&&/^Metadata\/Items\/Gems?\//.test(g.getAttribute("gemId")||""));
    const main=gems.find(g=>!/Support/i.test(g.getAttribute("gemId")));if(!main)return;
    const sup=gems.filter(g=>g!==main&&/Support/i.test(g.getAttribute("gemId"))).map(g=>g.getAttribute("gemId"));
    if(skills.some(s=>s.id===main.getAttribute("gemId")))return;
    skills.push(sup.length?{id:main.getAttribute("gemId"),support_skills:sup}:{id:main.getAttribute("gemId")});
  });
  if(skills.length)out.skills=skills;
  // gear: uniques by name, other items as a hint with their base and first lines
  const items={};d.querySelectorAll("Items > Item").forEach(it=>{items[it.getAttribute("id")]=it.textContent||""});
  const iset=[...d.querySelectorAll("Items > ItemSet")],iroot=d.querySelector("Items");
  const actI=iset.length?(iset.find(s=>s.getAttribute("id")===(iroot&&iroot.getAttribute("activeItemSet")))||iset[0]):iroot;
  const inv=[];
  (actI?[...actI.querySelectorAll("Slot")]:[]).forEach(sl=>{
    const id=INV[sl.getAttribute("name")],txt=items[sl.getAttribute("itemId")];if(!id||!txt)return;
    const lines=txt.split(/\r?\n/).map(l=>l.trim()).filter(Boolean);const ri=lines.findIndex(l=>/^Rarity:/i.test(l));
    const rar=ri>=0?lines[ri].replace(/^Rarity:\s*/i,"").toUpperCase():"";const nm=lines[ri+1]||"",base=lines[ri+2]||"";
    if(rar==="UNIQUE"&&nm)inv.push({inventory_id:id,unique_name:nm});
    else{const mods=lines.filter(l=>!/^(Rarity|Unique ID|Item Level|LevelReq|Implicits|Quality|Sockets|Rune|Prefix|Suffix|Crafted|Selected|Catalyst|Has |Variant|League|Requires|\{)/i.test(l)&&l!==nm&&l!==base).slice(0,6);
      const clean=t=>String(t).replace(/[{}<>]/g,"");inv.push({inventory_id:id,additional_text:`<b>{${clean(base||nm)}}${mods.length?"\n"+clean(mods.join("\n")):""}`});}
  });
  if(inv.length)out.inventory_slots=inv;
  return {file:out,missing:miss.length,passives:pas.length,skills:skills.length,slots:inv.length};
}
/* ---------- compare with another PoE 2 build (1.74) ----------
   Side by side: Path of Building's numbers, passives only one of them takes, gear per slot and gems. The other build
   comes from a code, a link, a Build Planner file or an earlier version in the history, and is kept until cleared. */
const CMP_KEY="xml.poe2cmp";
let CMPX=null,CMPB=null;
function cmpBuild(){const x=store.get(CMP_KEY,null);if(!x)return null;if(CMPX===x)return CMPB;CMPX=x;CMPB=null;try{CMPB=parsePob(x.replace(/<(\/?)PathOfBuilding2\b/g,"<$1PathOfBuilding"))}catch(e){}return CMPB}
function cmpHtml(a,o){
  const sp=x=>new Set(((currentSpec(x)||{}).ids||[]).map(String)),A=sp(a),O=sp(o),T=window.TREE2;
  const onlyA=[...A].filter(x=>!O.has(x)),onlyO=[...O].filter(x=>!A.has(x));
  const named=ids=>{if(!T)return [];const m=new Map(T.nodes.map(n=>[String(n[0]),n]));return ids.map(i=>m.get(i)).filter(n=>n&&(n[3]==="n"||n[3]==="k")).map(n=>n[4])};
  const gear=x=>Object.fromEntries(currentSlots(x).map(s=>[s.name,x.items[s.itemId]]).filter(([,it])=>it));
  const ga=gear(a),go=gear(o),slots=[...new Set([...Object.keys(ga),...Object.keys(go)])];
  const iname=it=>it?(it.name||it.base):"";
  const gems=x=>new Set(currentSkills(x).flatMap(g=>g.gems.map(e=>e.name)));
  const gA=gems(a),gO=gems(o);
  const stRow=([k,f])=>{const x=f(a),y=f(o);if(x==null&&y==null)return "";const d=x!=null&&y!=null?y-x:null;
    return `<tr><td>${esc(k)}</td><td>${x!=null?fmt(x):"–"}</td><td>${y!=null?fmt(y):"–"}</td><td class="${d>0?"good":d<0?"bad":"muted"}">${d==null||!d?"":`${d>0?"+":"−"}${x?Math.abs(d/x*100).toFixed(Math.abs(d/x*100)<10?1:0)+"%":fmt(Math.abs(d))}`}</td></tr>`};
  const nm=x=>esc(`${x.ascendClassName&&x.ascendClassName!=="None"?x.ascendClassName:x.className||"PoE 2"} ${x.level||""}`.trim());
  const list=(arr,cls)=>arr.length?arr.slice(0,8).map(n=>`<span class="pill ${cls}">${esc(n)}</span>`).join("")+(arr.length>8?` <span class="muted small">+${arr.length-8} more</span>`:""):`<span class="muted small">none</span>`;
  return `<table class="cmp2"><thead><tr><th></th><th>This build · ${nm(a)}</th><th>Other · ${nm(o)}</th><th>Other vs this</th></tr></thead><tbody>${STAT_IMPACT.map(stRow).join("")}
      <tr><td>Passives</td><td>${A.size}</td><td>${O.size}</td><td></td></tr></tbody></table>
    <h3>Passives only one of them takes</h3>
    <div class="small">This build: <b>${onlyA.length}</b> ${list(named(onlyA),"")}</div>
    <div class="small">Other: <b>${onlyO.length}</b> ${list(named(onlyO),"gold")}</div>
    <h3>Gear</h3>
    <table class="cmp2"><tbody>${slots.map(k=>{const x=iname(ga[k]),y=iname(go[k]);return `<tr><td>${esc(k)}</td><td class="${ga[k]&&ga[k].rarity==="UNIQUE"?"uniq":""}">${esc(x)||"–"}</td><td class="${go[k]&&go[k].rarity==="UNIQUE"?"uniq":""}">${esc(y)||"–"}</td><td class="muted small">${x===y?"same":""}</td></tr>`}).join("")}</tbody></table>
    <h3>Gems</h3>
    <div class="small">Only in this build: ${list([...gA].filter(x=>!gO.has(x)),"")}</div>
    <div class="small">Only in the other: ${list([...gO].filter(x=>!gA.has(x)),"gold")}</div>`;
}
function renderCmp(b){
  const el=$("p2Cmp");if(!el)return;const ic=n=>typeof svgIcon==="function"?svgIcon(n,"ico-h"):"";
  const o=cmpBuild(),h=(store.get("hist.poe2",[])||[]).map((e,i)=>[e,i]).filter(([e,i])=>i>0&&e.xml);
  el.innerHTML=`<h2>${ic("scale")}Compare with another build</h2>
    ${o?cmpHtml(b,o)+`<div class="row"><button class="btn ghost small" id="p2CmpSwap" title="Make the other build this one, and this one the other">Swap</button><button class="btn ghost small" id="p2CmpClr">Clear</button></div>`:`<p class="small muted" style="margin:0">Paste another Path of Building for PoE 2 code, a pobb.in link or a Build Planner file's text, or pick an earlier version, to see the two side by side: damage and defences, the passives only one takes, gear and gems.</p>
    <textarea id="p2CmpIn" rows="2" placeholder="Path of Building for PoE 2 code or link"></textarea>
    <div class="row"><button class="btn small" id="p2CmpGo">Compare</button>${h.length?`<select id="p2CmpHist" aria-label="An earlier version"><option value="">or an earlier version…</option>${h.map(([e,i])=>`<option value="${i}">${esc(new Date(e.at).toLocaleString(undefined,{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}))} · ${esc(e.asc||"")} ${e.level||""}</option>`).join("")}</select>`:""}<span class="small err" id="p2CmpErr"></span></div>`}`;
  const go=$("p2CmpGo");if(go)go.onclick=async()=>{const e=$("p2CmpErr");e.textContent="";try{store.set(CMP_KEY,await decodeAny($("p2CmpIn").value));renderCmp(b)}catch(err){e.textContent=err.message||String(err)}};
  const hs=$("p2CmpHist");if(hs)hs.onchange=()=>{const e=store.get("hist.poe2",[])[+hs.value];if(e&&e.xml){store.set(CMP_KEY,e.xml);renderCmp(b)}};
  const c=$("p2CmpClr");if(c)c.onclick=()=>{store.set(CMP_KEY,null);renderCmp(b)};
  const sw=$("p2CmpSwap");if(sw)sw.onclick=()=>{const other=store.get(CMP_KEY,null),mine=xml();if(!other)return;const before=pb();store.set(KEY,other);store.set(CMP_KEY,mine);const p=st();p.stats=null;p.src=null;p.plan=null;save();push();hist2(before,"swapped from compare");render();loadStats()};
}
P2.cmpHtml=cmpHtml;

/* ---------- what a patch reset for this build (shown once, until "Got it") ----------
   1.0.0c (Dec 17 2026) cleared every Path Seeker choice and reset trees that used the Greatsword notable's wheel connection. */
function patchNotes(){
  const p=st(),now=Date.now(),b=pb();if(!b)return [];
  const sp=currentSpec(b),ids=new Set((sp&&sp.ids||[]).map(String)),out=[];
  const gems=new Set();try{currentSkills(b).forEach(g=>(g.gems||[]).forEach(x=>gems.add(String(x.nameSpec||x.name||"").toLowerCase())))}catch(e){}
  const has=n=>gems.has(n.toLowerCase());
  if(!p.seen100c&&now<Date.parse("2027-03-01")){
    if(ids.has("16433"))out.push("<b>Patch 1.0.0c cleared your Path Seeker choice.</b> Every Pathfinder has to pick the Path Seeker starting point again in the ascendancy tree.");
    if(ids.has("10048"))out.push("<b>Patch 1.0.0c reset passive trees that used the Greatsword notable's wheel connection.</b> If this character had it, respend its points in game; this build still shows the old tree.");
  }
  if(!p.seen101&&now<Date.parse("2027-03-15")){
    if(ids.has("18849")||ids.has("39640"))out.push("<b>Patch 1.0.1 merged Shaper of Winter into Shaper of Storms.</b> Stormweavers with either one have to respend their ascendancy points.");
    if(has("Multitrap")||has("Multitrap Support"))out.push("<b>Patch 1.0.1 changed Multitrap.</b> It now takes one cooldown away from the skill it supports; a skill left with no cooldowns can't be used. Check your trap skills still work.");
    if(has("Cobra Lash"))out.push("<b>Patch 1.0.1: Cobra Lash no longer inflicts necrotic poison.</b> Its poison now moves on from the first poisoned enemy to the next ones instead.");
    const sl=currentSlots(b)||[],rareJew=sl.some(x=>/^(Ring|Amulet)/.test(x.name)&&b.items[x.itemId]&&/RARE|MAGIC/i.test(b.items[x.itemId].rarity||""));
    if(rareJew)out.push("<b>Patch 1.0.1 raised many damage ring and spell damage amulet modifiers.</b> Rings and amulets you already have only get the new values after a Divine Orb.");
  }
  return out;
}
/* ---------- the game's own Build Planner: open a .build file ----------
   GGG's JSON (name, ascendancy, passives, skills, inventory_slots) turned into a small Path of Building for PoE 2 export,
   so the Build page, the passive tree and the skills list read it like any other build. Gear is uniques only: rares
   in a .build are free text. No stats: the page says to open it in Path of Building for numbers. */
function planToPob(text,ids){
  let j;try{j=JSON.parse(text)}catch(e){return null}
  if(!j||typeof j!=="object"||Array.isArray(j)||!(j.passives||j.skills||j.ascendancy))return null;
  const xa=v=>String(v==null?"":v).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
  const rp={};for(const h in ids.p)rp[ids.p[h]]=h;
  const ra={};for(const n in ids.a)ra[ids.a[n]]=n;
  const ascId=typeof j.ascendancy==="string"?j.ascendancy:"",asc=ra[ascId]||"",cls=ascId.replace(/\d+$/,"");
  const nodes=[],miss=[];(Array.isArray(j.passives)?j.passives:[]).forEach(p=>{const h=rp[String(p)];if(h)nodes.push(h);else miss.push(p)});
  const gn=id=>{const k=String(id||"").replace(/^Metadata\/Items\//,"");return ids.n[k]||ids.n[k.replace(/^Gems\//,"Gem/")]||
    k.split("/").pop().replace(/^(Skill|Support)Gem/,"").replace(/([a-z])([A-Z])/g,"$1 $2")};
  const gid=id=>{const s=String(id||"");return /^Metadata\//.test(s)?s:"Metadata/Items/"+s};
  const skills=(Array.isArray(j.skills)?j.skills:[]).filter(s=>s&&s.id).slice(0,40);
  const sk=skills.map(s=>`<Skill enabled="true" slot="" label=""><Gem gemId="${xa(gid(s.id))}" skillId="${xa(String(s.id).split("/").pop())}" nameSpec="${xa(gn(s.id))}" level="20" quality="0" enabled="true"/>${
    (Array.isArray(s.support_skills)?s.support_skills:[]).slice(0,8).map(u=>`<Gem gemId="${xa(gid(u))}" skillId="${xa(String(u).split("/").pop())}" nameSpec="${xa(gn(u))}" level="20" quality="0" enabled="true"/>`).join("")}</Skill>`).join("");
  const slotOf={};for(const k in INV)slotOf[INV[k]]=k;
  const items=[],slots=[];
  (Array.isArray(j.inventory_slots)?j.inventory_slots:[]).forEach(it=>{
    const slot=it&&slotOf[it.inventory_id];if(!slot||!it.unique_name)return;const id=items.length+1;
    items.push(`<Item id="${id}">Rarity: UNIQUE\n${xa(String(it.unique_name).slice(0,80))}\n${xa(String(it.unique_name).slice(0,80))}</Item>`);
    slots.push(`<Slot name="${xa(slot)}" itemId="${id}"/>`);
  });
  const name=String(j.name||"Build Planner build").slice(0,80);
  const xml=`<?xml version="1.0" encoding="UTF-8"?>
<PathOfBuilding2><Build level="" className="${xa(cls)}" ascendClassName="${xa(asc||"None")}" mainSocketGroup="1" targetVersion="1_0"/>
<Skills activeSkillSet="1"><SkillSet id="1">${sk}</SkillSet></Skills>
<Tree activeSpec="1"><Spec title="${xa(name)}" treeVersion="1_0" nodes="${nodes.join(",")}"/></Tree>
<Items activeItemSet="1">${items.join("")}<ItemSet id="1">${slots.join("")}</ItemSet></Items>
<Notes>${xa(String(j.description||"").slice(0,2000))}</Notes></PathOfBuilding2>`;
  return {xml,name,link:typeof j.link==="string"&&/^https:\/\//.test(j.link)?j.link.slice(0,200):null,missing:miss.length,passives:nodes.length,skills:skills.length,uniques:items.length};
}
P2.planToPob=planToPob;

// the bases of the build's gear (for the loot filter): rares by base, uniques by their base
function goalBases(x){
  x=x||xml();if(!x)return null;
  const d=new DOMParser().parseFromString(x,"text/xml");if(!d.querySelector("Build"))return null;
  const items={};d.querySelectorAll("Items > Item").forEach(it=>{items[it.getAttribute("id")]=it.textContent||""});
  const iset=[...d.querySelectorAll("Items > ItemSet")],iroot=d.querySelector("Items");
  const actI=iset.length?(iset.find(s=>s.getAttribute("id")===(iroot&&iroot.getAttribute("activeItemSet")))||iset[0]):iroot;
  const rare=new Set(),unique=new Set();
  (actI?[...actI.querySelectorAll("Slot")]:[]).forEach(sl=>{
    if(!INV[sl.getAttribute("name")])return;const txt=items[sl.getAttribute("itemId")];if(!txt)return;
    const lines=txt.split(/\r?\n/).map(l=>l.trim()).filter(Boolean);const ri=lines.findIndex(l=>/^Rarity:/i.test(l));if(ri<0)return;
    const rar=lines[ri].replace(/^Rarity:\s*/i,"").toUpperCase(),base=lines[ri+2];
    if(!base||/^(Unique ID|Item Level|Quality|Sockets|LevelReq|Implicits)/i.test(base))return;
    if(rar==="UNIQUE")unique.add(base);else if(rar==="RARE")rare.add(base);
  });
  return {rare:[...rare],unique:[...unique],sum:summary(x)};
}
P2.goalBases=goalBases;
async function exportPlanner(){
  const x=xml(),s=summary(x),msg=$("p2PlanMsg");if(!x||!s)return;
  try{
    const ids=await loadScriptOnce("poe2ids.js","POE2IDS");
    const r=buildFile(x,ids,{name:`${s.asc||s.cls||"PoE 2"} · ${s.skill||"build"}`,link:st().link&&/^https:\/\/pobb\.in\//.test(st().link)?st().link:null});
    const text=JSON.stringify(r.file,null,1),fname=(r.file.name.replace(/[^\w\- ·]+/g,"").replace(/\s+/g," ").trim()||"build")+".build";
    if(DESK&&DESK.saveBuildPlanner){const w=await DESK.saveBuildPlanner({name:fname,text});if(!w||!w.ok)throw new Error((w&&w.error)||"Couldn't save the file.");
      msg.innerHTML=`Saved to your Build Planner folder as <b>${esc(w.name)}</b>. In PoE 2, open the passive tree and pick it in the Build Planner. Path of Building for PoE 2 (0.27 or newer) can open it too.${r.missing?` ${r.missing} passive${r.missing>1?"s":""} from a newer tree than the app knows were left out.`:""}`;}
    else{const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([text],{type:"application/json"}));a.download=fname;document.body.appendChild(a);a.click();a.remove();
      msg.innerHTML=`Downloaded <b>${esc(fname)}</b>. Put it in <code>Documents\\My Games\\Path of Exile 2\\BuildPlanner</code>, then pick it in the game's Build Planner. Path of Building for PoE 2 (0.27 or newer) can open it too.`;}
    msg.className="small";
  }catch(e){msg.textContent=e.message||String(e);msg.className="small err"}
}

/* ---------- upgrade finder (PoE 2 trade site + Path of Building for PoE 2) ---------- */
// trade JSON -> the text Ctrl+C gives in game, which Path of Building reads
function apiItemText(it,slot){
  const cls=(SLOTS.find(x=>x[0]===slot)||[])[2]||"";
  const rar=it.rarity||["Normal","Magic","Rare","Unique"][it.frameType]||"Rare";
  const L=[`Item Class: ${cls}`,`Rarity: ${rar}`];
  if(it.name)L.push(untag(it.name));L.push(untag(it.typeLine||it.baseType||""));
  const q=(it.properties||[]).find(p=>/^Quality/.test(untag(p.name)));
  const mods=(a,suf)=>(a||[]).map(m=>untag(typeof m==="string"?m:m&&m.description)).filter(Boolean).map(t=>suf?`${t} (${suf})`:t);
  const sec=[];
  if(q&&q.values&&q.values[0])sec.push([`Quality: ${q.values[0][0]} (augmented)`]);
  if(it.ilvl)sec.push([`Item Level: ${it.ilvl}`]);
  const en=mods(it.enchantMods,"enchant"),ru=mods(it.runeMods,"rune"),im=mods(it.implicitMods,"implicit");
  if(en.length)sec.push(en);if(ru.length)sec.push(ru);if(im.length)sec.push(im);
  const ex=[...mods(it.fracturedMods,"fractured"),...mods(it.explicitMods),...mods(it.desecratedMods,"desecrated"),...mods(it.craftedMods,"crafted")];
  if(ex.length)sec.push(ex);
  if(it.corrupted)sec.push(["Corrupted"]);
  return [L.join("\n"),...sec.map(s=>s.join("\n"))].join("\n--------\n")+"\n";
}
// PoE 2's trade site doesn't allow weighted searches without signing in, so the search asks for items that have
// most of what the build values (a "count" group), within budget, sorted by the main defence.
const PSEUDO={life:"pseudo.pseudo_total_life",es:"pseudo.pseudo_total_energy_shield",ele:"pseudo.pseudo_total_elemental_resistance",chaos:"pseudo.pseudo_total_chaos_resistance",ms:"pseudo.pseudo_increased_movement_speed"};
let SPIRIT=undefined;
async function spiritId(){
  if(SPIRIT!==undefined)return SPIRIT;
  try{const r=await DESK.http({url:tradeApi()+"/data/stats",cacheMs:24*3600e3});const e=[];((r.data&&r.data.result)||[]).forEach(g=>(g.entries||[]).forEach(x=>e.push(x)));SPIRIT=(e.find(x=>/^explicit\./.test(x.id)&&/^#? ?to Spirit$|^\+# to Spirit$/i.test(x.text))||{}).id||null}catch(err){SPIRIT=null}
  return SPIRIT;
}
// what to ask for: [key, stat id, minimum]; the first is the main defence (also the sort)
async function wantsFor(slot,now){
  const esBuild=now&&now.es>now.life;
  const w=[esBuild?["es",PSEUDO.es,/Ring|Amulet|Belt/.test(slot)?20:40]:["life",PSEUDO.life,30],["ele",PSEUDO.ele,30],["chaos",PSEUDO.chaos,10]];
  if(slot==="Boots")w.splice(1,0,["ms",PSEUDO.ms,15]);
  if(slot==="Amulet"||slot==="Body Armour"){const sp=await spiritId();if(sp)w.push(["spirit",sp,20])}
  return w;
}
const weightsFor=(slot,now)=>{const esBuild=now&&now.es>now.life;const w={life:esBuild?0.3:1,es:esBuild?1:0.2,ele:0.8,chaos:0.6};if(slot==="Boots")w.ms=4;return w};
function chaosOf(price,P){if(!price||price.amount==null||!P)return null;const r=P.cur[price.currency]??P.cur[String(price.currency||"").toLowerCase()];return r!=null?price.amount*r:null}
const exOf=(c,P)=>c==null||!P||!P.cur.exalted?null:c/P.cur.exalted;
// the trade search for one slot: weighted life/ES/resistances, rares and magic items, under a price in divines
async function search(slot,maxDiv,now){
  const def=SLOTS.find(x=>x[0]===slot);
  const want=await wantsFor(slot,now),ids=Object.fromEntries(want.map(([k,id])=>[k,id]));
  const f=want.map(([,id,min])=>({id,value:{min}}));
  const lg=S.league||(LIVE.cfg&&LIVE.cfg.league)||"Standard";
  const base={status:{option:"online"},filters:{type_filters:{filters:{category:{option:def[1]},rarity:{option:"nonunique"}}},trade_filters:{filters:{price:{max:maxDiv,option:"divine"}}}}};
  const sort={["stat."+want[0][1]]:"desc"};
  // most of the stats; if the site still finds that too complex without signing in, just the main defence
  const tries=[{...base,stats:[{type:"count",value:{min:Math.max(1,f.length-1)},filters:f}]},{...base,stats:[{type:"and",filters:f.slice(0,1)}]}];
  let sr=null;
  for(const query of tries){
    sr=await DESK.http({url:tradeSearchApi(lg),method:"POST",body:{query,sort}});
    if(sr.status===429)throw new Error(`The trade site is rate-limiting. Try again in ${sr.retryAfter||10}s.`);
    const msg=sr.data&&sr.data.error&&sr.data.error.message||"";
    if(!/too complex/i.test(msg))break;
  }
  if(!sr.data||!sr.data.id)throw new Error((sr.data&&sr.data.error&&sr.data.error.message)||`Trade search failed (${sr.status}).`);
  const top=(sr.data.result||[]).slice(0,10);
  let list=[];
  if(top.length){const fr=await DESK.http({url:`${tradeApi()}/fetch/${top.join(",")}?query=${sr.data.id}`});list=((fr.data&&fr.data.result)||[]).filter(Boolean)}
  return {sr,list,ids,want};
}
let BUSY=false;
async function run(){
  if(BUSY)return;const p=st(),slot=p.up.slot;const o=$("p2UpOut");
  if(!xml()){o.innerHTML=`<p class="small err" style="margin:0">Import your PoE 2 build first.</p>`;return}
  BUSY=true;o.innerHTML=`<p class="small muted" style="margin:0">Searching PoE 2's trade site for ${esc(slot)}…</p>`;
  try{
    const {sr,list}=await search(slot,+p.up.max||5,p.stats&&p.stats.now);
    const P=typeof ninjaPrices==="function"?await ninjaPrices(false).catch(()=>null):null;
    const rows=[];let i=0;
    for(const x of list){
      i++;o.innerHTML=`<p class="small muted" style="margin:0">Path of Building is checking ${i} of ${list.length}…</p>`;
      const text=apiItemText(x.item,slot);let pb=null;
      try{const r=await DESK.pobCompare(text,[slot],"poe2");pb=r&&r.ok&&r.summary?r.summary.best:{err:r&&(r.missing?"Path of Building for PoE 2 isn't installed (Desktop tools).":r.error)||"no answer"}}catch(e){pb={err:e.message}}
      const c=chaosOf(x.listing&&x.listing.price,P);
      rows.push({name:untag(x.item.name||"")||untag(x.item.typeLine),base:untag(x.item.typeLine||""),price:x.listing&&x.listing.price,ex:exOf(c,P),div:c!=null&&P&&P.div?c/P.div:null,pb,whisper:x.listing&&x.listing.whisper,text});
    }
    rows.forEach(r=>{const s=r.pb&&!r.pb.err?r.pb.score:null;r.value=s!=null&&r.div?s/Math.max(r.div,0.05):s});
    rows.sort((a,b)=>(b.value??-1e9)-(a.value??-1e9));
    p.up.res[slot]={at:Date.now(),searchId:sr.data.id,total:sr.data.total||0,rows:rows.map(r=>({...r,text:undefined}))};save();
  }catch(e){o.innerHTML=`<p class="small err" style="margin:0">${esc(e.message||String(e))}</p>`;BUSY=false;return}
  BUSY=false;showResults();
}
function showResults(){
  const p=st(),slot=p.up.slot,r=p.up.res[slot],o=$("p2UpOut");if(!o)return;
  if(!r){o.innerHTML="";return}
  const pc=v=>v==null||!isFinite(v)?"–":`<span class="${v>0.05?"good":v<-0.05?"bad":"muted"}">${v>=0?"+":""}${v.toFixed(Math.abs(v)<10?1:0)}%</span>`;
  const ab=(v,suf="")=>!v||Math.abs(v)<0.5?"–":`<span class="${v>0?"good":"bad"}">${v>0?"+":""}${Math.round(v)}${suf}</span>`;
  const err=r.rows.find(x=>x.pb&&x.pb.err);
  o.innerHTML=`<p class="small muted" style="margin:0">${r.total} found · top ${r.rows.length} checked by Path of Building, best value per divine first · ${new Date(r.at).toLocaleTimeString()}</p>
    ${err&&r.rows.every(x=>x.pb&&x.pb.err)?`<p class="small err" style="margin:0">${esc(err.pb.err)}</p>`:""}
    <div class="tablewrap"><table class="small"><thead><tr><th>Item</th><th>Price</th><th>DPS</th><th>EHP</th><th>Life</th><th>ES</th><th>Res</th><th></th></tr></thead><tbody>
    ${r.rows.map((x,i)=>{const b=x.pb&&!x.pb.err?x.pb:null,d=b?b.d:{};const res=b?(d.fire||0)+(d.cold||0)+(d.lightning||0):0;
      return `<tr><td>${esc(x.name)}${x.name!==x.base?`<div class="muted">${esc(x.base)}</div>`:""}</td><td>${x.price?`${esc(x.price.amount)} ${esc(x.price.currency)}`:"–"}${x.ex!=null?`<div class="muted">≈ ${big(x.ex)} ex</div>`:""}</td>
        <td>${b?pc(b.dpsPct):"–"}</td><td>${b?pc(b.ehpPct):"–"}</td><td>${b?ab(d.life):"–"}</td><td>${b?ab(d.es):"–"}</td><td>${b?ab(res,"%"):"–"}</td>
        <td>${x.whisper?`<button class="btn ghost small" data-p2wh="${i}">Whisper</button>`:""}</td></tr>`}).join("")}</tbody></table></div>
    <div class="row"><button class="btn ghost small" id="p2UpTrade">Open the search on the trade site</button></div>`;
  o.querySelectorAll("[data-p2wh]").forEach(b=>b.onclick=()=>{const t=r.rows[+b.dataset.p2wh].whisper;if(DESK&&DESK.copy)DESK.copy(t);toast("Whisper copied. Paste it in game chat with Ctrl+V.")});
  $("p2UpTrade").onclick=()=>{const lg=encodeURIComponent(S.league||(LIVE.cfg&&LIVE.cfg.league)||"Standard");const u=`https://www.pathofexile.com/trade2/search/poe2/${lg}/${r.searchId}`;if(DESK&&DESK.openExternal)DESK.openExternal(u);else window.open(u,"_blank","noopener")};
}
function renderUpgrades(){
  const el=$("p2UpCard");if(!el)return;const p=st();
  if(!DESK){el.innerHTML=`<h2>${typeof svgIcon==="function"?svgIcon("trade","ico-h"):""}PoE 2 upgrade finder</h2><p class="small muted" style="margin:0">In the desktop app: searches PoE 2's trade site and ranks the results with your Path of Building for PoE 2.</p>`;return}
  el.innerHTML=`<h2>${typeof svgIcon==="function"?svgIcon("trade","ico-h"):""}PoE 2 upgrade finder</h2>
    <p class="small" style="margin:0">Searches PoE 2's trade site for ${esc(p.up.slot)} items with most of what your build needs (${p.stats&&p.stats.now&&p.stats.now.es>p.stats.now.life?"energy shield":"life"}, resistances${p.up.slot==="Boots"?", movement speed":""}${p.up.slot==="Amulet"||p.up.slot==="Body Armour"?", spirit":""}) within your budget. Then your Path of Building for PoE 2 checks the top 10 against what you wear.</p>
    <div class="row"><label class="small">Slot <select id="p2Slot">${SLOTS.map(([s])=>`<option${s===p.up.slot?" selected":""}>${s}</option>`).join("")}</select></label>
      <label class="small">Up to <input type="number" id="p2Max" min="0.1" step="0.5" value="${esc(p.up.max)}" style="width:70px"> divine</label>
      <button class="btn primary" id="p2Find">Find upgrades</button></div>
    <div id="p2UpOut" style="display:grid;gap:8px"></div>`;
  $("p2Slot").onchange=e=>{p.up.slot=e.target.value;save();renderUpgrades()};
  $("p2Max").onchange=e=>{p.up.max=Math.max(0.1,+e.target.value||5);save()};
  $("p2Find").onclick=run;
  showResults();
}
function render(){
  const root=$("p2Build");if(!root)return;
  if(!$("p2BuildCard"))root.innerHTML=`<div class="card hl" id="p2BuildCard"></div><div class="grid"><div class="card" id="p2Gear" hidden></div><div class="card" id="p2Skills" hidden></div></div><div class="card" id="p2Dmg" hidden></div><div class="card" id="p2Tree" hidden></div><div class="grid"><div class="card" id="p2Cmp" hidden></div><div class="card" id="p2Hist" hidden></div></div><div class="card" id="p2UpCard"></div><div class="card" id="p2Filter"></div>`;
  renderBuild();renderDetails();renderUpgrades();if(typeof renderFilterBuilder==="function")renderFilterBuilder();
  const p=st();if(xml()&&DESK&&DESK.pobStats&&(!p.stats||Date.now()-(p.stats.at||0)>10*60e3))loadStats();
}
P2.render=render;
// the Home page card in PoE 2 mode (the PoE 1 character and campaign cards are hidden then)
function renderHome(){
  const el=$("homeP2");if(!el)return;const x=xml(),p=st(),s=summary(x),L=p.stats&&p.stats.now;
  const ico=n=>typeof svgIcon==="function"?svgIcon(n,"ico-h"):"";
  if(!s){el.innerHTML=`<h2>${ico("user")}Your PoE 2 character</h2><p class="small" style="margin:0">Import your Path of Building for PoE 2 build to see its numbers here, get Path of Building numbers in price checks and use the PoE 2 upgrade finder.</p><div class="row"><button class="btn primary" data-p2go="build">Import PoE 2 build</button></div>`}
  else{const v=(a,b)=>a!=null?a:b,ps=s.stat;
    el.innerHTML=`<h2>${ico("user")}Your PoE 2 character</h2><div class="row"><b>${esc((p.stats&&p.stats.asc)||s.asc||s.cls||"PoE 2 character")}</b><span class="muted">${s.level?`Level ${s.level}`:""}${s.skill?` · ${esc((p.stats&&p.stats.skill)||s.skill)}`:""}</span></div>
      ${planner()?`<p class="small muted" style="margin:0">From the game's Build Planner: no numbers until it's opened in Path of Building.</p>`:""}<div class="stats"${planner()?" hidden":""}>${statBox("DPS",big(v(L&&L.dps,ps.FullDPS||ps.CombinedDPS||ps.TotalDPS)||0))}${statBox("Life",big(v(L&&L.life,ps.Life)||0))}${statBox("Energy shield",big(v(L&&L.es,ps.EnergyShield)||0))}${statBox("EHP",big(v(L&&L.ehp,ps.TotalEHP)||0))}</div>
      <div class="row"><button class="btn" data-p2go="build">Build page</button><button class="btn ghost" data-p2go="up">Find upgrades</button></div>`}
  el.querySelectorAll("[data-p2go]").forEach(b=>b.onclick=()=>{showTab("build");if(b.dataset.p2go==="up")setTimeout(()=>{const u=$("p2UpCard");if(u)u.scrollIntoView({behavior:"smooth",block:"start"})},100)});
}
P2.renderHome=renderHome;
/* ---------- PoE 2 guide page (Play → PoE 2 guide) ----------
   Live zone and level from your game log, the six acts of 1.0, ascendancy trials, endgame pointers and loot filters. */
// PoE 2 1.0's campaign: six acts (Acts 5 and 6 replaced the Early Access Interludes), zone by zone.
// Zones and area levels are 1.0's; k marks steps worth a permanent reward ("pt" weapon set passive points, "perm" another
// permanent bonus), an ascension trial ("trial") or the act boss ("boss"). z lists the zones a step covers, so the
// game log can show where you are.
const CAMP2=[
 {act:1,town:"Clearfell Encampment",lvl:[14,16],tip:"Kill Beira and the Crowbell and bring back Una's Lute: four points, a resistance and a Spirit boost you can't get later.",steps:[
  {t:"The Riverbank: kill The Bloated Miller, then reach Clearfell Encampment.",z:["The Riverbank"]},
  {t:"Clearfell: kill Beira of the Rotten Pack and use the Head of the Winter Wolf: +10% Cold Resistance.",k:"perm",z:["Clearfell"]},
  {t:"Mud Burrow: kill The Devourer.",z:["Mud Burrow"]},
  {t:"The Grelwood → The Red Vale: kill The Rust King.",z:["The Grelwood","The Red Vale"]},
  {t:"The Grim Tangle → Cemetery of the Eternals: kill Lachlann of Endless Lament.",z:["The Grim Tangle","Cemetery of the Eternals"]},
  {t:"Mausoleum of the Praetor and Tomb of the Consort: kill Draven and Asinia.",z:["Mausoleum of the Praetor","Tomb of the Consort"]},
  {t:"Hunting Grounds: kill The Crowbell and read its book: +2 weapon set passive points.",k:"pt",z:["Hunting Grounds"]},
  {t:"Freythorn: kill The King in the Mists: +30 Spirit.",k:"perm",z:["Freythorn"]},
  {t:"Ogham Farmlands: find Una's Lute in a farm hut and bring it to Una: +2 weapon set passive points.",k:"pt",z:["Ogham Farmlands"]},
  {t:"Ogham Village: kill The Executioner and bring the Smithing Tools back to the smith.",z:["Ogham Village"]},
  {t:"The Manor Ramparts → Ogham Manor: kill Candlemass, the Living Rite (+20 maximum Life) and Count Geonor.",k:"boss",z:["The Manor Ramparts","Ogham Manor","Root Hollow"]}]},
 {act:2,town:"The Ardura Caravan",lvl:[30,32],tip:"Do the Trial of the Sekhemas as soon as you have the Barya from Balbala: two ascendancy points this early are a big jump.",steps:[
  {t:"Vastiri Outskirts: kill Rathbreaker, then reach the Ardura Caravan.",z:["Vastiri Outskirts"]},
  {t:"Mawdun Quarry → Mawdun Mine: kill Rudja, the Dread Engineer.",z:["Mawdun Quarry","Mawdun Mine"]},
  {t:"Traitor's Passage: kill Balbala, the Traitor for the Barya that opens the Trial of the Sekhemas.",z:["Traitor's Passage"]},
  {t:"The Halani Gates: face Jamanra, the Risen King.",z:["The Halani Gates"]},
  {t:"Keth: kill Kabala, Constrictor Queen for the Book of Specialisation: +2 weapon set passive points.",k:"pt",z:["Keth"]},
  {t:"Trial of the Sekhemas (area level 22): your first ascension, 2 ascendancy points.",k:"trial",z:["Trial of the Sekhemas"]},
  {t:"Mastodon Badlands → The Bone Pits (Ekbab): pick up the clan relics there and in Keth, and place one at the altar in the Valley of the Titans: +1 Charm Slot. Valley of the Titans → The Titan Grotto (Zalmarath, the Colossus), The Lost City → Buried Shrines (Azarian).",z:["Mastodon Badlands","The Bone Pits","Valley of the Titans","The Titan Grotto","The Lost City","Buried Shrines"]},
  {t:"Deshar → Path of Mourning: find the Final Letter and bring it to Shambrin: +2 weapon set passive points.",k:"pt",z:["Deshar","Path of Mourning"]},
  {t:"The Spires of Deshar: kill Tor Gul and pray at the Sisters of Garukhan shrine: +10% Lightning Resistance.",k:"perm",z:["The Spires of Deshar"]},
  {t:"The Dreadnought's Wake → Dreadnought: kill Jamanra, the Abomination.",k:"boss",z:["The Dreadnought's Wake","Dreadnought"]}]},
 {act:3,town:"Ziggurat Encampment",lvl:[44,46],tip:"The Trial of Chaos needs the Inscribed Ultimatum from the chimera; do it in this act for ascendancy points 3 and 4.",steps:[
  {t:"Sandswept Marsh: kill Rootdredge, then reach the Ziggurat Encampment.",z:["Sandswept Marsh"]},
  {t:"Jungle Ruins: kill Mighty Silverfist: +2 weapon set passive points.",k:"pt",z:["Jungle Ruins"]},
  {t:"Infested Barrens → The Venom Crypts: take the Corpse-snake Venom to Servi and choose 25% Stun Threshold, 30% Elemental Ailment Threshold or 25% Mana Regeneration.",k:"perm",z:["Infested Barrens","The Venom Crypts"]},
  {t:"Chimeral Wetlands: kill Xyclucian, the Chimera for the Inscribed Ultimatum.",z:["Chimeral Wetlands"]},
  {t:"Jiquani's Machinarium: kill Blackjaw, the Remnant: +10% Fire Resistance. Then Jiquani's Sanctum: Zicoatl.",k:"perm",z:["Jiquani's Machinarium","Jiquani's Sanctum"]},
  {t:"The Temple of Chaos → The Trial of Chaos (area level 38): ascendancy points 3 and 4.",k:"trial",z:["The Temple of Chaos","The Trial of Chaos"]},
  {t:"The Matlan Waterways → The Azak Bog: kill Ignagduk, the Bog Witch: +30 Spirit.",k:"perm",z:["The Matlan Waterways","The Azak Bog"]},
  {t:"The Drowned City → The Molten Vault (Mektul) and Apex of Filth (The Queen of Filth).",z:["The Drowned City","The Molten Vault","Apex of Filth"]},
  {t:"Temple of Kopec: kill Ketzuli, then go back in time to Utzaal: kill Viper Napuatzi.",z:["Temple of Kopec","Utzaal"]},
  {t:"Library of Kamasa → Aggorat: sacrifice a Sacrificial Heart (Vaal Goliaths drop them) at the altar: +2 weapon set passive points.",k:"pt",z:["Library of Kamasa","Aggorat"]},
  {t:"The Black Chambers: kill Doryani, Royal Thaumaturge.",k:"boss",z:["The Black Chambers"]}]},
 {act:4,town:"Kingsmarch",lvl:[52,54],tip:"Act 4 is islands you sail between from Kingsmarch; the order is up to you, but don't skip the tattoos and the two point quests.",steps:[
  {t:"Isle of Kin → Volcanic Warrens: kill The Blind Beast (the Sulphite Potion gives +10% Lightning Resistance) and Krutog, Lord of Kin.",k:"perm",z:["Isle of Kin","Volcanic Warrens"]},
  {t:"Kedge Bay → Journey's End: kill Captain Hartlin and Omniphobia, Fear Manifest, then speak to Tujen for the Mist-shrouded Tome: +2 weapon set passive points.",k:"pt",z:["Kedge Bay","Journey's End"]},
  {t:"Whakapanu Island: kill the Great White One and give the fin to Kaimana: Kaom's Lesson or Rakiata's Lesson.",k:"perm",z:["Whakapanu Island"]},
  {t:"Eye of Hinekora: pay respects at Navali's body for +5% maximum Mana. Halls of the Dead: Tawhoa's, Tasalio's and Ngamahu's Tests, each +5 to an attribute or +5% to a resistance.",k:"perm",z:["Eye of Hinekora","Halls of the Dead"]},
  {t:"Abandoned Prison → Solitary Confinement: kill The Prisoner, and use the Goddess of Justice statue in the locked chapel (the key is in the prison): 30% increased Life or Mana Recovery from Flasks.",k:"perm",z:["Abandoned Prison","Solitary Confinement"]},
  {t:"Shrike Island (Scourge of the Skies) and Singing Caverns (Diamora, the Song of Death).",z:["Shrike Island","Singing Caverns"]},
  {t:"Trial of the Ancestors: beat Yama the White and give his Silver Coin to Navali for the Tattoo of Hinekora: +2 weapon set passive points (not an ascension trial).",k:"pt",z:["Trial of the Ancestors"]},
  {t:"Arastas → The Excavation: kill Benedictus, First Herald of Utopia.",z:["Arastas","The Excavation"]},
  {t:"Isle of Decay, Plunder's Point and Brinerot Cove, then Ngakanu.",z:["Isle of Decay","Plunder's Point","Brinerot Cove","Ngakanu"]},
  {t:"Heart of the Tribe: kill Tavakai, the Chieftain.",k:"boss",z:["Heart of the Tribe"]}]},
 {act:5,town:"The Hideaway",lvl:[59,61],tip:"New in 1.0, and every permanent reward here is in a side area: the Grand Arena, the Blighted Crypt, the Den of Pleasure and the Cisterns. Rushing the story skips 4 points and 40 Spirit.",steps:[
  {t:"Oriath Harbour: kill Odyg, the Watch Sergeant, then reach The Hideaway.",z:["Oriath Harbour"]},
  {t:"Slums of Theopolis: kill Ursea, Matron of the Slumborn.",z:["Slums of Theopolis"]},
  {t:"The Cisterns: kill The Vermin Lord, talk to Elwynian and destroy the Roach Nests for the Mysterious Vial: +5% maximum Life.",k:"perm",z:["The Cisterns"]},
  {t:"Plaza of Patrons (The Profane Colossus) → The Grand Arena: kill Thrax, Cyclops of Trarthus, pick up Veronica and take the Book of Specialisation in the Hideaway: +2 weapon set passive points.",k:"pt",z:["Plaza of Patrons","The Grand Arena"]},
  {t:"Eternal Pantheon (Phanos) and The Hallowed Tombs (Caelus, Blighted Knight).",z:["Eternal Pantheon","The Hallowed Tombs"]},
  {t:"Gardens of Cecilia → Fallen Estates; in the Blighted Crypt break the Heart of the Blight, kill the Blighted Revulsion and use the Gemcrust Skull: +40 Spirit.",k:"perm",z:["Gardens of Cecilia","Fallen Estates","Blighted Crypt"]},
  {t:"Estate of the High Templar: kill Siro, the Tortured Beast. Then The Undercroft.",z:["Estate of the High Templar","The Undercroft"]},
  {t:"Den of Pleasure: kill Armando, the Showman and read his Book of Specialisation: +2 weapon set passive points.",k:"pt",z:["Den of Pleasure"]},
  {t:"Cradle of the Nine (Paulius) → The Procession Hall (Nero, Pontifex of Utopia).",z:["Cradle of the Nine","The Procession Hall"]},
  {t:"Noble Terraces (Magnus) → Square of the Saviour: kill Lumerius, the Saviour.",k:"boss",z:["Noble Terraces","Square of the Saviour"]}]},
 {act:6,town:"All That Remains",lvl:[64,65],tip:"New in 1.0 and short: seven areas of dreams, with two point books (Oriana and The Beast) and nothing else permanent. Check your resistances before the dreams.",steps:[
  {t:"Corrupted Expanse, then reach All That Remains.",z:["Corrupted Expanse"]},
  {t:"The dreams, in any order: Asala's Dream, Doryani's Dream and Tavakai's Dream.",z:["Asala's Dream","Doryani's Dream","Tavakai's Dream"]},
  {t:"Oriana's Dream: kill Oriana, the Fractured and wait for her Book of Specialisation (it can take about 30 seconds to drop): +2 weapon set passive points.",k:"pt",z:["Oriana's Dream"]},
  {t:"Domain of the Beast → Nexus of Nightmare: kill The Beast and take its Book of Specialisation before you use the World Map (+2 weapon set passive points). The endgame opens.",k:"boss",z:["Domain of the Beast","Nexus of Nightmare"]}]}];
const ZONE2ACT={};CAMP2.forEach(a=>a.steps.forEach((s,i)=>(s.z||[]).forEach(z=>ZONE2ACT[z.toLowerCase()]={act:a.act,i})));
const K2={pt:"+2 weapon set points",perm:"Permanent",trial:"Ascension",boss:"Act boss"};
// where the game log says you are: the act and step whose zones include your zone
function campHere(name){return name?ZONE2ACT[String(name).toLowerCase()]||null:null}
function campHtml(here,lvl){
  const c=(S.p2=S.p2||{}).camp||(S.p2.camp={});
  const done=a=>a.steps.every((s,i)=>c[a.act+"-"+i]);
  if(here&&S.p2.hereAct!==here.act){S.p2.hereAct=here.act;S.p2.campFollow=true}   // entering a new act follows you again
  let act=S.p2.campAct;if(here&&S.p2.campFollow!==false)act=here.act;if(!act){const f=CAMP2.find(a=>!done(a));act=f?f.act:6}
  const A=CAMP2[act-1],[lo,hi]=A.lvl,n=A.steps.filter((s,i)=>c[act+"-"+i]).length;
  return `<div class="actseg" role="group" aria-label="Act">${CAMP2.map(a=>`<button data-c2act="${a.act}" aria-pressed="${a.act===act}" class="${done(a)?"done":""}">${a.act}</button>`).join("")}</div>
    <div class="row" style="justify-content:space-between"><b>Act ${act} · ${esc(A.town)}</b><span class="pill gold">Aim for level ${lo}–${hi} at the act boss</span></div>
    ${lvl&&lvl<lo-3?`<p class="small" style="margin:0"><span class="pill warn">You're level ${lvl}: a little low for the end of this act</span></p>`:""}
    <ul class="clean c2steps">${A.steps.map((s,i)=>{const k=act+"-"+i,on=here&&here.act===act&&here.i===i;return `<li${on?' class="here"':""}><label class="check ${c[k]?"done":""}"><input type="checkbox" data-c2="${k}"${c[k]?" checked":""}><div>${esc(s.t)}${s.k?` <span class="pill sm ${s.k==="boss"?"":"good"}">${K2[s.k]}</span>`:""}${on?' <span class="pill sm gold">You are here</span>':""}</div></label></li>`}).join("")}</ul>
    <p class="small muted" style="margin:0">${n}/${A.steps.length} done. ${esc(A.tip)}</p>`;
}
function waystoneCardHtml(){
  const b=xml()?pb():null,list=waystoneAvoid(b);publishWaystone(b);
  const d=list.filter(x=>x.level==="danger"),w=list.filter(x=>x.level==="warn");
  return `<div><b class="small">Waystone mods to avoid${b?" for your build":""}</b>
    <ul class="clean small w2avoid">${d.map(x=>`<li><span class="pill sm bad">Avoid</span> ${esc(x.label)} <span class="muted">${esc(x.why)}</span></li>`).join("")}${w.slice(0,6).map(x=>`<li><span class="pill sm warn">Careful</span> ${esc(x.label)} <span class="muted">${esc(x.why)}</span></li>`).join("")}</ul>
    ${b?"":`<p class="small muted" style="margin:0">Import your PoE 2 build on the Build page to judge these for it (curses, crits, resistances, armour or evasion).</p>`}</div>`;
}
// the overlay's "Next steps" for PoE 2: the act you're in (or the first unfinished one) and its next open steps
function campOverlay(zoneName){
  const c=(S.p2=S.p2||{}).camp||{},here=campHere(zoneName);
  const done=a=>a.steps.every((s,i)=>c[a.act+"-"+i]);
  if(!here&&CAMP2.every(done))return null;   // campaign finished: the overlay shows maps instead
  const act=here?here.act:(S.p2.campAct||(CAMP2.find(a=>!done(a))||CAMP2[5]).act),A=CAMP2[act-1];
  const steps=A.steps.map((s,i)=>({key:"p2:"+act+"-"+i,text:s.t,tag:s.k,here:!!(here&&here.act===act&&here.i===i),done:!!c[act+"-"+i]})).filter(s=>!s.done);
  const at=steps.findIndex(s=>s.here);
  return {act,town:A.town,target:A.lvl,steps:(at>0?steps.slice(at):steps).slice(0,4),gems:[],split:null};
}
P2.campOverlay=campOverlay;
/* Waystone mods for your PoE 2 build: 1.0's waystone and desecrated map mods (RePoE 1.0.0.4), each judged against what
   your Path of Building for PoE 2 export says about the build. The price check reads the result for its waystone check. */
const CURSES2=/^(despair|elemental weakness|enfeeble|temporal chains|vulnerability|conductivity|flammability|hypothermia)$/i;
function traits2(b){
  const s=b&&b.stats||{},n=k=>+s[k]||0,gems=b?currentSkills(b).flatMap(g=>g.gems.filter(x=>x.enabled!==false)):[];
  const T=window.GEMTIPS&&window.GEMTIPS.poe2||{},tags=gems.map(g=>String((T[g.name]||[])[0]||"").toLowerCase()).join(",");
  return {life:n("Life"),es:n("EnergyShield"),ehp:n("TotalEHP"),chaos:n("ChaosResist"),crit:n("CritChance"),armour:n("Armour"),evasion:n("Evasion"),
    over:Math.min(...["Fire","Cold","Lightning"].map(e=>s[e+"ResistOverCap"]!=null?n(e+"ResistOverCap"):99)),
    curses:gems.some(g=>CURSES2.test(g.name)),elem:/fire|cold|lightning/.test(tags),cooldown:/cooldown/.test(tags),has:!!b};
}
// [piece of the mod's text, short name, level for this build (or null to leave it), why]
const W2RULES=[
  ["maximum player resistances","Lower maximum resistances",t=>"danger",t=>"Every hit you take gets through more; it hurts every build."],
  ["less recovery rate of life","Less life and ES recovery",t=>t.ehp&&t.ehp<15000?"danger":"warn",t=>"Slows your flasks, regeneration and leech."],
  ["less effect of curses on monsters","Curses work less",t=>t.curses?"danger":null,t=>"Your build uses a curse."],
  ["monster elemental resistances","Tougher elemental resistances",t=>t.elem?"warn":null,t=>"Your main skills deal elemental damage."],
  ["penetrates","Monsters penetrate your resistances",t=>t.over<10?"danger":"warn",t=>t.over<99?`Your resistances are only ${Math.max(0,t.over)}% over the cap.`:"Cuts through your elemental resistances."],
  ["extra chaos","Extra chaos damage",t=>t.chaos<0?"danger":"warn",t=>`Your chaos resistance is ${t.chaos}%.`],
  ["extra fire","Extra fire damage",t=>"warn",t=>"Adds to every monster hit."],["extra cold","Extra cold damage",t=>"warn",t=>"Adds to every monster hit."],["extra lightning","Extra lightning damage",t=>"warn",t=>"Adds to every monster hit."],
  ["increased critical hit chance","Monster crits",t=>t.ehp&&t.ehp<10000?"danger":"warn",t=>"Spiky hits against your pool of life and ES."],
  ["reduced extra damage from critical hits","Your crits do less",t=>t.crit>=40?"danger":null,t=>`Your build crits ${Math.round(t.crit)}% of the time.`],
  ["break armour","Monsters break your armour",t=>t.armour>t.evasion&&t.armour>0?"warn":null,t=>"Your defence is mostly armour."],
  ["accuracy rating","Monsters hit more often",t=>t.evasion>t.armour&&t.evasion>0?"warn":null,t=>"Your defence is mostly evasion."],
  ["attack, cast and movement speed","Faster monsters",t=>"warn",t=>"Less time to react to everything."],
  ["stun buildup","Monsters stun you sooner",t=>t.life&&t.life<3000?"warn":null,t=>"A small life pool is stunned quickly."],
  ["chance to poison","Monsters poison",t=>"warn",t=>"Damage over time that stacks."],["inflict bleeding","Monsters cause bleeding",t=>"warn",t=>"Damage over time while you move."],
  ["patches of ignited ground","Burning ground",t=>"warn",t=>"Damage over time where you stand."],["patches of chilled ground","Chilled ground",t=>"warn",t=>"Slows you."],["patches of shocked ground","Shocked ground",t=>"warn",t=>"You take more damage on it."],
  ["elemental ailment application","Monsters freeze, ignite and shock more",t=>"warn",t=>"More ailments on you."],
  ["reduced flask charges","Fewer flask charges",t=>"warn",t=>"Less recovery from flasks."],
  ["less cooldown recovery","Slower cooldowns",t=>t.cooldown?"danger":null,t=>"Your skills have cooldowns."],
  ["deal no damage for 3 out of every 10 seconds","No damage 3 seconds in 10",t=>"danger",t=>"Nearly a third of your damage time is gone."],
  ["marked for death","Marked for Death after rares",t=>"warn",t=>"You take more damage after each rare or unique."],
  ["mana siphoning ground","Mana-draining ground",t=>"warn",t=>"Drains the mana your skills cost."],
  ["grasping vine","Monsters slow you with vines",t=>"warn",t=>"Each hit slows you more."],
  ["less movement and skill speed for each time","Slower for each skill used",t=>"warn",t=>"Punishes skills used often."]];
function waystoneAvoid(b){const t=traits2(b);return W2RULES.map(([frag,label,lv,why])=>{const level=lv(t);return level?{frag,label,level,why:why(t)}:null}).filter(Boolean)}
// handed to the price check (a separate window, same storage) so its waystone check judges mods for this build
function publishWaystone(b){try{localStorage.setItem("ec330.w2avoid",JSON.stringify({at:Date.now(),build:!!b,list:waystoneAvoid(b)}))}catch(e){}}
P2.waystoneAvoid=waystoneAvoid;
const TRIALS2=[["t1","First ascendancy (2 points)"],["t2","Second ascendancy (2 points)"],["t3","Third ascendancy (2 points)"],["t4","Fourth ascendancy (2 points)"]];
const W2=s=>"https://www.poe2wiki.net/wiki/"+encodeURIComponent(s.replace(/ /g,"_"));
function renderGuide(){
  const root=$("guide2");if(!root)return;
  const ico=n=>typeof svgIcon==="function"?svgIcon(n,"ico-h"):"";
  const z=typeof LIVE!=="undefined"&&LIVE.zone?LIVE.zone:null,lvl=(S.logInfo&&S.logInfo.level)||null;
  const xp=z&&z.lvl&&lvl&&typeof xpInfo==="function"?xpInfo(lvl,z.lvl,true):null;
  const act=z&&/^G(\d+)_/.test(z.id||"")?+z.id.match(/^G(\d+)_/)[1]:null;
  const tr=(S.p2=S.p2||{}).trials||(S.p2.trials={});
  const go=u=>{if(DESK&&DESK.openExternal)DESK.openExternal(u);else window.open(u,"_blank","noopener")};
  root.innerHTML=`<div class="grid">
    <div class="card hl"><h2>${ico("route")}Leveling</h2>
      ${z?`<div class="stats">${statBox("Zone",esc(z.name||z.id))}${statBox("Area level",z.lvl||"–")}${statBox("Your level",lvl||"–")}</div>
        ${xp?`<p class="small" style="margin:0"><span class="pill ${xp.cls}">${esc(xp.label)}</span></p>`:""}${act?`<p class="small muted" style="margin:0">Act ${act}</p>`:""}`
        :`<p class="small" style="margin:0">${DESK?"Play PoE 2 with the app open: your zone, its area level and your level show here (and on the overlay) from your game log.":"In the desktop app, your zone, area level and level show here from your game log."}</p>`}
      ${campHtml(campHere(z&&z.name),lvl)}
      <p class="small muted" style="margin:0">1.0's six acts, zone by zone (Acts 5 and 6 replaced the Interludes). Tick steps as you go; with the game log on, the act you're in opens by itself.</p>
      <div class="row"><button class="btn ghost small" data-g2="${W2("Campaign")}">Campaign on the wiki</button></div></div>
    <div class="card"><h2>${ico("flag")}Ascendancy trials</h2>
      <p class="small" style="margin:0">You earn ascendancy points in pairs by finishing an ascension trial: the <b>Trial of the Sekhemas</b> or the <b>Trial of Chaos</b>. Each later trial needs a higher-level key or offering.</p>
      <div style="display:grid;gap:3px">${TRIALS2.map(([k,l])=>`<label class="row small" style="gap:6px"><input type="checkbox" data-t2="${k}"${tr[k]?" checked":""}> ${l}</label>`).join("")}</div>
      <details class="small"><summary style="cursor:pointer"><b>Trial of the Sekhemas</b> tips</summary><ul style="margin:4px 0 0;padding-left:18px">
        <li><b>Honour</b> is a second life bar for the trial: hits take it away (to your Ward too, since 1.0), and the run ends when it's gone.</li>
        <li>Relics placed before you start add honour resistance and other bonuses.</li>
        <li>Pick rooms and rewards with afflictions you can live with; skip the ones that drain honour fast.</li>
        <li>Keys open the reward chests along the way.</li></ul></details>
      <details class="small"><summary style="cursor:pointer"><b>Trial of Chaos</b> tips</summary><ul style="margin:4px 0 0;padding-left:18px">
        <li>Each round you choose a modifier; they stack, so pick the ones your build ignores.</li>
        <li>Movement and defensive modifiers are usually safer than extra monster damage.</li>
        <li>Survive the rounds to reach the boss and the ascension.</li></ul></details>
      <p class="small muted" style="margin:0">In 1.0, damage to Ward also costs Honour in the Sekhemas. The Trial of Chaos takes 7 chambers from level 55 (up to 4 points) and 10 chambers from level 65 (up to 6).</p>
      <div class="row"><button class="btn ghost small" data-g2="${W2("Trial of the Sekhemas")}">Sekhemas on the wiki</button><button class="btn ghost small" data-g2="${W2("Trial of Chaos")}">Trial of Chaos on the wiki</button></div></div>
  </div>
  <div class="grid">
    <div class="card"><h2>${ico("map")}Endgame</h2>
      ${waystoneCardHtml()}
      <ul class="small" style="margin:0;padding-left:18px">
        <li>Price-check a waystone (Ctrl+C, Ctrl+D): the mods above are marked on it; click a mod to mark it yourself.</li>
        <li>Build a stash search that hides waystones you won't run on the Trading page.</li>
        <li>Precursor tablets add mechanics to maps near a tower; they price-check like any item.</li></ul>
      <div class="row"><button class="btn small" id="g2Way">Waystone search</button><button class="btn ghost small" data-g2="${W2("Atlas passive tree")}">Atlas passive tree</button></div></div>
    <div class="card"><h2>${ico("filter")}Loot filters</h2>
      <p class="small" style="margin:0">PoE 2 reads filters from <b>Documents\\My Games\\Path of Exile 2</b>. Pick one in game under <b>Options → Game → Item Filter</b>.</p>
      ${typeof neverSinkHtml==="function"?neverSinkHtml():""}
      <div class="row"><button class="btn small" data-g2="https://www.filterblade.xyz/?game=Poe2">FilterBlade (PoE 2)</button>${DESK?"":`<button class="btn ghost small" data-g2="https://github.com/NeverSinkDev/NeverSink-Filter-for-PoE2/releases">NeverSink's PoE 2 filter</button>`}${DESK&&DESK.openFilters2?`<button class="btn ghost small" id="g2Dir">Open my filter folder</button>`:""}</div>
      <p class="small muted" style="margin:0">The app's filter editor is for PoE 1. PoE 2 character sync and stash net worth need GGG's sign-in for this app, which is still pending.</p></div>
  </div>`;
  root.querySelectorAll("[data-g2]").forEach(b=>b.onclick=()=>go(b.dataset.g2));
  root.querySelectorAll("[data-t2]").forEach(c=>c.onchange=()=>{tr[c.dataset.t2]=c.checked;save()});
  if(typeof bindNeverSink==="function")bindNeverSink();
  root.querySelectorAll("[data-c2act]").forEach(b=>b.onclick=()=>{S.p2.campAct=+b.dataset.c2act;S.p2.campFollow=false;save();renderGuide()});
  root.querySelectorAll("[data-c2]").forEach(cb=>cb.onchange=()=>{S.p2.camp[cb.dataset.c2]=cb.checked;
    const a=CAMP2[+cb.dataset.c2.split("-")[0]-1];if(cb.checked&&a.steps.every((s,i)=>S.p2.camp[a.act+"-"+i])&&a.act<6){S.p2.campAct=a.act+1;S.p2.campFollow=true}
    save();renderGuide();if(typeof publishOverlay==="function")publishOverlay()});
  const w=$("g2Way");if(w)w.onclick=()=>{showTab("trading");setTimeout(()=>{const e=$("ttWay");if(e)e.scrollIntoView({behavior:"smooth",block:"start"})},300)};
  const d=$("g2Dir");if(d)d.onclick=async()=>{const r=await DESK.openFilters2();if(!r||!r.ok)toast("That folder doesn't exist yet: start PoE 2 once and it's created.")};
}
P2.renderGuide=renderGuide;
P2._test={cmpHtml,decodeAny,TV2,weaponSets,powerTop,planToPob,pb,treeModel,traits2,waystoneAvoid,W2RULES,CAMP2,ZONE2ACT,campHere,campOverlay,goalBases,summary,apiItemText,weightsFor,importBuild,search,buildFile};
})();
