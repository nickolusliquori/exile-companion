// Exile Companion main window, part 7 of 10: session recap, levelling, price alerts, sales, sync, stream overlay, map completion, bosses, backups, cheat sheets, wiki, cards, news, updates.
// Classic scripts loaded in order by index.html; they share one global scope, so order matters.
"use strict";
/* ---------- session recap ---------- */
function recapFromState(){return S.recapFrom||(S.recapFrom={t:Date.now(),level:(S.logInfo&&S.logInfo.level)||((C||G)&&(C||G).level)||1,mapIdx:S.session.maps.length,act:S.campAct||1,net:S.netLatest?S.netLatest.total:null})}
function makeRecap(){
  const f=recapFromState();
  const maps=S.session.maps.filter(m=>(m.at||0)>=f.t||S.session.maps.indexOf(m)>=f.mapIdx);
  const lvl=(S.logInfo&&S.logInfo.level)||((C||G)&&(C||G).level)||f.level;
  if(!maps.length&&lvl===f.level&&(S.campAct||1)===f.act) return null;
  const timed=maps.filter(m=>m.dur), ms=timed.reduce((a,m)=>a+m.dur,0), profit=maps.reduce((a,m)=>a+(+m.profit||0),0);
  const deaths=maps.reduce((a,m)=>{const x=String(m.note||"").match(/(\d+) death/);return a+(x?+x[1]:0)},0);
  const best=maps.slice().sort((a,b)=>(+b.profit||0)-(+a.profit||0))[0];
  return {start:f.t,end:Date.now(),maps:maps.length,mapMs:ms,profit,perHr:ms>60000?profit/(ms/3.6e6):null,div:S.divine,deaths,
    best:best&&best.profit?{name:String(best.note||"").split(" · ")[0]||("T"+best.tier),profit:best.profit}:null,
    levelFrom:f.level,levelTo:lvl,actFrom:f.act,actTo:S.campAct||1,netFrom:f.net,netTo:S.netLatest?S.netLatest.total:null};
}
function saveRecap(manual){
  const r=makeRecap();
  if(r){S.recaps=(S.recaps||[]).concat([r]).slice(-40);if(DESK&&manual)DESK.notify({kind:"milestones",title:"Session saved",body:recapLine(r)})}
  S.recapFrom=null;recapFromState();save();
  return r;
}
function recapLine(r){
  const parts=[];
  if(r.maps)parts.push(`${r.maps} map${r.maps>1?"s":""}`);
  if(r.perHr!=null)parts.push(`${(r.perHr/(r.div||S.divine)).toFixed(2)} div/h`);
  if(r.levelTo>r.levelFrom)parts.push(`level ${r.levelFrom} → ${r.levelTo}`);
  if(r.actTo>r.actFrom)parts.push(`Act ${r.actFrom} → ${r.actTo}`);
  if(r.deaths)parts.push(`${r.deaths} death${r.deaths>1?"s":""}`);
  return parts.join(" · ")||"Short session";
}
function renderRecaps(){
  const el=$("sessRecap");if(!el) return;
  const list=(S.recaps||[]).slice().reverse();
  const live=makeRecap();
  el.innerHTML=`<div class="row" style="justify-content:space-between"><h2>Session recaps</h2><button class="btn" id="rcSave">End session & save recap</button></div>
    ${live?`<p class="small" style="margin:0"><b>This session so far:</b> ${esc(recapLine(live))}${live.profit?` · ${fmt(live.profit)}c profit`:""}</p>`:emptyBox("Nothing to recap yet this session. Start the timer or run a few maps.",[["Start the timer","startTimer"]])}
    ${list.length?`<div class="tw"><table><thead><tr><th>When</th><th>Length</th><th>Summary</th><th>Profit</th><th>Best map</th></tr></thead><tbody>${list.slice(0,12).map(r=>`<tr><td>${new Date(r.start).toLocaleDateString()} ${new Date(r.start).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})}</td><td class="num">${hms(r.end-r.start)}</td><td>${esc(recapLine(r))}</td><td class="num">${r.profit?fmt(r.profit)+"c":"–"}</td><td>${r.best?`${esc(r.best.name)} (${fmt(r.best.profit)}c)`:"–"}</td></tr>`).join("")}</tbody></table></div>`:""}
    <p class="note" style="margin:0">${DESK?"A recap is saved automatically when you close the app.":"Saved when you press the button (or when you leave this page)."}</p>`;
  $("rcSave").onclick=()=>{saveRecap(true);renderRecaps();renderSession()};
}
window.addEventListener("beforeunload",()=>{try{const r=makeRecap();if(r&&(r.maps||r.levelTo>r.levelFrom)){S.recaps=(S.recaps||[]).concat([r]).slice(-40);S.recapFrom=null;save()}}catch(e){}});

/* ---------- time to next level ---------- */
function addLevelUp(level,t){
  S.levelUps=S.levelUps||[];
  if(S.levelUps.some(x=>x.level===level)) return;
  S.levelUps.push({level,t});S.levelUps.sort((a,b)=>a.level-b.level);S.levelUps=S.levelUps.slice(-30);
}
function nextLevelEta(){
  const L=(S.levelUps||[]).slice(-6);
  if(L.length<3) return null;
  const iv=[];for(let i=1;i<L.length;i++){if(L[i].level===L[i-1].level+1){const d=L[i].t-L[i-1].t;if(d>0&&d<3*3600e3)iv.push(d)}}
  if(iv.length<2) return null;
  const ratios=[];for(let i=1;i<iv.length;i++)ratios.push(iv[i]/iv[i-1]);
  const r=Math.min(1.5,Math.max(0.9,ratios.reduce((a,b)=>a+b,0)/ratios.length));
  const est=iv[iv.length-1]*r;
  const since=Date.now()-L[L.length-1].t;
  return {est,left:Math.max(0,est-since),last:iv[iv.length-1],level:L[L.length-1].level};
}
function xpPerHour(){
  const h=(S.expHist||[]).slice(-6);if(h.length<2) return null;
  const a=h[0],b=h[h.length-1];if(b.t-a.t<10*60e3||b.exp<=a.exp) return null;
  return (b.exp-a.exp)/((b.t-a.t)/3.6e6);
}

/* ---------- price alerts ---------- */
function watchPrice(w,P){
  if(w.kind==="unique"){const l=P.items[w.name];if(!l)return null;const c=l.filter(x=>!(x.links>=5));return Math.min(...(c.length?c:l).map(x=>x.chaosValue).filter(v=>v!=null))}
  if(w.kind==="gem"){const l=P.items[w.name]||P.items[w.name+" Support"];if(!l)return null;const c=l.filter(x=>!x.corrupted);return Math.min(...(c.length?c:l).map(x=>x.chaosValue).filter(v=>v!=null))}
  return P.cur[w.name]??P.ex[w.name]??null;
}
let alertTimer=null;
async function checkAlerts(manual){
  if(!DESK) return;
  const ws=Object.values(S.watch||{});if(!ws.length) return;
  const P=await ninjaPrices(manual);
  for(const w of ws){
    const v=watchPrice(w,P);if(v==null||!isFinite(v)) continue;
    w.last=v;w.lastAt=Date.now();const tr=P.trend[w.name]||trendOf((P.items[w.name]||[])[0]);w.trend=tr?Math.round(tr.ch*10)/10:null;
    if(v<=w.target&&(!w.notifiedAt||Date.now()-w.notifiedAt>6*3600e3)){w.notifiedAt=Date.now();DESK.notify({kind:"milestones",push:"alerts",title:`Price alert: ${w.name}`,body:`Now ${fmt(v)}c on poe.ninja (your target: ${fmt(w.target)}c).`})}
  }
  save();renderAlerts();
}
function startAlerts(){clearInterval(alertTimer);if(DESK)alertTimer=setInterval(()=>checkAlerts(false),15*60e3)}
function setWatch(name,kind,target){S.watch=S.watch||{};if(!target){const old=S.watch[name];delete S.watch[name];if(old)toast(`Removed the price alert for ${name}.`,()=>{S.watch[name]=old;save();renderAlerts();if(typeof renderShop==="function")renderShop()})}else S.watch[name]={...(S.watch[name]||{}),name,kind,target:+target};save();renderAlerts();checkAlerts(false)}
function renderAlerts(){
  const el=$("deskAlerts");if(!el) return;
  const ws=Object.values(S.watch||{});
  el.innerHTML=`<h2>Price alerts</h2>${ws.length?`<div class="tw"><table><thead><tr><th>Item</th><th>Now</th><th>Alert at</th><th></th></tr></thead><tbody>${ws.map(w=>`<tr><td>${esc(w.name)}</td><td class="num">${w.last!=null?`<span class="pill ${w.last<=w.target?"good":""}">${fmt(w.last)}c</span>${w.trend!=null?trendHtml({ch:w.trend,data:[]}):""}`:"–"}</td><td class="num">≤ ${fmt(w.target)}c</td><td><button class="btn ghost small" data-unwatch="${esc(w.name)}">Remove</button></td></tr>`).join("")}</tbody></table></div><div class="row"><button class="btn ghost small" id="alCheck">Check now</button></div>`:emptyBox("No price alerts yet. Set one next to any unique or gem on the Shopping list, or add one below. Prices are checked every 15 minutes while the app is open.",[["Open shopping list","shop"]])}
    <h3>Add any item</h3><div class="row"><input type="text" id="alName" placeholder="Exact name, e.g. Headhunter" style="flex:2"><input type="number" id="alTarget" placeholder="chaos" style="flex:1"><select id="alKind" aria-label="Item kind"><option value="unique">Unique</option><option value="gem">Gem</option><option value="currency">Currency/other</option></select><button class="btn" id="alAdd">Add</button></div>`;
  el.querySelectorAll("[data-unwatch]").forEach(b=>b.onclick=()=>setWatch(b.dataset.unwatch,null,0));
  const ck=$("alCheck");if(ck)ck.onclick=()=>checkAlerts(true);
  $("alAdd").onclick=()=>{const n=$("alName").value.trim(),t=+$("alTarget").value;if(n&&t>0)setWatch(n,$("alKind").value,t)};
}

/* ---------- sales tracker (from stash snapshots) ---------- */
const NOTE_RE=/~(?:b\/o|price)\s+([\d.]+)(?:\/(\d+))?\s+([a-z-]+)/i;
function listedFrom(tabItems,tabName){
  const tabNote=(tabName||"").match(NOTE_RE);
  return tabItems.map(raw=>{const m=String(raw.note||"").match(NOTE_RE)||tabNote;if(!m)return null;
    return {key:[tabName,stripTags(raw.name),stripTags(raw.typeLine),raw.ilvl||0,raw.note||""].join("|"),name:(stripTags(raw.name)?stripTags(raw.name)+" ":"")+stripTags(raw.typeLine),qty:raw.stackSize||1,amount:+m[1]/(+m[2]||1),cur:m[3].toLowerCase(),tab:tabName}}).filter(Boolean);
}
function recordSales(listed,P){
  const prev=S.listed||[];
  const now={};listed.forEach(x=>now[x.key]=(now[x.key]||0)+1);
  const seen={};const sold=[];
  prev.forEach(x=>{seen[x.key]=(seen[x.key]||0)+1;if(seen[x.key]>(now[x.key]||0))sold.push(x)});
  const rate=c=>c==="chaos"?1:c==="divine"?(P.div||0):(P.cur[c]||null);
  sold.forEach(x=>{const r=rate(x.cur);S.sales=(S.sales||[]).concat([{t:Date.now(),name:x.name,amount:x.amount*x.qty,cur:x.cur,chaos:r?x.amount*x.qty*r:null,tab:x.tab}]).slice(-500)});
  S.listed=listed;
  if(sold.length&&DESK) DESK.notify({kind:"trades",push:"trades",title:`${sold.length} item${sold.length>1?"s":""} sold`,body:sold.slice(0,3).map(x=>x.name).join(", ")+(sold.length>3?"…":"")});
  return sold;
}
function renderSales(){
  const el=$("acctSales");if(!el) return;
  // sales now show in Economy → Trading → Trade history, together with whisper trades
  el.hidden=true;if(typeof renderHistory==="function")renderHistory();return;
  const s=(S.sales||[]).slice().reverse();
  const sum=ms=>s.filter(x=>Date.now()-x.t<ms).reduce((a,x)=>a+(x.chaos||0),0);
  el.innerHTML=`<h2>Sales</h2>
    <div class="stats"><div class="stat"><div class="k">Today</div><div class="v num">${fmt(sum(86400e3))}c</div></div><div class="stat"><div class="k">7 days</div><div class="v num">${fmt(sum(7*86400e3))}c</div></div><div class="stat"><div class="k">Items sold</div><div class="v num">${s.length}</div></div></div>
    ${s.length?`<div class="tw"><table><thead><tr><th>When</th><th>Item</th><th>Price</th></tr></thead><tbody>${s.slice(0,15).map(x=>`<tr><td>${new Date(x.t).toLocaleString()}</td><td>${esc(x.name)}</td><td class="num">${x.amount} ${esc(x.cur)}${x.chaos!=null&&x.cur!=="chaos"?` <span class="muted">(${fmt(x.chaos)}c)</span>`:""}</td></tr>`).join("")}</tbody></table></div>`:""}
    <p class="note" style="margin:0">Works out sales by comparing net worth snapshots: a priced item (note or priced tab) that disappears counts as sold. Items you move or take out yourself also count, so treat it as a guide. Turn on auto-snapshots for regular tracking.</p>`;
}

/* ---------- guide notes for the current level / act ---------- */
function notesFor(level,act){
  const lines=String((G&&G.notes)||"").split(/\r?\n/).map(l=>l.trim());
  if(!lines.some(Boolean)) return null;
  const secs=[];let cur=null;
  for(const l of lines){
    const lm=l.match(/\b(?:lv|lvl|level)\s*\.?\s*(\d{1,3})\b/i), am=l.match(/\bact\s*(\d{1,2})\b/i);
    if((lm||am)&&l.length<120){cur={title:l,lvl:lm?+lm[1]:null,act:am?+am[1]:null,lines:[]};secs.push(cur);continue}
    if(cur&&l) cur.lines.push(l);
  }
  if(!secs.length) return null;
  const fit=secs.filter(s=>(s.lvl!=null&&s.lvl<=level)||(s.lvl==null&&s.act!=null&&s.act<=act));
  const s=fit.length?fit[fit.length-1]:null;
  return s?{title:s.title,lines:s.lines.slice(0,6)}:null;
}

/* ---------- sync between devices ---------- */
async function packState(full){
  const keep=full?{...S}:{progress:S.progress,camp:S.camp,campAct:S.campAct,have:S.have,strat:S.strat,budget:S.budget,clear:S.clear,avoidOff:S.avoidOff,league:S.league,logInfo:S.logInfo,divine:S.divine,session:{start:null,elapsed:0,maps:S.session.maps.slice(-40)},splitRuns:(S.splitRuns||[]).slice(-2),recaps:(S.recaps||[]).slice(-5)};
  if(full){delete keep.listed;delete keep.netLatest}
  const payload={v:1,at:Date.now(),S:keep};
  if(full){payload.goal=store.get("xml.goal",null);payload.current=store.get("xml.current",null);try{payload.live=localStorage.getItem("ec330.liveChar")}catch(e){}}
  const bytes=new TextEncoder().encode(JSON.stringify(payload));
  const cs=new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate"));
  const buf=new Uint8Array(await new Response(cs).arrayBuffer());
  let bin="";buf.forEach(b=>bin+=String.fromCharCode(b));
  return "EC1."+btoa(bin).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
}
async function unpackState(code){
  code=String(code||"").trim();if(!code.startsWith("EC1.")) throw new Error("That isn't an Exile Companion sync code (it should start with EC1.).");
  let b=code.slice(4).replace(/-/g,"+").replace(/_/g,"/");while(b.length%4)b+="=";
  const bin=atob(b);const bytes=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
  const ds=new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate"));
  return JSON.parse(await new Response(ds).text());
}
let qrLib=null;
function loadQr(){if(qrLib)return Promise.resolve(qrLib);return new Promise((res,rej)=>{const s=document.createElement("script");s.src="https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js";s.onload=()=>{qrLib=window.qrcode;res(qrLib)};s.onerror=()=>rej(new Error("QR library unavailable"));document.head.appendChild(s)})}
function renderSync(){
  const el=$("sessSync");if(!el) return;
  el.innerHTML=`<h2>Sync with another device</h2>
    <p class="small" style="margin:0">Move your progress between the desktop app and the web version on your phone. Create a code here, then open Settings on the other device and paste it in.</p>
    <div class="row"><button class="btn" id="syProg">Progress only (QR code)</button><button class="btn" id="syAll">Everything incl. builds</button></div>
    <div id="syOut"></div>
    <h3>Paste a code from another device</h3>
    <textarea id="syIn" placeholder="EC1.…" style="min-height:70px"></textarea>
    <div class="row"><button class="btn primary" id="syLoad">Load code</button><span class="small" id="syMsg" role="status"></span></div>`;
  const out=async full=>{
    const code=await packState(full);
    let qr="";
    if(code.length<=2300){try{const Q=await loadQr();const q=Q(0,"L");q.addData(code);q.make();qr=`<div style="background:#fff;padding:8px;border-radius:6px;justify-self:start;max-width:280px">${q.createSvgTag({cellSize:3,margin:2,scalable:true})}</div>`}catch(e){qr=`<p class="small muted" style="margin:0">QR code needs an internet connection; copy the code instead.</p>`}}
    else qr=`<p class="small muted" style="margin:0">Too big for a QR code (${code.length} characters). Copy it and send it to yourself.</p>`;
    $("syOut").innerHTML=`<div style="display:grid;gap:8px">${qr}${copyBox("syCode",full?"Sync code: everything":"Sync code: progress",code)}</div>`;bindCopy($("syOut"));
  };
  $("syProg").onclick=()=>out(false);$("syAll").onclick=()=>out(true);
  $("syLoad").onclick=async()=>{
    const msg=$("syMsg");
    try{const p=await unpackState($("syIn").value);
      if(!$("syLoad").dataset.armed){$("syLoad").dataset.armed="1";$("syLoad").textContent="Tap again to replace this device's data";msg.textContent=`Code from ${new Date(p.at).toLocaleString()}${p.goal?" with builds":""}.`;return}
      Object.assign(S,p.S);save();
      if(p.goal)store.set("xml.goal",p.goal);if(p.current)store.set("xml.current",p.current);
      if(p.live){try{localStorage.setItem("ec330.liveChar",p.live)}catch(e){}}
      msg.textContent="Loaded. Reloading…";setTimeout(()=>location.reload(),600);
    }catch(e){msg.textContent=e.message||"Couldn't read that code.";msg.style.color="var(--bad)"}
  };
}

/* ---------- stream overlay settings + data ---------- */
function publishStream(p){
  if(!DESK||!DESK.publishStream) return;
  const b=C||G;
  const deaths=S.session.maps.reduce((a,m)=>{const x=String(m.note||"").match(/(\d+) death/);return a+(x?+x[1]:0)},0);
  const link=S.twitchLink||S.goalLink||"";
  DESK.publishStream({cls:b.ascend||b.className,level:(S.logInfo&&S.logInfo.level)||b.level,deaths,skill:(()=>{try{return mainSkillName(G||b)}catch(e){return ""}})(),link:/^https:\/\/(pobb\.in|pastebin\.com|poe\.ninja|maxroll\.gg|mobalytics\.gg)\//.test(link)?link:"",league:S.league||(LIVE.cfg&&LIVE.cfg.league)||"",name:S.logInfo&&S.logInfo.name||""});
}
/* ---------- loot per map: what each map added to your loot tabs, valued with poe.ninja ----------
   Reads the tabs you pick when you enter a new map; whatever went up since the previous map's reading is
   that map's loot (items you used or sold are ignored). One read per tab per map keeps well inside GGG's limits. */
function lootCfg(){const c=S.loot||(S.loot={on:false,tabs:[],log:[],snap:null});c.tabs=c.tabs||[];c.log=c.log||[];return c}
const lootName=raw=>(typeof stripTags==="function"?(stripTags(raw.name)||stripTags(raw.typeLine)):(raw.name||raw.typeLine))||"Item";
const lootKey=raw=>[raw.frameType|0,lootName(raw),raw.typeLine||"",raw.frameType===4?((raw.properties||[]).find(p=>p.name==="Level")||{values:[[""]]}).values[0][0]:""].join("|");
async function lootRead(c){
  const lg=S.league||(LIVE.cfg&&LIVE.cfg.league),acct=ACCT.status&&ACCT.status.accountName;
  if(!ACCT.tabs||!ACCT.tabs.length)await loadTabs();
  const items={},raws={};
  for(const id of c.tabs.slice(0,4)){const tab=(ACCT.tabs||[]).find(t=>t.id===id);if(!tab)continue;
    const r=await DESK.stashTab({account:acct,league:lg,tab});if(!r||!r.ok)throw new Error((r&&r.error)||"Couldn't read "+tab.name);
    for(const raw of r.data||[]){const k=lootKey(raw);items[k]=(items[k]||0)+(raw.stackSize||1);if(!raws[k])raws[k]=raw}}
  return {items,raws,at:Date.now()};
}
// what went up between two readings (counts), as priced rows
function lootGained(prev,now,P){
  const rows=[];let rares=0;
  for(const k in now.items){const d=now.items[k]-((prev&&prev[k])||0);if(d<=0)continue;const raw=now.raws[k];
    if(raw.frameType===2&&!raw.stackSize){rares+=d;continue}
    const one=raw.stackSize?priceApiItem({...raw,stackSize:d},P):priceApiItem(raw,P),total=one==null?null:raw.stackSize?one:one*d;
    rows.push({name:lootName(raw),qty:d,total})}
  rows.sort((a,b)=>(b.total||0)-(a.total||0));
  return {rows,rares,total:rows.reduce((a,r)=>a+(r.total||0),0)};
}
let LOOT_BUSY=false,LOOT_ERR=null;
async function lootOnNewMap(next){
  const c=lootCfg();if(!c.on||!c.tabs.length||!DESK||!DESK.stashTab||LOOT_BUSY)return;
  LOOT_BUSY=true;LOOT_ERR=null;
  try{
    const now=await lootRead(c);
    if(c.snap&&c.snap.map){let P=null;try{P=await ninjaExtras(await ninjaPrices())}catch(e){P=null}if(!P)throw new Error("Couldn't reach poe.ninja to price this map's loot.");if(P){const g=lootGained(c.snap.items,now,P),m=c.snap.map,end=next?next.start||Date.now():Date.now();
      c.log.unshift({map:m.name,tier:m.tier,start:m.start,dur:Math.max(0,end-(m.start||end)),total:g.total,rares:g.rares,div:P.div||null,top:g.rows.slice(0,12).map(r=>({n:r.name,q:r.qty,c:r.total==null?null:Math.round(r.total*10)/10}))});
      c.log=c.log.slice(0,150)}}
    c.snap={items:now.items,at:now.at,map:next?{name:next.name,tier:next.tier,start:next.start||Date.now(),key:next.key}:null};save();
  }catch(e){LOOT_ERR=e.message||String(e)}
  finally{LOOT_BUSY=false;renderLootCard()}
}
// per map name: how much it pays per hour
function lootByMap(log){
  const by={};for(const r of log){const k=r.map||"?";const b=(by[k]=by[k]||{map:k,n:0,c:0,ms:0});b.n++;b.c+=r.total||0;b.ms+=r.dur||0}
  return Object.values(by).map(b=>({...b,avg:b.c/b.n,perHr:b.ms>60e3?b.c/(b.ms/3.6e6):null,avgMs:b.ms/b.n})).sort((a,b)=>(b.perHr||0)-(a.perHr||0));
}
function lootMoney(c,div){return div&&c>=div*0.9?`${(c/div).toFixed(1)} div`:`${Math.round(c)}c`}
function renderLootCard(){
  const el=$("sessLoot");if(!el)return;
  if(!DESK){el.innerHTML=`<h2>Loot per map</h2>${emptyBox("Needs the desktop app and your POESESSID: it reads your loot tabs.")}`;return}
  const c=lootCfg(),tabs=ACCT.tabs||[],div=(c.log[0]&&c.log[0].div)||null;
  const recent=c.log.slice(0,10),by=lootByMap(c.log).slice(0,8);
  el.innerHTML=`<h2>Loot per map</h2>
    <p class="small" style="margin:0">See what each map really dropped and which maps pay best. Pick the tabs you drop your loot into; each new map, the app counts what was added since the last one and prices it with poe.ninja.</p>
    ${!ACCT.status||!ACCT.status.accountName?`<p class="small warn" style="margin:0">Set your POESESSID in Settings first (it reads your stash tabs).</p>`:""}
    <label class="row small"><input type="checkbox" id="lootOn"${c.on?" checked":""}> Track loot per map</label>
    <div class="row small"><span>Loot tabs (up to 4):</span>${tabs.length?tabs.slice(0,60).map(t=>`<label class="row" style="gap:4px"><input type="checkbox" data-ltab="${esc(t.id)}"${c.tabs.includes(t.id)?" checked":""}> ${esc(t.name)}</label>`).join(""):`<button class="btn ghost small" id="lootTabs">Load my tabs</button>`}</div>
    ${LOOT_ERR?`<p class="small err" style="margin:0">${esc(LOOT_ERR)}</p>`:""}
    ${c.on&&c.tabs.length?`<div class="row small"><span class="muted">${LOOT_BUSY?"Reading your tabs…":c.snap&&c.snap.map?`Counting ${esc(c.snap.map.name)}: its loot is counted when you enter the next map.`:"Waiting for your next map."}</span>
      ${c.snap&&c.snap.map?`<button class="btn ghost small" id="lootNow"${LOOT_BUSY?" disabled":""}>Count this map now</button>`:""}</div>`:""}
    ${by.length?`<h3>Which maps pay</h3><div class="tw"><table><thead><tr><th>Map</th><th class="num">Runs</th><th class="num">Avg loot</th><th class="num">Avg time</th><th class="num">Per hour</th></tr></thead><tbody>
      ${by.map(b=>`<tr><td>${esc(b.map)}</td><td class="num">${b.n}</td><td class="num">${lootMoney(b.avg,div)}</td><td class="num">${Math.round(b.avgMs/60000)} min</td><td class="num"><b>${b.perHr!=null?lootMoney(b.perHr,div):"–"}</b></td></tr>`).join("")}</tbody></table></div>`:""}
    ${recent.length?`<h3>Recent maps</h3><ul class="clean small" style="display:grid;gap:6px">${recent.map((r,i)=>`<li class="sg"><div class="row" style="justify-content:space-between"><b>${esc(r.map)}${r.tier?` <span class="muted">T${r.tier}</span>`:""}</b><span><b>${lootMoney(r.total,r.div||div)}</b> <span class="muted">· ${Math.round((r.dur||0)/60000)} min</span></span></div>
      <div class="muted">${r.top.slice(0,4).map(t=>`${t.q>1?t.q+"× ":""}${esc(t.n)}${t.c!=null?` (${lootMoney(t.c,r.div||div)})`:""}`).join(" · ")||"Nothing priced"}${r.rares?` · ${r.rares} rare${r.rares>1?"s":""}`:""}</div></li>`).join("")}</ul>
      <button class="btn ghost small" id="lootClear">Clear loot history</button>`:""}`;
  const on=(id,f)=>{const x=$(id);if(x)f(x)};
  on("lootOn",b=>b.onchange=async e=>{c.on=e.target.checked;if(!c.on)c.snap=null;save();renderLootCard();if(c.on&&c.tabs.length)lootOnNewMap(LIVE.map||null)});
  on("lootTabs",b=>b.onclick=async()=>{b.disabled=true;b.textContent="Loading…";await loadTabs();renderLootCard()});
  el.querySelectorAll("[data-ltab]").forEach(x=>x.onchange=()=>{const id=x.dataset.ltab;c.tabs=x.checked?[...new Set([...c.tabs,id])].slice(0,4):c.tabs.filter(t=>t!==id);c.snap=null;save();renderLootCard();if(c.on&&c.tabs.length)lootOnNewMap(LIVE.map||null)});
  on("lootNow",b=>b.onclick=()=>lootOnNewMap(null));
  on("lootClear",b=>b.onclick=()=>{const prev=c.log;c.log=[];save();renderLootCard();toast("Loot history cleared.",()=>{c.log=prev;save();renderLootCard()})});
}
/* ---------- phone screen: the overlay's information on your phone, over your home network ---------- */
function renderPhoneCard(){
  const el=$("deskPhone");if(!el||!DESK||!DESK.phoneSet)return;const p=LIVE.phone||{};
  el.innerHTML=`<h2>Phone screen</h2>
    <p class="small" style="margin:0">See the leveling steps, this map's mods, your session, trade requests and net worth on your phone while you play. It's read-only and works only on your home network.</p>
    <label class="row small"><input type="checkbox" id="phOn"${p.enabled?" checked":""}> Turn on the phone screen</label>
    ${p.enabled?(p.on&&p.urls&&p.urls.length?`<div class="row" style="align-items:flex-start;gap:14px">
        <div class="qrbox" role="img" aria-label="QR code for the phone link">${p.qr||""}</div>
        <div class="col" style="gap:6px;flex:1;min-width:200px"><p class="small" style="margin:0"><b>Scan with your phone's camera</b> (same Wi-Fi as this PC), or open:</p>
          <code class="small" style="word-break:break-all">${esc(p.urls[0])}</code>
          ${p.urls.length>1?`<details class="small"><summary>Other addresses on this PC</summary>${p.urls.slice(1).map(u=>`<div><code style="word-break:break-all">${esc(u)}</code></div>`).join("")}</details>`:""}
          <div class="row"><button class="btn ghost small" id="phCopy">Copy link</button><button class="btn ghost small" id="phNew">New link</button></div>
          <p class="small muted" style="margin:0">The link has a private key: anyone with it on your network can see this screen, so "New link" makes the old one stop working. If Windows asks about the firewall, allow <b>private networks</b> only.</p></div></div>`
      :`<p class="small ${p.message&&p.message!=="Off"?"err":"muted"}" style="margin:0">${esc(p.message&&p.message!=="Off"?p.message:p.urls&&!p.urls.length?"No home network found: connect this PC to your Wi-Fi or router.":"Starting…")}</p>`):""}
    <div class="row small"><label for="phPort">Port</label><input id="phPort" type="number" min="1024" max="65535" value="${p.port||47778}" style="width:90px"></div>`;
  $("phOn").onchange=e=>DESK.phoneSet({on:e.target.checked});
  $("phPort").onchange=e=>DESK.phoneSet({port:+e.target.value});
  const c=$("phCopy");if(c)c.onclick=()=>{DESK.copy(p.urls[0]);c.textContent="Copied"};
  const n=$("phNew");if(n)n.onclick=()=>{DESK.phoneSet({newKey:true});toast("New phone link made: scan the new QR code. The old link no longer works.")};
}
/* ---------- Path of Building numbers (price check) ---------- */
function renderPobCard(){
  const el=$("deskPob");if(!el||!DESK||!DESK.pobStatus)return;const p=LIVE.pob||{};
  el.innerHTML=`<h2>Path of Building numbers</h2>
    <p class="small" style="margin:0">When you price check gear, the popup also shows what it would do to your build: DPS, life, energy shield, EHP and resistances, calculated by your own Path of Building against your imported build.</p>
    ${!p.available?`<p class="small muted" style="margin:0">Not included in this version (Windows desktop only).</p>`
    :`<label class="row small"><input type="checkbox" id="pbOn"${p.enabled?" checked":""}> Show Path of Building numbers in the price check</label>
      <div class="row small"><span class="pill ${p.dir?"good":"warn"}">${p.dir?"Path of Building found":"Path of Building not found"}</span>${p.dir?`<code class="small" style="word-break:break-all">${esc(p.dir)}</code>`:""}</div>
      ${p.dir?"":`<p class="small" style="margin:0">Install <b>Path of Building Community</b> (free, from pathofbuilding.community), or point to its folder if it's somewhere unusual.</p>`}
      <div class="row"><button class="btn ghost small" id="pbPick">${p.dir?"Use a different folder":"Choose its folder"}</button>${p.running?`<span class="small muted">Running${p.skill?` · main skill: ${esc(p.skill)}`:""}</span>`:""}</div>
      ${(()=>{const q=p.poe2||{};return `<div class="row small"><span class="pill ${q.dir?"good":"warn"}">${q.dir?"PoE 2: Path of Building for PoE 2 found":"PoE 2: Path of Building for PoE 2 not found"}</span>${q.dir?`<code class="small" style="word-break:break-all">${esc(q.dir)}</code>`:""}<button class="btn ghost small" id="pbPick2">${q.dir?"Use a different folder":"Choose its folder"}</button>${q.running?`<span class="small muted">Running</span>`:""}</div>
      ${q.dir?"":`<p class="small muted" style="margin:0">For PoE 2 mode, install <b>Path of Building for PoE 2</b> (free, from the PathOfBuildingCommunity/PathOfBuilding-PoE2 releases on GitHub). It's a separate program from the PoE 1 one.</p>`}`})()}
      ${p.message?`<p class="small err" style="margin:0">${esc(p.message)}</p>`:""}
      <p class="small muted" style="margin:0">It compares against your current character if you've imported it, otherwise your goal build. Path of Building runs in the background while you play (it stops after 30 minutes without a price check) and uses a few hundred MB of memory.${p.hasBuild?"":" Import your build on the Build page first."}</p>`}`;
  const on=(id,f)=>{const x=$(id);if(x)f(x)};
  on("pbOn",b=>b.onchange=e=>{DESK.pobSet({enabled:e.target.checked});LIVE.pob={...p,enabled:e.target.checked};renderPobCard()});
  /* LIVE.pob's top-level fields are PoE 1's (build tools and the PoE 1 upgrade finder read them); PoE 2's are in .poe2 */
  const pick=async g=>{const r=await DESK.pobPick(g);LIVE.pob={...(await DESK.pobStatus("poe1")),message:r&&r.message||""};renderPobCard()};
  on("pbPick",b=>b.onclick=()=>pick("poe1"));
  on("pbPick2",b=>b.onclick=()=>pick("poe2"));
}
/* ---------- Twitch chat commands ---------- */
const TW_CMDS=[["build","!build","your class, main skill and guide link"],["level","!level","character level and time to the next one"],["map","!map","the map or zone you're in"],["deaths","!deaths","deaths this session"],["profit","!profit","maps, divine/hour and net worth"],["league","!league","the league you're playing"],["commands","!commands","lists the commands"]];
function renderTwitchCard(){
  const el=$("deskTwitch");if(!el||!DESK||!DESK.twitchSet)return;const t=LIVE.twitch||{},c=LIVE.cfg||{},cmds=c.twitchCmds||{},custom=c.twitchCustom||[];
  const st={connected:["good",`Answering in #${esc(t.channel||"")}`],connecting:["warn",esc(t.message||"Connecting…")],code:["warn","Waiting for you to approve on Twitch"],"signed-out":["warn","Not signed in"],off:["",t.login?"Off":"Not signed in"],error:["bad",esc(t.message||"Error")]}[t.state]||["","Off"];
  el.innerHTML=`<h2>Twitch chat commands</h2>
    <p class="small" style="margin:0">Your chat can ask <b>!build</b>, <b>!level</b>, <b>!map</b>, <b>!deaths</b>, <b>!profit</b> and more, and the app answers from what it already knows. It only reads chat and posts those replies.</p>
    ${!t.hasClient?`<p class="small err" style="margin:0">Twitch commands aren't available in this version yet.</p>`:""}
    <div class="row"><span class="pill ${st[0]}">${st[1]}</span>${t.login?`<span class="small muted">signed in as ${esc(t.login)}</span>`:""}</div>
    ${t.state==="code"?`<div class="sg"><p class="small" style="margin:0">On the Twitch page that just opened, check the code is <b style="font-size:1.3em;letter-spacing:.08em">${esc(t.code)}</b> and press <b>Activate</b>, then <b>Authorize</b>.</p>
      <div class="row"><button class="btn ghost small" id="twOpen">Open twitch.tv/activate</button><button class="btn ghost small" id="twCancel">Cancel</button></div></div>`
    :t.login?`<label class="row small"><input type="checkbox" id="twOn"${t.enabled?" checked":""}> Answer commands in chat</label>`
    :`<div class="row"><button class="btn primary small" id="twIn"${t.hasClient?"":" disabled"}>Sign in with Twitch</button></div><p class="small muted" style="margin:0">Sign in with your streaming account (or a separate bot account, then set your channel below).</p>`}
    ${t.login?`<div class="row small"><label for="twCh">Channel</label><input id="twCh" value="${esc(c.twitchChannel||"")}" placeholder="${esc(t.gggTwitch||t.login)}" style="width:150px"><span class="muted">${t.gggTwitch?`leave empty for ${esc(t.gggTwitch)} (linked to your GGG account)`:"leave empty for your own"}</span></div>
      <div class="col small" role="group" aria-label="Commands" style="gap:2px">${TW_CMDS.map(([k,n,d])=>`<label class="row" style="gap:6px"><input type="checkbox" data-twc="${k}"${cmds[k]!==false?" checked":""}> <b>${n}</b> <span class="muted">${d}</span></label>`).join("")}</div>
      <div class="row small"><label for="twLink">Link for !build</label><input id="twLink" value="${esc(S.twitchLink||"")}" placeholder="${esc(S.goalLink||"pobb.in link to your build")}" style="flex:1;min-width:180px"></div>
      <details class="small"${custom.length?" open":""}><summary style="cursor:pointer">Your own commands (${custom.length})</summary>
        ${custom.map((x,i)=>`<div class="row" style="flex-wrap:nowrap;margin-top:4px">!<input data-twn="${i}" value="${esc(x.name)}" aria-label="Command name" style="width:90px"><input data-twt="${i}" value="${esc(x.text)}" aria-label="Reply" style="flex:1"><button class="btn ghost small" data-twx="${i}" aria-label="Remove">×</button></div>`).join("")}
        <button class="btn ghost small" id="twAdd" style="margin-top:4px">＋ Add a command</button></details>
      <div class="row small"><label class="row" style="gap:4px"><input type="checkbox" id="twMods"${c.twitchModsOnly?" checked":""}> Mods only</label><label for="twCd">Cooldown</label><input id="twCd" type="number" min="5" max="600" value="${c.twitchCooldown||20}" style="width:70px"> s</div>
      ${(LIVE.twitchLog||[]).length?`<h3>Recent replies</h3><ul class="clean small">${LIVE.twitchLog.map(r=>`<li><span class="muted">${new Date(r.t).toLocaleTimeString()} · ${esc(r.by)} !${esc(r.cmd)}:</span> ${esc(r.text)}</li>`).join("")}</ul>`:""}
      <button class="btn ghost small" id="twOut">Sign out of Twitch</button>`:""}`;
  const on=(id,f)=>{const x=$(id);if(x)f(x)};
  on("twIn",b=>b.onclick=()=>DESK.twitchSignIn());
  on("twOpen",b=>b.onclick=()=>{const u=/^https:\/\/(www\.)?twitch\.tv\/activate/.test(t.uri||"")?t.uri:"https://www.twitch.tv/activate";(DESK.browserExternal||DESK.openExternal)(u)});
  on("twCancel",b=>b.onclick=()=>DESK.twitchCancel());
  on("twOut",b=>b.onclick=()=>{if(confirm("Sign out of Twitch? Commands stop until you sign in again."))DESK.twitchSignOut()});
  on("twOn",b=>b.onchange=e=>DESK.twitchSet({enabled:e.target.checked}));
  const setCfg=async o=>{DESK.twitchSet(o);LIVE.cfg=await DESK.getConfig()};
  on("twCh",b=>b.onchange=e=>setCfg({channel:e.target.value.trim()}));
  el.querySelectorAll("[data-twc]").forEach(b=>b.onchange=()=>setCfg({cmds:{...cmds,[b.dataset.twc]:b.checked}}));
  on("twLink",b=>b.onchange=e=>{const v=e.target.value.trim();S.twitchLink=/^https:\/\//.test(v)?v.slice(0,200):"";save();publishOverlay();if(v&&!S.twitchLink)toast("Use a full https:// link (pobb.in, poe.ninja, maxroll, mobalytics or pastebin).")});
  const saveCustom=list=>setCfg({custom:list}).then(renderTwitchCard);
  on("twAdd",b=>b.onclick=()=>saveCustom([...custom,{name:"discord",text:"Join the Discord: "}]));
  el.querySelectorAll("[data-twn]").forEach(b=>b.onchange=()=>{const l=custom.map(x=>({...x}));l[+b.dataset.twn].name=b.value;saveCustom(l)});
  el.querySelectorAll("[data-twt]").forEach(b=>b.onchange=()=>{const l=custom.map(x=>({...x}));l[+b.dataset.twt].text=b.value;saveCustom(l)});
  el.querySelectorAll("[data-twx]").forEach(b=>b.onclick=()=>{const l=custom.filter((x,i)=>i!==+b.dataset.twx);saveCustom(l)});
  on("twMods",b=>b.onchange=e=>setCfg({modsOnly:e.target.checked}));
  on("twCd",b=>b.onchange=e=>setCfg({cooldown:+e.target.value}));
}
function renderStreamCard(){
  const el=$("deskStream");if(!el) return;const c=LIVE.cfg||{};
  el.innerHTML=`<h2>Stream overlay (OBS)</h2>
    <label class="row small"><input type="checkbox" id="stOn"${c.streamEnabled?" checked":""}> Serve a stream widget on this PC</label>
    <label class="f" for="stPort" style="max-width:200px">Port<input type="number" id="stPort" value="${esc(c.streamPort||47777)}"></label>
    ${LIVE.stream&&LIVE.stream.ok?copyBox("stUrl","Add this as a Browser Source in OBS (width 500, height 200)",LIVE.stream.url):`<p class="small muted" style="margin:0">${esc((LIVE.stream&&LIVE.stream.message)||"Off")}</p>`}
    <p class="small muted" style="margin:0">Shows your class, level, current map with a timer, maps and div/hour, or your act and next step while levelling. Only reachable from this PC.</p>
    <h3>Wiki lookup</h3><p class="small" style="margin:0">Copy an item in game, then press <b>${esc(keyName(c.wikiHotkey||"Ctrl+Alt+W"))}</b> to open its poewiki page. The price window has a Wiki button too.</p>`;
  bindCopy(el);
  $("stOn").onchange=async e=>{LIVE.cfg=await DESK.setConfig({streamEnabled:e.target.checked});renderStreamCard()};
  $("stPort").onchange=async e=>{LIVE.cfg=await DESK.setConfig({streamPort:+e.target.value||47777});renderStreamCard()};
}


/* ================= TREE VIEWER (skill + atlas), MAP COMPLETION, BOSSES, COST TO FINISH, BACKUP, OVERLAY PAGES ================= */
function loadScriptOnce(src,globalName){return new Promise((res,rej)=>{if(window[globalName])return res(window[globalName]);const s=document.createElement("script");s.src=src;s.onload=()=>window[globalName]?res(window[globalName]):rej(new Error("Tree data didn't load"));s.onerror=()=>rej(new Error(`Couldn't load ${src}`));document.head.appendChild(s)})}
function decodeTreeUrl(u){
  const seg=String(u||"").trim().split(/[\/?#]/).filter(Boolean).pop()||"";
  let b=seg.replace(/-/g,"+").replace(/_/g,"/");while(b.length%4)b+="=";
  const bin=atob(b);const by=[...bin].map(c=>c.charCodeAt(0));
  if(by.length<7) throw new Error("That link doesn't contain a tree.");
  const v=((by[0]<<24)|(by[1]<<16)|(by[2]<<8)|by[3])>>>0;
  let i=v>=4?7:6;const count=v>=4?by[6]:Math.floor((by.length-i)/2);const nodes=[];
  for(let k=0;k<count&&i+1<by.length;k++,i+=2) nodes.push((by[i]<<8)|by[i+1]);
  return {version:v,cls:by[4],asc:by[5],nodes};
}
const MECH_COLORS={legion:"#c76b4a",abyss:"#7f5fc9",breach:"#b04ad6",expedition:"#d1a04a",ritual:"#c94a4a",harvest:"#5fbf6a",essence:"#4ab0c9",strongbox:"#c9b84a",ultimatum:"#d9744a",blight:"#5fa04a",bestiary:"#a0784a",betrayal:"#6a8fd9",incursion:"#4ac99f",delirium:"#bbbbbb",shrine:"#e0d080",heretics:"#9a4a6a",threads:"#c9a45c",maps:"#8fa0b8",mercenaries:"#b89a6a",rogue:"#9a9a6a",exarch:"#e0703a",eater:"#6ad0a0",general:"#8a7d6a"};
const TV={kind:"skill",data:{},scale:0.03,ox:0,oy:0,w:0,h:0,hover:null,search:"",mode:"diff",stage:null,planned:null,fitted:{},pointers:new Map(),pinch:null,raf:0};
function tvSets(){
  if(TV.kind==="skill"){
    const g=G&&(G.specs[(TV.stage||G.activeSpec||1)-1]||G.specs[0]);
    const c=C&&C!==G?currentSpec(C):null;
    return {a:new Set((g&&g.ids||[]).map(Number)),b:new Set((c&&c.ids||[]).map(Number))};
  }
  const al=new Set([...(S.atlasHashes||[]).map(Number),...Object.entries(S.atlasManual||{}).filter(([,v])=>v).map(([k])=>+k)]);
  return {a:al,b:new Set(TV.planned||[])};
}
function tvState(id,sets){
  if(TV.kind==="skill"){const g=sets.a.has(id),c=sets.b.has(id);if(TV.mode==="goal")return g?"shared":"none";if(TV.mode==="current")return c?"shared":"none";return g&&c?"shared":g?"add":c?"remove":"none"}
  const al=sets.a.has(id),pl=sets.b.has(id);return al?"shared":pl?"add":"none";
}
const TV_COL={shared:"#c9a45c",get add(){return cssVar("--good")||"#71c27a"},get remove(){return cssVar("--bad")||"#e0584b"},none:"#4a3e30"};
function cssVar(n){try{return getComputedStyle(document.documentElement).getPropertyValue(n).trim()}catch(e){return ""}}
const TV_R={s:[14,1.4],n:[26,2.8],k:[40,4.2],m:[22,2.2],j:[26,2.8],c:[46,4]};
/* GGG's own tree art (node icons, frames, group backgrounds), from the sprite sheets GGG ships with the tree data and
   hosts on web.poecdn.com. Close up the tree draws like the game; zoomed out, or if the pictures can't load, it falls
   back to simple dots. */
const TVART={img:{},ok:{},on:true};
try{TVART.on=localStorage.getItem("ec.tree.plain")!=="1"}catch(e){}
function tvSheet(d,key,zi){const s=d.art&&d.art.sheets[key];if(!s)return null;const u=s[zi][0];let im=TVART.img[u];
  if(!im){im=new Image();im.decoding="async";im.onload=()=>{TVART.ok[u]=1;tvDraw()};im.onerror=()=>{TVART.ok[u]=-1};im.src=u;TVART.img[u]=im}
  return TVART.ok[u]===1?im:null}
function tvBlit(ctx,d,key,zi,name,x,y,opt){
  const im=tvSheet(d,key,zi);if(!im)return false;const c=d.art.c[key]&&d.art.c[key][zi][name];if(!c)return false;
  const k=TV.scale/d.art.z[zi]*((opt&&opt.size)||1),w=c[2]*k,h=c[3]*k;
  if(opt&&opt.clip){ctx.save();ctx.beginPath();ctx.arc(x,y,Math.min(w,h)/2*opt.clip,0,Math.PI*2);ctx.clip();ctx.drawImage(im,c[0],c[1],c[2],c[3],x-w/2,y-h/2,w,h);ctx.restore()}
  else if(opt&&opt.half){ctx.drawImage(im,c[0],c[1],c[2],c[3],x-w/2,y-h,w,h);ctx.save();ctx.translate(x,y);ctx.scale(1,-1);ctx.drawImage(im,c[0],c[1],c[2],c[3],-w/2,-h,w,h);ctx.restore()}
  else ctx.drawImage(im,c[0],c[1],c[2],c[3],x-w/2,y-h/2,w,h);
  return true}
const tvArtOn=d=>TVART.on&&d.art&&TV.scale>=0.06;
function tvDrawArt(ctx,d,st,w,h){
  const A=d.art,zi=TV.scale>0.2&&A.z.length>1?1:0,X=x=>x*TV.scale+TV.ox,Y=y=>y*TV.scale+TV.oy,vis=(x,y,m)=>x>-m&&y>-m&&x<w+m&&y<h+m;
  // group backgrounds
  for(const gid in A.gb){const g=d.groups[gid];if(!g)continue;const [img,half,ox,oy]=A.gb[gid];const x=X(g[0]+ox),y=Y(g[1]+oy);if(vis(x,y,400*TV.scale+40))tvBlit(ctx,d,"groupBackground",zi,img,x,y,half?{half:1}:null)}
  // class starts: the start circle, and the build's class art in the middle of its own
  const cls=TV.kind==="skill"&&G&&G.className?String(G.className).toLowerCase():null,base=cls&&A.classes.find(c=>cls.includes(c));
  Object.entries(d.classStarts||{}).forEach(([ci,id])=>{const n=d.nodes.find(x=>x[0]===id);if(!n)return;const x=X(n[1]),y=Y(n[2]);if(!vis(x,y,300))return;
    tvBlit(ctx,d,"startNode",zi,"PSStartNodeBackgroundInactive",x,y);if(base&&A.classes[+ci]===base)tvBlit(ctx,d,"startNode",zi,"center"+base,x,y)});
  // connections: GGG's style, dark when unallocated, gold (or green/red for the guide difference) when allocated
  ctx.lineCap="round";
  for(const [i,j,arc] of d.edges){
    const a=d.nodes[i],b=d.nodes[j];const sa=st[i],sb=st[j];const on=sa!=="none"&&sb!=="none";
    const col=on?(sa===sb?TV_COL[sa]:TV_COL.shared):"#3a3427";
    ctx.strokeStyle=col;ctx.lineWidth=Math.max(1,TV.scale*(on?14:10));ctx.globalAlpha=on?.95:.9;ctx.beginPath();
    if(arc){const g=d.groups[a[6]];const r=d.radii[a[7]];const a1=Math.atan2(a[2]-g[1],a[1]-g[0]),a2=Math.atan2(b[2]-g[1],b[1]-g[0]);let da=a2-a1;while(da>Math.PI)da-=2*Math.PI;while(da<-Math.PI)da+=2*Math.PI;ctx.arc(X(g[0]),Y(g[1]),r*TV.scale,a1,a1+da,da<0)}
    else{ctx.moveTo(X(a[1]),Y(a[2]));ctx.lineTo(X(b[1]),Y(b[2]))}
    ctx.stroke();
  }
  ctx.globalAlpha=1;
  const FR={s:["PSSkillFrame","PSSkillFrameActive"],n:["NotableFrameUnallocated","NotableFrameAllocated"],k:["KeystoneFrameUnallocated","KeystoneFrameAllocated"],j:["JewelFrameUnallocated","JewelFrameAllocated"]};
  const SH={s:["normalInactive","normalActive"],n:["notableInactive","notableActive"],k:["keystoneInactive","keystoneActive"]};
  const drawn=new Set();
  d.nodes.forEach((n,i)=>{
    const t=n[3];if(t==="c")return;const x=X(n[1]),y=Y(n[2]);if(!vis(x,y,60))return;
    const s=st[i],lit=s==="shared"||s==="remove";let ok=false;
    if(t==="m"){const m=A.ma[i];ok=m&&tvBlit(ctx,d,lit?"masteryActiveSelected":"masteryInactive",zi,String(lit?m[1]:m[0]),x,y)}
    else if(SH[t]){ok=tvBlit(ctx,d,SH[t][lit?1:0],zi,String(A.ni[i]),x,y,{clip:t==="s"?.98:.9});if(ok)tvBlit(ctx,d,"frame",zi,FR[t][lit?1:0],x,y)}
    else if(t==="j")ok=tvBlit(ctx,d,"frame",zi,FR.j[lit?1:0],x,y);
    if(ok)drawn.add(i);
    // the guide difference: a green ring for "take it", red for "refund it"
    if(s==="add"||s==="remove"){const r=((TV_R[t]||TV_R.s)[0]+10)*TV.scale*2.4;ctx.lineWidth=Math.max(2,TV.scale*10);ctx.strokeStyle=TV_COL[s];ctx.globalAlpha=.95;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.stroke();ctx.globalAlpha=1}
  });
  return drawn;
}
/* node power: how much each reachable notable or keystone would add (Path of Building, desktop) */
async function loadPower(){
  if(TV.powerBusy)return;TV.powerBusy=true;TV.powerErr=null;renderTrees();
  try{const r=await DESK.pobPower();
    if(r&&r.ok){const m={};(r.nodes||[]).forEach(n=>m[n.id]=n);TV.power={now:r.now,nodes:m,tried:r.tried};TV.powerM=TV.powerM||"dps"}
    else TV.powerErr=r&&(r.off?"Path of Building is turned off in Settings.":r.unavailable||r.missing?"Set up Path of Building in Build tools first.":r.error)||"Couldn't calculate."}
  catch(e){TV.powerErr=e.message}
  TV.powerBusy=false;renderTrees();
}
function powerGain(p){if(!TV.power||!p)return null;const m=TV.powerM||"dps",now=TV.power.now&&TV.power.now[m];if(!now)return null;return (p[m]-now)/now*100}
function powerTop(n){if(!TV.power)return [];return Object.values(TV.power.nodes).map(p=>({p,g:powerGain(p)})).filter(x=>x.g>0.05).sort((a,b)=>b.g/b.p.dist-a.g/a.p.dist).slice(0,n)}
function tvDrawPower(ctx,d){
  if(!TV.power)return;const top=powerTop(400),max=Math.max(0.1,...top.map(x=>x.g));
  top.forEach(({p,g},k)=>{const i=d.nodes.findIndex(n=>n[0]===p.id);if(i<0)return;const n=d.nodes[i],x=n[1]*TV.scale+TV.ox,y=n[2]*TV.scale+TV.oy;
    const t=Math.sqrt(g/max),r=Math.max(9,((TV_R[n[3]]||TV_R.s)[0]+30)*TV.scale*2.4);
    const gr=ctx.createRadialGradient(x,y,r*.3,x,y,r);gr.addColorStop(0,`rgba(255,${Math.round(200-150*t)},40,${.25+.5*t})`);gr.addColorStop(1,"rgba(255,120,40,0)");
    ctx.fillStyle=gr;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
    if(k<12&&TV.scale>0.12){ctx.fillStyle="#ffd38a";ctx.font="bold 12px "+getComputedStyle(document.body).fontFamily;ctx.textAlign="center";ctx.fillText(`+${g.toFixed(g<10?1:0)}%`,x,y+r*.55+12)}
  });
}
/* jewels in their tree sockets: the jewel's picture, and the ring the game draws for its radius */
const JEWEL_R={small:800,medium:1200,large:1500,"very large":1800,massive:2880};
function tvJewels(d){
  const b=TV.mode==="current"&&C&&C!==G?C:G;if(!b)return [];
  const sp=b===G?(G.specs[(TV.stage||G.activeSpec||1)-1]||G.specs[0]):currentSpec(b);if(!sp||!sp.sockets)return [];
  return sp.sockets.map(s=>{const it=b.items[s.itemId],i=d.nodes.findIndex(n=>n[0]===+s.node);return it&&i>=0?{i,it}:null}).filter(Boolean);
}
function tvDrawJewels(ctx,d,jw,art){
  jw.forEach(({i,it})=>{const n=d.nodes[i],x=n[1]*TV.scale+TV.ox,y=n[2]*TV.scale+TV.oy;
    const r=JEWEL_R[String(it.radius||"").toLowerCase()];
    if(r){ctx.save();ctx.strokeStyle="rgba(150,210,190,.55)";ctx.fillStyle="rgba(120,190,170,.05)";ctx.lineWidth=Math.max(1,TV.scale*8);ctx.setLineDash([Math.max(3,TV.scale*40),Math.max(3,TV.scale*30)]);ctx.beginPath();ctx.arc(x,y,r*TV.scale,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.restore()}
    const a=typeof itemArt==="function"?itemArt(it):null;if(!a||TV.scale<.05)return;
    const u=a.url;let im=TVART.img[u];if(!im){im=new Image();im.onload=()=>{TVART.ok[u]=1;tvDraw()};im.onerror=()=>{TVART.ok[u]=-1};im.src=u;TVART.img[u]=im}
    if(TVART.ok[u]===1){const s=(art?62:44)*TV.scale*1.6;ctx.drawImage(im,x-s/2,y-s/2,s,s)}
  });
}
function tvDraw(){
  cancelAnimationFrame(TV.raf);
  TV.raf=requestAnimationFrame(()=>{
    const cv=$("tvCanvas");if(!cv) return;const d=TV.data[TV.kind];if(!d) return;
    const dpr=window.devicePixelRatio||1,w=cv.clientWidth,h=cv.clientHeight;
    if(cv.width!==Math.round(w*dpr)||cv.height!==Math.round(h*dpr)){cv.width=Math.round(w*dpr);cv.height=Math.round(h*dpr)}
    const ctx=cv.getContext("2d");ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
    const sets=tvSets(),st=d.nodes.map(n=>tvState(n[0],sets));
    const X=x=>x*TV.scale+TV.ox,Y=y=>y*TV.scale+TV.oy;
    const stratMech=TV.kind==="atlas"?STRAT_MECH[(STRATS.find(s=>s.id===S.strat)||{}).id]:null;
    const q=TV.search.trim().toLowerCase();
    tvDrawPower(ctx,d);
    const art=tvArtOn(d)?tvDrawArt(ctx,d,st,w,h):null;
    const jw=TV.kind==="skill"?tvJewels(d):[];
    // edges
    ctx.lineWidth=Math.max(1,TV.scale*6);
    if(!art)for(const [i,j,arc] of d.edges){
      const a=d.nodes[i],b=d.nodes[j];const sa=st[i],sb=st[j];
      const col=sa===sb&&sa!=="none"?TV_COL[sa]:(sa!=="none"&&sb!=="none")?TV_COL.shared:"#2c241b";
      ctx.strokeStyle=col;ctx.globalAlpha=col==="#2c241b"?1:.85;ctx.beginPath();
      if(arc){const g=d.groups[a[6]];const r=d.radii[a[7]];const a1=Math.atan2(a[2]-g[1],a[1]-g[0]),a2=Math.atan2(b[2]-g[1],b[1]-g[0]);let da=a2-a1;while(da>Math.PI)da-=2*Math.PI;while(da<-Math.PI)da+=2*Math.PI;ctx.arc(X(g[0]),Y(g[1]),r*TV.scale,a1,a1+da,da<0)}
      else{ctx.moveTo(X(a[1]),Y(a[2]));ctx.lineTo(X(b[1]),Y(b[2]))}
      ctx.stroke();
    }
    ctx.globalAlpha=1;
    // nodes
    d.nodes.forEach((n,i)=>{
      const [wr,minr]=TV_R[n[3]]||TV_R.s;const r=Math.max(wr*TV.scale,minr);const x=X(n[1]),y=Y(n[2]);
      if(x<-20||y<-20||x>w+20||y>h+20) return;
      let fill=TV_COL[st[i]];
      if(st[i]==="none"&&TV.kind==="atlas"&&(n[3]==="n"||n[3]==="k")) fill=MECH_COLORS[n[8]]||TV_COL.none;
      const big=art&&art.has(i)?((TV_R[n[3]]||TV_R.s)[0]+10)*TV.scale*2.2:r;
      if(!(art&&(art.has(i)||n[3]==="c"))){ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=fill;ctx.globalAlpha=st[i]==="none"?(n[3]==="s"?.55:.8):1;ctx.fill();ctx.globalAlpha=1}
      if(stratMech&&n[8]===stratMech&&(n[3]==="n"||n[3]==="k")){ctx.lineWidth=1.5;ctx.strokeStyle="#fff";ctx.stroke()}
      if(q&&(n[4].toLowerCase().includes(q)||n[5].toLowerCase().includes(q))){ctx.lineWidth=2;ctx.strokeStyle="#ffffff";ctx.beginPath();ctx.arc(x,y,big+3,0,Math.PI*2);ctx.stroke()}
      if(TV.hover===i){ctx.lineWidth=2;ctx.strokeStyle="#fff";ctx.beginPath();ctx.arc(x,y,big+2,0,Math.PI*2);ctx.stroke()}
      // names: everywhere on the plain tree; with the art (busy enough already) only keystones and what changes against the guide
      if((n[3]==="k"||n[3]==="n")&&TV.scale>0.09&&(!art||(TV.scale<0.3&&(n[3]==="k"||st[i]==="add"||st[i]==="remove"||TV.sel===i)))){ctx.fillStyle="#e8dfcf";ctx.font="11px "+getComputedStyle(document.body).fontFamily;ctx.textAlign="center";ctx.fillText(n[4],x,y-big-4)}
    });
    tvDrawJewels(ctx,d,jw,art);
  });
}
function tvFit(){
  const d=TV.data[TV.kind];const cv=$("tvCanvas");if(!d||!cv) return;
  const xs=d.nodes.map(n=>n[1]),ys=d.nodes.map(n=>n[2]);
  const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
  const w=cv.clientWidth,h=cv.clientHeight;
  TV.scale=Math.min(w/(x1-x0),h/(y1-y0))*0.96;TV.ox=w/2-(x0+x1)/2*TV.scale;TV.oy=h/2-(y0+y1)/2*TV.scale;
}
function tvFocus(ids){
  const d=TV.data[TV.kind];const cv=$("tvCanvas");if(!d||!cv) return;const pts=d.nodes.filter(n=>ids.has(n[0]));if(!pts.length){tvFit();return}
  const xs=pts.map(n=>n[1]),ys=pts.map(n=>n[2]);const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
  const w=cv.clientWidth,h=cv.clientHeight;TV.scale=Math.min(0.25,Math.min(w/(x1-x0+800),h/(y1-y0+800)));TV.ox=w/2-(x0+x1)/2*TV.scale;TV.oy=h/2-(y0+y1)/2*TV.scale;
}
function tvNodeAt(px,py){
  const d=TV.data[TV.kind];if(!d) return null;let best=null,bd=1e9;
  d.nodes.forEach((n,i)=>{const x=n[1]*TV.scale+TV.ox,y=n[2]*TV.scale+TV.oy;const dd=(x-px)**2+(y-py)**2;const r=Math.max((TV_R[n[3]]||TV_R.s)[0]*TV.scale,(TV_R[n[3]]||TV_R.s)[1])+6;if(dd<r*r&&dd<bd){bd=dd;best=i}});
  return best;
}
function tvTip(i,px,py){
  const tip=$("tvTip");if(!tip) return;
  if(i==null){tip.hidden=true;return}
  const n=TV.data[TV.kind].nodes[i];const sets=tvSets();const s=tvState(n[0],sets);
  const lab=TV.kind==="skill"?{shared:TV.mode==="diff"?"You have it, and so does the guide":"Allocated",add:"In the guide: take it",remove:"Not in the guide: refund it",none:""}[s]:{shared:"Allocated",add:"In your plan",none:""}[s];
  const kindName={s:"Passive",n:"Notable",k:"Keystone",m:"Mastery",j:"Jewel socket",c:"Class start"}[n[3]]||"";
  tip.innerHTML=passiveTipHtml(n,lab,TV_COL[s],TV.kind==="atlas"&&n[8]&&n[8]!=="general"?`<div class="tp">${esc(n[8])}</div>`:"");
  const z=ZF(),B=$("tvWrap").getBoundingClientRect(),box={width:B.width/z,height:B.height/z};tip.hidden=false;
  const tw=tip.offsetWidth,th=tip.offsetHeight;tip.style.left=Math.min(box.width-tw-4,Math.max(4,px+14))+"px";tip.style.top=Math.min(box.height-th-4,Math.max(4,py+14))+"px";
}
function tvBind(){
  const cv=$("tvCanvas");if(!cv||cv.dataset.bound) return;cv.dataset.bound="1";
  const pos=e=>{const r=cv.getBoundingClientRect(),z=ZF();return [(e.clientX-r.left)/z,(e.clientY-r.top)/z]};
  cv.addEventListener("wheel",e=>{e.preventDefault();const [x,y]=pos(e);const f=Math.exp(-e.deltaY*0.0015);const ns=Math.min(1.2,Math.max(0.01,TV.scale*f));TV.ox=x-(x-TV.ox)*ns/TV.scale;TV.oy=y-(y-TV.oy)*ns/TV.scale;TV.scale=ns;tvDraw()},{passive:false});
  cv.addEventListener("pointerdown",e=>{cv.setPointerCapture(e.pointerId);TV.pointers.set(e.pointerId,pos(e));TV.moved=false;if(TV.pointers.size===2){const [a,b]=[...TV.pointers.values()];TV.pinch={d:Math.hypot(a[0]-b[0],a[1]-b[1]),s:TV.scale}}});
  cv.addEventListener("pointermove",e=>{
    const p=pos(e);
    if(TV.pointers.has(e.pointerId)){
      const prev=TV.pointers.get(e.pointerId);TV.pointers.set(e.pointerId,p);
      if(TV.pointers.size===2&&TV.pinch){const [a,b]=[...TV.pointers.values()];const d=Math.hypot(a[0]-b[0],a[1]-b[1]);const cx=(a[0]+b[0])/2,cy=(a[1]+b[1])/2;const ns=Math.min(1.2,Math.max(0.01,TV.pinch.s*d/TV.pinch.d));TV.ox=cx-(cx-TV.ox)*ns/TV.scale;TV.oy=cy-(cy-TV.oy)*ns/TV.scale;TV.scale=ns}
      else{TV.ox+=p[0]-prev[0];TV.oy+=p[1]-prev[1]}
      if(Math.abs(p[0]-prev[0])+Math.abs(p[1]-prev[1])>2)TV.moved=true;
      tvTip(null);tvDraw();return;
    }
    const i=tvNodeAt(p[0],p[1]);if(i!==TV.hover){TV.hover=i;tvDraw()}tvTip(i,p[0],p[1]);
  });
  const up=e=>{TV.pointers.delete(e.pointerId);if(TV.pointers.size<2)TV.pinch=null;
    if(!TV.moved&&TV.kind==="atlas"&&!(S.atlasHashes&&S.atlasHashes.length)){const [x,y]=pos(e);const i=tvNodeAt(x,y);if(i!=null){const id=TV.data.atlas.nodes[i][0];S.atlasManual=S.atlasManual||{};S.atlasManual[id]=!S.atlasManual[id];save();tvDraw();renderTreeSide();renderAtlasTree()}}
    if(!TV.moved){const [x,y]=pos(e);const i=tvNodeAt(x,y);if(i!=null||e.pointerType==="mouse"){TV.sel=i;renderTvSel()}}
    if(!TV.moved&&e.pointerType!=="mouse"){const [x,y]=pos(e);const i=tvNodeAt(x,y);TV.hover=i;tvTip(i,x,y);tvDraw()}};
  cv.addEventListener("pointerup",up);cv.addEventListener("pointercancel",up);
  cv.addEventListener("pointerleave",()=>{TV.hover=null;tvTip(null);tvDraw()});
  window.addEventListener("resize",()=>{if($("tab-trees")&&$("tab-trees").classList.contains("on"))tvDraw()});
}
async function tvEnsure(){
  if(TV.data[TV.kind]) return true;
  $("tvStatus").textContent="Loading tree data…";
  try{const d=await loadScriptOnce(TV.kind==="skill"?"treedata.js":"atlasdata.js",TV.kind==="skill"?"SKILLTREE":"ATLASTREE");TV.data[TV.kind]=d;$("tvStatus").textContent="";return true}
  catch(e){$("tvStatus").textContent=e.message;return false}
}
// the clicked node, in the details panel on the right
function renderTvSel(){
  const el=$("tvSel");if(!el)return;const d=TV.data[TV.kind];const n=d&&TV.sel!=null?d.nodes[TV.sel]:null;
  if(!n){el.innerHTML=`<p class="small muted" style="margin:0">Click a passive to see it here. Scroll to zoom: close up, the tree shows GGG's own art.</p>`;return}
  const sets=tvSets(),s=tvState(n[0],sets);
  const lab=TV.kind==="skill"?{shared:TV.mode==="diff"?"You have it, and so does the guide":"Allocated",add:"In the guide: take it",remove:"Not in the guide: refund it",none:"Not allocated"}[s]:{shared:"Allocated",add:"In your plan",none:"Not allocated"}[s];
  const kindName={s:"Passive",n:"Notable",k:"Keystone",m:"Mastery",j:"Jewel socket",c:"Class start"}[n[3]]||"";
  el.innerHTML=passiveTipHtml(n,lab,TV_COL[s]||"var(--muted)");
}
/* your ascendancy, like the game's ascendancy panel: GGG's circle art, frames and icons (app/ascdata.js) */
let ASC_P=null;const ASCV={hover:null};
function ascName(){const b=TV.mode==="current"&&C?C:G;return b&&b.ascend&&b.ascend!=="None"?b.ascend:null}
function renderAscPanel(){
  const host=$("tvAsc");if(!host)return;const name=ascName();
  if(TV.kind!=="skill"||!name){host.innerHTML="";return}
  if(!window.ASCTREE){host.innerHTML=`<p class="small muted" style="margin:0">Loading your ascendancy…</p>`;if(!ASC_P)ASC_P=loadScriptOnce("ascdata.js","ASCTREE").then(renderAscPanel).catch(()=>{host.innerHTML=""});return}
  const A=ASCTREE,a=A.asc[name];if(!a){host.innerHTML="";return}
  host.innerHTML=`<h4 class="insp-h">${esc(name)}</h4><div class="ascwrap"><canvas id="ascCanvas" width="580" height="580" aria-label="${esc(name)} ascendancy passives"></canvas><div id="ascTip" hidden></div></div>`;
  drawAsc();
  const cv=$("ascCanvas"),tip=$("ascTip");
  const at=e=>{const r=cv.getBoundingClientRect(),k=cv.width/r.width,x=(e.clientX-r.left)*k,y=(e.clientY-r.top)*k;const L=ascLayout();let best=null,bd=1e9;a.nodes.forEach((n,i)=>{const [px,py]=L.p(n);const d=Math.hypot(px-x,py-y);if(d<bd&&d<(n[3]==="n"?34:24))bd=d,best=i});return best};
  cv.onmousemove=e=>{const i=at(e);if(i!==ASCV.hover){ASCV.hover=i;drawAsc()}if(i==null){tip.hidden=true;return}
    const n=a.nodes[i],s=tvState(n[0],tvSets()),lab={shared:"Allocated",add:"In the guide: take it",remove:"Not in the guide: refund it",none:""}[s];
    tip.innerHTML=passiveTipHtml([n[0],0,0,n[3]==="n"?"n":"s",n[4],n[5]],lab,TV_COL[s]);tip.hidden=false;
    const r=cv.getBoundingClientRect(),wr=cv.parentElement.getBoundingClientRect();tip.style.left=Math.min(wr.width-tip.offsetWidth,Math.max(0,e.clientX-wr.left-tip.offsetWidth/2))+"px";tip.style.top=(e.clientY-wr.top+18)+"px"};
  cv.onmouseleave=()=>{ASCV.hover=null;tip.hidden=true;drawAsc()};
}
function ascLayout(){const W=580,k=W/2/700;return {k,p:n=>[W/2+n[1]*k,W/2+n[2]*k]}}
function ascImg(u){let im=TVART.img[u];if(!im){im=new Image();im.decoding="async";im.onload=()=>{TVART.ok[u]=1;drawAsc()};im.onerror=()=>{TVART.ok[u]=-1};im.src=u;TVART.img[u]=im}return TVART.ok[u]===1?im:null}
function drawAsc(){
  const cv=$("ascCanvas");if(!cv||!window.ASCTREE)return;const A=ASCTREE,a=A.asc[ascName()];if(!a)return;
  const ctx=cv.getContext("2d"),W=cv.width,L=ascLayout(),k=L.k/A.z;ctx.clearRect(0,0,W,W);
  const sh=ascImg(A.sheet[0]),sets=tvSets();
  if(sh&&a.art){const [x,y,w,h]=a.art,s=w*k;ctx.drawImage(sh,x,y,w,h,W/2-s/2,W/2-s/2,s,s)}
  else{ctx.fillStyle="#120e0a";ctx.beginPath();ctx.arc(W/2,W/2,W/2-4,0,Math.PI*2);ctx.fill()}
  ctx.lineCap="round";
  a.edges.forEach(e=>{const n1=a.nodes[e[0]],n2=a.nodes[e[1]],s1=tvState(n1[0],sets),s2=tvState(n2[0],sets),on=s1!=="none"&&s2!=="none";
    ctx.strokeStyle=on?(s1===s2?TV_COL[s1]:TV_COL.shared):"rgba(70,60,45,.95)";ctx.lineWidth=on?6:4;ctx.beginPath();
    const [x1,y1]=L.p(n1),[x2,y2]=L.p(n2);
    if(e.length>2){const cx=W/2+e[2]*L.k,cy=W/2+e[3]*L.k,r=e[4]*L.k;const a1=Math.atan2(y1-cy,x1-cx),a2=Math.atan2(y2-cy,x2-cx);let da=a2-a1;while(da>Math.PI)da-=2*Math.PI;while(da<-Math.PI)da+=2*Math.PI;ctx.arc(cx,cy,r,a1,a1+da,da<0)}
    else{ctx.moveTo(x1,y1);ctx.lineTo(x2,y2)}ctx.stroke()});
  a.nodes.forEach((n,i)=>{const [x,y]=L.p(n),s=tvState(n[0],sets),lit=s==="shared"||s==="remove",big=n[3]==="n";
    if(n[3]==="start"){if(sh){const f=A.frames.AscendancyMiddle;if(f){const w=f[2]*k;ctx.drawImage(sh,f[0],f[1],f[2],f[3],x-w/2,y-w/2,w,f[3]*k)}}return}
    const key=(big?"notable":"normal")+(lit?"Active":"Inactive"),isrc=A.iconSheets[key],im=isrc&&ascImg(isrc[0]),c=A.icons[key]&&A.icons[key][n[6]];
    if(im&&c){const w=c[2]*k;ctx.save();ctx.beginPath();ctx.arc(x,y,w/2*.92,0,Math.PI*2);ctx.clip();ctx.drawImage(im,c[0],c[1],c[2],c[3],x-w/2,y-w/2,w,c[3]*k);ctx.restore()}
    else{ctx.fillStyle=lit?"#c9a45c":"#3a3226";ctx.beginPath();ctx.arc(x,y,big?16:11,0,Math.PI*2);ctx.fill()}
    const fr=A.frames["AscendancyFrame"+(big?"Large":"Small")+(lit?"Allocated":"Normal")];
    if(sh&&fr){const w=fr[2]*k;ctx.drawImage(sh,fr[0],fr[1],fr[2],fr[3],x-w/2,y-fr[3]*k/2,w,fr[3]*k)}
    if(s==="add"||s==="remove"){ctx.strokeStyle=TV_COL[s];ctx.lineWidth=4;ctx.beginPath();ctx.arc(x,y,(big?34:24),0,Math.PI*2);ctx.stroke()}
    if(ASCV.hover===i){ctx.strokeStyle="#fff";ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y,(big?36:26),0,Math.PI*2);ctx.stroke()}
  });
}
// Σ: add up what a set of allocated passives gives ("+12% to Fire Resistance" + "+10% to Fire Resistance" = +22%)
function treeTotals(d,ids){
  const sums=new Map();
  d.nodes.forEach(n=>{if(!ids.has(n[0])||n[3]==="m"||n[3]==="c"||n[3]==="j"||!n[5])return;
    stripTags(n[5]).split("\n").forEach(line=>{line=line.trim();if(!line)return;
      const nums=line.match(/\d+(?:\.\d+)?/g)||[];const key=line.replace(/\d+(?:\.\d+)?/g,"#");
      const e=sums.get(key)||{key,vals:nums.map(()=>0),n:0};if(e.vals.length!==nums.length){e.vals=nums.map(()=>0)}
      nums.forEach((v,i)=>e.vals[i]+=+v);e.n++;sums.set(key,e)})});
  return [...sums.values()].map(e=>{let i=0;const text=e.key.replace(/#/g,()=>{const v=e.vals[i++];return String(Math.round(v*10)/10)});return {text,n:e.n,num:e.vals.length>0}}).sort((a,b)=>b.n-a.n||a.text.localeCompare(b.text));
}
function renderTreeSide(){if(typeof drawAsc==="function")setTimeout(drawAsc,0);
  const el=$("tvSide");if(!el) return;const d=TV.data[TV.kind];
  if(TV.kind==="skill"){
    const sets=tvSets();const nm=id=>{const n=d&&d.nodes.find(x=>x[0]===id);return n?n[4]:null};
    const add=[...sets.a].filter(i=>!sets.b.has(i)),rem=[...sets.b].filter(i=>!sets.a.has(i)),shared=[...sets.a].filter(i=>sets.b.has(i)).length;
    const notable=ids=>d?ids.map(id=>d.nodes.find(x=>x[0]===id)).filter(n=>n&&(n[3]==="n"||n[3]==="k")).map(n=>n[4]):[];
    const pts=x=>[...x].filter(id=>{const n=d&&d.nodes.find(y=>y[0]===id);return n&&n[3]!=="m"&&n[3]!=="c"}).length;
    const which=TV.mode==="current"&&sets.b.size?sets.b:sets.a,tot=d?treeTotals(d,which):[];
    el.innerHTML=`<div class="tpoints"><div><span class="k">Guide</span><b class="num">${pts(sets.a)}</b><span class="k">points</span></div>${sets.b.size?`<div><span class="k">You</span><b class="num">${pts(sets.b)}</b><span class="k">points</span></div>`:""}</div>
      <div class="row"><span class="pill gold">${shared} shared</span><span class="pill good">${add.length} to take</span><span class="pill bad">${rem.length} to refund</span></div>
      ${C&&C!==G?"":emptyBox("Import your current character (or sync it from your account) to see what's left to buy.",[["Import current character","importCurrent"]].concat(DESK?[["Sync from account","syncChar"]]:[]))}
      ${notable(add).length?`<p class="small" style="margin:0"><b style="color:var(--good)">Notables to take:</b> ${notable(add).map(esc).join(", ")}</p>`:""}
      ${notable(rem).length?`<p class="small" style="margin:0"><b style="color:var(--bad)">Notables to refund:</b> ${notable(rem).map(esc).join(", ")}</p>`:""}
      ${TV.powerErr?`<p class="small" style="margin:0;color:var(--bad)">${esc(TV.powerErr)}</p>`:""}
      ${TV.power?`<div><b class="small">Best next passives (${{dps:"DPS",life:"life",ehp:"EHP"}[TV.powerM||"dps"]} per point)</b><ol class="ptop">${powerTop(8).map(({p,g})=>{const n=d&&d.nodes.find(x=>x[0]===p.id);return n?`<li><button class="linklike" data-pgo="${p.id}">${esc(n[4])}</button> <span class="num good">+${g.toFixed(1)}%</span> <span class="muted small">${p.dist} point${p.dist>1?"s":""}</span></li>`:""}).join("")||'<li class="muted small">Nothing reachable adds to this.</li>'}</ol></div>`:""}
      ${tot.length?`<details class="ttot"${TV.totOpen?" open":""}><summary><b>Σ What ${which===sets.b&&TV.mode==="current"?"your":"the guide's"} passives add up to</b> <span class="muted small">(${tot.length} lines)</span></summary>
        <input type="search" id="tvTotQ" placeholder="Filter, e.g. life or fire" value="${esc(TV.totQ||"")}" style="width:100%;margin:6px 0">
        <ul class="ttl">${tot.filter(t=>!TV.totQ||t.text.toLowerCase().includes(TV.totQ.toLowerCase())).slice(0,80).map(t=>`<li><span>${esc(t.text)}</span>${t.n>1?`<span class="muted small num">×${t.n}</span>`:""}</li>`).join("")}</ul>
        <p class="note" style="margin:0">Masteries and jewels aren't counted. Ascendancy passives aren't in this tree.</p></details>`:""}`;
    el.querySelectorAll("[data-pgo]").forEach(b=>b.onclick=()=>{const i=d.nodes.findIndex(n=>n[0]===+b.dataset.pgo);if(i<0)return;const n=d.nodes[i],c=$("tvCanvas");TV.scale=Math.max(TV.scale,0.3);TV.ox=c.clientWidth/2-n[1]*TV.scale;TV.oy=c.clientHeight/2-n[2]*TV.scale;TV.sel=i;renderTvSel();tvDraw()});
    const tq=$("tvTotQ");if(tq)tq.oninput=()=>{TV.totQ=tq.value;const p=tq.selectionStart;renderTreeSide();const n=$("tvTotQ");if(n){n.focus();n.setSelectionRange(p,p)}};
    const dt=el.querySelector("details.ttot");if(dt)dt.ontoggle=()=>{TV.totOpen=dt.open};
  } else {
    const sets=tvSets();const counts={};if(d)d.nodes.forEach(n=>{if(sets.a.has(n[0])&&n[3]!=="m")counts[n[8]]=(counts[n[8]]||0)+1});
    el.innerHTML=`<div class="row"><span class="pill gold">${sets.a.size} allocated</span>${TV.planned?`<span class="pill good">${TV.planned.filter(x=>!sets.a.has(x)).length} more in plan</span>`:""}</div>
      <p class="small muted" style="margin:0">${S.atlasHashes&&S.atlasHashes.length?"From your GGG account.":"Click nodes to mark them as taken (your clicks are saved), or read your tree from your account on the Atlas tab."} White rings: your chosen farm's nodes.</p>
      ${Object.keys(counts).length?`<div class="row">${Object.entries(counts).sort((a,b)=>b[1]-a[1]).slice(0,10).map(([k,v])=>`<span class="pill" style="border-color:${MECH_COLORS[k]||"#555"}">${esc(k)} ${v}</span>`).join("")}</div>`:""}
      <label class="f" for="tvPlan">Compare with a plan from GGG's atlas planner (paste its link)<div class="row"><input type="text" id="tvPlan" placeholder="https://www.pathofexile.com/fullscreen-atlas-skill-tree/…" style="flex:1"><button class="btn ghost small" id="tvPlanGo">Show</button>${TV.planned?'<button class="btn ghost small" id="tvPlanClear">Clear</button>':""}</div></label>`;
    $("tvPlanGo").onclick=()=>{try{TV.planned=decodeTreeUrl($("tvPlan").value).nodes;$("tvStatus").textContent="";renderTreeSide();tvDraw()}catch(e){$("tvStatus").textContent=e.message}};
    const pc=$("tvPlanClear");if(pc)pc.onclick=()=>{TV.planned=null;renderTreeSide();tvDraw()};
  }
}
async function renderTrees(){
  const el=$("treesCard");if(!el) return;
  const specs=G?G.specs:[];
  el.innerHTML=`<div class="row" style="justify-content:space-between"><div class="seg" id="tvKind"><button aria-pressed="${TV.kind==="skill"}" data-v="skill">Skill tree</button><button aria-pressed="${TV.kind==="atlas"}" data-v="atlas">Atlas tree</button></div>
      <div class="row">${TV.kind==="skill"?`${specs.length>1?`<select id="tvStage" aria-label="Guide stage">${specs.map((s,i)=>`<option value="${i+1}"${(TV.stage||G.activeSpec)===i+1?" selected":""}>${esc(s.title)}</option>`).join("")}</select>`:""}<div class="seg" id="tvMode"><button aria-pressed="${TV.mode==="diff"}" data-v="diff">Compare</button><button aria-pressed="${TV.mode==="goal"}" data-v="goal">Guide</button><button aria-pressed="${TV.mode==="current"}" data-v="current">Mine</button></div>`:""}
      <input type="text" id="tvSearch" placeholder="Search nodes" value="${esc(TV.search)}" style="width:150px"><button class="btn ghost small" id="tvFitBtn">Fit</button>${TV.kind==="skill"&&typeof DESK!=="undefined"&&DESK&&DESK.pobPower?`<button class="btn ghost small" id="tvPowerBtn" title="Path of Building tries each reachable notable and keystone and colours it by what it adds">${TV.powerBusy?"Calculating…":TV.power?"Node power: on":"Node power"}</button>${TV.power?`<select id="tvPowerM" aria-label="Node power shows"><option value="dps"${TV.powerM==="dps"?" selected":""}>DPS</option><option value="life"${TV.powerM==="life"?" selected":""}>Life</option><option value="ehp"${TV.powerM==="ehp"?" selected":""}>EHP</option></select>`:""}`:""}</div></div>
    <div id="tvWrap" style="position:relative;height:max(420px,calc(100vh - 250px));border:1px solid var(--line);border-radius:6px;background:#0b0a08;overflow:hidden;touch-action:none">
      <canvas id="tvCanvas" style="width:100%;height:100%;display:block;cursor:grab" aria-label="${TV.kind==="skill"?"Passive skill tree":"Atlas passive tree"}"></canvas>
      <div id="tvTip" hidden style="position:absolute;max-width:340px;pointer-events:none;z-index:2"></div>
      <div class="small" style="position:absolute;left:8px;bottom:6px;display:flex;gap:10px;color:var(--muted)">${TV.kind==="skill"?'<span style="color:#c9a45c">● shared</span><span style="color:var(--good)">● to take</span><span style="color:var(--bad)">● to refund</span>':'<span style="color:#c9a45c">● allocated</span><span style="color:var(--good)">● in plan</span><span>colours: mechanic</span>'}</div>
    </div>
    <p class="small muted" id="tvStatus" role="status" style="margin:0"></p>
    <p class="note" style="margin:0">Drag to move, scroll or pinch to zoom, hover (or tap) a node for details. Tree data: GGG's 3.30 export.</p>`;
  const ins=$("inspTrees");if(ins)ins.innerHTML=`<div class="insp"><div id="tvSel" style="display:grid;gap:6px"></div><div id="tvAsc"></div><h4 class="insp-h">${TV.kind==="skill"?"Compared with the guide":"Your atlas"}</h4><div id="tvSide" style="display:grid;gap:6px"></div></div>`;
  renderTvSel();renderAscPanel();
  $("tvKind").onclick=async e=>{const v=e.target.dataset.v;if(v&&v!==TV.kind){TV.kind=v;TV.search="";await renderTrees()}};
  const md=$("tvMode");if(md)md.onclick=e=>{const v=e.target.dataset.v;if(v){TV.mode=v;md.querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",b.dataset.v===v));tvDraw();renderTreeSide()}};
  const sg=$("tvStage");if(sg)sg.onchange=()=>{TV.stage=+sg.value;tvDraw();renderTreeSide()};
  $("tvSearch").oninput=e=>{TV.search=e.target.value;tvDraw()};
  $("tvFitBtn").onclick=()=>{tvFit();tvDraw()};
  {const pb=$("tvPowerBtn");if(pb)pb.onclick=()=>{if(TV.power&&!TV.powerBusy){TV.power=null;renderTrees();return}loadPower()};
   const pm=$("tvPowerM");if(pm)pm.onchange=()=>{TV.powerM=pm.value;renderTreeSide();tvDraw()}}
  tvBind();
  if(await tvEnsure()){
    if(!TV.fitted[TV.kind]){const sets=tvSets();const ids=TV.kind==="skill"?new Set([...sets.a,...sets.b]):sets.a;if(ids.size)tvFocus(ids);else tvFit();TV.fitted[TV.kind]=true}
    renderTreeSide();tvDraw();
  }
}

/* ---------- atlas map completion (from your game log) ---------- */
const normMap=s=>String(s||"").toLowerCase().replace(/ map$/,"").replace(/[^a-z]/g,"");
let MAP_POOL=(S.mapPool||[]);
async function refreshMapPool(force){
  if(!DESK) return;
  if(!force&&S.mapPool&&S.mapPool.length&&Date.now()-(S.mapPoolAt||0)<86400e3){MAP_POOL=S.mapPool;return}
  try{const lg=await ninjaLeagueId();const r=await DESK.http({url:`https://poe.ninja/poe1/api/economy/stash/current/item/overview?league=${encodeURIComponent(lg)}&type=Map`,cacheMs:6*3600e3});
    const seen={};((r.data&&r.data.lines)||[]).forEach(l=>{const nm=String(l.baseType||l.name||"").replace(/ Map$/,"").replace(/ \(Tier \d+\)$/,"");const k=normMap(nm);if(!k||seen[k])return;seen[k]={key:k,name:nm,tier:l.mapTier||null}});
    const pool=Object.values(seen).sort((a,b)=>(a.tier||99)-(b.tier||99)||a.name.localeCompare(b.name));
    if(pool.length>20){S.mapPool=pool;S.mapPoolAt=Date.now();MAP_POOL=pool;save();renderMapCompletion()}
  }catch(e){}
}
function markMapDone(id,t){const k=normMap(mapNameFromId(id));if(!k)return false;S.mapsDone=S.mapsDone||{};if(S.mapsDone[k])return false;S.mapsDone[k]=t||Date.now();return !MAP_POOL.length||MAP_POOL.some(m=>m.key===k)}
function renderMapCompletion(){
  const el=$("mapsCompletion");if(!el) return;
  const done=S.mapsDone||{};const total=MAP_POOL.length,n=total?MAP_POOL.filter(m=>done[m.key]).length:Object.keys(done).length;
  const left=MAP_POOL.filter(m=>!done[m.key]);
  const byTier={};left.forEach(m=>{const t=m.tier||"?";(byTier[t]=byTier[t]||[]).push(m)});
  el.innerHTML=`<div class="row" style="justify-content:space-between"><h2>Atlas map completion</h2><span class="pill ${total&&n===total?"good":"gold"}">${total?`${n}/${total} maps`:`${n} maps run`}</span></div>
    ${total?`<div class="meter"><i style="width:${Math.round(n/total*100)}%"></i></div>`:`<p class="small muted" style="margin:0">${DESK?"Loading this league's map list from poe.ninja…":"The full map list loads from poe.ninja in the desktop app."}</p>`}
    <p class="small muted" style="margin:0">Maps you've run, read from your game log${DESK?" (live)":" (upload Client.txt under Play → Session)"}. Each new map you complete adds to your atlas bonus; the in-game atlas is the final word on bonus objectives.</p>
    ${total&&left.length?`<details class="small"><summary style="cursor:pointer">Still to run (${left.length})</summary><div style="display:grid;gap:4px;margin-top:6px">${Object.entries(byTier).map(([t,ms])=>`<div><b>${t==="?"?"Other":"Tier "+t}:</b> ${ms.map(m=>esc(m.name)).join(", ")}</div>`).join("")}</div></details>`:total?'<p class="small" style="margin:0">Every map done. Nice.</p>':""}
    ${total?`<details class="small"><summary style="cursor:pointer">Mark maps by hand</summary><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:2px;margin-top:6px;max-height:220px;overflow:auto">${MAP_POOL.slice().sort((a,b)=>a.name.localeCompare(b.name)).map(m=>`<label class="row"><input type="checkbox" data-mapd="${esc(m.key)}"${done[m.key]?" checked":""}> ${esc(m.name)}${m.tier?` <span class="muted">T${m.tier}</span>`:""}</label>`).join("")}</div></details>`:Object.keys(done).length?`<p class="small muted" style="margin:0">Run so far: ${Object.keys(done).map(esc).join(", ")}</p>`:""}`;
  el.querySelectorAll("[data-mapd]").forEach(c=>c.onchange=()=>{S.mapsDone=S.mapsDone||{};if(c.checked)S.mapsDone[c.dataset.mapd]=Date.now();else delete S.mapsDone[c.dataset.mapd];save();renderMapCompletion()});
}

/* ---------- pinnacle boss checklist ---------- */
const BOSSES=[
  {id:"exarch",name:"The Searing Exarch",tier:1},{id:"eater",name:"The Eater of Worlds",tier:1},{id:"shaper",name:"The Shaper",tier:1},{id:"elder",name:"The Elder",tier:1},
  {id:"maven",name:"The Maven",tier:2},{id:"uelder",name:"Uber Elder",tier:2},{id:"sirus",name:"Sirus, Awakener of Worlds",tier:2},
  {id:"uexarch",name:"Uber Searing Exarch",tier:3},{id:"ueater",name:"Uber Eater of Worlds",tier:3},{id:"ushaper",name:"Uber Shaper",tier:3},{id:"uuelder",name:"Uber Uber Elder",tier:3},{id:"umaven",name:"Uber Maven",tier:3},{id:"usirus",name:"Uber Sirus",tier:3},{id:"uatziri",name:"Uber Atziri (Temple: Cradle of Creation)",tier:3}];
const BOSS_REQ={1:{dps:2e6,pool:5000},2:{dps:4e6,pool:6000},3:{dps:2e7,pool:7500,ehp:60000}};
function bossReady(t,b){
  const r=BOSS_REQ[b.tier];const res=t.res;const capped=["fire","cold","lightning"].every(k=>res[k]==null||res[k]>=75);
  const checks=[["DPS",t.dps>=r.dps,`${fmt(t.dps)} / ${fmt(r.dps)}`],["Life + ES",t.pool>=r.pool,`${fmt(t.pool)} / ${fmt(r.pool)}`],["Resists capped",capped,capped?"yes":"no"]];
  if(r.ehp) checks.push(["Effective HP",t.ehp>=r.ehp,`${fmt(t.ehp)} / ${fmt(r.ehp)}`]);
  if(b.tier>=2) checks.push(["Chaos res ≥ 0",(res.chaos??-60)>=0,`${res.chaos??"?"}%`]);
  return checks;
}
function renderBosses(){
  const el=$("mapsBosses");if(!el) return;
  S.bosses=S.bosses||{};S.bossNotes=S.bossNotes||{};
  el.innerHTML=`<h2>Pinnacle bosses</h2>
    <p class="small muted" style="margin:0">Readiness uses your current character's numbers against rules of thumb. Write your own notes for each fight.</p>
    <div style="display:grid;gap:6px">${BOSSES.map(b=>{const ch=bossReady(T,b);const ok=ch.every(c=>c[1]);return `<details class="sg"><summary class="row" style="justify-content:space-between;cursor:pointer"><span class="row"><input type="checkbox" data-boss="${b.id}"${S.bosses[b.id]?" checked":""} aria-label="Killed ${esc(b.name)}"> <b${S.bosses[b.id]?' style="color:var(--good)"':""}>${esc(b.name)}</b></span><span class="pill ${S.bosses[b.id]?"good":ok?"good":"warn"}">${S.bosses[b.id]?"Killed":ok?"Ready":"Not yet"}</span></summary>
      <div class="row small" style="margin-top:6px">${ch.map(c=>`<span class="pill ${c[1]?"good":"bad"}">${c[0]}: ${esc(c[2])}</span>`).join("")}</div>
      <textarea data-bnote="${b.id}" placeholder="Your notes: phases, what killed you, flasks to use…" style="min-height:60px;margin-top:6px">${esc(S.bossNotes[b.id]||"")}</textarea></details>`}).join("")}</div>`;
  el.querySelectorAll("[data-boss]").forEach(c=>{c.onclick=e=>e.stopPropagation();c.onchange=()=>{S.bosses[c.dataset.boss]=c.checked;save();renderBosses()}});
  el.querySelectorAll("[data-bnote]").forEach(t=>t.onchange=()=>{S.bossNotes[t.dataset.bnote]=t.value;save()});
}

/* ---------- cost to finish the build (desktop) ---------- */
let STATIDX=null;
async function tradeStatIndex(){if(STATIDX)return STATIDX;const r=await DESK.http({url:"https://www.pathofexile.com/api/trade/data/stats",cacheMs:24*3600e3});STATIDX=new Map();((r.data&&r.data.result)||[]).forEach(g=>(g.entries||[]).forEach(e=>{const k=(e.type||g.id)+"|"+e.text.toLowerCase();if(!STATIDX.has(k))STATIDX.set(k,e.id)}));return STATIDX}
async function priceRareOnTrade(item,slot,P){
  const idx=await tradeStatIndex();const league=S.league||(LIVE.cfg&&LIVE.cfg.league);
  const local=/Weapon|Body|Helmet|Gloves|Boots/.test(slot);
  const filters=item.mods.filter(m=>!m.crafted).map(m=>({m,p:modWant(m.text).prio})).filter(x=>x.p>=(/Weapon/.test(slot)?3:4)).slice(0,4).map(x=>{const t=x.m.text.toLowerCase().replace(/\d+(\.\d+)?/g,"#");const id=(local&&idx.get("explicit|"+t+" (local)"))||idx.get("explicit|"+t);const v=valOf(x.m.text);return id?{id,value:v!=null&&v>=5?{min:Math.floor(v*0.8)}:{},disabled:false}:null}).filter(Boolean);
  if(!filters.length) return null;
  const s=await DESK.http({url:`https://www.pathofexile.com/api/trade/search/${encodeURIComponent(league)}`,method:"POST",body:{query:{status:{option:"online"},type:item.base,stats:[{type:"and",filters}],filters:{type_filters:{filters:{rarity:{option:"nonunique"}}}}},sort:{price:"asc"}}});
  if(s.status===429) throw new Error(`Trade site busy: try again in ${s.retryAfter||30}s.`);
  const ids=(s.data&&s.data.result||[]).slice(0,5);if(!ids.length) return {none:true};
  const f=await DESK.http({url:`https://www.pathofexile.com/api/trade/fetch/${ids.join(",")}?query=${s.data.id}`});
  const rate=c=>c==="chaos"?1:c==="divine"?P.div:c==="exalted"?P.cur["Exalted Orb"]:null;
  const vals=((f.data&&f.data.result)||[]).map(x=>x&&x.listing&&x.listing.price).filter(Boolean).map(p=>rate(p.currency)!=null?p.amount*rate(p.currency):null).filter(v=>v!=null).sort((a,b)=>a-b);
  return vals.length?{chaos:vals[Math.floor(vals.length/2)],url:`https://www.pathofexile.com/trade/search/${encodeURIComponent(league)}/${s.data.id}`}:{none:true};
}
async function computeCost(withRares){
  if(!DESK||!C||!G) return;
  S.cost={busy:true,rows:[]};renderCost();
  try{
    const P=await ninjaPrices(false);const r=compareAll();const rows=[];
    r.items.filter(x=>x.status!=="done"&&!/Flask/.test(x.slot)).forEach(x=>{
      if(x.item.rarity==="UNIQUE"){const l=P.items[x.item.name];const v=l?Math.min(...l.filter(y=>!(y.links>=5)||y.links===(x.item.links||0)).map(y=>y.chaosValue).filter(v=>v!=null)):null;rows.push({kind:"Unique",name:x.item.name,slot:x.slot,chaos:isFinite(v)?v:null})}
      else rows.push({kind:"Rare",name:x.item.base,slot:x.slot,chaos:null,item:x.item,pending:true});
    });
    r.gems.filter(x=>x.st==="missing").forEach(x=>{const l=P.items[x.g.name]||P.items[x.g.name+" Support"];let v=null;if(l){const ok=l.filter(y=>!y.corrupted);v=Math.min(...(ok.length?ok:l).map(y=>y.chaosValue).filter(v=>v!=null))}rows.push({kind:"Gem",name:x.g.name,chaos:isFinite(v)?v:(v==null&&!/^Awakened|^Vaal/.test(x.g.name)?1:null)})});
    S.cost={busy:!!withRares,rows,at:Date.now(),div:P.div};renderCost();
    if(withRares){for(const row of rows.filter(x=>x.pending)){row.status="Searching…";renderCost();try{const pr=await priceRareOnTrade(row.item,row.slot,P);row.chaos=pr&&pr.chaos||null;row.url=pr&&pr.url;row.status=pr&&pr.none?"No matches":""}catch(e){row.status=e.message;break}row.pending=false;await new Promise(r=>setTimeout(r,2500))}}
  }finally{if(S.cost){S.cost.busy=false;S.cost.rows.forEach(r=>{delete r.item});save()}renderCost()}
}
function renderCost(){
  const el=$("progCost");if(!el) return;
  if(!DESK){el.innerHTML=`<h2>Cost to finish</h2><p class="small muted" style="margin:0">Available in the desktop app (it needs live prices).</p>`;return}
  const c=S.cost;const tot=c?c.rows.reduce((a,r)=>a+(r.chaos||0),0):0;const unknown=c?c.rows.filter(r=>r.chaos==null).length:0;
  el.innerHTML=`<div class="row" style="justify-content:space-between"><h2>Cost to finish</h2>${c&&c.rows.length?`<span class="big num" style="font-size:1.6rem">${c.div?(tot/c.div).toFixed(1)+" div":fmt(tot)+"c"}</span>`:""}</div>
    <div class="row"><button class="btn" id="costGo"${c&&c.busy?" disabled":""}>Uniques & gems</button><button class="btn ghost" id="costRares"${c&&c.busy?" disabled":""}>Include rares (trade site, slow)</button></div>
    ${!C||C===G?'<p class="small muted" style="margin:0">Import or sync your current character first.</p>':""}
    ${c&&c.rows.length?`<div class="tw"><table><thead><tr><th>Item</th><th>Type</th><th>Price</th></tr></thead><tbody>${c.rows.slice().sort((a,b)=>(a.chaos??1e12)-(b.chaos??1e12)).map(r=>`<tr><td>${esc(r.name)}${r.slot?` <span class="muted">· ${esc(r.slot)}</span>`:""}</td><td>${r.kind}</td><td class="num">${r.chaos!=null?(r.url?`<a href="${esc(r.url)}" target="_blank" rel="noopener">${fmt(r.chaos)}c</a>`:fmt(r.chaos)+"c"):esc(r.status||"–")}</td></tr>`).join("")}</tbody></table></div><p class="small muted" style="margin:0">Cheapest first.${unknown?` ${unknown} item${unknown>1?"s":""} without a price yet.`:""} Rare prices are the median of the 5 cheapest listings with the guide's key mods at 80% of its rolls.</p>`:c&&!c.busy?'<p class="small" style="margin:0">Nothing left to buy. Your character matches the goal.</p>':""}`;
  $("costGo").onclick=()=>computeCost(false);$("costRares").onclick=()=>computeCost(true);
}

/* ---------- backups (desktop) ---------- */
function dumpData(){const o={};try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k.startsWith("ec330."))o[k]=localStorage.getItem(k)}}catch(e){}return {app:"Exile Companion",v:1,at:Date.now(),data:o}}
async function restoreData(json){const p=typeof json==="string"?JSON.parse(json):json;if(!p||p.app!=="Exile Companion"||!p.data)throw new Error("That file isn't an Exile Companion backup.");Object.entries(p.data).forEach(([k,v])=>{try{localStorage.setItem(k,v)}catch(e){}});location.reload()}
function renderBackup(){
  const el=$("deskBackup");if(!el||!DESK||!DESK.backupSave) return;
  el.innerHTML=`<h2>Backup & restore</h2>
    <p class="small" style="margin:0">Everything the app knows (builds, progress, map log, net worth history, settings in the app) in one file. Your POESESSID and GGG sign-in are never included.</p>
    <div class="row"><button class="btn" id="bkSave">Save a backup…</button><button class="btn ghost" id="bkLoad">Restore from file…</button><span class="small" id="bkMsg" role="status"></span></div>
    <p class="small muted" style="margin:0">The app also keeps a daily automatic backup (last 7 days) in its data folder. ${LIVE.lastAutoBackup?`Last: ${esc(LIVE.lastAutoBackup)}`:""}</p>`;
  $("bkSave").onclick=async()=>{const r=await DESK.backupSave(JSON.stringify(dumpData()));$("bkMsg").textContent=r&&r.ok?`Saved to ${r.data}`:r&&r.error||"Cancelled"};
  $("bkLoad").onclick=async()=>{const r=await DESK.backupOpen();if(!r||!r.ok){$("bkMsg").textContent=r&&r.error||"Cancelled";return}try{await restoreData(r.data)}catch(e){$("bkMsg").textContent=e.message}};
}
async function autoBackup(){if(!DESK||!DESK.backupAuto)return;const r=await DESK.backupAuto(JSON.stringify(dumpData()));if(r&&r.ok){LIVE.lastAutoBackup=r.data;renderBackup()}}

/* ---------- cheat sheets (desktop) ---------- */
/* automatic cheat sheets: a sheet opens by itself in the zones you choose, and closes when you leave */
const CHEAT_TRIGGERS=[
  ["lab","The Labyrinth",(id,n)=>/^Labyrinth/i.test(id)||/Aspirants'? Plaza|Labyrinth/i.test(n)],
  ["heist","Heist contracts and blueprints",(id,n)=>/^Heist/i.test(id)&&!/Hub/i.test(id)&&!/Rogue Harbour/i.test(n)],
  ["delve","Delve (Azurite Mine)",(id,n)=>/^Delve/i.test(id)||/Azurite Mine/i.test(n)],
  ["sanctum","The Forbidden Sanctum",(id,n)=>/Sanctum/i.test(id)||/Sanctum/i.test(n)],
  ["simulacrum","Simulacrum",(id,n)=>/^Affliction/i.test(id)||/Simulacrum/i.test(n)],
  ["maps","Any map",id=>isMapId(id)],
  ["hideout","Your hideout",(id,n)=>/Hideout/i.test(id)||/Hideout/i.test(n)],
  ["custom","Zone name contains…",(id,n,text)=>!!text&&(String(n||"").toLowerCase().includes(text.toLowerCase())||String(id||"").toLowerCase().includes(text.toLowerCase()))],
];
function cheatRuleFor(id,name,rules){
  for(const r of rules||[]){const t=CHEAT_TRIGGERS.find(x=>x[0]===r.on);if(t&&r.file&&t[2](String(id||""),String(name||""),r.text))return r}
  return null;
}
let CHEAT_AUTO=null;
function cheatAutoCheck(id,name){
  if(!DESK||!DESK.cheatShow)return;const rules=S.cheatAuto||[];if(!rules.length&&!CHEAT_AUTO)return;
  const r=cheatRuleFor(id,name,rules);
  if(r){if(!CHEAT_AUTO||CHEAT_AUTO.file!==r.file){DESK.cheatShow(r.file);CHEAT_AUTO=r}}
  else if(CHEAT_AUTO&&S.cheatAutoHide!==false){DESK.cheatHide();CHEAT_AUTO=null}
}
async function renderCheats(){
  const el=$("deskCheats");if(!el||!DESK||!DESK.cheatList) return;
  const list=await DESK.cheatList();const c=LIVE.cfg||{};
  el.innerHTML=`<h2>Cheat sheets</h2>
    <p class="small" style="margin:0">Add your own images (a Betrayal board, boss notes, a map of the Lab). Press <b>${esc(keyName(c.cheatHotkey||"Ctrl+Shift+H"))}</b> in game to show the first one, press again for the next, and once more after the last to hide them.</p>
    <div class="row"><button class="btn" id="chAdd">Add images…</button></div>
    ${list.length?`<ul class="clean small">${list.map(x=>`<li class="row" style="justify-content:space-between"><span>${esc(x)}</span><button class="btn ghost small" data-chdel="${esc(x)}">Remove</button></li>`).join("")}</ul>`:emptyBox("No cheat sheets yet. Add images with the button above.")}`;
  {const box=document.createElement("div");box.className="col";box.style.gap="6px";const rules=S.cheatAuto||(S.cheatAuto=[]);
    box.innerHTML=`<h3>Open automatically</h3>${list.length?`<p class="small muted" style="margin:0">Pick a sheet for a kind of zone; it opens when you enter one${S.cheatAutoHide!==false?" and closes when you leave":""}. The first matching rule wins.</p>
      ${rules.map((r,i)=>`<div class="row small" style="flex-wrap:nowrap"><select data-cr="${i}" aria-label="When">${CHEAT_TRIGGERS.map(t=>`<option value="${t[0]}"${r.on===t[0]?" selected":""}>${esc(t[1])}</option>`).join("")}</select>
        ${r.on==="custom"?`<input data-crt="${i}" value="${esc(r.text||"")}" placeholder="e.g. Trialmaster" aria-label="Zone name contains" style="width:130px">`:""}
        <select data-crf="${i}" aria-label="Show this sheet" style="flex:1;min-width:0">${list.map(f=>`<option${r.file===f?" selected":""}>${esc(f)}</option>`).join("")}</select>
        <button class="btn ghost small" data-crx="${i}" aria-label="Remove rule">×</button></div>`).join("")}
      <div class="row"><button class="btn ghost small" id="crAdd">＋ Add a rule</button><label class="row small"><input type="checkbox" id="crHide"${S.cheatAutoHide!==false?" checked":""}> Close it when I leave</label></div>`
      :`<p class="small muted" style="margin:0">Add an image first, then choose where it opens by itself (Lab, Heist, Delve, maps…).</p>`}`;
    el.appendChild(box);
    const redo=()=>{save();renderCheats()};
    const ad=$("crAdd");if(ad)ad.onclick=()=>{rules.push({on:"lab",file:list[0]});redo()};
    const hd=$("crHide");if(hd)hd.onchange=e=>{S.cheatAutoHide=e.target.checked;redo()};
    box.querySelectorAll("[data-cr]").forEach(s=>s.onchange=()=>{rules[+s.dataset.cr].on=s.value;redo()});
    box.querySelectorAll("[data-crt]").forEach(s=>s.onchange=()=>{rules[+s.dataset.crt].text=s.value.trim().slice(0,60);save()});
    box.querySelectorAll("[data-crf]").forEach(s=>s.onchange=()=>{rules[+s.dataset.crf].file=s.value;save()});
    box.querySelectorAll("[data-crx]").forEach(b=>b.onclick=()=>{const i=+b.dataset.crx,x=rules.splice(i,1)[0];redo();toast("Rule removed.",()=>{rules.splice(i,0,x);redo()})});}
  $("chAdd").onclick=async()=>{await DESK.cheatAdd();renderCheats()};
  el.querySelectorAll("[data-chdel]").forEach(b=>b.onclick=async()=>{const n=b.dataset.chdel;await DESK.cheatRemove(n);renderCheats();toast(`Removed cheat sheet "${n}".`,async()=>{if(DESK.cheatRestore)await DESK.cheatRestore(n);renderCheats()})});
}

/* ---------- leveling tree stages: which of your guide's trees fits your level, and what the next one adds ---------- */
const ACT_LVL={1:1,2:13,3:23,4:33,5:42,6:46,7:52,8:57,9:62,10:65};
function stageLevel(title){const t=String(title||"");let m;
  if((m=t.match(/\bact\s*(\d{1,2})/i)))return ACT_LVL[+m[1]]||0;
  if((m=t.match(/(\d{1,3})/)))return +m[1];return 0}
function treeStage(){
  const B=G;if(!B||!B.specs||B.specs.length<2||typeof TREE==="undefined")return null;
  const lvl=(S.logInfo&&S.logInfo.level)||(C&&C.level)||1;
  const sp=B.specs.map((s,i)=>({i,title:s.title,ids:(s.ids||[]).map(String),lv:stageLevel(s.title)}));
  const now=sp.filter(s=>s.lv&&s.lv<=lvl).pop()||sp[0],next=sp[sp.indexOf(now)+1]||null;
  const names=id=>{const n=TREE.n&&TREE.n[id];return n&&n[0]?n[0]:null};
  const have=new Set(now.ids);
  const add=next?next.ids.filter(id=>!have.has(id)):[];
  const take=[...new Set(add.map(names).filter(Boolean))];
  return {level:lvl,now:now.title,next:next?{title:next.title,lv:next.lv}:null,take:take.slice(0,10),more:Math.max(0,take.length-10),points:add.length};
}
/* ---------- overlay pages ---------- */
function overlayPages(){
  const pages={};
  try{
    pages.tree=treeStage();
    if(C&&C!==G){
      const r=compareAll();
      pages.build={pct:r.overall,bars:r.scores,steps:nextSteps(r).slice(0,4).map(s=>s.t),res:TC.res,dps:[TC.dps,TG.dps],pool:[TC.pool,TG.pool],cost:S.cost&&S.cost.rows&&S.cost.div?S.cost.rows.reduce((a,x)=>a+(x.chaos||0),0)/S.cost.div:null};
      pages.gear=r.items.filter(x=>!/Flask/.test(x.slot)).map(x=>({slot:x.slot,status:x.status,goal:x.item.name,now:x.cItem?x.cItem.name:null,ok:x.ok,total:x.total}));
    }
    const strat=withBuild(liveB(),()=>STRATS.find(x=>x.id===S.strat)||primaryStrat());
    const mech=STRAT_MECH[strat.id];const have=new Set([...(S.atlasHashes||[]).map(String),...Object.entries(S.atlasManual||{}).filter(([,v])=>v).map(([k])=>k)]);
    const done=S.mapsDone||{};
    pages.atlas={done:MAP_POOL.length?MAP_POOL.filter(m=>done[m.key]).length:Object.keys(done).length,total:MAP_POOL.length||0,strat:strat.name,threads:Object.entries(strat.threads),next:mech?atlasNodesFor(mech).filter(n=>!have.has(String(n.id))).slice(0,4).map(n=>n.name):[],bosses:BOSSES.filter(b=>!S.bosses||!S.bosses[b.id]).slice(0,3).map(b=>b.name)};
    const maps=S.session.maps,timed=maps.filter(m=>m.dur),ms=timed.reduce((a,m)=>a+m.dur,0),profit=maps.reduce((a,m)=>a+(+m.profit||0),0);
    const live=makeRecap();
    const gemRx=typeof buildGemSearches==="function"?buildGemSearches():[];
    pages.tools={searches:[...((S.trade&&S.trade.saved)||[]).map(x=>({name:x.name,text:x.text})),
      ...((S.searchSets&&S.searchSets.gwennen)||[]),
      ...gemRx.map((x,i)=>({name:`Build gems${gemRx.length>1?` (${i+1}/${gemRx.length})`:""}`,text:x})),
      ...(typeof LEVEL_RX!=="undefined"?LEVEL_RX.map(([l,x])=>({name:l,text:x})):[]),
      {name:"Chaos recipe pieces",text:'"rarity: rare" "item level: (6\\d|7[0-4])"'},{name:"Regal recipe pieces",text:'"rarity: rare" "item level: (7[5-9]|8\\d)"'},{name:"Unidentified rares",text:'"rarity: rare" unidentified'}].slice(0,24)};
    // vendor recipe status from your last stash snapshot (PoE 1)
    if(typeof recipeSets==="function"&&typeof ACCT!=="undefined"&&(ACCT.stashItems||[]).length&&!(typeof isP2==="function"&&isP2())){try{const its=(ACCT.stashItems||[]).filter(k=>k.raw&&k.raw.frameType===2).map(k=>({slot:recipeSlot(k.raw),ilvl:k.raw.ilvl||0,unid:k.raw.identified===false,tab:k.tab}));const rr=recipeSets(its);pages.recipe={chaos:rr.chaos.length,regal:rr.regal.length,missing:rr.missing.slice(0,3)}}catch(e){}}
    pages.session={goal:goalState(),maps:maps.length,mapMs:ms,div:ms>60000&&profit?profit/(ms/3.6e6)/S.divine:null,profit,net:S.netLatest&&S.netLatest.div?S.netLatest.total/S.netLatest.div:null,sales:(S.sales||[]).filter(x=>Date.now()-x.t<86400e3).reduce((a,x)=>a+(x.chaos||0),0),recap:live?recapLine(live):null};
    pages.trades={alerts:Object.values(S.watch||{}).filter(w=>w.last!=null&&w.last<=w.target).map(w=>`${w.name}: ${fmt(w.last)}c (≤ ${fmt(w.target)}c)`),sold:(typeof allTrades==="function"?allTrades(typeof curGame==="function"?curGame():"poe1").filter(x=>x.kind==="sold").slice(0,3).map(x=>`${x.item}: ${x.amount} ${x.currency}`):[]),today:(typeof tradeTotals==="function"?(()=>{const T=tradeTotals(Date.now()-864e5,typeof curGame==="function"?curGame():"poe1");return T.n?`${T.ns} sold · ${T.nb} bought · net ${fmt(T.net)}c`:""})():"")};
  }catch(e){console.error(e)}
  return pages;
}


/* ================= GAME-DATA ROUND: chat readouts, trends, wiki, div cards, patch alerts, links ================= */
/* ---------- /passives, /deaths, /played readouts ---------- */
const PT_QUESTS=["The Dweller of the Deep","The Marooned Mariner","The Way Forward","Deal with the Bandits","Victario's Secrets","Piety's Pets","An Indomitable Spirit","In Service to Science","Kitava's Torments","The Father of War","The Puppet Mistress","The Cloven One","The Master of a Million Faces","Queen of Despair","Kishara's Star","Love is Dead","The Gemling Legion","Reflection of Terror","Queen of the Sands","The Ruler of Highgate","Vilenta's Vengeance","An End to Hunger"];
const PT_STEP=(()=>{const m={};PT_QUESTS.forEach(q=>{CAMPAIGN.forEach(c=>c.steps.forEach((s,i)=>{if(s.k==="pt"&&s.t.toLowerCase().includes(q.toLowerCase().replace(/^the /,"")))m[q]=c.act+"-"+i}))});return m})();
function onSystemLine(text,t){
  let changed=false,m;
  const low=text.toLowerCase();
  PT_QUESTS.forEach(q=>{if(low.includes(q.toLowerCase())&&PT_STEP[q]){S.camp=S.camp||{};if(!S.camp[PT_STEP[q]]){S.camp[PT_STEP[q]]=true;changed=true}}});
  if((m=text.match(/died (\d+) times?/i))||(m=text.match(/(\d+) deaths?\b/i))){S.gameDeaths={n:+m[1],t};changed=true}
  if((m=text.match(/played for (.+?)\.?$/i))&&/second|minute|hour|day/i.test(m[1])){const u={day:86400,hour:3600,minute:60,second:1};let s=0;m[1].replace(/(\d+)\s*(day|hour|minute|second)s?/gi,(x,n,k)=>{s+=+n*u[k.toLowerCase()]});if(s){S.played={s,t};changed=true}}
  if((m=text.match(/(\d+)\s+(?:total\s+)?passive skill points? from quests/i))){S.questPoints={n:+m[1],t};changed=true}
  return changed;
}
function renderChatReadouts(){
  const el=$("campReadouts");if(!el) return;
  const done=PT_QUESTS.filter(q=>PT_STEP[q]&&(S.camp||{})[PT_STEP[q]]).length;
  const d=S.played?S.played.s:0;
  el.innerHTML=`<h2>From the game's chat commands</h2>
    <p class="small" style="margin:0">Type these in game chat and the answers land here${DESK?" automatically":" after you upload Client.txt"}:</p>
    <div class="stats">
      <div class="stat"><div class="k">/passives</div><div class="v num">${done}/${PT_QUESTS.length}</div><div class="small muted">skill-point quests</div></div>
      <div class="stat"><div class="k">/deaths</div><div class="v num">${S.gameDeaths?S.gameDeaths.n:"–"}</div><div class="small muted">${S.gameDeaths?new Date(S.gameDeaths.t).toLocaleDateString():"not read yet"}</div></div>
      <div class="stat"><div class="k">/played</div><div class="v num">${d?`${Math.floor(d/86400)?Math.floor(d/86400)+"d ":""}${Math.floor(d/3600)%24}h ${Math.floor(d/60)%60}m`:"–"}</div><div class="small muted">${S.played?new Date(S.played.t).toLocaleDateString():"not read yet"}</div></div>
    </div>
    ${done<PT_QUESTS.length?`<details class="small"><summary style="cursor:pointer">Skill-point quests not yet seen (${PT_QUESTS.length-done})</summary><p style="margin:6px 0 0">${PT_QUESTS.filter(q=>!(PT_STEP[q]&&(S.camp||{})[PT_STEP[q]])).map(esc).join(" · ")}</p></details>`:""}
    <p class="note" style="margin:0">Quests named in the /passives answer are ticked off on your act checklists. If something doesn't register, tell us the exact line your game prints.</p>`;
}

/* ---------- poe.ninja: 7-day trends + more categories ---------- */
const trendOf=l=>{const s=l&&(l.sparkLine||l.receiveSparkLine||l.sparkline);return s&&typeof s.totalChange==="number"?{ch:s.totalChange,data:(s.data||[]).filter(v=>v!=null)}:null};
function trendHtml(tr){if(!tr) return "";const up=tr.ch>=0;const pts=tr.data.length>1?tr.data:null;let sp="";if(pts){const a=Math.min(...pts),b=Math.max(...pts);sp=`<svg viewBox="0 0 40 12" width="40" height="12" aria-hidden="true" style="vertical-align:-1px"><polyline points="${pts.map((v,i)=>(i/(pts.length-1)*40).toFixed(1)+","+(11-(v-a)/(b-a||1)*10).toFixed(1)).join(" ")}" fill="none" stroke="${up?"var(--good)":"var(--bad)"}" stroke-width="1.4"/></svg>`}return ` <span class="trend ${up?"up":"down"}" title="Change over 7 days">${sp} ${up?"▲":"▼"} ${Math.abs(tr.ch).toFixed(1)}%</span>`}
const EXTRA_ITEM_TYPES=["Incubator","Vial","Map","BlightedMap","BlightRavagedMap","ValdoMap","UniqueTincture","UniqueRelic","ForbiddenJewel","ShrineBelt","ImbuedGem","Wombgift","BaseType"];
async function ninjaExtras(P){
  if(P.extrasLoaded||P.game==="poe2") return P;
  const lg=P.league||await ninjaLeagueId();
  for(const t of EXTRA_ITEM_TYPES){try{const r=await DESK.http({url:`https://poe.ninja/poe1/api/economy/stash/current/item/overview?league=${encodeURIComponent(lg)}&type=${t}`,cacheMs:15*60e3});
    ((r.data&&r.data.lines)||[]).forEach(l=>{const key=t==="BaseType"?"base:"+l.baseType:t.includes("Map")&&!t.includes("Unique")&&!t.includes("Valdo")?"map:"+(t==="BlightedMap"?"Blighted ":t==="BlightRavagedMap"?"Blight-ravaged ":"")+(l.baseType||l.name):l.name;(P.items[key]=P.items[key]||[]).push(l)})}catch(e){}}
  P.extrasLoaded=true;return P;
}
const _priceApiItem=priceApiItem;
priceApiItem=function(raw,P){
  const v=_priceApiItem(raw,P);if(v!=null) return v;
  const it=apiItem(raw,"x");const qty=raw.stackSize||1;
  const tier=propNum(raw,"Map Tier");
  if(tier!=null&&it.rarity!=="UNIQUE"){const l=P.items["map:"+it.base];if(l){const c=l.filter(x=>!x.mapTier||x.mapTier===tier);const pool=c.length?c:l;return Math.min(...pool.map(x=>x.chaosValue).filter(x=>x!=null))*qty}}
  if(it.rarity==="NORMAL"&&raw.ilvl){const l=P.items["base:"+it.base];if(l){const c=l.filter(x=>(x.levelRequired||0)<=raw.ilvl&&!x.variant).sort((a,b)=>(b.levelRequired||0)-(a.levelRequired||0));if(c[0]&&c[0].chaosValue>=1)return c[0].chaosValue}}
  const l=P.items[it.name];if(l&&l.length&&(it.rarity==="UNIQUE"||it.rarity==="NORMAL"||it.rarity==="CURRENCY")) return Math.min(...l.map(x=>x.chaosValue).filter(x=>x!=null))*qty;
  return null;
};

/* ---------- poewiki (Cargo API) ---------- */
const WIKI_API="https://www.poewiki.net/w/api.php";
const wikiText=s=>String(s||"").replace(/<br\s*\/?>/gi,"\n").replace(/<[^>]+>/g,"").replace(/\[\[(?:[^|\]]*\|)?([^\]]+)\]\]/g,"$1").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&amp;/g,"&").replace(/&#39;/g,"'").replace(/&quot;/g,'"').trim();
async function cargo(params){
  const q=new URLSearchParams({action:"cargoquery",format:"json",limit:"500",...params});
  const r=await DESK.http({url:`${WIKI_API}?${q}`,cacheMs:24*3600e3});
  if(!r||r.status>=400||!r.data) throw new Error("The wiki didn't answer.");
  if(r.data.error) throw new Error(r.data.error.info||"Wiki query failed.");
  return (r.data.cargoquery||[]).map(x=>x.title||{});
}
async function wikiItem(name){
  const where=`items.name="${String(name).replace(/"/g,"")}"`;
  try{return (await cargo({tables:"items",fields:"items.name=name,items.base_item=base,items.required_level=level,items.drop_text=droptext,items.drop_areas=areas,items.explicit_stat_text=stats,items.implicit_stat_text=implicits,items.flavour_text=flavour",where}))[0]||null}
  catch(e){return (await cargo({tables:"items",fields:"items.name=name,items.drop_text=droptext,items.drop_areas=areas",where}))[0]||null}
}
/* ---------- divination card helper ---------- */
async function cardIndex(force){
  if(!force&&S.cardIndex&&Date.now()-S.cardIndex.at<7*86400e3) return S.cardIndex;
  const cards=[];
  for(let off=0;off<2000;off+=500){
    const rows=await cargo({tables:"items",fields:"items.name=name,items.drop_areas=areas,items.drop_text=droptext",where:'items.class_id="DivinationCard" AND items.drop_enabled=1',offset:String(off)});
    rows.forEach(r=>cards.push({name:r.name,areas:String(r.areas||"").split(",").map(s=>s.trim()).filter(Boolean),text:wikiText(r.droptext)}));
    if(rows.length<500) break;
  }
  S.cardIndex={at:Date.now(),cards};save();return S.cardIndex;
}
function cardsForArea(areaId,P){
  const ci=S.cardIndex;if(!ci) return [];
  return ci.cards.filter(c=>c.areas.includes(areaId)).map(c=>({name:c.name,v:P&&P.ex[c.name]})).sort((a,b)=>(b.v||0)-(a.v||0));
}
function bestCardMaps(P){
  const ci=S.cardIndex;if(!ci) return [];
  const by={};
  ci.cards.forEach(c=>{const v=P&&P.ex[c.name];if(!v)return;c.areas.filter(a=>/^MapWorlds/.test(a)).forEach(a=>{(by[a]=by[a]||[]).push({name:c.name,v})})});
  return Object.entries(by).map(([a,cs])=>({area:a,map:mapNameFromId(a),cards:cs.sort((x,y)=>y.v-x.v),top:Math.max(...cs.map(c=>c.v))})).sort((a,b)=>b.top-a.top);
}
let CARD_P=null;
async function renderCards(force){
  const el=$("mapsCards");if(!el) return;
  if(!DESK){el.innerHTML=`<h2>Divination cards by map</h2><p class="small muted" style="margin:0">Available in the desktop app: it reads card drop areas from the wiki and prices from poe.ninja.</p>`;return}
  el.innerHTML=`<h2>Divination cards by map</h2><p class="small muted" style="margin:0">Loading card drop areas from the wiki…</p>`;
  try{await cardIndex(force);CARD_P=await ninjaPrices(false)}catch(e){el.innerHTML=`<h2>Divination cards by map</h2><p class="small" style="margin:0;color:var(--bad)">${esc(e.message)}</p><div><button class="btn ghost small" id="cdRetry">Try again</button></div>`;$("cdRetry").onclick=()=>renderCards(true);return}
  const best=bestCardMaps(CARD_P).slice(0,12);
  const here=LIVE.zone&&isMapId(LIVE.zone.id)?cardsForArea(LIVE.zone.id,CARD_P):[];
  el.innerHTML=`<h2>Divination cards by map</h2>
    ${here.length?`<div class="sg"><b>In ${esc(LIVE.zone.name)} now:</b> ${here.slice(0,5).map(c=>`${esc(c.name)}${c.v?` <span class="muted">(${fmt(c.v)}c)</span>`:""}`).join(" · ")}</div>`:""}
    <label class="f" for="cdSearch">Look up a map<input type="text" id="cdSearch" placeholder="e.g. Dig, Defiled Cathedral"></label><div id="cdOut" class="small"></div>
    <h3>Maps with the most valuable cards</h3>
    ${best.length?`<div class="tw"><table><thead><tr><th>Map</th><th>Best card</th><th>Others</th></tr></thead><tbody>${best.map(b=>`<tr><td>${mapPic(b.map)}${esc(b.map)}</td><td>${mapPic(b.cards[0].name)}${esc(b.cards[0].name)} <span class="num">${fmt(b.cards[0].v)}c</span></td><td class="small muted">${b.cards.slice(1,4).map(c=>esc(c.name)).join(", ")}</td></tr>`).join("")}</tbody></table></div>`:'<p class="small muted" style="margin:0">No priced cards found for maps yet.</p>'}
    <p class="note" style="margin:0">Card drop areas come from the Path of Exile wiki (${S.cardIndex.cards.length} cards, refreshed weekly) and prices from poe.ninja. Drop rates aren't public, so value isn't the same as expected profit.</p>`;
  $("cdSearch").oninput=e=>{const q=normMap(e.target.value);if(q.length<3){$("cdOut").innerHTML="";return}const cs=S.cardIndex.cards.filter(c=>c.areas.some(a=>/^MapWorlds/.test(a)&&normMap(mapNameFromId(a)).includes(q))).map(c=>({name:c.name,v:CARD_P.ex[c.name]})).sort((a,b)=>(b.v||0)-(a.v||0));$("cdOut").innerHTML=cs.length?cs.slice(0,12).map(c=>`${esc(c.name)}${c.v?` <span class="muted">${fmt(c.v)}c</span>`:""}`).join(" · "):"No area-restricted cards found for that map."};
}

/* ---------- patch & news alerts (GGG's news page) ---------- */
async function checkNews(manual){
  if(!DESK) return;
  try{
    const r=await DESK.http({url:"https://www.pathofexile.com/news",text:true,cacheMs:manual?0:30*60e3});
    const html=typeof r.data==="string"?r.data:"";
    const seen=new Set(),items=[];
    for(const m of html.matchAll(/<a[^>]+href="(\/forum\/view-thread\/\d+)[^"]*"[^>]*>\s*([^<]{6,160}?)\s*<\/a>/g)){const title=wikiText(m[2]);if(/read more/i.test(title)||seen.has(m[1]))continue;seen.add(m[1]);items.push({title,url:"https://www.pathofexile.com"+m[1]})}
    if(!items.length) throw new Error("Couldn't read GGG's news page.");
    const first=items[0];
    if(S.newsTop&&S.newsTop!==first.url){const fresh=items.slice(0,items.findIndex(x=>x.url===S.newsTop)>0?items.findIndex(x=>x.url===S.newsTop):1);fresh.forEach(n=>DESK.notify({kind:"milestones",title:/patch|hotfix|deploy/i.test(n.title)?"New patch notes":"New from GGG",body:n.title}))}
    S.newsTop=first.url;S.news={at:Date.now(),items:items.slice(0,8)};save();
  }catch(e){S.news={...(S.news||{}),error:e.message}}
  renderNews();
}
function renderNews(){
  const el=$("deskNews");if(!el) return;const n=S.news||{};
  el.innerHTML=`<div class="row" style="justify-content:space-between"><h2>News & patch notes</h2><button class="btn ghost small" id="nwCheck">Check now</button></div>
    ${n.items&&n.items.length?`<ul class="clean small">${n.items.map(x=>`<li>${/patch|hotfix|deploy/i.test(x.title)?'<span class="pill gold">patch</span> ':""}<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.title)}</a></li>`).join("")}</ul>`:`<p class="small muted" style="margin:0">${esc(n.error||"Checks pathofexile.com/news every 30 minutes and notifies you of new posts.")}</p>`}
    ${n.at?`<p class="small muted" style="margin:0">Checked ${new Date(n.at).toLocaleTimeString()}</p>`:""}`;
  $("nwCheck").onclick=()=>checkNews(true);
}

/* ---------- import from pobb.in / pastebin links (desktop) ---------- */
async function fetchPobLink(url){
  const u=new URL(url);let raw=null;
  if(/pobb\.in$/.test(u.hostname)){const id=u.pathname.split("/").filter(Boolean)[0];raw=`https://pobb.in/${id}/raw`}
  else if(/pastebin\.com$/.test(u.hostname)){const id=u.pathname.split("/").filter(Boolean).pop();raw=`https://pastebin.com/raw/${id}`}
  if(!raw) throw new Error("Only pobb.in and pastebin links can be fetched. For other sites, copy the code.");
  const r=await DESK.http({url:raw,text:true});
  if(!r||r.status>=400||!r.data) throw new Error(`Couldn't fetch that link (${r?r.status:"no answer"}).`);
  return String(r.data).trim();
}


/* ---------- updates (desktop) ---------- */
function renderUpdates(){
  const u=LIVE.update||{};const b=$("updateBanner");
  if(b){if(u.state==="ready"){b.hidden=false;b.innerHTML=`<p><b>Version ${esc(u.version)} is ready.</b> Restart the app to finish updating; your data stays as it is.</p><button class="btn primary" id="upNowB">Restart & update</button>`;$("upNowB").onclick=()=>DESK.installUpdate()}else b.hidden=true}
  const el=$("deskUpdates");if(!el||!DESK||!DESK.updateStatus) return;
  const msg={idle:"Waiting to check…",checking:"Checking for updates…",current:"You're on the latest version.",downloading:`Downloading version ${u.version||""}${u.percent!=null?` (${u.percent}%)`:""}…`,ready:`Version ${u.version} is ready to install.`,dev:u.message,error:`Couldn't check for updates: ${u.message||"unknown error"}`}[u.state]||"";
  el.innerHTML=`<h2>Updates</h2>
    <div class="row"><span class="pill gold">Version ${esc(u.current||(LIVE.cfg&&LIVE.cfg.version)||"?")}</span><span class="pill ${u.state==="ready"?"good":u.state==="error"?"bad":""}">${esc(u.state||"idle")}</span></div>
    <p class="small" style="margin:0">${esc(msg)}</p>
    <div class="row"><button class="btn" id="upCheck"${u.state==="checking"||u.state==="downloading"?" disabled":""}>Check now</button>${u.state==="ready"?'<button class="btn primary" id="upNow">Restart & update</button>':""}</div>
    <p class="note" style="margin:0">The app checks GitHub for new releases on start and every 6 hours, downloads them in the background and installs on restart. Every download is checked against the checksum published with the release.</p>`;
  $("upCheck").onclick=async()=>{LIVE.update=await DESK.checkUpdate();renderUpdates()};
  const n=$("upNow");if(n)n.onclick=()=>DESK.installUpdate();
}
