// Exile Companion main window, part 6 of 10: desktop app integration: overlay, account, net worth, stash finds, trends, filters, trades, recipes, reminders, Discord.
// Classic scripts loaded in order by index.html; they share one global scope, so order matters.
"use strict";
/* ---------------- desktop app integration (Electron) ---------------- */
const DESK=window.exileDesktop||null;
// the old in-game overlays (panel, HUD widgets, alerts over the game, pinned browser, media player) are put away
// unless Settings → Advanced turns them back on (since 1.70); the price check, stash highlight and cheat sheets stay
const OVL=()=>!!(LIVE.cfg&&LIVE.cfg.legacyOverlays);
const OVL_KEYS=["overlayHotkey","interactHotkey","widgetHotkey","pageHotkey","copyHotkey","pinHotkey","mediaHotkey","mediaPlayHotkey","mediaClickHotkey"];
const LIVE={zone:null,map:null,status:null,cfg:null,overlayVisible:true,interactive:false,refreshAt:0,warn:null,detected:null};
const isMapId=id=>/^Map/i.test(id)&&!/hideout/i.test(id);
const isCampId=id=>/^\d_\d{1,2}_/.test(id)&&(AREAS[id]?AREAS[id][1]<=10:true);
// zone level and experience: PoE 1's formula (monsters above level 70 count as a lower "effective" level);
// PoE 2 shows the level gap only, as its formula differs and isn't published the same way
function xpInfo(pl,al,p2){
  if(!pl||!al) return null;
  const safe=3+Math.floor(pl/16);
  if(p2){const gap=pl-al,off=Math.abs(gap)>safe;return {pct:null,cls:off?"warn":"good",label:off?`Area ${al}: ${Math.abs(gap)} levels ${gap>0?"below":"above"} you`:`Area ${al}: right level`}}
  const eff=al>70?-0.03*al*al+5.17*al-144.9:al;
  const diff=Math.max(0,Math.abs(pl-eff)-safe);
  const pct=Math.round(Math.pow((pl+5)/(pl+5+Math.pow(diff,2.5)),1.5)*100);
  return {pct,cls:pct>=99?"good":pct>=70?"warn":"bad",label:pct>=99?`Area ${al}: full XP`:`Area ${al}: XP ${pct}% (you're ${pl>eff?"over":"under"}levelled)`};
}
const keyName=a=>String(a||"").replace(/CommandOrControl|CmdOrCtrl/g,"Ctrl").replace(/\+/g,"+");
function onLiveEvents(evs){
  let levelChanged=false;const actBefore=S.campAct;
  onTradeEvents(evs);
  onChatEvents(evs);
  for(const e of evs){
    if(e.type==="zone"){
      const ar=AREAS[e.id];
      if(OVL())gameHint("firstZone",`Exile Companion is following your game. ${keyName((LIVE.cfg&&LIVE.cfg.overlayHotkey)||"Ctrl+Shift+O")} hides this overlay, ${keyName((LIVE.cfg&&LIVE.cfg.interactHotkey)||"Ctrl+Shift+I")} makes it clickable.`);
      if(isMapId(e.id))gameHint("firstMap",`Price an item: hover it, Ctrl+C, then ${keyName((LIVE.cfg&&LIVE.cfg.priceHotkey)||"Ctrl+D")}.${OVL()?` ${keyName((LIVE.cfg&&LIVE.cfg.widgetHotkey)||"Ctrl+Shift+Space")} opens stash searches, a stopwatch and notes.`:""}`);
      LIVE.zone={id:e.id,lvl:e.lvl,seed:e.seed,t:e.t,name:ar?ar[0]:(isMapId(e.id)?mapNameFromId(e.id):e.id),act:ar&&/^\d_/.test(e.id)?ar[1]:0};
      if(isMapId(e.id)){const key=e.id+"#"+e.seed;if(!LIVE.map||LIVE.map.key!==key){LIVE.map={key,name:LIVE.zone.name,tier:e.lvl>=68?Math.min(17,e.lvl-67):null,start:e.t,deaths:0};if(typeof lootOnNewMap==="function")lootOnNewMap(LIVE.map)}if(markMapDone(e.id,e.t)){save();renderMapCompletion();DESK.notify({kind:"milestones",title:`New map: ${LIVE.zone.name}`,body:MAP_POOL.length?`${MAP_POOL.filter(m=>S.mapsDone[m.key]).length}/${MAP_POOL.length} maps towards atlas completion.`:"Added to your atlas completion."})}}
      else if(isCampId(e.id)) LIVE.map=null;
      if(isCampId(e.id)&&LIVE.zone.act&&LIVE.zone.act<=10&&S.campAct!==LIVE.zone.act&&LIVE.zone.act>(S.campAct||0)){S.campAct=LIVE.zone.act;save()}
      cheatAutoCheck(e.id,LIVE.zone.name);
    }
    else if(e.type==="scene"&&LIVE.zone&&!AREAS[LIVE.zone.id]){LIVE.zone.name=e.name;cheatAutoCheck(LIVE.zone.id,e.name)}
    else if(e.type==="level"&&charFromLog(e.name)){/* another saved character: not recorded on this one */}
    else if(e.type==="level"){if(!S.logChar||S.logChar===e.name||(S.logInfo&&e.level>S.logInfo.level&&e.cls===S.logInfo.cls)){S.logChar=e.name;S.logInfo={...(S.logInfo||{}),name:e.name,cls:e.cls,level:e.level,t:e.t};addLevelUp(e.level,e.t);levelChanged=true}}
    else if(e.type==="death"&&LIVE.map&&(!S.logChar||e.name===S.logChar)) LIVE.map.deaths++;
    else if(e.type==="system"&&onSystemLine(e.text,e.t)){save();renderCampaign()}
  }
  if(levelChanged){save();renderCampaign();reminderOnLevel(S.logInfo.level)}
  if(S.campAct!==actBefore&&S.campAct>(actBefore||0)) reminderOnAct(S.campAct);
  if(evs.some(e=>e.type==="zone"||e.type==="level")) publishDiscord();
  if(CUR_TAB==="guide2"&&window.Poe2&&Poe2.renderGuide&&evs.some(e=>e.type==="zone"||e.type==="level"||e.type==="scene"))Poe2.renderGuide();
  publishOverlay();
  scheduleRefresh();
}
let refreshT=null;
function scheduleRefresh(delay=2500){clearTimeout(refreshT);refreshT=setTimeout(refreshFromLog,delay)}
async function refreshFromLog(){
  if(!DESK) return;
  try{
    const r=await DESK.readLogTail(25);
    if(!r||r.error||!r.text) return;
    const mapsBefore=S.session.maps.length;
    const changed=await processLogText(r.text,{quiet:true,partial:r.partial,size:r.size});
    if(S.session.maps.length>mapsBefore) reminderOnMaps();
    LIVE.refreshAt=Date.now();
    if(changed) renderAll(); else {renderGameLog();renderProfit()}
    publishOverlay();
  }catch(e){console.error(e)}
}
function buildOverlayPayload(){
  const z=LIVE.zone;
  const lvl=(S.logInfo&&S.logInfo.level)||(C||G).level;
  const campaignDone=!!S.progress.p1;
  let mode;
  if(isP2()) mode="poe2";
  else if(z&&isMapId(z.id)) mode="maps";
  else if(z&&isCampId(z.id)) mode="campaign";
  else if(z&&LIVE.map&&!isTownOrHideout(z.id)) mode="maps";
  else mode=campaignDone?"maps":"campaign";
  const eta=nextLevelEta();
  const p={mode,zone:z?{name:z.name,lvl:z.lvl,id:z.id}:null,char:{name:S.logInfo&&S.logInfo.name,level:lvl},xp:z&&z.lvl&&!isTownOrHideout(z.id)?xpInfo(lvl,z.lvl,typeof isP2==="function"&&isP2()):null,eta:eta&&lvl<100?eta.left:null};
  p.town=!!(z&&isTownOrHideout(z.id));p.game=isP2()?"poe2":"poe1";
  p.pages=overlayPages();
  p.trades=TRADES.filter(t=>Date.now()-t.t<20*60e3).slice(0,3).map(t=>({name:t.name,item:t.item,price:`${t.amount} ${t.currency}`,where:t.tab?`"${t.tab}" left ${t.left}, top ${t.top}`:"",joined:t.joined,cmds:tradeCmds(t)}));
  const c=LIVE.cfg||{};
  p.hint=`${keyName(c.pageHotkey||"Ctrl+Shift+P")}: pages · ${keyName(c.interactHotkey||"Ctrl+Shift+I")}: click mode · ${keyName(c.copyHotkey||"Ctrl+Shift+F")}: copy search · ${keyName(c.overlayHotkey||"Ctrl+Shift+O")}: hide`;
  const c2=mode==="poe2"&&window.Poe2&&Poe2.campOverlay&&!(z&&LIVE.map&&!isTownOrHideout(z.id))?Poe2.campOverlay(z&&z.name):null;
  if(c2){
    // PoE 2 in the campaign: the next steps of 1.0's route for the act you're in
    p.mode="campaign";p.campaign=c2;p.notes=null;p.regex="";p.regexLabel="";
  } else if(mode==="poe2"){
    // PoE 2 after the campaign (or in a map): zone, level, trades and the session count
    const maps=S.session.maps,timed=maps.filter(m=>m.dur),mapMs=timed.reduce((a,m)=>a+m.dur,0);
    p.mode="maps";
    p.maps={current:z&&LIVE.map&&!isTownOrHideout(z.id)?LIVE.map:null,session:{count:maps.length,avgMs:timed.length?mapMs/timed.length:0,div:null,goal:null},avoid:[],strat:null,next:null,cards:[]};
    p.regex="";p.regexLabel="";
  } else if(mode==="campaign"){
    const act=z&&z.act&&z.act<=10?z.act:(S.campAct||1);
    const A=CAMPAIGN[act-1];
    const steps=A.steps.map((s,i)=>({key:act+"-"+i,text:s.t,tag:s.k,done:!!(S.camp||{})[act+"-"+i]})).filter(s=>!s.done).slice(0,4);
    const plan=gemPlan(G);
    const gems=plan.filter(x=>x.act===act&&(x.how==="quest"||x.how==="vendor")).map(x=>`${x.how==="quest"?"Take":"Buy"} ${x.info.name} (${x.npc})`);
    const buyable=plan.filter(x=>(x.how==="vendor"||x.how==="quest")&&x.act<=act||x.how==="siosa"&&act>=3).map(x=>x.info.name);
    const rx=buyable.length?gemSearchFor(buyable)[0]:"";
    const runs=S.splitRuns||[];const latest=runs[runs.length-1];
    let split=null;
    if(latest&&!latest.done){const best=runs.filter(r=>r.done&&r.ms[act]!=null).map(r=>r.ms[act]);const inAct=z&&z.act===act&&isCampId(z.id);
      split={actMs:latest.ms[act]||0,bestMs:best.length?Math.min(...best):null,totalMs:Object.values(latest.ms).reduce((a,b)=>a+b,0),since:inAct&&LIVE.refreshAt?LIVE.refreshAt:null}}
    p.campaign={act,target:A.lvl,steps,gems,split};
    p.notes=notesFor(lvl,act);
    p.regex=rx;p.regexLabel="Vendor search: build gems you can buy";
  } else {
    const maps=S.session.maps, timed=maps.filter(m=>m.dur);
    const mapMs=timed.reduce((a,m)=>a+m.dur,0), profit=maps.reduce((a,m)=>a+(+m.profit||0),0);
    const avoid=withBuild(liveB(),()=>avoidList().filter(m=>!S.avoidOff[m.id]));
    const strat=withBuild(liveB(),()=>STRATS.find(x=>x.id===S.strat)||primaryStrat());
    const next=PROGRESS.find(x=>!S.progress[x.id]);
    p.maps={current:z&&LIVE.map&&!isTownOrHideout(z.id)?LIVE.map:null,
      session:{count:maps.length,avgMs:timed.length?mapMs/timed.length:0,div:mapMs>60000&&profit?profit/(mapMs/3.6e6)/S.divine:null,goal:goalState()},
      avoid:avoid.map(m=>m.label),strat:{name:strat.name,threads:Object.entries(strat.threads)},next:next?next.t:null,
      cards:z&&isMapId(z.id)&&S.cardIndex?cardsForArea(z.id,CARD_P).slice(0,4).map(c=>c.name+(c.v?` (${fmt(c.v)}c)`:"")):[]};
    p.regex=avoid.length?`"!${avoid.map(m=>m.frag).join("|")}"`:"";p.regexLabel="Map stash search: hide bad mods";
  }
  return p;
}
let pubT=null;
function publishOverlay(){if(!DESK)return;clearTimeout(pubT);pubT=setTimeout(()=>{try{DESK.publishOverlay(buildOverlayPayload());publishStream()}catch(e){console.error(e)}},60)}
function renderDesktop(){
  if(!DESK) return;
  const c=LIVE.cfg||{};
  const st=LIVE.status;
  const other=isP2()?"poe1":"poe2",otherPath=c[other==="poe2"?"logPath2":"logPath"];
  $("deskLog").innerHTML=`<h2>Live game log</h2>
    <div class="row"><span class="pill">${gameShort(curGame())}</span><span class="pill ${st&&st.ok?"good":"warn"}">${st&&st.ok?"Connected":"Not connected"}</span><span class="small muted" style="word-break:break-all">${esc(st&&st.ok?st.path:(st&&st.message)||"Looking for Client.txt…")}</span></div>
    <div class="row"><button class="btn" id="dkDetect">Find ${gameShort(curGame())}'s Client.txt</button><button class="btn ghost" id="dkChoose">Choose file…</button></div>
    <div class="row small"><span class="muted">${gameShort(other)}:</span><span class="muted" style="word-break:break-all">${otherPath?esc(otherPath):"not found yet"}</span><button class="btn ghost small" id="dkChooseOther">Choose…</button></div>
    <label class="row small"><input type="checkbox" id="dkGameAuto"${c.gameAuto!==false?" checked":""}> Switch to the game I launch (watches both games' Client.txt)</label>
    ${LIVE.detected?`<ul class="clean small">${LIVE.detected.length?LIVE.detected.map(d=>`<li class="row" style="justify-content:space-between"><span style="word-break:break-all">${esc(d.path)}</span><button class="btn ghost small" data-uselog="${esc(d.path)}">Use</button></li>`).join(""):"<li class='muted'>No Client.txt found in the usual places. Use Choose file.</li>"}</ul>`:""}
    <p class="small" style="margin:0">The app follows the log as you play: zone changes move the campaign route to the right act, level-ups update your level, and finished maps land in your map log automatically.</p>
    ${LIVE.zone?`<p class="small muted" style="margin:0">Now in: ${esc(LIVE.zone.name)} (area level ${LIVE.zone.lvl})</p>`:""}`;
  $("dkDetect").onclick=async()=>{LIVE.detected=await DESK.detectLogs(curGame());renderDesktop()};
  $("dkChoose").onclick=async()=>{await DESK.chooseLog(curGame())};
  $("dkChooseOther").onclick=async()=>{const p=await DESK.chooseLog(other);if(p){LIVE.cfg=await DESK.getConfig();renderDesktop()}};
  $("dkGameAuto").onchange=async e=>{LIVE.cfg=await DESK.setConfig({gameAuto:e.target.checked});renderDesktop()};
  document.querySelectorAll("[data-uselog]").forEach(b=>b.onclick=async()=>{const k=isP2()?"logPath2":"logPath";LIVE.cfg=await DESK.setConfig({[k]:b.dataset.uselog});LIVE.detected=null;renderDesktop()});
  const hk=(id,label,key)=>`<label class="f" for="${id}">${label}<input type="text" id="${id}" value="${esc(c[key]||"")}" data-cfg="${key}" placeholder="e.g. Ctrl+Shift+O"></label>`;
  {const ov=$("deskOverlay");ov.hidden=!OVL();}
  if(OVL()){
  $("deskOverlay").innerHTML=`<h2>Overlay</h2>
    <div class="row small"><span>Style</span><div class="seg" role="group" aria-label="Overlay style">${[["hud","Widgets"],["panel","Panel"],["both","Both"]].map(([k,l])=>`<button aria-pressed="${(c.overlayStyle||"hud")===k}" data-ost="${k}">${l}</button>`).join("")}</div>
      <span class="muted">${(c.overlayStyle||"hud")==="panel"?"The classic side panel with pages.":"Small widgets you place anywhere over the game; the Panel button on the menu widget opens the full panel."}</span></div>
    <div class="row"><button class="btn primary" id="dkOvl">${LIVE.overlayVisible?"Hide overlay":"Show overlay"}</button>${(c.overlayStyle||"hud")!=="panel"?`<button class="btn" id="dkMove">${LIVE.hudEditing?"Done moving":"Move widgets"}</button>`:""}${(c.overlayStyle||"hud")!=="hud"?`<button class="btn" id="dkInt">${LIVE.interactive?"Back to click-through":"Panel click mode"}</button><button class="btn ghost" id="dkReset">Reset panel position</button>`:""}</div>
    <label class="f" for="dkOpacity">Opacity: ${Math.round((c.overlayOpacity||0.92)*100)}%<input type="range" id="dkOpacity" min="0.4" max="1" step="0.02" value="${c.overlayOpacity||0.92}"></label>
    <div class="sg" style="display:grid;gap:6px">
      <div class="row" style="justify-content:space-between"><b class="small">Immersive mode</b><span class="pill ${LIVE.gamewin&&LIVE.gamewin.active?"good":""}">${LIVE.gamewin&&LIVE.gamewin.seen?(LIVE.gamewin.active?"Game in front":"Game in the background"):"Game not seen yet"}</span></div>
      <label class="row small"><input type="checkbox" id="dkFollow"${c.overlayFollow!==false?" checked":""}> Follow the game window, and hide overlays while you're in another program</label>
      <label class="row small"><input type="checkbox" id="dkHover"${c.overlayHover!==false?" checked":""}> Hover an overlay button to click it (no click-mode hotkey needed)</label>
      <div class="row small"><label for="dkAlerts">Alerts (trades, search watch, chat)</label><select id="dkAlerts"><option value="auto"${(c.alertStyle||"auto")==="auto"?" selected":""}>Over the game while I play, Windows otherwise</option><option value="game"${c.alertStyle==="game"?" selected":""}>Always over the game</option><option value="windows"${c.alertStyle==="windows"?" selected":""}>Windows notifications</option></select><button class="btn ghost small" id="dkAlertTest">Show a test alert</button></div>
    </div>
    <p class="small muted" style="margin:0">Hotkeys: <b>${esc(keyName(c.overlayHotkey||"Ctrl+Shift+O"))}</b> show/hide · <b>${esc(keyName(c.interactHotkey||"Ctrl+Shift+I"))}</b> click mode · <b>${esc(keyName(c.copyHotkey||"Ctrl+Shift+F"))}</b> copy search. <a href="#settings">Change them in Settings</a>.</p>
    <p class="small muted" style="margin:0">Run Path of Exile in <b>Windowed Fullscreen</b> (Options → Graphics); true fullscreen hides overlays. In campaign zones the overlay shows the act's next steps, gem rewards and XP range. In maps it shows a map timer, deaths, your session rate and the map-mod search.</p>`;
  $("dkOvl").onclick=()=>DESK.toggleOverlay(!LIVE.overlayVisible);
  {const b=$("dkInt");if(b)b.onclick=()=>DESK.setInteractive(!LIVE.interactive);const r=$("dkReset");if(r)r.onclick=()=>DESK.resetOverlay();
   const mv=$("dkMove");if(mv)mv.onclick=()=>{if(DESK.hudEdit)DESK.hudEdit(!LIVE.hudEditing)};
   document.querySelectorAll("[data-ost]").forEach(x=>x.onclick=async()=>{LIVE.cfg=await DESK.setConfig({overlayStyle:x.dataset.ost});renderDesktop()})}
  $("dkOpacity").onchange=async e=>{LIVE.cfg=await DESK.setConfig({overlayOpacity:+e.target.value});renderDesktop()};
  $("dkFollow").onchange=async e=>{LIVE.cfg=await DESK.setConfig({overlayFollow:e.target.checked});renderDesktop()};
  $("dkHover").onchange=async e=>{LIVE.cfg=await DESK.setConfig({overlayHover:e.target.checked});renderDesktop()};
  $("dkAlerts").onchange=async e=>{LIVE.cfg=await DESK.setConfig({alertStyle:e.target.value});renderDesktop()};
  $("dkAlertTest").onclick=()=>{if(DESK.testAlert)DESK.testAlert({title:"BuyerGuy wants your Headhunter",body:"100 divine · stash tab \"Sell\", left 3, top 5",kind:"trades"})};
  } else $("deskOverlay").innerHTML="";
  $("deskPrice").innerHTML=`<h2>Price check</h2>
    <p class="small" style="margin:0">Hover an item in game, press <b>Ctrl+C</b> (the game's own copy), then <b>${esc(keyName(c.priceHotkey||"Ctrl+D"))}</b>. A price window pops up next to your cursor with poe.ninja values and the cheapest live listings. For rares and magic items it searches for items with similar mods, and you can tick mods on or off and search again.</p>
    <p class="small muted" style="margin:0">The app reads the clipboard only when you press <b>${esc(keyName(c.priceHotkey||"Ctrl+D"))}</b>, once per press, as GGG's rules ask. League ${esc(c.league||"detected automatically")}. <a href="#settings">Change in Settings</a>.</p>
    <details class="small"><summary style="cursor:pointer">Test with pasted item text</summary><textarea id="dkTest" placeholder="Paste text copied from an item in game"></textarea><button class="btn" id="dkTestGo" style="margin-top:6px">Run price check</button></details>
    <p class="note" style="margin:0">Prices come from pathofexile.com/trade and poe.ninja, cached for 15 minutes. The trade site limits how often you can search, so the app waits when it's told to.</p>`;
  $("dkTestGo").onclick=()=>{const t=$("dkTest").value.trim();if(t)DESK.testPrice(t)};
  renderSettings();
  document.querySelectorAll("#tab-desktop [data-cfg]").forEach(inp=>inp.onchange=async()=>{const patch={};patch[inp.dataset.cfg]=inp.value.trim()||null;LIVE.cfg=await DESK.setConfig(patch);if(inp.dataset.cfg==="league"&&LIVE.cfg.league){S.league=LIVE.cfg.league;save();renderShop()}publishOverlay()});
  $("deskRules").innerHTML=`<h2>Playing by the rules</h2>
    <ul class="small" style="margin:0;padding-left:18px">
      <li>The app only <b>reads</b> your log file and clipboard. It never presses keys, clicks, or reads game memory.</li>
      <li>Price checks read the clipboard once, only when you press the price hotkey. The app never presses keys in the game for you.</li>
      <li>Hotkeys only affect this app (open the price check, a cheat sheet, the wiki). You paste searches yourself.</li>
    </ul>
    <p class="note" style="margin:0">GGG doesn't certify third-party tools and can change its policy. This app follows the same approach as long-standing tools like PoE Overlay and Exile UI.</p>
    ${LIVE.warn?`<p class="small" style="margin:0;color:var(--warn)">${esc(LIVE.warn)}</p>`:""}`;
  renderTrades();renderDiscordCard();renderAlerts();renderStreamCard();renderPhoneCard();renderTwitchCard();renderPobCard();renderBackup();renderCheats();renderNews();renderUpdates();
}
async function initDesktop(){
  if(!DESK) return;
  if(DESK.onGameWin)DESK.onGameWin(g=>{const was=LIVE.gamewin;LIVE.gamewin=g;if(!was||was.active!==g.active||was.seen!==g.seen){if(CUR_TAB==="desktop")renderDesktop()}});
  if(DESK.onGoto)DESK.onGoto(t=>{if(typeof t==="string")showTab(t)});
  if(DESK.onHudEditing)DESK.onHudEditing(on=>{LIVE.hudEditing=!!on;if(CUR_TAB==="desktop")renderDesktop()});
  $("deskTabBtn").hidden=false;$("mediaTabBtn").hidden=!(DESK.mediaToggle&&OVL());syncNav();
  {const lt=$("liveTrading");if(lt)lt.hidden=false}
  LIVE.cfg=await DESK.getConfig();
  LIVE.overlayVisible=LIVE.cfg.overlayVisible!==false;
  if(LIVE.cfg.league){S.league=LIVE.cfg.league;save()}
  DESK.onLogEvents(onLiveEvents);
  pushScale();
  if(DESK.safeState)DESK.safeState().then(st=>{SAFE_STATE=st||{};renderSafe()}).catch(()=>{});
  DESK.onLogStatus(s=>{LIVE.status=s;renderDesktop();renderGameLog();if(s.ok)scheduleRefresh(100)});
  DESK.onLeague(l=>{if(l){LIVE.cfg.league=l;S.league=l;save();showGameLabel();renderDesktop();renderShop()}});
  if(DESK.onLeagueNew)DESK.onLeagueNew(x=>{if(!x||!x.to)return;S.league=x.to;LIVE.cfg.league=x.to;S.newLeague={from:x.from,to:x.to,at:Date.now(),steps:{}};save();showGameLabel();renderNewLeague();refreshGameData(true)});
  DESK.onWarning(w=>{LIVE.warn=w;renderDesktop()});
  DESK.onOverlayInteractive(v=>{LIVE.interactive=v;renderDesktop()});
  DESK.onOverlayVisible(v=>{LIVE.overlayVisible=v;renderDesktop()});
  DESK.onOverlayAction(a=>{
    if(a&&a.type==="tick"&&a.key){
      if(a.key.startsWith("p2:")){S.p2=S.p2||{};S.p2.camp=S.p2.camp||{};S.p2.camp[a.key.slice(3)]=true;save();if(window.Poe2&&CUR_TAB==="guide2")Poe2.renderGuide()}
      else{S.camp=S.camp||{};S.camp[a.key]=true;save();renderCampaign()}
      publishOverlay()}
  });
  renderDesktop();
  publishOverlay();
}


/* ================= ACCOUNT FEATURES (desktop) + atlas / filter helpers (all) ================= */
const FRAME={0:"NORMAL",1:"MAGIC",2:"RARE",3:"UNIQUE",4:"GEM",5:"CURRENCY",6:"DIVINATION",9:"UNIQUE"};
const INV_SLOT={Weapon:"Weapon 1",Offhand:"Weapon 2",Weapon2:"Weapon 1 Swap",Offhand2:"Weapon 2 Swap",Helm:"Helmet",BodyArmour:"Body Armour",Gloves:"Gloves",Boots:"Boots",Amulet:"Amulet",Ring:"Ring 1",Ring2:"Ring 2",Ring3:"Ring 3",Belt:"Belt"};
const ASC_BASE={Slayer:"Duelist",Gladiator:"Duelist",Champion:"Duelist",Assassin:"Shadow",Saboteur:"Shadow",Trickster:"Shadow",Juggernaut:"Marauder",Berserker:"Marauder",Chieftain:"Marauder",Necromancer:"Witch",Occultist:"Witch",Elementalist:"Witch",Deadeye:"Ranger",Raider:"Ranger",Pathfinder:"Ranger",Warden:"Ranger",Inquisitor:"Templar",Hierophant:"Templar",Guardian:"Templar",Ascendant:"Scion",Reliquarian:"Scion"};
const stripTags=t=>String(t||"").replace(/\[([^\]|]*\|)?([^\]]*)\]/g,"$2");
const propNum=(it,name)=>{const p=(it.properties||[]).find(x=>x.name===name);if(!p||!p.values||!p.values[0])return null;const n=parseInt(String(p.values[0][0]).replace(/[^\d-]/g,""),10);return isNaN(n)?null:n};
function apiItem(it,id){
  const rarity=FRAME[it.frameType]||"NORMAL";
  const name=stripTags(it.name)||stripTags(it.typeLine);
  return {id,rarity,name,base:stripTags(it.baseType||it.typeLine),ilvl:it.ilvl||null,
    implicits:(it.implicitMods||[]).map(t=>({text:stripTags(t)})),
    mods:[...(it.fracturedMods||[]).map(t=>({text:stripTags(t),fractured:true})),...(it.explicitMods||[]).map(t=>({text:stripTags(t)})),...(it.craftedMods||[]).map(t=>({text:stripTags(t),crafted:true}))],
    flags:[...(it.corrupted?["Corrupted"]:[]),...(it.fractured?["Fractured"]:[]),...(it.identified===false?["Unidentified"]:[])],
    links:Math.max(0,...Object.values((it.sockets||[]).reduce((a,s)=>{a[s.group]=(a[s.group]||0)+1;return a},{}))),
    stack:it.stackSize||1,raw:"",icon:it.icon||null,w:it.w||null,h:it.h||null,
    // GGG's sockets [{group, sColour}] -> "R-G-B B" like Path of Building writes them
    sockets:(it.sockets||[]).length?Object.values((it.sockets||[]).reduce((a,s)=>{(a[s.group]=a[s.group]||[]).push(String(s.sColour||s.attr||"W").replace(/^DV$/,"D")[0]);return a},{})).map(g=>g.join("-")).join(" "):null,
    // which gem sits in which socket, with GGG's gem picture
    socketed:(it.socketedItems||[]).filter(g=>!g.abyssJewel).map(g=>{const pv=n=>{const p=(g.properties||[]).find(x=>x.name===n);return p&&p.values&&p.values[0]?parseInt(String(p.values[0][0]).replace(/[^\d]/g,""),10)||null:null};
      return {socket:g.socket,name:stripTags(g.typeLine),icon:g.icon||null,level:pv("Level"),quality:pv("Quality")}})};
}
function buildFromCharacter(ch,prev){
  const items={},slots=[],skills=[];let n=0;
  for(const it of ch.equipment||[]){
    let slot=INV_SLOT[it.inventoryId];
    if(it.inventoryId==="Flask") slot=`Flask ${(it.x||0)+1}`;
    if(!slot) continue;
    const id=String(++n);items[id]=apiItem(it,id);slots.push({name:slot,itemId:id});
    // gems by socket group
    const groups={};
    (it.socketedItems||[]).forEach(g=>{if(g.abyssJewel)return;const grp=it.sockets&&it.sockets[g.socket]?it.sockets[g.socket].group:0;(groups[grp]=groups[grp]||[]).push({name:stripTags(g.typeLine).replace(/ Support$/,""),level:propNum(g,"Level")||1,quality:propNum(g,"Quality")||0,enabled:true,support:!!g.support})});
    Object.values(groups).forEach(gems=>skills.push({label:"",slot,enabled:true,mainActive:1,gems:gems.sort((a,b)=>a.support-b.support)}));
  }
  (ch.jewels||[]).forEach(it=>{const id=String(++n);items[id]=apiItem(it,id)});
  const jewelIds=Object.keys(items).filter(k=>!slots.find(s=>s.itemId===k));
  // main skill: the group holding the goal's main skill, else the biggest group
  const gMain=G?gemNorm(mainSkillName(G)):"";
  let mi=skills.findIndex(s=>s.gems.some(g=>gemNorm(g.name)===gMain));
  if(mi<0){let best=0;skills.forEach((s,i)=>{if(s.gems.length>best){best=s.gems.length;mi=i}})}
  const cls=ch.class||"";
  return {level:ch.level||1,className:ASC_BASE[cls]||cls||"Unknown",ascend:ASC_BASE[cls]?cls:"",mainSocketGroup:mi+1,
    stats:{...(prev&&prev.stats||{})},minionStats:{...(prev&&prev.minionStats||{})},
    skillSets:[{id:1,title:"Live",skills}],itemSets:[{id:1,title:"Live",slots}],items,
    specs:[{title:"Live from GGG",version:"",nodes:(ch.passives&&ch.passives.hashes||[]).length,ids:(ch.passives&&ch.passives.hashes||[]).map(String),url:"",jewels:jewelIds}],
    notes:"",activeSkillSet:1,activeItemSet:1,activeSpec:1,live:{at:Date.now(),name:ch.name,league:ch.league,statsFrom:prev&&prev.stats&&Object.keys(prev.stats).length?"pob":null}};
}
function syncDiff(a,b){
  if(!a) return ["First sync."];
  const out=[];
  const gear=x=>Object.fromEntries(currentSlots(x).map(s=>[s.name,x.items[s.itemId]&&x.items[s.itemId].name]));
  const ga=gear(a),gb=gear(b);
  Object.keys({...ga,...gb}).forEach(k=>{if(ga[k]!==gb[k]&&!/Flask/.test(k))out.push(gb[k]?`${k}: ${gb[k]}`:`${k}: removed`)});
  const pa=(currentSpec(a)||{}).nodes||0,pb=(currentSpec(b)||{}).nodes||0;if(pb!==pa)out.push(`${pb-pa>0?"+":""}${pb-pa} passives`);
  if(b.level!==a.level)out.push(`Level ${a.level} → ${b.level}`);
  const ma=gemMap(a),mb=gemMap(b);
  mb.forEach((g,k)=>{const o=ma.get(k);if(!o)out.push(`New gem: ${g.name}`);else if(g.level>o.level)out.push(`${g.name} ${o.level} → ${g.level}`)});
  return out.length?out:["No changes."];
}

/* ---------- GGG's pictures that come with poe.ninja's prices: currency, fragments, uniques, maps ---------- */
const POECDN=/^https:\/\/web\.poecdn\.com\//;
function pIcons(P,d){
  if(!d)return;P.icon=P.icon||{};
  const put=(name,id,img)=>{if(!img)return;const u=/^https?:/.test(img)?img:"https://web.poecdn.com"+img;if(!POECDN.test(u))return;if(name&&!P.icon[name])P.icon[name]=u;if(id&&!P.icon["id:"+id])P.icon["id:"+id]=u};
  (d.currencyDetails||[]).forEach(c=>put(c.name,c.tradeId,c.icon));
  [(d.core&&d.core.items)||[],d.items||[]].forEach(a=>(Array.isArray(a)?a:Object.entries(a).map(([id,v])=>({id,...v}))).forEach(x=>x&&put(x.name||x.text,x.id,x.image||x.icon)));
}
function iconOf(P,name){
  if(!P||!name)return null;const ic=P.icon&&P.icon[name];if(ic)return ic;
  const l=(P.items&&(P.items[name]||P.items["map:"+name]))||null;const u=l&&l.find(x=>x.icon)&&l.find(x=>x.icon).icon;
  return u&&POECDN.test(u)?u:null;
}
// an amount with the currency's own icon (divine, exalted or chaos), from the same price data
function coinUrl(P,id){return P&&P.icon&&(P.icon["id:"+id]||P.icon[{divine:"Divine Orb",chaos:"Chaos Orb",exalted:"Exalted Orb"}[id]])||null}
function moneyHtml(c,P){
  if(c==null)return "–";const p2=typeof isP2==="function"&&isP2();let v,id;
  if(P&&P.div&&Math.abs(c)>=P.div){v=(c/P.div).toFixed(Math.abs(c/P.div)>=10?1:2);id="divine"}
  else if(p2&&P&&P.cur&&P.cur["Exalted Orb"]){v=fmt(c/P.cur["Exalted Orb"]);id="exalted"}else{v=fmt(c);id="chaos"}
  const u=coinUrl(P,id);return u?`<span class="amt">${v}<img class="coin" src="${esc(u)}" alt="${id}" title="${{divine:"Divine Orb",chaos:"Chaos Orb",exalted:"Exalted Orb"}[id]}"></span>`:moneyTxt(c,P);
}
const picHtml=(url,cls)=>url&&POECDN.test(url)?`<img class="${cls||"pic"}" src="${esc(url)}" alt="" loading="lazy">`:"";

/* ---------- prices from poe.ninja (for net worth & stash finds) ---------- */
let NINJA=null;
async function ninjaPrices(force){
  if(NINJA&&!force&&NINJA.game===curGame()&&Date.now()-NINJA.at<15*60e3) return NINJA;
  const lg=await ninjaLeagueId();
  const P={at:Date.now(),cur:{chaos:1,"Chaos Orb":1},items:{},ex:{},trend:{},tmeta:{},icon:{},div:null,league:lg,game:curGame()};
  const get=async u=>{try{const r=await DESK.http({url:u,cacheMs:15*60e3});return r&&r.data}catch(e){return null}};
  if(P.game==="poe2"){await ninjaPrices2(P,lg,get);NINJA=P;return P}
  for(const t of ["Currency","Fragment"]){const d=await get(`https://poe.ninja/poe1/api/economy/stash/current/currency/overview?league=${encodeURIComponent(lg)}&type=${t}`);pIcons(P,d);(d&&d.lines||[]).forEach(l=>{P.cur[l.currencyTypeName]=l.chaosEquivalent;const tr=trendOf(l);if(tr){P.trend[l.currencyTypeName]=tr;P.tmeta[l.currencyTypeName]={cat:t==="Currency"?"Currency":"Fragments",n:l.receive&&l.receive.count}}})}
  P.div=P.cur["Divine Orb"]||null;
  for(const t of ["DivinationCard","Essence","Oil","Fossil","Resonator","DeliriumOrb","Omen","Tattoo","Artifact","Thread","AllflameEmber","Astrolabe","Runegraft","DjinnCoin"]){
    const d=await get(`https://poe.ninja/poe1/api/economy/exchange/current/overview?league=${encodeURIComponent(lg)}&type=${t}`);
    if(!d||!d.lines) continue;
    const core=d.core||{};const names={};pIcons(P,d);
    [core.items||[],d.items||[]].forEach(items=>(Array.isArray(items)?items:Object.entries(items).map(([id,v])=>({id,...v}))).forEach(x=>{if(x&&x.id&&(x.name||x.text))names[x.id]=x.name||x.text}));
    const primary=String(core.primary||"chaos").toLowerCase();
    const mult=primary.includes("div")?(P.div||0):1;
    d.lines.forEach(l=>{const nm=names[l.id]||l.name;if(nm&&l.primaryValue!=null&&mult){P.ex[nm]=l.primaryValue*mult;const tr=trendOf(l);if(tr){P.trend[nm]=tr;P.tmeta[nm]={cat:marketCat(t)}}}});
  }
  for(const t of ["UniqueWeapon","UniqueArmour","UniqueAccessory","UniqueFlask","UniqueJewel","UniqueMap","SkillGem","ClusterJewel","Invitation","Memory"]){
    const d=await get(`https://poe.ninja/poe1/api/economy/stash/current/item/overview?league=${encodeURIComponent(lg)}&type=${t}`);
    (d&&d.lines||[]).forEach(l=>{l.__type=t;(P.items[l.name]=P.items[l.name]||[]).push(l)});
  }
  NINJA=P;return P;
}
// PoE 2 (poe.ninja's exchange API): values come in core.primary (divine); core.rates.chaos converts to the chaos values the app keeps.
async function ninjaPrices2(P,lg,get){
  const base="https://poe.ninja/poe2/api/economy";
  for(const t of ["Currency","Fragments","Runes","Essences","SoulCores","Idols","Abyss","UncutGems","LineageSupportGems","Ritual","Expedition","Delirium","Breach"]){
    const d=await get(`${base}/exchange/current/overview?league=${encodeURIComponent(lg)}&type=${t}`);
    if(!d||!d.lines||!d.core)continue;
    const k=d.core.primary==="chaos"?1:(d.core.rates&&d.core.rates.chaos)||null;if(!k)continue;
    const names={};[d.core.items||[],d.items||[]].forEach(a=>a.forEach(x=>{if(x&&x.id&&x.name)names[x.id]=x.name}));pIcons(P,d);
    if(d.core.primary==="divine")P.div=k;
    d.lines.forEach(l=>{const nm=names[l.id];if(!nm||l.primaryValue==null)return;const v=l.primaryValue*k;(t==="Currency"?P.cur:P.ex)[nm]=v;P.cur[l.id]=P.cur[l.id]??v;const tr=trendOf(l);if(tr){P.trend[nm]=tr;P.tmeta[nm]={cat:marketCat(t)}}});
  }
  P.cur["Divine Orb"]=P.div||P.cur["Divine Orb"]||null;
  for(const t of ["UniqueWeapons","UniqueArmours","UniqueAccessories","UniqueFlasks","UniqueCharms","UniqueJewels","UniqueSanctumRelics","UniqueTablets"]){
    const d=await get(`${base}/stash/current/item/overview?league=${encodeURIComponent(lg)}&type=${t}`);
    const k=d&&d.core?(d.core.primary==="chaos"?1:(d.core.rates&&d.core.rates.chaos)||P.div):P.div;
    (d&&d.lines||[]).forEach(l=>{if(l.chaosValue==null&&l.primaryValue!=null&&k)l.chaosValue=l.primaryValue*k;l.__type=t;(P.items[l.name]=P.items[l.name]||[]).push(l)});
  }
}
/* ---------- market movers: what's climbing and falling in your league (poe.ninja's 7-day history) ---------- */
function marketCat(t){t=String(t||"");if(/^Unique/.test(t))return "Uniques";if(/Gem/.test(t)&&!/Uncut|Lineage/.test(t))return "Gems";
  const M={DivinationCard:"Divination cards",DeliriumOrb:"Delirium orbs",SoulCores:"Soul cores",UncutGems:"Uncut gems",LineageSupportGems:"Lineage supports",AllflameEmber:"Embers",DjinnCoin:"Djinn coins",ClusterJewel:"Cluster jewels"};
  return M[t]||t.replace(/([a-z])([A-Z])/g,"$1 $2").replace(/^./,c=>c.toUpperCase())}
function dayChange(data){const a=(data||[]).filter(v=>v!=null);if(a.length<2)return null;const x=a[a.length-2],y=a[a.length-1];return ((1+y/100)/(1+x/100)-1)*100}
function marketMovers(P,{span="7d",cat="all",min=null,top=10}={}){
  const rows=[],floor=min!=null?min:(P.game==="poe2"&&P.div?P.div*0.02:5);
  const add=(name,v,tr,c,n)=>{if(v==null||!tr)return;const ch=span==="1d"?dayChange(tr.data):tr.ch;if(ch==null||!isFinite(ch)||Math.abs(ch)>3000)return;rows.push({name,v,ch,data:tr.data,cat:c,n})};
  Object.entries(P.trend||{}).forEach(([nm,tr])=>{const m=(P.tmeta||{})[nm]||{};add(nm,P.cur[nm]??P.ex[nm],tr,m.cat||"Currency",m.n)});
  Object.entries(P.items||{}).forEach(([nm,lines])=>{if(nm.includes(":"))return;const l=(lines||[]).find(x=>!x.links&&!x.variant&&!x.corrupted);if(l)add(nm,l.chaosValue,trendOf(l),marketCat(l.__type),l.listingCount??l.count)});
  const cats=[...new Set(rows.map(r=>r.cat))].sort();
  const ok=rows.filter(r=>r.v>=floor&&(r.n==null||r.n>=10)&&(cat==="all"||r.cat===cat));
  return {risers:ok.filter(r=>r.ch>0).sort((a,b)=>b.ch-a.ch).slice(0,top),fallers:ok.filter(r=>r.ch<0).sort((a,b)=>a.ch-b.ch).slice(0,top),cats,count:ok.length,floor};
}
const MKT={span:"7d",cat:"all",busy:false,err:null,P:null};
async function loadMarket(force){
  if(MKT.busy)return;MKT.busy=true;MKT.err=null;renderMarket();
  try{MKT.P=await ninjaPrices(force);if(MKT.P.game!=="poe2")await ninjaExtras(MKT.P);if(!Object.keys(MKT.P.trend||{}).length&&!Object.keys(MKT.P.items||{}).length)MKT.err="poe.ninja didn't return prices for this league yet."}
  catch(e){MKT.err=e.message||"Couldn't load prices."}
  MKT.busy=false;renderMarket();
}
function renderMarket(){
  const el=$("deskMarket");if(!el)return;
  const P=MKT.P&&MKT.P.game===curGame()?MKT.P:null;
  const val=v=>P&&P.div&&v>=P.div?(v/P.div).toFixed(v>=P.div*10?0:1)+" div":fmt(v)+"c";
  const list=(rows,up)=>rows.length?`<ul class="mkt">${rows.map(r=>`<li>${picHtml(iconOf(P,r.name),"mico")||'<span class="mico"></span>'}<span class="mkt-n"><b>${esc(r.name)}</b><span class="small muted">${esc(r.cat)}</span></span><span class="num small">${moneyHtml(r.v,P)}</span>${typeof trendHtml==="function"?`<span class="mkt-s">${trendHtml({ch:r.ch,data:r.data})}</span>`:`<span class="pill ${up?"good":"bad"} num">${up?"+":""}${r.ch.toFixed(Math.abs(r.ch)<10?1:0)}%</span>`}</li>`).join("")}</ul>`:`<p class="small muted" style="margin:0">Nothing ${up?"climbing":"falling"} much right now.</p>`;
  const m=P?marketMovers(P,{span:MKT.span,cat:MKT.cat}):null;
  el.innerHTML=`<div class="row" style="justify-content:space-between"><h2>Market movers</h2><span class="small muted">${P?`${esc(P.league)} · poe.ninja`:""}</span></div>
    <div class="row small"><div class="seg" role="group" aria-label="Over">${[["1d","Last 24 h"],["7d","7 days"]].map(([v,l])=>`<button data-ms="${v}" aria-pressed="${MKT.span===v}">${l}</button>`).join("")}</div>
      ${m&&m.cats.length?`<label class="row small" for="mkCat">Show<select id="mkCat"><option value="all">Everything</option>${m.cats.map(c=>`<option${MKT.cat===c?" selected":""}>${esc(c)}</option>`).join("")}</select></label>`:""}
      <button class="btn${P?" ghost":""} small" id="mkLoad" style="margin-left:auto"${MKT.busy?" disabled":""}>${MKT.busy?"Loading…":P?"Refresh":"Show movers"}</button></div>
    ${MKT.err?`<p class="small" style="margin:0;color:var(--bad)">${esc(MKT.err)}</p>`:""}
    ${m?`<div class="mkt-g"><div><h3 class="small" style="margin:0 0 4px">Climbing</h3>${list(m.risers,true)}</div><div><h3 class="small" style="margin:0 0 4px">Falling</h3>${list(m.fallers,false)}</div></div>
    <p class="note" style="margin:0">Items worth at least ${val(m.floor)} with enough listings to trust the price. A fast climb on thin trading can reverse just as fast.</p>`:!MKT.busy?emptyBox("See which currency, uniques and other items are rising or falling in price in your league.",[]):""}`;
  el.querySelectorAll("[data-ms]").forEach(b=>b.onclick=()=>{MKT.span=b.dataset.ms;renderMarket()});
  const c=$("mkCat");if(c)c.onchange=()=>{MKT.cat=c.value;renderMarket()};
  $("mkLoad").onclick=()=>loadMarket(!!P);
}
// poe.ninja league for the one you play: SSF and Ruthless have no market, so they use their trade league's prices
function ninjaPick(l,want){
  const n=s=>String(s||"").toLowerCase(),w=n(want);
  const hit=l.find(x=>n(x.id)===w||n(x.name)===w);if(hit)return hit.id;
  const hcOf=s=>/hardcore|\bhc\b/.test(n(s)),hc=hcOf(want),std=/standard/.test(w);
  const base=w.replace(/\b(solo self-found|ssf|ruthless|hardcore|hc)\b/g," ").replace(/\s+/g," ").trim();
  const c=l.filter(x=>hcOf(x.name+" "+x.id)===hc);
  const pick=std?c.find(x=>/standard|^hardcore$/.test(n(x.name))):(c.find(x=>base&&n(x.name).includes(base))||c.find(x=>!/standard|^hardcore$/.test(n(x.name))));
  return ((pick||c[0]||l[0])||{}).id||want;
}
async function ninjaLeagueId(){
  const want=S.league||(LIVE.cfg&&LIVE.cfg.league)||"";
  try{const r=await DESK.http({url:`https://poe.ninja/${isP2()?"poe2":"poe1"}/api/economy/leagues`,cacheMs:3600e3});const l=Array.isArray(r.data)?r.data:[];return l.length?ninjaPick(l,want):(want||"Standard")}catch(e){return want||"Standard"}
}
function priceApiItem(raw,P){
  const it=apiItem(raw,"x");const qty=raw.stackSize||1;
  const each=(()=>{
    if(it.rarity==="CURRENCY"){return P.cur[it.name]??P.ex[it.name]??null}
    if(it.rarity==="DIVINATION") return P.ex[it.name]??null;
    if(it.rarity==="UNIQUE"){const lines=P.items[it.name];if(!lines)return null;const lk=it.links>=5?it.links:0;const c=lines.filter(l=>(l.links||0)===lk);const pool=c.length?c:lines;return Math.min(...pool.map(l=>l.chaosValue).filter(v=>v!=null))}
    if(it.rarity==="GEM"){const lines=P.items[it.name];if(!lines)return null;const lv=propNum(raw,"Level")||1;const q=propNum(raw,"Quality")||0;const c=lines.filter(l=>{const m=String(l.variant||"").match(/^(\d+)(?:\/(\d+))?/);return m&&+m[1]<=lv&&(+m[2]||0)<=q&&!!l.corrupted===!!raw.corrupted});const pool=c.length?c:lines.filter(l=>!l.corrupted);return pool.length?Math.max(...pool.map(l=>l.chaosValue||0)):null}
    return P.ex[it.name]??P.cur[it.name]??null;
  })();
  return each==null||!isFinite(each)?null:each*qty;
}

/* ---------- account tab ---------- */
const ACCT={status:null,chars:null,tabs:null,busy:null,cx:null,cxBusy:false,stashItems:null,lastSyncDiff:null,syncTimer:null,netTimer:null};
async function acctRefreshStatus(){ACCT.status=await DESK.acctStatus();renderAccount()}
async function loadCharacters(){
  ACCT.busy="Loading characters…";renderAccount();
  const r=await DESK.characters({account:ACCT.status&&ACCT.status.accountName});
  ACCT.busy=null;
  if(!r.ok){ACCT.err=r.error;renderAccount();return}
  ACCT.err=null;ACCT.chars=r.data.filter(c=>!c.expired);renderAccount();
}
async function syncCharacter(name,quiet){
  name=name||S.syncChar;if(!name) return;
  if(!quiet){ACCT.busy=`Syncing ${name}…`;renderAccount()}
  const r=await DESK.character({account:ACCT.status&&ACCT.status.accountName,name});
  ACCT.busy=null;
  if(!r.ok){ACCT.err=r.error;renderAccount();return}
  ACCT.err=null;
  const prevC=C&&C!==G?C:null;
  const nb=buildFromCharacter(r.data,prevC);
  ACCT.lastSyncDiff=syncDiff(prevC&&prevC.live?prevC:null,nb);
  C=nb;exC=false;reanalyze();
  recordHistory("current",prevC,nb,null,"synced from your account");
  S.syncChar=name;S.syncAt=Date.now();
  if(r.data.experience){S.expHist=(S.expHist||[]).filter(x=>Date.now()-x.t<6*3600e3).concat([{t:Date.now(),exp:r.data.experience}]).slice(-20)}
  save();
  try{localStorage.setItem("ec330.liveChar",JSON.stringify(r.data))}catch(e){}
  if(r.data.league&&!S.league){S.league=r.data.league}
  renderAll();
}
function startAutoSync(){clearInterval(ACCT.syncTimer);const m=+S.syncEvery||0;if(m>0&&S.syncChar)ACCT.syncTimer=setInterval(()=>syncCharacter(null,true),m*60e3)}
function renderAccount(){
  const el=$("acctConn");if(!el||!DESK) return;
  const st=ACCT.status||{};const c=LIVE.cfg||{};
  el.innerHTML=`<h2>Your GGG account</h2>
    <div class="row"><span class="pill ${st.signedIn?"good":"gold"}">${st.signedIn?`Signed in${st.user?" as "+esc(st.user):""}`:"Using your public profile"}</span>${st.hasSession?'<span class="pill good">POESESSID saved</span>':""}${st.encrypted===false?'<span class="pill warn">Secrets not encrypted on this PC</span>':""}</div>
    <label class="f" for="acName">Account name (with the #1234 part)<input type="text" id="acName" value="${esc(c.accountName||"")}" placeholder="YourName#1234"></label>
    <p class="small muted" style="margin:0">Character sync works with a <b>public</b> profile (pathofexile.com → My Account → Privacy → show characters). Stash features need your POESESSID or a GGG sign-in.</p>
    <details class="small"><summary style="cursor:pointer">POESESSID (for stash tabs)</summary>
      <p class="muted" style="margin:6px 0">Log in at pathofexile.com, press F12 → Application → Cookies → copy <b>POESESSID</b>. It's stored encrypted on this PC and only sent to pathofexile.com. It's like a password: never share it, and log out of the website to invalidate it.</p>
      <div class="row"><input type="password" id="acSess" placeholder="${st.hasSession?"saved: paste to replace":"paste POESESSID"}" style="flex:1"><button class="btn" id="acSessSave">Save</button>${st.hasSession?'<button class="btn ghost" id="acSessClear">Remove</button>':""}</div></details>
    <details class="small"><summary style="cursor:pointer">Official GGG sign-in (OAuth)</summary>
      <p class="muted" style="margin:6px 0">Needs your own OAuth client ID from GGG, registered as a public client with the redirect below. GGG's developer page currently says it can't process new applications, so leave this empty until they reopen. Signing in unlocks the atlas tree check and uploading filters to your account.</p>
      <div class="fgrid"><label class="f" for="acClient">Client ID<input type="text" id="acClient" value="${esc(c.oauthClientId||"")}"></label><label class="f" for="acRedir">Redirect URI<input type="text" id="acRedir" value="${esc(c.oauthRedirect||"http://127.0.0.1:8080/callback")}"></label></div>
      <div class="row">${st.signedIn?'<button class="btn ghost" id="acOut">Sign out</button>':`<button class="btn" id="acIn"${c.oauthClientId?"":" disabled"}>Sign in with GGG</button>`}</div></details>
    ${ACCT.err?`<p class="small" style="margin:0;color:var(--bad)">${esc(ACCT.err)}</p>`:""}${ACCT.busy?`<p class="small muted" style="margin:0">${esc(ACCT.busy)}</p>`:""}`;
  $("acName").onchange=async e=>{LIVE.cfg=await DESK.setConfig({accountName:e.target.value.trim()});await acctRefreshStatus()};
  $("acSessSave").onclick=async()=>{const v=$("acSess").value.trim();if(!v)return;ACCT.status=await DESK.setSession(v);renderAccount()};
  const sc=$("acSessClear");if(sc)sc.onclick=async()=>{ACCT.status=await DESK.setSession("");renderAccount()};
  $("acClient").onchange=async e=>{LIVE.cfg=await DESK.setConfig({oauthClientId:e.target.value.trim()});renderAccount()};
  $("acRedir").onchange=async e=>{LIVE.cfg=await DESK.setConfig({oauthRedirect:e.target.value.trim()})};
  const si=$("acIn");if(si)si.onclick=async()=>{ACCT.busy="Finish signing in in your browser…";renderAccount();const r=await DESK.login();ACCT.busy=null;if(!r.ok)ACCT.err=r.error;else{ACCT.err=null;ACCT.status=r.data}renderAccount()};
  const so=$("acOut");if(so)so.onclick=async()=>{ACCT.status=await DESK.logout();renderAccount()};
  renderCharSync();renderNetWorth();renderRecipes();renderStashFinds();renderCurrencyTrends();renderSales();
}
function renderCharSync(){
  const el=$("acctChar");if(!el) return;
  const chars=ACCT.chars;
  if(typeof isP2==="function"&&isP2()){
    el.innerHTML=`<h2>Live character sync</h2>
    <p class="small" style="margin:0"><span class="pill">PoE 2</span> Not available for PoE 2 characters yet. GGG only shares PoE 2 character data with apps they've approved for their official sign-in, and Exile Companion is still waiting for that approval. It will come here as soon as it's approved.</p>
    <p class="small" style="margin:0"><b>In the meantime:</b> import your character into Path of Building for PoE 2, copy the export code, and paste it on the Build page. Your level and zone already come live from PoE 2's game log.</p>
    <div class="row"><button class="btn primary" id="csP2Build">Open the PoE 2 Build page</button>${S.syncChar?`<span class="small muted">PoE 1 sync (${esc(S.syncChar)}) still runs when you switch back to PoE 1.</span>`:""}</div>`;
    $("csP2Build").onclick=()=>showTab("build");
    return;
  }
  el.innerHTML=`<h2>Live character sync</h2>
    <p class="small" style="margin:0">Pulls your character's gear, gems, passives and level straight from GGG and makes it your <b>Current</b> build, so Progress and the Shopping list stay up to date without PoB.</p>
    <div class="row"><button class="btn" id="csList">${chars?"Refresh list":"Load my characters"}</button>${S.syncChar?`<button class="btn primary" id="csNow">Sync ${esc(S.syncChar)} now</button>`:""}</div>
    ${chars?`<label class="f" for="csPick">Character<select id="csPick"><option value="">Choose…</option>${chars.map(c=>`<option value="${esc(c.name)}"${c.name===S.syncChar?" selected":""}>${esc(c.name)} · ${esc(c.class)} ${c.level} · ${esc(c.league)}</option>`).join("")}</select></label>`:""}
    <label class="f" for="csEvery" style="max-width:260px">Sync automatically<select id="csEvery">${[[0,"Off"],[5,"Every 5 min"],[10,"Every 10 min"],[30,"Every 30 min"]].map(([v,t])=>`<option value="${v}"${(+S.syncEvery||0)===v?" selected":""}>${t}</option>`).join("")}</select></label>
    ${S.syncAt?`<p class="small muted" style="margin:0">Last sync ${new Date(S.syncAt).toLocaleTimeString()}${ACCT.lastSyncDiff?": "+ACCT.lastSyncDiff.map(esc).join(" · "):""}</p>`:""}
    ${xpPerHour()?`<p class="small" style="margin:0"><b>XP per hour:</b> ${fmt(xpPerHour())} (from your last syncs)</p>`:""}
    <p class="note" style="margin:0">GGG's data has no DPS or resistance totals, so those stay at your last Path of Building import (re-import occasionally for exact numbers).</p>`;
  $("csList").onclick=loadCharacters;
  const now=$("csNow");if(now)now.onclick=()=>syncCharacter();
  const pk=$("csPick");if(pk)pk.onchange=()=>{if(pk.value){S.syncChar=pk.value;save();syncCharacter(pk.value);startAutoSync()}};
  $("csEvery").onchange=e=>{S.syncEvery=+e.target.value;save();startAutoSync()};
}
/* ---------- net worth ---------- */
async function loadTabs(){
  const lg=S.league||(LIVE.cfg&&LIVE.cfg.league);
  ACCT.busy="Loading stash tabs…";renderAccount();
  const r=await DESK.stashList({account:ACCT.status&&ACCT.status.accountName,league:lg});
  ACCT.busy=null;if(!r.ok){ACCT.err=r.error;renderAccount();return}
  ACCT.err=null;ACCT.tabs=r.data.filter(t=>!t.hidden&&t.type!=="Folder");
  S.netTabs=S.netTabs||{};renderAccount();
}
async function snapshotNetWorth(auto){
  if(ACCT.snapBusy) return;
  const lg=S.league||(LIVE.cfg&&LIVE.cfg.league);
  if(!ACCT.tabs){await loadTabs();if(!ACCT.tabs)return}
  const tabs=ACCT.tabs.filter(t=>S.netTabs[t.id]!==false);
  ACCT.snapBusy=true;
  try{
    const P=await ninjaExtras(await ninjaPrices(true));
    const byTab={},top=[],keep=[],listedAll=[];let total=0,priced=0,unpriced=0;
    for(let i=0;i<tabs.length;i++){
      const t=tabs[i];ACCT.busy=`Reading tab ${i+1} of ${tabs.length}: ${t.name}`;renderNetWorth();
      const r=await DESK.stashTab({account:ACCT.status&&ACCT.status.accountName,league:lg,tab:t});
      if(!r.ok){ACCT.err=`${t.name}: ${r.error}`;break}
      let sum=0;
      for(const raw of r.data){
        const v=priceApiItem(raw,P);
        if(v!=null){sum+=v;priced++;const nm=stripTags(raw.name)||stripTags(raw.typeLine);const tr=P.trend[nm]||trendOf((P.items[nm]||[])[0]);top.push({name:nm,qty:raw.stackSize||1,v,tab:t.name,icon:raw.icon||null,tr:tr?Math.round(tr.ch*10)/10:null})}else unpriced++;
        if(raw.frameType===2||raw.frameType===3) keep.push({tab:t.name,x:raw.x,y:raw.y,raw});
      }
      byTab[t.name]=sum;total+=sum;
      listedAll.push(...listedFrom(r.data,t.name));
    }
    top.sort((a,b)=>b.v-a.v);
    if(!ACCT.err) recordSales(listedAll,P);
    const snap={t:Date.now(),total,byTab,div:P.div,priced,unpriced,top:top.slice(0,25)};
    S.netWorth=(S.netWorth||[]).concat([{t:snap.t,total,div:P.div}]).slice(-300);
    S.netLatest=snap;save();setTimeout(renderRecipes,0);
    ACCT.stashItems=keep;try{await idbSet("stashItems",keep.map(k=>({tab:k.tab,x:k.x,y:k.y,raw:k.raw})))}catch(e){}
    ACCT.busy=null;
    if(!auto&&S.netWorth.length>1){const prev=S.netWorth[S.netWorth.length-2];DESK.notify({kind:"milestones",title:"Net worth updated",body:`${fmt(total)}c (${total>=prev.total?"+":""}${fmt(total-prev.total)}c since last snapshot)`})}
  }finally{ACCT.snapBusy=false;ACCT.busy=null;renderAccount()}
}
function startNetTimer(){clearInterval(ACCT.netTimer);const m=+S.netEvery||0;if(m>0)ACCT.netTimer=setInterval(()=>snapshotNetWorth(true),m*60e3)}
function lineChart(points,{w=560,h=160,fmtY=v=>fmt(v)+"c"}={}){
  if(points.length<2) return '<p class="small muted" style="margin:0">Take two or more snapshots to see a trend.</p>';
  const xs=points.map(p=>p.t),ys=points.map(p=>p.v);
  const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys)*0.95,y1=Math.max(...ys)*1.05||1;
  const X=t=>40+(t-x0)/(x1-x0||1)*(w-50),Y=v=>h-22-(v-y0)/(y1-y0||1)*(h-34);
  const path=points.map((p,i)=>`${i?"L":"M"}${X(p.t).toFixed(1)},${Y(p.v).toFixed(1)}`).join("");
  const last=points[points.length-1];
  const grid=[0,0.5,1].map(f=>{const v=y0+(y1-y0)*f;return `<line x1="40" x2="${w-10}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)" stroke-dasharray="3 3"/><text x="36" y="${Y(v)+4}" text-anchor="end" font-size="10" fill="var(--muted)">${fmtY(v)}</text>`}).join("");
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" role="img" aria-label="Trend chart">${grid}<path d="${path} L${X(last.t)},${h-22} L${X(points[0].t)},${h-22} Z" fill="var(--gold)" opacity=".12"/><path d="${path}" fill="none" stroke="var(--gold)" stroke-width="2"/><circle cx="${X(last.t)}" cy="${Y(last.v)}" r="4" fill="var(--gold)"/><text x="40" y="${h-6}" font-size="10" fill="var(--muted)">${new Date(x0).toLocaleDateString()}</text><text x="${w-10}" y="${h-6}" font-size="10" fill="var(--muted)" text-anchor="end">${new Date(x1).toLocaleString()}</text></svg>`;
}
// net worth history for a range, in divines (each snapshot's own divine price) or chaos
function netSeries(range,unit){
  const span={day:864e5,week:7*864e5}[range];const now=Date.now();
  const pts=(S.netWorth||[]).filter(p=>!span||now-p.t<=span).map(p=>({t:p.t,v:unit==="div"&&p.div?p.total/p.div:p.total}));
  const fmtv=unit==="div"?(v=>(Math.abs(v)>=100?Math.round(v):v.toFixed(1))+" div"):(v=>fmt(v)+"c");
  if(pts.length<2)return {points:pts,delta:null,perDay:null,fmt:fmtv};
  const d=pts[pts.length-1].v-pts[0].v,days=(pts[pts.length-1].t-pts[0].t)/864e5;
  return {points:pts,delta:d,perDay:days>=0.5?d/days:null,fmt:fmtv};
}
function p2Waiting(el,title,what){el.innerHTML=`<h2>${title}</h2><p class="small" style="margin:0"><span class="pill">PoE 2</span> ${what} GGG only shares PoE 2 stash data with apps they've approved for their official sign-in, and Exile Companion is still waiting for that approval. Switch to PoE 1 in the top bar for your PoE 1 stash.</p>`}
function renderNetWorth(){
  const el=$("acctNet");if(!el) return;
  if(typeof isP2==="function"&&isP2()){p2Waiting(el,"Net worth","Not available for PoE 2 stashes yet.");return}
  const L=S.netLatest, hist=S.netWorth||[];
  el.innerHTML=`<div class="row" style="justify-content:space-between"><h2>Net worth</h2>${L?`<span class="big num" style="font-size:1.8rem">${L.div?(L.total/L.div).toFixed(1)+" div":fmt(L.total)+"c"}</span>`:""}</div>
    ${L?`<p class="small muted" style="margin:0">${fmt(L.total)}c · ${L.priced} priced items${L.unpriced?`, ${L.unpriced} without a price`:""} · ${new Date(L.t).toLocaleString()}</p>`:""}
    ${(()=>{const nw=netSeries(S.nwRange||"week",S.nwUnit||"div");return `<div class="row" style="justify-content:space-between"><div class="seg" role="group" aria-label="Range">${[["day","24 h"],["week","7 days"],["all","All"]].map(([k,l])=>`<button data-nwr="${k}" aria-pressed="${(S.nwRange||"week")===k}">${l}</button>`).join("")}</div>
      <div class="seg" role="group" aria-label="Unit">${[["div","Divines"],["chaos","Chaos"]].map(([k,l])=>`<button data-nwu="${k}" aria-pressed="${(S.nwUnit||"div")===k}">${l}</button>`).join("")}</div></div>
      ${nw.delta!=null?`<p class="small" style="margin:0"><span class="delta ${nw.delta>=0?"pos":"neg"}">${nw.delta>=0?"+":""}${nw.fmt(nw.delta)}</span> <span class="muted">over this range${nw.perDay!=null?` · about ${nw.perDay>=0?"+":""}${nw.fmt(nw.perDay)} a day`:""}</span></p>`:""}
      ${lineChart(nw.points,{fmtY:nw.fmt})}`})()}
    <div class="row"><button class="btn primary" id="nwSnap"${ACCT.snapBusy?" disabled":""}>${ACCT.snapBusy?"Working…":"Take snapshot"}</button><button class="btn ghost" id="nwTabs">${ACCT.tabs?"Reload tabs":"Choose tabs"}</button>
      <label class="small row">Auto<select id="nwEvery">${[[0,"Off"],[30,"30 min"],[60,"1 hour"]].map(([v,t])=>`<option value="${v}"${(+S.netEvery||0)===v?" selected":""}>${t}</option>`).join("")}</select></label></div>
    ${ACCT.busy&&ACCT.snapBusy?`<p class="small muted" style="margin:0">${esc(ACCT.busy)}</p>`:""}
    ${ACCT.tabs?`<details class="small"><summary style="cursor:pointer">Tabs to include (${ACCT.tabs.filter(t=>S.netTabs[t.id]!==false).length}/${ACCT.tabs.length})</summary><div style="display:grid;gap:2px;margin-top:6px;max-height:200px;overflow:auto">${ACCT.tabs.map(t=>`<label class="row"><input type="checkbox" data-nt="${esc(t.id)}"${S.netTabs[t.id]!==false?" checked":""}> ${esc(t.name)} <span class="muted">${esc(t.type||"")}</span></label>`).join("")}</div></details>`:""}
    ${L&&L.top.length?`<details class="small"><summary style="cursor:pointer">Most valuable items</summary><div class="tw"><table><thead><tr><th>Item</th><th>Tab</th><th>Value</th><th>7 days</th></tr></thead><tbody>${L.top.map(x=>`<tr><td>${x.icon&&DESK?`<img src="${esc(x.icon)}" alt="" class="ico">`:""}${x.qty>1?x.qty+"× ":""}${esc(x.name)}</td><td>${esc(x.tab)}</td><td class="num">${moneyHtml(x.v,NINJA)}</td><td>${x.tr!=null?trendHtml({ch:x.tr,data:[]}):""}</td></tr>`).join("")}</tbody></table></div></details>`:""}
    ${L?`<details class="small"><summary style="cursor:pointer">By tab</summary><ul class="clean" style="margin-top:6px">${Object.entries(L.byTab).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<li class="row" style="justify-content:space-between"><span>${esc(k)}</span><span class="num">${moneyHtml(v,NINJA)}</span></li>`).join("")}</ul></details>`:""}
    <p class="note" style="margin:0">Values use poe.ninja prices for currency, fragments, cards, essences and similar, uniques and gems. Rares aren't valued (see Stash finds). Reading tabs is slow on purpose: GGG limits how fast stash data can be fetched.</p>`;
  $("nwSnap").onclick=()=>snapshotNetWorth(false);
  el.querySelectorAll("[data-nwr]").forEach(b=>b.onclick=()=>{S.nwRange=b.dataset.nwr;save();renderNetWorth()});
  el.querySelectorAll("[data-nwu]").forEach(b=>b.onclick=()=>{S.nwUnit=b.dataset.nwu;save();renderNetWorth()});
  $("nwTabs").onclick=loadTabs;
  $("nwEvery").onchange=e=>{S.netEvery=+e.target.value;save();startNetTimer()};
  el.querySelectorAll("[data-nt]").forEach(c=>c.onchange=()=>{S.netTabs[c.dataset.nt]=c.checked;save();renderNetWorth()});
}
/* ---------- stash finds: upgrades for the goal build + things to sell ---------- */
const BASE_FAMILY=[["ring",/\bRing$/],["amulet",/Amulet$|Talisman$/],["belt",/Belt$|Sash$|Stygian Vise$/],["boots",/Boots$|Greaves$|Slippers$|Shoes$/],["gloves",/Gloves$|Gauntlets$|Mitts$|Bracers$/],["helmet",/Helmet$|Helm$|Hood$|Mask$|Cap$|Circlet$|Crown$|Burgonet$|Bascinet$|Tricorne$|Pelt$|Cage$|Sallet$|Coif$|Visage$|Hat$/],["shield",/Shield$|Buckler$|Bundle$|Spirit Shield$/],["quiver",/Quiver$/],["jewel",/Jewel$/],["flask",/Flask$/]];
const familyOf=base=>{const f=BASE_FAMILY.find(([,re])=>re.test(base||""));return f?f[0]:"other"};
function stashFinds(){
  const items=(ACCT.stashItems||[]).map(k=>({...k,it:apiItem(k.raw,"s")}));
  if(!items.length||!G) return {ups:[],sell:[]};
  const goal=slotItemsOf(G).filter(x=>x.item.rarity!=="UNIQUE"&&!/Flask/.test(x.slot));
  const ups=[];
  for(const g of goal){
    const fam=familyOf(g.item.base);
    const must=g.item.mods.filter(m=>!m.crafted).map(m=>({m,w:modWant(m.text)})).filter(x=>x.w.prio>=(/Weapon/.test(g.slot)?3:4));
    if(!must.length) continue;
    const cur=C?(slotItemsOf(C).find(x=>x.slot===g.slot)||{}).item:null;
    const score=it=>{const all=[...it.implicits,...it.mods];return must.filter(x=>all.some(y=>tmpl(y.text)===tmpl(x.m.text)&&(valOf(y.text)??0)>=(valOf(x.m.text)??0)*0.8)).length};
    const curScore=cur?score(cur):0;
    items.filter(s=>s.it.rarity==="RARE"&&(s.it.base===g.item.base||(fam!=="other"&&familyOf(s.it.base)===fam))).forEach(s=>{const sc=score(s.it);if(sc>=2&&sc>curScore)ups.push({slot:g.slot,s,sc,of:must.length,curScore})});
  }
  ups.sort((a,b)=>b.sc-a.sc);
  const sell=[];
  items.forEach(s=>{if(s.it.rarity!=="RARE")return;const good=[...s.it.implicits,...s.it.mods].filter(m=>modWant(m.text).prio>=4).length;if(good>=3&&!ups.some(u=>u.s===s))sell.push({s,good})});
  sell.sort((a,b)=>b.good-a.good);
  return {ups:ups.slice(0,20),sell:sell.slice(0,20)};
}
function renderStashFinds(){
  const el=$("acctFinds");if(!el) return;
  el.hidden=typeof isP2==="function"&&isP2();if(el.hidden)return;
  if(!ACCT.stashItems){el.innerHTML=`<h2>Stash finds</h2>${emptyBox("Take a net worth snapshot first. Then this lists rares in your stash that beat your current gear for the goal build, and rares worth price-checking to sell.",[["Take a snapshot","snapshot"]])}`;return}
  const f=stashFinds();
  const pos=s=>s.x!=null?` · left ${s.x+1}, top ${s.y+1}`:"";
  el.innerHTML=`<h2>Stash finds</h2>
    <h3>Upgrades for your goal build</h3>
    ${f.ups.length?`<ul class="clean small">${f.ups.map(u=>`<li class="sg"><div class="row" style="justify-content:space-between"><b class="t-rare">${u.s.it.icon&&DESK?`<img src="${esc(u.s.it.icon)}" alt="" class="ico">`:""}${esc(u.s.it.name)}</b><span class="pill good">${u.sc}/${u.of} key mods${u.curScore?` (now ${u.curScore})`:""}</span></div><div class="muted">${esc(u.slot)} · ${esc(u.s.it.base)} · tab "${esc(u.s.tab)}"${pos(u.s)}</div></li>`).join("")}</ul>`:'<p class="small muted" style="margin:0">Nothing in the snapshot beats your current gear on the guide\'s key mods.</p>'}
    <h3>Worth a price check</h3>
    ${f.sell.length?`<ul class="clean small">${f.sell.map(x=>`<li class="row" style="justify-content:space-between"><span><b class="t-rare">${esc(x.s.it.name)}</b> <span class="muted">${esc(x.s.it.base)} · "${esc(x.s.tab)}"${pos(x.s)}</span></span><span class="pill gold">${x.good} strong mods</span></li>`).join("")}</ul><p class="small muted" style="margin:0">Hover them in game and press Ctrl+C for a live price.</p>`:'<p class="small muted" style="margin:0">No standout rares found.</p>'}`;
}
/* ---------- currency trends (GGG currency exchange history) ---------- */
// PoE 1 prices against chaos; PoE 2 trades mostly in exalted orbs, so its prices are in exalted (else divine, else chaos)
// PoE 2's history names items by GGG's item IDs (names from poe2ids.js); PoE 1's by trade-site ids
const CX_EX="Metadata/Items/Currency/CurrencyAddModToRare",CX_DIV="Metadata/Items/Currency/CurrencyModValues",CX_CHAOS="Metadata/Items/Currency/CurrencyRerollRare";
const CX_BASES={poe1:["chaos"],poe2:[CX_EX,CX_DIV,CX_CHAOS]};
const CX_UNIT={chaos:"c",[CX_EX]:"ex",[CX_DIV]:"div",[CX_CHAOS]:"c"},CX_WORD={chaos:"chaos",[CX_EX]:"exalted orbs",[CX_DIV]:"divine orbs",[CX_CHAOS]:"chaos"};
function cxSeries(hours,lg,bases){
  for(const base of bases){
    const series={};
    hours.forEach(({id,markets})=>(markets||[]).forEach(m=>{
      if(lg&&m.league&&m.league!==lg) return;
      const pair=m.market_pair||String(m.market_id||"").split("|");
      if(!pair.includes(base)) return;
      const other=pair.find(x=>x!==base);const v=m.volume_traded||{};
      if(!other||!v[base]||!v[other]) return;
      (series[other]=series[other]||[]).push({t:id*1000,v:v[base]/v[other],vol:v[base]});
    }));
    const rows=Object.entries(series).map(([k,pts])=>({k,pts:pts.sort((a,b)=>a.t-b.t),vol:pts.reduce((a,p)=>a+p.vol,0)})).sort((a,b)=>b.vol-a.vol).slice(0,12);
    if(rows.length) return {base,rows};
  }
  return {base:bases[0],rows:[]};
}
async function loadCurrencyTrends(){
  if(ACCT.cxBusy) return;ACCT.cxBusy=true;
  const g=isP2()?"poe2":"poe1",lg=S.league||(LIVE.cfg&&LIVE.cfg.league);
  const nowH=Math.floor(Date.now()/3600e3);
  const hours=[];
  try{
    if(g==="poe2")await loadScriptOnce("poe2ids.js","POE2IDS").catch(()=>{});
    for(let h=24;h>=1;h--){
      const id=(nowH-h)*3600;ACCT.cxMsg=`Loading hour ${25-h} of 24…`;renderCurrencyTrends();
      const r=await DESK.currencyHour(id,g==="poe2"?"poe2":null);
      if(!r.ok){ACCT.cxMsg=r.error;break}
      hours.push({id,markets:r.data&&r.data.markets});
    }
    const out=cxSeries(hours,lg,CX_BASES[g]);
    ACCT.cx=out.rows;ACCT.cxBase=out.base;ACCT.cxGame=g;
    if(ACCT.cx.length) ACCT.cxMsg=null; else if(!ACCT.cxMsg) ACCT.cxMsg=`No currency markets found for ${lg||"your league"} in the last 24 hours.`;
  }finally{ACCT.cxBusy=false;renderCurrencyTrends()}
}
function spark(pts){if(pts.length<2)return"";const ys=pts.map(p=>p.v),a=Math.min(...ys),b=Math.max(...ys);const X=i=>i/(pts.length-1)*80,Y=v=>18-(v-a)/(b-a||1)*16;return `<svg viewBox="0 0 80 20" width="80" height="20" aria-hidden="true"><polyline points="${pts.map((p,i)=>X(i).toFixed(1)+","+Y(p.v).toFixed(1)).join(" ")}" fill="none" stroke="var(--gold)" stroke-width="1.5"/><circle cx="80" cy="${Y(ys[ys.length-1])}" r="2" fill="var(--gold)"/></svg>`}
function renderCurrencyTrends(){
  const el=$("acctCx");if(!el) return;
  const g=isP2()?"poe2":"poe1";if(ACCT.cxGame&&ACCT.cxGame!==g&&!ACCT.cxBusy){ACCT.cx=null;ACCT.cxMsg=null;ACCT.cxGame=null}
  const base=ACCT.cxBase&&ACCT.cxGame===g?ACCT.cxBase:CX_BASES[g][0],unit=CX_UNIT[base]||base;
  const N=window.POE2IDS&&POE2IDS.n||{};
  const pretty=k=>/^Metadata\//.test(k)?(N[k.replace("Metadata/Items/","")]||k.split("/").pop().replace(/([a-z])([A-Z])/g,"$1 $2")):k.replace(/[-_]/g," ").replace(/\b\w/g,c=>c.toUpperCase());
  el.innerHTML=`<h2>Currency trends</h2>
    <p class="small" style="margin:0">Hourly trade data from GGG's currency exchange for your league: what each currency has been worth in ${CX_WORD[base]||base} over the last 24 hours${g==="poe2"?" (Path of Exile 2)":""}.</p>
    <div class="row"><button class="btn" id="cxLoad"${ACCT.cxBusy?" disabled":""}>${ACCT.cx?"Refresh":"Load last 24 hours"}</button></div>
    ${ACCT.cxMsg?`<p class="small muted" style="margin:0">${esc(ACCT.cxMsg)}</p>`:""}
    ${ACCT.cx&&ACCT.cx.length?`<div class="tw"><table><thead><tr><th>Currency</th><th>Now</th><th>24h</th><th>Trend</th><th>Hint</th></tr></thead><tbody>${ACCT.cx.map(c=>{const a=c.pts[0].v,b=c.pts[c.pts.length-1].v,ch=(b-a)/a*100;return `<tr><td>${esc(pretty(c.k))}</td><td class="num">${b>=10?fmt(b):b.toFixed(2)}${unit}</td><td class="num delta ${ch>=0?"pos":"neg"}">${ch>=0?"+":""}${ch.toFixed(1)}%</td><td>${spark(c.pts)}</td><td class="small muted">${ch>5?"Rising: hold if you can":ch<-5?"Falling: sell sooner":"Steady"}</td></tr>`}).join("")}</tbody></table></div>`:""}
    <p class="note" style="margin:0">Hints only look at the last 24 hours and aren't financial advice, even in Wraeclast.</p>`;
  $("cxLoad").onclick=loadCurrencyTrends;
}

/* ---------- atlas: notables per mechanic (all) + reading your tree (desktop, signed in) ---------- */
const STRAT_MECH={legion:"legion",abyss:"abyss",expedition:"expedition",ritual:"ritual",breach:"breach",harvest:"harvest",essence:"essence",strongbox:"strongbox",ultimatum:"ultimatum",blight:"blight",covens:null,unwavering:"threads"};
function atlasNodesFor(mech){return Object.entries(ATLAS).filter(([id,n])=>n[2]===mech&&(n[1]==="n"||n[1]==="k")).map(([id,n])=>({id,name:n[0],kind:n[1],stats:(n[3]||[]).map(stripTags)}))}
function renderAtlasTree(){
  const el=$("atlasTree");if(!el) return;
  const strat=STRATS.find(s=>s.id===S.strat)||primaryStrat();
  const mech=STRAT_MECH[strat.id];
  const have=new Set(S.atlasHashes||[]);
  const manual=S.atlasManual||{};
  const nodes=mech?atlasNodesFor(mech):[];
  const kst=Object.entries(ATLAS).filter(([,n])=>n[1]==="k").map(([id,n])=>({id,name:n[0],stats:(n[3]||[]).map(stripTags)}));
  const taken=id=>have.has(+id)||have.has(String(id))||manual[id];
  const counts={};(S.atlasHashes||[]).forEach(h=>{const n=ATLAS[h];if(n&&n[1]!=="m")counts[n[2]]=(counts[n[2]]||0)+1});
  const canRead=DESK&&ACCT.status&&ACCT.status.signedIn;
  el.innerHTML=`<h2>Atlas notables for ${esc(strat.name)}</h2>
    <p class="small muted" style="margin:0">From GGG's 3.30 atlas tree data. ${S.atlasHashes?`Read from your account ${new Date(S.atlasAt).toLocaleString()}: ${S.atlasHashes.length} points spent.`:"Tick the ones you've taken, or read your tree from your account (desktop app, GGG sign-in)."}</p>
    ${DESK?`<div class="row"><button class="btn" id="atRead"${canRead?"":" disabled"}>Read my atlas tree</button>${canRead?"":'<span class="small muted">Needs a GGG sign-in (Settings)</span>'}</div>`:""}
    ${S.atlasHashes&&Object.keys(counts).length?`<div class="row">${Object.entries(counts).sort((a,b)=>b[1]-a[1]).slice(0,8).map(([k,v])=>`<span class="pill ${k===mech?"good":""}">${esc(k)} ${v}</span>`).join("")}</div>`:""}
    ${nodes.length?`<ul class="clean small">${nodes.map(n=>`<li><label class="check ${taken(n.id)?"done":""}"><input type="checkbox" data-atl="${n.id}"${taken(n.id)?" checked":""}${have.size?" disabled":""}><div><div class="t"><b>${esc(n.name)}</b>${n.kind==="k"?' <span class="tag trial">keystone</span>':""}</div><div class="muted">${esc(n.stats.join(" "))}</div></div></label></li>`).join("")}</ul>`:`<p class="small muted" style="margin:0">${strat.id==="covens"?"Covens & Fates has no atlas cluster: it's the league mechanic.":"No dedicated notables for this one."}</p>`}
    <details class="small"><summary style="cursor:pointer">All keystones (${kst.length})</summary><ul class="clean" style="margin-top:6px">${kst.map(k=>`<li><b${taken(k.id)?' style="color:var(--good)"':""}>${esc(k.name)}</b> <span class="muted">${esc(k.stats.join(" "))}</span></li>`).join("")}</ul></details>`;
  el.querySelectorAll("[data-atl]").forEach(c=>c.onchange=()=>{S.atlasManual=S.atlasManual||{};S.atlasManual[c.dataset.atl]=c.checked;save();renderAtlasTree()});
  const rb=$("atRead");if(rb)rb.onclick=async()=>{rb.disabled=true;rb.textContent="Reading…";const r=await DESK.leagueAccount({league:S.league||(LIVE.cfg&&LIVE.cfg.league)});
    if(r.ok){const trees=(r.data&&r.data.atlas_passive_trees)||[];const t=trees[0]||{hashes:[]};S.atlasHashes=t.hashes||[];S.atlasAt=Date.now();save()}else{rb.textContent=r.error}
    renderAtlasTree()};
}

/* ---------- loot filter rules for the build (all; desktop writes the file) ---------- */
const q=s=>`"${String(s).replace(/"/g,"")}"`;
function filterRules(){
  const p2=typeof isP2==="function"&&isP2();
  // PoE 2: the bases come from your PoE 2 build (its own Build page)
  const gb=p2?(window.Poe2&&Poe2.goalBases?Poe2.goalBases():null):null;
  if(p2?!gb:!G) return "";
  const goal=p2?[]:slotItemsOf(G);
  const rareBases=p2?gb.rare:[...new Set(goal.filter(x=>x.item.rarity!=="UNIQUE"&&!/Flask|jewel/i.test(x.slot)).map(x=>x.item.base).filter(Boolean))];
  const uniqueBases=p2?gb.unique:[...new Set(goal.filter(x=>x.item.rarity==="UNIQUE").map(x=>x.item.base).filter(Boolean))];
  const have=C&&C!==G?new Set(currentSkills(C).flatMap(s=>s.gems.map(g=>gemNorm(g.name)))):new Set();
  // PoE 2 gems drop uncut and links don't exist, so its filter keeps to the bases
  const gems=p2?[]:[...new Set(buildGemList(G).filter(g=>!have.has(gemNorm(g.name))).map(g=>{const i=gemInfo(g.name);return i&&i.i!=null?GEMDB[i.i][0]:null}).filter(Boolean))];
  const who=p2?`${gb.sum&&(gb.sum.asc||gb.sum.cls)||"your PoE 2 build"}${gb.sum&&gb.sum.skill?` (${gb.sum.skill})`:""}`:`${G.ascend||G.className} (${T?T.main:mainSkillName(G)})`;
  const L=[`# ===== Exile Companion: rules for ${who} =====`,`# Generated ${new Date().toLocaleString()}. These come first so they win over the filter below.`,""];
  if(rareBases.length) L.push("# Goal build bases (rare, high item level)","Show",'\tRarity Rare',`\tBaseType == ${rareBases.map(q).join(" ")}`,"\tItemLevel >= 75","\tSetFontSize 45","\tSetBorderColor 201 164 92 255","\tSetBackgroundColor 40 30 15 240","\tPlayAlertSound 2 250","\tMinimapIcon 1 Yellow Star","\tPlayEffect Yellow","");
  if(rareBases.length) L.push("# Same bases for crafting (normal, item level 84+)","Show","\tRarity Normal",`\tBaseType == ${rareBases.map(q).join(" ")}`,"\tItemLevel >= 84","\tSetFontSize 40","\tSetBorderColor 201 164 92 200","\tMinimapIcon 2 Yellow Diamond","");
  if(uniqueBases.length) L.push("# Bases of the build's uniques","Show","\tRarity Unique",`\tBaseType == ${uniqueBases.map(q).join(" ")}`,"\tSetFontSize 45","\tSetBorderColor 175 96 37 255","\tSetBackgroundColor 50 25 10 240","\tPlayAlertSound 3 300","\tMinimapIcon 0 Orange Star","\tPlayEffect Orange","");
  if(gems.length) L.push("# Gems your character still needs","Show",'\tClass == "Skill Gems" "Support Gems"',`\tBaseType == ${gems.map(q).join(" ")}`,"\tSetFontSize 42","\tSetBorderColor 27 162 155 255","\tPlayAlertSound 6 200","\tMinimapIcon 1 Cyan Triangle","");
  if(!p2) L.push("# Campaign helpers: 4-links while levelling","Show","\tLinkedSockets >= 4","\tAreaLevel < 68","\tSetBorderColor 255 255 255 255","\tSetFontSize 40","");
  L.push(`# ===== end of Exile Companion rules =====`,"");
  return L.join("\n");
}
/* NeverSink's filter, the latest from his GitHub (MIT licence), saved into the game's filter folder */
function neverSinkHtml(){
  if(!DESK)return "";
  const lv=S.nsLevel!=null?S.nsLevel:2,names=["Soft","Regular","Semi-strict","Strict","Very strict","Uber strict","Uber plus strict"];
  return `<div class="row nsrow"><label class="f" for="nsLvl">NeverSink's filter<select id="nsLvl">${names.map((n,i)=>`<option value="${i}"${i===lv?" selected":""}>${n}</option>`).join("")}</select></label><button class="btn ghost" id="nsGet">Get the latest</button></div>
    <p class="small muted" id="nsMsg" style="margin:0">Downloads NeverSink's ${isP2()?"PoE 2 ":""}filter from <a href="#" id="nsLink">his GitHub</a> into your filter folder (MIT licence). Soft shows the most; strict hides more as you progress.</p>`;
}
function bindNeverSink(after){
  const b=$("nsGet");if(!b)return;
  $("nsLvl").onchange=e=>{S.nsLevel=+e.target.value;save()};
  $("nsLink").onclick=e=>{e.preventDefault();DESK.openExternal(isP2()?"https://github.com/NeverSinkDev/NeverSink-Filter-for-PoE2":"https://github.com/NeverSinkDev/NeverSink-Filter")};
  b.onclick=async()=>{b.disabled=true;$("nsMsg").textContent="Downloading…";
    const r=await DESK.neverSink(+$("nsLvl").value);b.disabled=false;
    if(!r.ok){$("nsMsg").textContent=r.error;return}
    $("nsMsg").innerHTML=`${r.data.already?"You already have the latest":"Saved"} <b>${esc(r.data.name)}</b>${r.data.version?` (version ${esc(r.data.version)})`:""}. Credit: NeverSink, MIT licence.`;
    if(after)after(r.data.name)};
}
function renderFilterBuilder(){
  // PoE 1: on the Shopping list; PoE 2: on the PoE 2 Build page (the Shopping list is PoE 1 only)
  const p2=isP2(),el=$(p2?"p2Filter":"shopFilter"),other=$(p2?"shopFilter":"p2Filter");if(other)other.innerHTML="";if(!el) return;
  const rules=filterRules();
  if(isP2()&&!rules){el.innerHTML=`<h2>Loot filter for your build</h2><p class="small muted" style="margin:0">Import your PoE 2 build above and this makes a loot filter add-on that highlights its bases and its uniques' bases.</p>`;return}
  el.innerHTML=`<h2>Loot filter for your build</h2>
    <p class="small" style="margin:0">Rules that make your goal build's bases${isP2()?" and":","} the uniques' bases${isP2()?"":" and the gems you still need"} stand out with a border, sound and minimap icon. ${DESK?"Pick your usual filter and the app writes a combined copy into the game's filter folder.":"Copy them to the very top of your .filter file."}</p>
    ${DESK?`<div class="row"><label class="f" for="flBase" style="flex:1">Your current filter<select id="flBase"><option value="">Loading…</option></select></label></div>
      ${neverSinkHtml()}
      <div class="row"><button class="btn primary" id="flWrite">Write ExileCompanion.filter</button>${ACCT.status&&ACCT.status.signedIn?'<button class="btn" id="flUpload">Upload to my GGG account (private)</button>':""}</div>
      <p class="small muted" id="flMsg" style="margin:0">In game: Options → Game → Item Filter → choose <b>ExileCompanion</b>. Write it again whenever your build changes.</p>`:""}
    <details class="small"><summary style="cursor:pointer">Show the rules</summary>${copyBox("flRules","Paste at the top of any filter",rules)}</details>`;
  bindCopy(el);
  if(!DESK) return;
  DESK.listFilters().then(r=>{const s=$("flBase");if(!s)return;const files=r.files.filter(f=>!/^ExileCompanion/i.test(f.name));s.innerHTML=files.length?files.map(f=>`<option value="${esc(f.name)}"${f.name===S.filterBase?" selected":""}>${esc(f.name)}</option>`).join(""):'<option value="">No filters found: rules only</option>';ACCT.filterDir=r.dir});
  $("flBase").onchange=e=>{S.filterBase=e.target.value;save()};
  bindNeverSink(name=>{S.filterBase=name;save();renderFilterBuilder()});
  $("flWrite").onclick=async()=>{
    const base=$("flBase").value;let text=rules;
    if(base){const r=await DESK.readFilter(base);if(!r.ok){$("flMsg").textContent=r.error;return}text=rules+"\n# ===== "+base+" =====\n"+r.data}
    const w=await DESK.writeFilter("ExileCompanion.filter",text);
    $("flMsg").innerHTML=w.ok?`Saved to <span class="code" style="display:inline;padding:1px 4px">${esc(w.data)}</span>. In game: Options → Game → Item Filter → <b>ExileCompanion</b>. If it's already selected, type <b>/reloaditemfilter</b> in chat.`:esc(w.error);
  };
  const up=$("flUpload");if(up)up.onclick=async()=>{
    const base=$("flBase").value;let text=rules;
    if(base){const r=await DESK.readFilter(base);if(r.ok)text=rules+"\n"+r.data}
    const realm=isP2()?"poe2":"pc";
    const list=await DESK.remoteFilters();const ex=list.ok?list.data.find(f=>f.filter_name==="Exile Companion"&&(f.realm||"pc")===realm):null;
    const r=await DESK.saveRemoteFilter({id:ex&&ex.id,name:"Exile Companion",text,realm});
    $("flMsg").textContent=r.ok?`Uploaded to your account for ${realm==="poe2"?"Path of Exile 2":"Path of Exile"}${r.data&&r.data.validation&&r.data.validation.valid===false?" (GGG says it has errors: check it in game)":""}. Pick "Exile Companion" in game.`:r.error;
  };
}

/* ---------- trades (log whispers) ----------
   Incoming requests (people buying from you) and outgoing ones (you buying), read from Client.txt.
   Every button only copies text for you to paste in game: the app never types or sends anything. */
const TRADES=[],BUYS=[];
const CUR_CODE={chaos:"Chaos Orb",divine:"Divine Orb",exalted:"Exalted Orb",exa:"Exalted Orb",alch:"Orb of Alchemy",alt:"Orb of Alteration",fusing:"Orb of Fusing",chrome:"Chromatic Orb",regal:"Regal Orb",vaal:"Vaal Orb",annul:"Orb of Annulment",gcp:"Gemcutter's Prism",mirror:"Mirror of Kalandra",chance:"Orb of Chance",scour:"Orb of Scouring",regret:"Orb of Regret",blessed:"Blessed Orb",jew:"Jeweller's Orb"};
function unitPrice(P,name){if(!P||!name)return null;const n=CUR_CODE[String(name).toLowerCase()]||name;
  if(P.cur[n]!=null)return P.cur[n];if(P.ex[n]!=null)return P.ex[n];const l=(P.items[n]||[]).filter(x=>!x.links||x.links<5).sort((a,b)=>a.chaosValue-b.chaosValue)[0];return l?l.chaosValue:null}
// is the buyer's offer (bulk) or your own listing price (single item) in line with poe.ninja?
function fairHint(tr,P){
  if(!P)return null;
  const pay=(+String(tr.amount).replace(/,/g,""))*(unitPrice(P,tr.currency)??NaN);if(!isFinite(pay)||pay<=0)return null;
  let qty=1,name=tr.item;const m=String(tr.item).match(/^([\d.,]+) (.+)$/);if(tr.bulk&&m){qty=+m[1].replace(/,/g,"");name=m[2]}
  const each=unitPrice(P,name);if(each==null)return null;
  const worth=qty*each,r=pay/worth;
  if(tr.dir==="out")return r>1.15?{cls:"warn",text:`Paying ${Math.round((r-1)*100)}% over poe.ninja`}:r<0.85?{cls:"good",text:`${Math.round((1-r)*100)}% under poe.ninja`}:{cls:"",text:"Close to poe.ninja"};
  return tr.bulk?(r<0.85?{cls:"bad",text:`Offer is ${Math.round((1-r)*100)}% under poe.ninja`}:r>1.15?{cls:"good",text:`${Math.round((r-1)*100)}% over poe.ninja`}:{cls:"",text:"Fair (close to poe.ninja)"})
    :(r<0.75?{cls:"warn",text:`Your price is ${Math.round((1-r)*100)}% under poe.ninja (~${fmt(worth)}c)`}:null);
}
const DEFAULT_REPLIES=[{l:"One moment",t:"@{name} One moment please, finishing a map."},{l:"Thanks",t:"@{name} Thanks, good luck!"}];
const fillReply=(t,tr)=>String(t).replace(/\{name\}/g,tr.name).replace(/\{item\}/g,tr.item).replace(/\{price\}/g,`${tr.amount} ${tr.currency}`);
/* ---------- chat scanner: alerts when chat mentions your keywords (from the game log only) ---------- */
const CHAT_CH=[["trade","Trade"],["global","Global"],["local","Local"],["party","Party"],["guild","Guild"]];
function chatCfg(){const c=S.chatScan||(S.chatScan={on:false,words:[],ch:{trade:true,global:true},overlay:true,notify:true,sound:false,ignore:[],hits:[]});c.ch=c.ch||{};c.words=c.words||[];c.ignore=c.ignore||[];c.hits=c.hits||[];return c}
// a keyword is plain text (case-insensitive), or /regex/ ; "-word" on the same line excludes messages with that word
function chatRules(words){return (words||[]).map(w=>String(w).trim()).filter(Boolean).slice(0,40).map(line=>{
  const parts=line.split(/\s+(?=-\S)/),main=parts[0],not=parts.slice(1).map(x=>x.slice(1).toLowerCase()).filter(Boolean);
  let test;const m=main.match(/^\/(.+)\/$/);if(m){try{const re=new RegExp(m[1],"i");test=t=>re.test(t)}catch(e){test=()=>false}}else{const k=main.toLowerCase();test=t=>t.toLowerCase().includes(k)}
  return {line,main,test:t=>test(t)&&!not.some(n=>t.toLowerCase().includes(n))}})}
function chatMatch(e,c,rules){
  if(!e||e.type!=="chat"||!c.on||!c.ch[e.ch])return null;
  if(c.ignore.some(n=>n.toLowerCase()===String(e.name).toLowerCase()))return null;
  if(S.logChar&&e.name===S.logChar)return null;          // your own messages
  const r=rules.find(x=>x.test(e.text));return r?r.main:null;
}
const CHAT_SEEN=new Map();
function onChatEvents(evs){
  const c=chatCfg();if(!c.on||!c.words.length)return;const rules=chatRules(c.words);let n=0;
  for(const e of evs){const k=chatMatch(e,c,rules);if(!k)continue;
    const key=e.name+"|"+e.text;if(CHAT_SEEN.has(key)&&Date.now()-CHAT_SEEN.get(key)<5*60e3)continue;CHAT_SEEN.set(key,Date.now());if(CHAT_SEEN.size>500)CHAT_SEEN.delete(CHAT_SEEN.keys().next().value);
    c.hits.unshift({t:e.t||Date.now(),ch:e.ch,name:e.name,text:e.text,k});n++;
    const msg=`${e.ch==="trade"?"Trade":e.ch[0].toUpperCase()+e.ch.slice(1)} · ${e.name}: ${e.text}`.slice(0,200);
    if(c.overlay&&DESK&&DESK.overlayHint)DESK.overlayHint(msg);
    if(c.notify&&DESK&&DESK.notify)DESK.notify({kind:"chat",title:`Chat: "${k}"`,body:`${e.name}: ${e.text}`.slice(0,240)});
    if(c.sound&&typeof SND!=="undefined")SND.warn();
  }
  if(n){c.hits=c.hits.slice(0,40);save();renderChatCard()}
}
function renderChatCard(){
  const el=$("deskChat");if(!el)return;const c=chatCfg();
  el.innerHTML=`<h2>Chat scanner</h2>
    <p class="small" style="margin:0">Get an alert when chat mentions something you want, like an item you're hunting or "carry". It reads chat from your game log only.</p>
    <label class="row small"><input type="checkbox" id="chOn"${c.on?" checked":""}> Scan chat</label>
    <label class="small" for="chWords">Keywords, one per line. <span class="muted">Text matches anywhere, any case. Add <code>-word</code> to skip messages with that word, or write <code>/regex/</code>.</span></label>
    <textarea id="chWords" rows="4" placeholder="Mageblood -wtb&#10;carry&#10;/\\bmirror (service|tier)\\b/">${esc(c.words.join("\n"))}</textarea>
    <div class="row small" role="group" aria-label="Channels">${CHAT_CH.map(([k,l])=>`<label class="row" style="gap:4px"><input type="checkbox" data-chch="${k}"${c.ch[k]?" checked":""}> ${l}</label>`).join("")}</div>
    <div class="row small" role="group" aria-label="Alerts"><label class="row" style="gap:4px"${OVL()?"":" hidden"}><input type="checkbox" id="chOv"${c.overlay?" checked":""}> On the overlay</label><label class="row" style="gap:4px"><input type="checkbox" id="chNt"${c.notify?" checked":""}> Windows notification</label><label class="row" style="gap:4px"><input type="checkbox" id="chSd"${c.sound?" checked":""}> Sound</label></div>
    ${c.ignore.length?`<p class="small muted" style="margin:0">Ignoring: ${c.ignore.map((n,i)=>`${esc(n)} <button class="btn ghost small" data-chun="${i}" aria-label="Stop ignoring ${esc(n)}">×</button>`).join(" ")}</p>`:""}
    ${c.hits.length?`<h3>Recent matches</h3><ul class="clean small" style="display:grid;gap:6px;max-height:260px;overflow:auto">${c.hits.map((h,i)=>`<li class="sg"><div class="row" style="justify-content:space-between"><b>${esc(h.name)}</b><span class="muted">${esc(h.ch)} · ${new Date(h.t).toLocaleTimeString()}</span></div>
      <div>${esc(h.text)}</div><div class="row" style="margin-top:4px"><button class="btn ghost small" data-chw="${i}">Copy whisper</button><button class="btn ghost small" data-chig="${i}">Ignore ${esc(h.name)}</button></div></li>`).join("")}</ul>
      <button class="btn ghost small" id="chClear">Clear matches</button>`:`<p class="small muted" style="margin:0">${c.on&&c.words.length?"No matches yet.":"Add keywords and turn it on."}</p>`}`;
  $("chOn").onchange=e=>{c.on=e.target.checked;save();renderChatCard()};
  $("chWords").onchange=e=>{c.words=e.target.value.split("\n").map(x=>x.trim()).filter(Boolean).slice(0,40);save();renderChatCard()};
  el.querySelectorAll("[data-chch]").forEach(b=>b.onchange=()=>{c.ch[b.dataset.chch]=b.checked;save()});
  $("chOv").onchange=e=>{c.overlay=e.target.checked;save()};$("chNt").onchange=e=>{c.notify=e.target.checked;save()};$("chSd").onchange=e=>{c.sound=e.target.checked;save()};
  el.querySelectorAll("[data-chw]").forEach(b=>b.onclick=()=>{const h=c.hits[+b.dataset.chw];DESK.copy(`@${h.name} Hi, about your message: "${h.text.slice(0,80)}"`);b.textContent="Copied"});
  el.querySelectorAll("[data-chig]").forEach(b=>b.onclick=()=>{const h=c.hits[+b.dataset.chig];c.ignore=[...new Set([...c.ignore,h.name])].slice(0,100);c.hits=c.hits.filter(x=>x.name!==h.name);save();renderChatCard()});
  el.querySelectorAll("[data-chun]").forEach(b=>b.onclick=()=>{c.ignore.splice(+b.dataset.chun,1);save();renderChatCard()});
  const cl=$("chClear");if(cl)cl.onclick=()=>{const prev=c.hits;c.hits=[];save();renderChatCard();toast("Matches cleared.",()=>{c.hits=prev;save();renderChatCard()})};
}
function onTradeEvents(evs){
  let changed=false;const tc=tradeCfg();
  for(const e of evs){
    if(e.type==="whisper"&&e.trade&&e.dir==="in"){
      if(tc.ignore.some(n=>n.toLowerCase()===String(e.name).toLowerCase()))continue;
      TRADES.unshift({name:e.name,t:e.t,...e.trade,dir:"in",joined:false,state:"new"});changed=true;
      if(tc.sound)SND.cue(e.trade.bulk?"bulk":"trade",tc.vol)}
    else if(e.type==="whisper"&&e.trade&&e.dir==="out"){if(!BUYS.some(x=>x.name===e.name&&x.item===e.trade.item&&Date.now()-x.t<10*60e3)){BUYS.unshift({name:e.name,t:e.t,...e.trade,dir:"out"});changed=true}}
    else if(e.type==="join"){const tr=TRADES.find(x=>x.name===e.name&&Date.now()-x.t<30*60e3);if(tr){tr.joined=true;tr.joinedAt=e.t||Date.now();changed=true;if(tc.sound)SND.cue("arrive",tc.vol);if(S.stashAuto!==false&&STASH_ST.calibrated&&tr.tab&&tr.left)stashShow(tr,true);DESK.notify({kind:"trades",title:`${e.name} is here`,body:`Buyer for ${tr.item} joined your area.`})}
      else{const b=BUYS.find(x=>x.name===e.name&&Date.now()-x.t<30*60e3);if(b){b.met=e.t||Date.now();changed=true}}}
    else if(e.type==="leave"){const b=BUYS.find(x=>x.name===e.name&&x.met);if(b)b.leftAt=e.t||Date.now()}
    else if(e.type==="tradeDone"){if(onTradeAccepted(e.t||Date.now()))changed=true}
  }
  TRADES.splice(12);BUYS.splice(8);
  if(changed){renderTrades();publishOverlay();if(DESK&&typeof ninjaPrices==="function")ninjaPrices(false).then(P=>{[...TRADES,...BUYS].forEach(t=>{if(t.hint===undefined)t.hint=fairHint(t,P)});renderTrades()}).catch(()=>{})}
}
function tradeCmds(tr){
  const own=(S.tradeReplies||DEFAULT_REPLIES).filter(r=>r&&r.l&&r.t).map(r=>[r.l,fillReply(r.t,tr)]);
  if(tr.dir==="out")return [["Visit hideout",`/hideout ${tr.name}`],["Still for sale?",`@${tr.name} Hi, is your ${tr.item} still for sale?`],["Thanks",`@${tr.name} Thanks!`]];
  return [["Invite",`/invite ${tr.name}`],["Trade",`/tradewith ${tr.name}`],["Sold",`@${tr.name} Sorry, that item is sold.`],["Kick",`/kick ${tr.name}`],...own];
}
/* ---------- stash highlight: outline a trade's item on a grid over the stash (desktop) ---------- */
let STASH_ST={calibrated:false};
const quadTab=name=>!!name&&(S.quadTabs||[]).some(q=>q.toLowerCase()===String(name).toLowerCase());
function stashShow(tr,auto){
  if(!DESK||!DESK.stashHighlight||!tr||!tr.left)return;
  if(!STASH_ST.calibrated&&!auto){toast("Line up the stash grid once first (Desktop tools → Stash highlight).",()=>{showTab("desktop");DESK.stashCalibrate()},"Line it up");return}
  DESK.stashHighlight({left:tr.left,top:tr.top,item:tr.item,price:tr.amount?`${tr.amount} ${tr.currency}`:"",buyer:tr.name,quad:quadTab(tr.tab),seconds:S.stashSecs||20});
}
function latestStashTrade(){return TRADES.filter(t=>t.tab&&t.left).sort((a,b)=>(!!b.joined-!!a.joined)||(b.t-a.t))[0]||null}
function renderStashCard(){
  const el=$("deskStash");if(!el)return;
  el.innerHTML=`<h2>Stash highlight</h2>
    <p class="small" style="margin:0">When someone buys from you, the app outlines the item on a see-through grid over your stash, using the tab and position in their whisper. It only draws on top of the game; it doesn't read your screen.</p>
    <div class="row"><span class="pill ${STASH_ST.calibrated?"good":"warn"}">${STASH_ST.calibrated?"Grid lined up":"Not lined up yet"}</span>
      <button class="btn ${STASH_ST.calibrated?"ghost":"primary"} small" id="stCal">${STASH_ST.calibrated?"Line it up again":"Line up the grid"}</button>
      <button class="btn ghost small" id="stTest"${STASH_ST.calibrated?"":" disabled"}>Test (top-left cell)</button></div>
    <label class="row small"><input type="checkbox" id="stAuto"${S.stashAuto!==false?" checked":""}> Show it automatically when the buyer arrives in your hideout</label>
    <div class="row small"><label for="stQuad">Quad tabs (names, comma-separated)</label><input id="stQuad" value="${esc((S.quadTabs||[]).join(", "))}" placeholder="e.g. Sell, Q1" style="flex:1;min-width:160px"></div>
    <div class="row small"><label for="stSecs">Show for</label><input id="stSecs" type="number" min="3" max="120" value="${S.stashSecs||20}" style="width:70px"> seconds</div>
    <p class="small muted" style="margin:0">${esc(keyName((LIVE.cfg&&LIVE.cfg.stashHotkey)||"Ctrl+Shift+G"))} shows the latest trade's item (press again to hide). Positions past 12 use the quad grid automatically. Line it up again if you change resolution or UI scale.</p>`;
  $("stCal").onclick=()=>DESK.stashCalibrate();
  $("stTest").onclick=()=>DESK.stashHighlight({left:1,top:1,item:"Test: top-left cell",price:"",seconds:8});
  $("stAuto").onchange=e=>{S.stashAuto=e.target.checked;save()};
  $("stQuad").onchange=e=>{S.quadTabs=e.target.value.split(",").map(x=>x.trim()).filter(Boolean).slice(0,30);save()};
  $("stSecs").onchange=e=>{S.stashSecs=Math.max(3,Math.min(120,+e.target.value||20));save()};
}
if(DESK&&DESK.stashStatus){
  DESK.stashStatus().then(st=>{STASH_ST=st||STASH_ST;renderStashCard()}).catch(()=>{});
  DESK.onStashStatus(st=>{STASH_ST=st||STASH_ST;renderStashCard();if(st&&st.calibrated)toast("Stash grid saved. Trades will now show where the item is.")});
  DESK.onStashHotkey(()=>{const tr=latestStashTrade();if(tr)stashShow(tr);else if(DESK.overlayHint)DESK.overlayHint("No trade request with a stash position yet.")});
}
/* a mini stash tab for a trade request: the whispered cell, and (with stash access) the tab's items with GGG's pictures */
const STASHVIEW={};   // tab name (lower case) -> {items, quad, at} or {err, at}
function tabByName(name){return (ACCT.tabs||[]).find(t=>t.name&&t.name.toLowerCase()===String(name||"").toLowerCase())||null}
async function loadStashView(name){
  const t=tabByName(name);if(!t||!DESK||!DESK.stashTab)return;const k=String(name).toLowerCase(),v=STASHVIEW[k];
  if(v&&(v.busy||Date.now()-v.at<5*60e3&&!v.err))return;
  STASHVIEW[k]={...(v||{}),busy:true};renderTrades();
  try{const r=await DESK.stashTab({account:ACCT.status&&ACCT.status.accountName,league:S.league||(LIVE.cfg&&LIVE.cfg.league),tab:t});
    STASHVIEW[k]=r&&r.ok?{items:Array.isArray(r.data)?r.data:[],at:Date.now(),quad:/quad/i.test(t.type||"")}:{err:(r&&r.error)||"Couldn't read the tab.",at:Date.now()}}
  catch(e){STASHVIEW[k]={err:e.message,at:Date.now()}}
  renderTrades();
}
function stashGridHtml(t){
  if(!t.tab||!t.left||!t.top)return "";
  const v=STASHVIEW[String(t.tab).toLowerCase()],quad=v&&v.quad!=null&&v.items?v.quad:quadTab(t.tab),n=quad?24:12,cell=100/n,x=t.left-1,y=t.top-1;
  const items=(v&&v.items)||[];let target=null;
  items.forEach(it=>{if(x>=it.x&&x<it.x+(it.w||1)&&y>=it.y&&y<it.y+(it.h||1))target=it});
  const box=(it,on)=>`<span class="sgi${on?" on":""}" style="left:${it.x*cell}%;top:${it.y*cell}%;width:${(it.w||1)*cell}%;height:${(it.h||1)*cell}%">${it.icon&&POECDN.test(it.icon)?`<img src="${esc(it.icon)}" alt="" loading="lazy">`:""}</span>`;
  const can=!!(tabByName(t.tab)&&DESK&&DESK.stashTab);
  return `<div class="sgw"><div class="stgrid" style="--n:${n}" role="img" aria-label="Stash tab ${esc(t.tab)}: left ${t.left}, top ${t.top}">${items.map(it=>box(it,it===target)).join("")}${target?"":box({x,y,w:1,h:1},true)}</div>
    <div class="small muted">${target?`<b>${esc(stripTags(target.name)||stripTags(target.typeLine))}</b> in "${esc(t.tab)}"`:`"${esc(t.tab)}", left ${t.left}, top ${t.top}`}${v&&v.busy?" · reading the tab…":v&&v.err?` · ${esc(v.err)}`:!v&&can?` · <button class="btn ghost small" data-tsv="${esc(t.tab)}">Show the tab's items</button>`:""}</div></div>`;
}
function tradeLi(t,i,list){return `<li class="sg"><div class="row" style="justify-content:space-between"><b>${esc(t.name)}</b>${t.joined?'<span class="pill good">in your area</span>':`<span class="muted">${new Date(t.t).toLocaleTimeString()}</span>`}</div>
  <div>${esc(t.item)} · <b>${esc(t.amount)} ${esc(t.currency)}</b>${t.tab&&list!=="in"?` <span class="muted">· "${esc(t.tab)}" left ${t.left}, top ${t.top}</span>`:""}</div>
  ${list==="in"?stashGridHtml(t):""}
  ${t.hint?`<div class="small" style="color:var(--${t.hint.cls==="bad"?"bad":t.hint.cls==="warn"?"warn":t.hint.cls==="good"?"good":"muted"})">${esc(t.hint.text)}</div>`:""}
  <div class="row" style="margin-top:4px">${tradeCmds(t).map(([l,c],j)=>`<button class="btn ghost small" data-tc="${list}:${i}:${j}" title="${esc(c)}">${esc(l)}</button>`).join("")}${list==="in"&&t.tab&&t.left?`<button class="btn small" data-tsh="${i}" title="Outline it on the stash grid over the game (${esc(keyName((LIVE.cfg&&LIVE.cfg.stashHotkey)||"Ctrl+Shift+G"))})">Show in stash</button>`:""}${list==="in"&&!t.logged?`<button class="btn ghost small" data-tsold="${i}" title="Log it in your trade history now">Mark sold</button>`:""}${list==="in"?`<button class="btn ghost small" data-tig="${i}" title="Hide trade requests from ${esc(t.name)}">Ignore</button>`:""}<button class="btn ghost small" data-tx="${list}:${i}">Dismiss</button></div></li>`}
function renderTrades(){
  renderStashCard();renderChatCard();
  const el=$("deskTrades");if(!el) return;
  const reps=S.tradeReplies||DEFAULT_REPLIES;
  el.innerHTML=`<h2>Trade requests</h2>
    ${TRADES.length?`<ul class="clean small">${TRADES.map((t,i)=>tradeLi(t,i,"in")).join("")}</ul>`:'<p class="small muted" style="margin:0">Incoming trade whispers will show here with the item, price, stash position and quick replies.</p>'}
    ${BUYS.length?`<h3 style="margin:8px 0 0">You're buying</h3><ul class="clean small">${BUYS.map((t,i)=>tradeLi(t,i,"out")).join("")}</ul>`:""}
    <p class="small muted" style="margin:0">Buttons copy the command; paste it in game chat with Enter, Ctrl+V, Enter. The app never sends anything for you. Price hints compare with poe.ninja where it has a price.</p>
    <details class="small"><summary style="cursor:pointer">Quick replies</summary>
      <div class="rep-list">${reps.map((r,i)=>`<div class="row" style="flex-wrap:nowrap"><input type="text" value="${esc(r.l)}" data-repl="${i}" aria-label="Button label" style="width:110px"><input type="text" value="${esc(r.t)}" data-rept="${i}" aria-label="Message" style="flex:1"><button class="btn ghost small" data-repx="${i}" aria-label="Remove">✕</button></div>`).join("")}</div>
      <div class="row"><button class="btn ghost small" id="repAdd">Add reply</button><span class="muted">Use {name}, {item} and {price} in the message.</span></div></details>
    <details class="small"><summary style="cursor:pointer">Sounds and ignored players</summary>
      <label class="row"><input type="checkbox" id="tsSnd"${tradeCfg().sound?" checked":""}> Play a sound for new requests (a different one for bulk) and when a buyer arrives</label>
      <div class="vol small"><label for="tsVol">Volume</label><input type="range" id="tsVol" min="0" max="100" step="5" value="${Math.round(tradeCfg().vol*100)}"><button class="btn ghost small" id="tsTest">Test</button></div>
      ${tradeCfg().ignore.length?`<p style="margin:0">Ignoring: ${tradeCfg().ignore.map((n,i)=>`${esc(n)} <button class="btn ghost small" data-tun="${i}" aria-label="Stop ignoring ${esc(n)}">×</button>`).join(" ")}</p>`:'<p class="muted" style="margin:0">Nobody ignored. Use Ignore on a request to hide that player\'s requests.</p>'}</details>`;
  const listOf=k=>k==="out"?BUYS:TRADES;
  el.querySelectorAll("[data-tsh]").forEach(b=>b.onclick=()=>stashShow(TRADES[+b.dataset.tsh]));
  el.querySelectorAll("[data-tsv]").forEach(b=>b.onclick=()=>loadStashView(b.dataset.tsv));
  el.querySelectorAll("[data-tc]").forEach(b=>b.onclick=()=>{const [k,i,j]=b.dataset.tc.split(":");const t=listOf(k)[+i];DESK.copy(tradeCmds(t)[+j][1]);b.textContent="Copied"});
  el.querySelectorAll("[data-tx]").forEach(b=>b.onclick=()=>{const [k,i]=b.dataset.tx.split(":");const L=listOf(k),t=L.splice(+i,1)[0];renderTrades();publishOverlay();toast(`Dismissed ${t.name}'s ${k==="out"?"listing":"request"}.`,()=>{L.splice(+i,0,t);renderTrades();publishOverlay()})});
  const setReps=f=>{const r=(S.tradeReplies||DEFAULT_REPLIES).map(x=>({...x}));f(r);S.tradeReplies=r;save()};
  el.querySelectorAll("[data-repl]").forEach(x=>x.onchange=()=>setReps(r=>{r[+x.dataset.repl].l=x.value.trim().slice(0,24)}));
  el.querySelectorAll("[data-rept]").forEach(x=>x.onchange=()=>setReps(r=>{r[+x.dataset.rept].t=x.value.slice(0,240)}));
  el.querySelectorAll("[data-repx]").forEach(x=>x.onclick=()=>{setReps(r=>r.splice(+x.dataset.repx,1));renderTrades();el.querySelector("details").open=true});
  $("repAdd").onclick=()=>{setReps(r=>r.push({l:"Reply",t:"@{name} "}));renderTrades();el.querySelector("details").open=true};
  const tc=tradeCfg();
  $("tsSnd").onchange=e=>{tc.sound=e.target.checked;save()};$("tsVol").onchange=e=>{tc.vol=(+e.target.value||0)/100;save()};$("tsTest").onclick=()=>SND.cue("trade",tc.vol);
  el.querySelectorAll("[data-tsold]").forEach(b=>b.onclick=()=>{const t=TRADES[+b.dataset.tsold];if(!t)return;t.logged=true;t.state="sold";logTrade("sold",t);renderTrades();renderHistory();toast(`Logged: ${t.item} sold.`)});
  el.querySelectorAll("[data-tig]").forEach(b=>b.onclick=()=>{const t=TRADES[+b.dataset.tig];if(!t)return;tc.ignore=[...new Set([...tc.ignore,t.name])].slice(0,200);for(let i=TRADES.length-1;i>=0;i--)if(TRADES[i].name===t.name)TRADES.splice(i,1);save();renderTrades();publishOverlay();toast(`Ignoring ${t.name}'s trade requests.`)});
  el.querySelectorAll("[data-tun]").forEach(b=>b.onclick=()=>{tc.ignore.splice(+b.dataset.tun,1);save();renderTrades()});
  renderHistory();renderWatch();renderPush();renderMarket();
}

/* ---------- vendor recipes (chaos / regal) from stash snapshots ---------- */
const WEAPON_CLASS=/^(Bow|Claw|Dagger|Rune Dagger|Wand|Sceptre|Staff|Warstaff|One Handed (Sword|Axe|Mace)|Two Handed (Sword|Axe|Mace)|Thrusting One Handed Sword|Fishing Rod)$/;
function recipeSlot(raw){
  const base=stripTags(raw.baseType||raw.typeLine||"");const fam=familyOf(base);
  if(["ring","amulet","belt","boots","gloves","helmet","shield"].includes(fam))return fam;
  const p0=raw.properties&&raw.properties[0]&&raw.properties[0].name;
  if(p0&&WEAPON_CLASS.test(p0))return /Two Handed|Bow|Staff|Warstaff/.test(p0)?"weapon2":"weapon1";
  const armourish=(raw.properties||[]).some(p=>/Armour|Evasion Rating|Energy Shield|Ward/.test(p.name));
  if(armourish&&raw.w===2&&raw.h===3)return "body";
  return null;
}
// how many full sets you can vendor, split into chaos (lowest piece ilvl 60-74) and regal (all 75+)
function recipeSets(items){
  const pieces=items.filter(x=>x&&x.slot&&x.ilvl>=60);
  const need=["helmet","body","gloves","boots","belt","amulet"];
  const pool=pieces.slice();const take=(slot,pred)=>{const i=pool.findIndex(x=>x.slot===slot&&pred(x));return i>=0?pool.splice(i,1)[0]:null};
  const sets=[];
  const tryBuild=(unidOnly)=>{const pred=x=>!unidOnly||x.unid;const snapshot=pool.slice();
    // prefer to spend one 60-74 piece per set and keep the rest high for regal sets later
    const set=[];const lowFirst=(slot)=>take(slot,x=>pred(x)&&x.ilvl<75)||take(slot,pred);
    for(const sl of need){const p=lowFirst(sl);if(!p){pool.splice(0,pool.length,...snapshot);return null}set.push(p)}
    const r1=lowFirst("ring"),r2=r1&&take("ring",pred);if(!r1||!r2){pool.splice(0,pool.length,...snapshot);return null}set.push(r1,r2);
    const w2=take("weapon2",pred);if(w2)set.push(w2);else{const a=take("weapon1",pred)||null;const b=a&&(take("weapon1",pred)||take("shield",pred));if(!a||!b){pool.splice(0,pool.length,...snapshot);return null}set.push(a,b)}
    return set};
  for(const unid of [true,false]){let s;while((s=tryBuild(unid)))sets.push({items:s,unid:s.every(x=>x.unid),regal:Math.min(...s.map(x=>x.ilvl))>=75})}
  const have={};pieces.forEach(x=>{have[x.slot]=(have[x.slot]||0)+1});
  const left={};pool.forEach(x=>{left[x.slot]=(left[x.slot]||0)+1});
  const missing=need.filter(sl=>!left[sl]);if((left.ring||0)<2)missing.push((left.ring||0)?"1 ring":"2 rings");
  if(!left.weapon2&&!((left.weapon1||0)+(left.shield||0)>=2&&left.weapon1))missing.push("weapon (a two-hander, or a one-hander with a shield or second one-hander)");
  return {sets,have,missing,chaos:sets.filter(s=>!s.regal),regal:sets.filter(s=>s.regal)};
}
function renderRecipes(){
  const el=$("acctRecipe");if(!el)return;
  el.hidden=typeof isP2==="function"&&isP2();if(el.hidden)return;
  const items=(ACCT.stashItems||[]).filter(k=>k.raw&&k.raw.frameType===2).map(k=>({slot:recipeSlot(k.raw),ilvl:k.raw.ilvl||0,unid:k.raw.identified===false,tab:k.tab}));
  if(!items.length){el.innerHTML=`<h2>Vendor recipes</h2>${emptyBox("Take a net worth snapshot first: the recipe tracker reads the rare items in the tabs you include.",[["Take snapshot","netSnap"]])}`;
    el.querySelectorAll('[data-fix="netSnap"]').forEach(b=>b.onclick=e=>{e.stopPropagation();snapshotNetWorth(false)});return}
  const r=recipeSets(items);
  const pay=s=>s.regal?(s.unid?"2 Regal Orbs":"1 Regal Orb"):(s.unid?"2 Chaos Orbs":"1 Chaos Orb");
  const chaosC=r.chaos.reduce((a,s)=>a+(s.unid?2:1),0),regalC=r.regal.reduce((a,s)=>a+(s.unid?2:1),0);
  const SLOTS=[["helmet","Helmets"],["body","Body armours"],["gloves","Gloves"],["boots","Boots"],["belt","Belts"],["amulet","Amulets"],["ring","Rings"],["weapon2","Two-handers"],["weapon1","One-handers"],["shield","Shields"]];
  const searches=[["Chaos pieces",'"rarity: rare" "item level: (6\\d|7[0-4])"'],["Regal pieces",'"rarity: rare" "item level: (7[5-9]|8\\d)"'],["Unidentified rares","\"rarity: rare\" unidentified"]];
  el.innerHTML=`<h2>Vendor recipes</h2>
    <p class="small muted" style="margin:0">Full sets of rare gear (item level 60+) sell to any vendor: lowest piece 60–74 for Chaos Orbs, all 75+ for Regal Orbs, doubled if every piece is unidentified. From your last snapshot of the tabs you include.</p>
    <div class="row"><div class="stat"><div class="k">Chaos sets</div><div class="v">${r.chaos.length}</div></div><div class="stat"><div class="k">Regal sets</div><div class="v">${r.regal.length}</div></div><div class="stat"><div class="k">Payout</div><div class="v small">${chaosC} chaos${regalC?` · ${regalC} regal`:""}</div></div></div>
    ${r.sets.length?`<p class="small" style="margin:0">${r.sets.map(s=>pay(s)).join(" · ")}</p>`:""}
    <p class="small" style="margin:0"><b>Next set needs:</b> ${r.missing.length?esc(r.missing.join(", ")):"nothing: you have another full set"}</p>
    <div class="row small">${SLOTS.map(([k,l])=>`<span class="pill">${l}: ${r.have[k]||0}</span>`).join("")}</div>
    <div class="row">${searches.map(([l,q],i)=>`<button class="btn ghost small" data-rcs="${i}" title="${esc(q)}">Copy search: ${l}</button>`).join("")}</div>
    <p class="small muted" style="margin:0">Paste a search into your stash's search box (Ctrl+F, Ctrl+V) to highlight those items. The 3.30 patch notes didn't mention the recipe, so this follows how it worked in 3.29.</p>`;
  el.querySelectorAll("[data-rcs]").forEach(b=>b.onclick=()=>{DESK.copy(searches[+b.dataset.rcs][1]);b.textContent="Copied"});
}

/* ---------- reminders (notifications) ---------- */
function reminderOnLevel(level){
  if(!DESK||!G) return;
  const act=(LIVE.zone&&LIVE.zone.act)||S.campAct||1;
  gemPlan(G).filter(p=>p.info&&p.info.lvl===level&&p.how!=="late"&&p.how!=="start").forEach(p=>DESK.notify({kind:"gems",title:`Level ${level}: ${p.info.name} is usable`,body:p.how==="quest"&&p.act>act?`It's a quest reward in Act ${p.act}.`:p.text}));
  G.specs.forEach((s,i)=>{const m=s.title.match(/(\d{1,3})/);if(m&&+m[1]===level)DESK.notify({kind:"gems",title:`Tree stage: ${s.title}`,body:"Your guide has a passive tree for this level. Open the Build tab to see it."})});
}
function reminderOnAct(act){
  if(!DESK) return;
  const A=CAMPAIGN[act-1];if(!A) return;
  const g=gemPlan(G).filter(p=>p.act===act&&(p.how==="quest"||p.how==="vendor")).map(p=>p.info.name);
  DESK.notify({kind:"acts",title:`Act ${act}`,body:`Aim for level ${A.lvl[0]}–${A.lvl[1]} at the boss.${g.length?" Gems: "+g.join(", ")+".":""}`});
}
function reminderOnMaps(){const n=S.session.maps.length;if([10,25,50,100,250,500].includes(n))DESK.notify({kind:"milestones",title:`${n} maps logged`,body:"Check Play → Session to see which farm pays best."})}

/* ---------- Discord presence ---------- */
let discordT=null,discordStart=Date.now();
function publishDiscord(){
  if(!DESK||!(LIVE.cfg&&LIVE.cfg.discordEnabled)) return;
  clearTimeout(discordT);discordT=setTimeout(()=>{
    const b=C||G,lvl=(S.logInfo&&S.logInfo.level)||b.level,z=LIVE.zone;
    let state="In town";
    if(z&&isMapId(z.id)) state=`Mapping: ${z.name}${LIVE.map&&LIVE.map.tier?` (T${LIVE.map.tier})`:""}`;
    else if(z&&isCampId(z.id)) state=`Act ${z.act}: ${z.name}`;
    else if(z&&/hideout/i.test(z.id)) state="In hideout";
    else if(z) state=z.name;
    DESK.discordActivity({details:`${b.ascend||b.className} · Level ${lvl}`,state,timestamps:{start:Math.floor(discordStart/1000)},instance:false});
  },4000);
}
function renderDiscordCard(){
  const el=$("deskDiscord");if(!el) return;const c=LIVE.cfg||{};
  el.innerHTML=`<h2>Discord & reminders</h2>
    <label class="row small"><input type="checkbox" id="dcOn"${c.discordEnabled?" checked":""}> Show my class, level and zone on Discord</label>
    <label class="f" for="dcId">Discord application ID<input type="text" id="dcId" value="${esc(c.discordAppId||"")}" placeholder="from discord.com/developers/applications"></label>
    <p class="small muted" style="margin:0">Create a free application named "Path of Exile" (or anything) at discord.com/developers, copy its Application ID here, and keep Discord open. ${LIVE.discord?`<b>${esc(LIVE.discord.message||"")}</b>`:""}</p>
    <h3>Notifications</h3>
    ${[["gems","Gem and tree reminders on level-up"],["acts","New act: target level and gems"],["trades","Trade whispers and buyers arriving"],["milestones","Map and net-worth milestones"]].map(([k,l])=>`<label class="row small"><input type="checkbox" data-nf="${k}"${!c.notify||c.notify[k]!==false?" checked":""}> ${l}</label>`).join("")}`;
  $("dcOn").onchange=async e=>{LIVE.cfg=await DESK.setConfig({discordEnabled:e.target.checked});publishDiscord();renderDiscordCard()};
  $("dcId").onchange=async e=>{LIVE.cfg=await DESK.setConfig({discordAppId:e.target.value.trim()});publishDiscord()};
  el.querySelectorAll("[data-nf]").forEach(cb=>cb.onchange=async()=>{const n={...(LIVE.cfg.notify||{})};n[cb.dataset.nf]=cb.checked;LIVE.cfg=await DESK.setConfig({notify:n})});
}

/* ---------- gear snapshot for the price window's upgrade check ---------- */
function publishGear(){
  if(!DESK) return;
  const b=C||G, t=b===C?TC:TG;
  const slots={};slotItemsOf(b).forEach(({slot,item})=>{slots[slot]={name:item.name,base:item.base,rarity:item.rarity,mods:[...item.implicits,...item.mods].map(m=>m.text)}});
  const goal={};slotItemsOf(G).forEach(({slot,item})=>{if(item.rarity!=="UNIQUE")goal[slot]=item.mods.filter(m=>!m.crafted).map(m=>({text:m.text,must:modWant(m.text).prio>=(/Weapon/.test(slot)?3:4)}))});
  const avoid=withBuild(liveB(),()=>avoidList().filter(m=>!S.avoidOff[m.id]).map(m=>({label:m.label,frag:m.frag})));
  DESK.publishGear({slots,goal,res:t?t.res:{},from:b===C?"current":"goal",name:b.ascend||b.className,avoid});
}
async function initAccount(){
  if(!DESK) return;
  $("acctTabBtn").hidden=false;syncNav();
  ACCT.status=await DESK.acctStatus();
  try{const raw=localStorage.getItem("ec330.liveChar");if(raw&&S.syncChar){const ch=JSON.parse(raw);const prev=C&&C!==G?C:null;C=buildFromCharacter(ch,prev);C.live.at=S.syncAt||Date.now();exC=false;reanalyze()}}catch(e){}
  try{const it=await idbGet("stashItems");if(it)ACCT.stashItems=it}catch(e){}
  DESK.onDiscordStatus(s=>{LIVE.discord=s;renderDiscordCard()});
  if(DESK.onStreamStatus)DESK.onStreamStatus(s=>{LIVE.stream=s;renderStreamCard()});
  pobPushBuild();{const x2=store.get("xml.poe2",null);if(x2&&DESK.pobBuild)DESK.pobBuild({game:"poe2",xml:x2})}if(DESK.pobStatus)DESK.pobStatus("poe1").then(s=>{LIVE.pob=s;renderPobCard()}).catch(()=>{});
  if(DESK.onTwitchStatus){DESK.onTwitchStatus(s=>{LIVE.twitch=s;renderTwitchCard()});DESK.onTwitchReply(r=>{(LIVE.twitchLog=LIVE.twitchLog||[]).unshift(r);LIVE.twitchLog.length=Math.min(LIVE.twitchLog.length,8);renderTwitchCard()});DESK.twitchStatus().then(s=>{LIVE.twitch=s;renderTwitchCard()}).catch(()=>{})}
  if(DESK.onPhoneStatus){DESK.onPhoneStatus(s=>{LIVE.phone=s;renderPhoneCard()});DESK.phoneStatus().then(s=>{LIVE.phone=s;renderPhoneCard()}).catch(()=>{})}
  if(DESK.onUpdate){DESK.onUpdate(s=>{LIVE.update={...(LIVE.update||{}),...s};renderUpdates()});DESK.updateStatus().then(s=>{LIVE.update=s;renderUpdates()})}
  startAlerts();setTimeout(()=>checkAlerts(false),5000);
  setTimeout(autoBackup,10000);setInterval(autoBackup,6*3600e3);
  refreshMapPool(false);
  setTimeout(()=>checkNews(false),15000);setInterval(()=>checkNews(false),30*60e3);
  setTimeout(()=>{cardIndex(false).then(()=>ninjaPrices(false)).then(p=>{CARD_P=p;publishOverlay()}).catch(()=>{})},20000);
  startAutoSync();startNetTimer();
  if(S.syncChar&&+S.syncEvery>0) syncCharacter(null,true);
  renderAll();
}


/* ================= QOL: recaps, level timing, alerts, sales, notes, sync, stream ================= */

/* ---------------- PoE 1 / PoE 2 ---------------- */
// One app for both games. The desktop app switches by itself when the other game's Client.txt gets new lines
// (Settings → "Switch automatically"); the toggle in the top bar switches by hand. In PoE 2 mode the price check,
// trade links and leagues use PoE 2's trade site and poe.ninja's PoE 2 prices, and pages built on PoE 1 data are hidden.
const POE1_ONLY_TABS=["shop","progress","trees","buildtools","campaign","maps","atlas","league","craft","craftlab","filter"];
const curGame=()=>((DESK?(LIVE.cfg&&LIVE.cfg.game):S.game)==="poe2"?"poe2":"poe1");
const isP2=()=>curGame()==="poe2";
const gameShort=g=>g==="poe2"?"PoE 2":"PoE 1";
// trade site addresses for the game in use
const tradeBase=()=>isP2()?"https://www.pathofexile.com/trade2/search/poe2":"https://www.pathofexile.com/trade/search";
const tradeApi=()=>isP2()?"https://www.pathofexile.com/api/trade2":"https://www.pathofexile.com/api/trade";
const tradeSearchApi=lg=>`${tradeApi()}/search/${isP2()?"poe2/":""}${encodeURIComponent(lg)}`;
function applyGameMode(){
  const g=curGame(),p2=g==="poe2";
  document.documentElement.dataset.game=g;
  POE1_ONLY_TABS.forEach(t=>{const b=tabBtn(t);if(b)b.hidden=p2});
  {const b=tabBtn("guide2");if(b)b.hidden=!p2}
  // a section with nothing left to show hides its button
  document.querySelectorAll("#groups [data-group]").forEach(b=>{const any=[...document.querySelectorAll(`#tabs button[data-g="${b.dataset.group}"]`)].some(t=>!t.hidden);b.hidden=!any});
  document.querySelectorAll("#gameSwitch [data-game]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.game===g)));
  const n=$("p2Note");if(n)n.hidden=!p2;
  const hp=$("homeP2");if(hp)hp.hidden=!p2;
  if(p2)loadScriptOnce("poe2.js","Poe2").then(P=>{P.render();P.renderHome();P.renderGuide();publishOverlay()}).catch(e=>{const r=$("p2Build");if(r)r.innerHTML=`<div class="card">${esc("Couldn't load the PoE 2 build page: "+(e.message||e))}</div>`});
  if(!tabVisible(CUR_TAB))showTab("home");else syncNav();
  if(CUR_TAB==="home"&&typeof renderHome==="function")setTimeout(renderHome,0);
  showGameLabel();
}
async function chooseGame(g,quiet){
  g=g==="poe2"?"poe2":"poe1";
  if(g===curGame())return;
  if(DESK&&DESK.setConfig){LIVE.cfg=await DESK.setConfig({game:g});if(LIVE.cfg.league){S.league=LIVE.cfg.league}}
  else{const by=S.leagueByGame=S.leagueByGame||{};by[curGame()]=S.league||null;S.game=g;S.league=by[g]||(g==="poe2"?"Standard":null)}
  save();applyGameMode();renderAll();
  if(!quiet)toast(`Now set up for ${g==="poe2"?"Path of Exile 2":"Path of Exile"}${S.league?` · ${S.league}`:""}`);
}
function onGameChanged(x){
  if(!x||!x.game)return;
  const was=curGame();
  LIVE.cfg=Object.assign(LIVE.cfg||{},{game:x.game});
  if(x.league){LIVE.cfg.league=x.league;S.league=x.league}
  save();
  if(was!==x.game){applyGameMode();renderAll();if(x.why==="log")toast(`${x.game==="poe2"?"Path of Exile 2":"Path of Exile"} started: switched to ${gameShort(x.game)}`)}
  else{showGameLabel();renderDesktop()}
}
function bindGameSwitch(){
  document.querySelectorAll("#gameSwitch [data-game]").forEach(b=>b.onclick=()=>chooseGame(b.dataset.game));
  if(DESK&&DESK.onGameChanged)DESK.onGameChanged(onGameChanged);
  applyGameMode();
}


/* ---------- trade history and profit ----------
   A sale is logged when the game says "Trade accepted." shortly after a buyer from your trade requests joined your area.
   A purchase is logged when it follows a seller you whispered (you visit their hideout, or they invite you). Only your
   whisper trades are seen: merchant/async sales don't show in the log. You can also add or remove entries yourself. */
function tradeCfg(){const c=S.tradeOpts||(S.tradeOpts={sound:true,vol:0.5,ignore:[]});c.ignore=c.ignore||[];if(c.vol==null)c.vol=0.5;return c}
function tradeLog(){S.tradeLog=Array.isArray(S.tradeLog)?S.tradeLog:[];return S.tradeLog}
function logTrade(kind,tr,at){
  const L=tradeLog();
  L.unshift({id:Date.now().toString(36)+Math.random().toString(36).slice(2,6),kind,t:at||Date.now(),item:String(tr.item||"").slice(0,120),amount:+String(tr.amount||0).replace(/,/g,"")||0,currency:String(tr.currency||"").slice(0,40),who:String(tr.name||"").slice(0,40),game:typeof curGame==="function"?curGame():"poe1",league:S.league||"",chaos:null});
  L.splice(2000);save();
  const e=L[0];if(typeof ninjaPrices==="function")ninjaPrices(false).then(P=>{const u=unitPrice(P,e.currency);if(u!=null){e.chaos=Math.round(e.amount*u*100)/100;save();renderHistory()}}).catch(()=>{});
  return e;
}
function onTradeAccepted(at){
  // the buyer who joined most recently (within 10 minutes) and hasn't been logged yet
  const sale=TRADES.filter(x=>x.joined&&!x.logged&&at-(x.joinedAt||x.t)<10*60e3).sort((a,b)=>(b.joinedAt||b.t)-(a.joinedAt||a.t))[0];
  if(sale){sale.logged=true;sale.state="sold";logTrade("sold",sale,at);toast(`Sold: ${sale.item} for ${sale.amount} ${sale.currency}`,()=>{removeTrade(tradeLog()[0].id);sale.logged=false},"Undo");renderHistory();return true}
  const buy=BUYS.filter(x=>!x.logged&&x.met&&at-x.met<15*60e3).sort((a,b)=>b.met-a.met)[0];
  if(buy){buy.logged=true;logTrade("bought",buy,at);toast(`Bought: ${buy.item} for ${buy.amount} ${buy.currency}`,()=>{removeTrade(tradeLog()[0].id);buy.logged=false},"Undo");renderHistory();return true}
  return false;
}
function removeTrade(id){const L=tradeLog(),i=L.findIndex(x=>x.id===id);if(i>=0){L.splice(i,1);save();renderHistory()}}
const DAY=864e5;
// whisper trades plus sales worked out from stash snapshots (PoE 1, Account & stash); a stash sale already logged as a
// whisper trade (same item within a day) counts once
function allTrades(game){
  const L=tradeLog().filter(x=>!game||x.game===game);
  const stash=(game==="poe2"?[]:(S.sales||[])).filter(s=>!L.some(x=>x.kind==="sold"&&x.item.toLowerCase()===String(s.name).toLowerCase()&&Math.abs(x.t-s.t)<DAY))
    .map(s=>({id:"s"+s.t+s.name,kind:"sold",t:s.t,item:s.name,amount:s.amount,currency:s.cur,who:"",game:"poe1",league:"",chaos:s.chaos??null,src:"stash"}));
  return [...L,...stash].sort((a,b)=>b.t-a.t);
}
function tradeTotals(since,game){
  const L=allTrades(game).filter(x=>x.t>=since);let sold=0,bought=0,ns=0,nb=0,unk=0;
  L.forEach(x=>{if(x.chaos==null){unk++;return}if(x.kind==="sold"){sold+=x.chaos;ns++}else{bought+=x.chaos;nb++}});
  return {sold,bought,net:sold-bought,ns,nb,unk,n:L.length};
}
// money in the game's usual unit: PoE 1 chaos/divine, PoE 2 exalted/divine
function moneyTxt(c,P){if(c==null)return "–";const p2=typeof isP2==="function"&&isP2();
  if(P&&P.div&&Math.abs(c)>=P.div)return (c/P.div).toFixed(Math.abs(c/P.div)>=10?1:2)+" div";
  if(p2&&P&&P.cur&&P.cur["Exalted Orb"])return fmt(c/P.cur["Exalted Orb"])+" ex";return fmt(c)+"c"}
let HIST_P=null,HIST_RANGE="7d";
function renderHistory(){
  const el=$("deskHistory");if(!el||!DESK)return;
  const g=typeof curGame==="function"?curGame():"poe1",P=HIST_P;
  const since=HIST_RANGE==="1d"?Date.now()-DAY:HIST_RANGE==="7d"?Date.now()-7*DAY:0;
  const T=tradeTotals(since,g);
  const L=allTrades(g).filter(x=>x.t>=since);
  const best={};L.filter(x=>x.kind==="sold").forEach(x=>{const k=x.item.replace(/^\d+ /,"");const b=best[k]||(best[k]={item:k,n:0,c:0});b.n++;b.c+=x.chaos||0});
  const top=Object.values(best).sort((a,b)=>b.c-a.c).slice(0,5);
  const ago=t=>{const d=(Date.now()-t)/6e4;return d<60?Math.round(d)+"m":d<1440?Math.round(d/60)+"h":Math.round(d/1440)+"d"};
  el.innerHTML=`<h2>Trade history and profit</h2>
    <div class="row" style="justify-content:space-between"><div class="seg" role="group" aria-label="Range">${[["1d","Today"],["7d","7 days"],["all","All"]].map(([k,l])=>`<button aria-pressed="${HIST_RANGE===k}" data-hr="${k}">${l}</button>`).join("")}</div>
      <span class="small muted">${g==="poe2"?"PoE 2":"PoE 1"} trades</span></div>
    <div class="stats"><div class="stat"><div class="k">Sold</div><div class="v num">${moneyHtml(T.sold,P)}</div><div class="small muted">${T.ns} trade${T.ns===1?"":"s"}</div></div><div class="stat"><div class="k">Bought</div><div class="v num">${moneyHtml(T.bought,P)}</div><div class="small muted">${T.nb} trade${T.nb===1?"":"s"}</div></div><div class="stat"><div class="k">Net</div><div class="v num" style="color:var(--${T.net>=0?"good":"bad"})">${moneyHtml(T.net,P)}</div></div></div>
    ${T.unk?`<p class="small muted" style="margin:0">${T.unk} trade${T.unk===1?"":"s"} paid in a currency poe.ninja has no price for aren't in the totals.</p>`:""}
    ${top.length?`<h3>Best sellers</h3><ul class="clean small">${top.map(b=>`<li class="row" style="justify-content:space-between"><span>${esc(b.item)}${b.n>1?` <span class="muted">×${b.n}</span>`:""}</span><b class="num">${moneyHtml(b.c,P)}</b></li>`).join("")}</ul>`:""}
    ${L.length?`<h3>Trades</h3><div class="tw" style="max-height:280px;overflow:auto"><table><thead><tr><th></th><th>Item</th><th>Price</th><th>With</th><th>When</th><th></th></tr></thead><tbody>${L.slice(0,100).map(x=>`<tr><td><span class="pill ${x.kind==="sold"?"good":""}">${x.kind==="sold"?"Sold":"Bought"}</span></td><td>${esc(x.item)}</td><td class="num">${esc(x.amount)} ${esc(x.currency)}</td><td class="small">${x.src==="stash"?'<span class="muted" title="Worked out from your stash snapshots">stash</span>':esc(x.who)}</td><td class="small muted">${ago(x.t)}</td><td>${x.src==="stash"?"":`<button class="btn ghost small" data-thx="${esc(x.id)}" aria-label="Remove this trade">×</button>`}</td></tr>`).join("")}</tbody></table></div>`
      :`<p class="small muted" style="margin:0">Finished whisper trades show up here by themselves: the app sees "Trade accepted" in your game log after a buyer from your trade requests joins you, or after you visit a seller. Sales through a merchant or the currency exchange aren't in the log.</p>`}
    <details class="small"><summary style="cursor:pointer">Add a trade yourself</summary>
      <div class="row"><select id="thK" aria-label="Sold or bought"><option value="sold">Sold</option><option value="bought">Bought</option></select><input id="thI" placeholder="Item" aria-label="Item" style="flex:1;min-width:140px"><input id="thA" type="number" min="0" step="any" placeholder="Amount" aria-label="Amount" style="width:90px"><input id="thC" placeholder="${g==="poe2"?"exalted":"chaos"}" aria-label="Currency" style="width:100px"><button class="btn small" id="thGo">Add</button></div></details>
    <div class="row"><button class="btn ghost small" id="thCsv"${tradeLog().length?"":" disabled"}>Export CSV</button></div>`;
  el.querySelectorAll("[data-hr]").forEach(b=>b.onclick=()=>{HIST_RANGE=b.dataset.hr;renderHistory()});
  el.querySelectorAll("[data-thx]").forEach(b=>b.onclick=()=>{const id=b.dataset.thx,L0=tradeLog(),i=L0.findIndex(x=>x.id===id),it=L0[i];removeTrade(id);toast("Trade removed.",()=>{L0.splice(i,0,it);save();renderHistory()})});
  $("thCsv").onclick=()=>{const rows=[["kind","time","item","amount","currency","with","game","league","value_chaos"],...tradeLog().map(x=>[x.kind,new Date(x.t).toISOString(),x.item,x.amount,x.currency,x.who,x.game,x.league,x.chaos??""])];
    const csv=rows.map(r=>r.map(v=>{const s=String(v);return /[",\n]/.test(s)?`"${s.replace(/"/g,'""')}"`:s}).join(",")).join("\n");
    const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([csv],{type:"text/csv"}));a.download=`exile-companion-trades-${new Date().toISOString().slice(0,10)}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)};
  $("thGo").onclick=()=>{const item=$("thI").value.trim(),amt=+$("thA").value,cur=$("thC").value.trim()||$("thC").placeholder;if(!item||!(amt>0)){toast("Fill in the item and the amount.");return}
    logTrade($("thK").value,{item,amount:amt,currency:cur,name:""});renderHistory()};
  if(!HIST_P&&typeof ninjaPrices==="function")ninjaPrices(false).then(Pp=>{HIST_P=Pp;renderHistory()}).catch(()=>{});
}

/* ---------- search watch: get told when new items show up in a trade search ----------
   Each watched search is re-run on PoE's trade site every few minutes (one search, like pressing Search yourself),
   paced by the same rate limiter as price checks and skipped when the limit is close. No sign-in or live feed. */
const WATCH_MAX=5;
function watchList(){S.watches=Array.isArray(S.watches)?S.watches:[];return S.watches}
function addWatch(w){
  if(!w||!w.query||!w.league)return false;
  const L=watchList();
  if(L.length>=WATCH_MAX){toast(`You can watch up to ${WATCH_MAX} searches. Remove one first (Economy → Trading).`);return false}
  L.unshift({id:Date.now().toString(36),name:String(w.name||"Trade search").slice(0,60),game:w.game==="poe2"?"poe2":"poe1",league:String(w.league).slice(0,60),query:w.query,sort:w.sort||{price:"asc"},every:5,on:true,seen:null,hits:[],created:Date.now()});
  save();renderWatch();toast(`Watching "${L[0].name}". You'll get an alert when new listings appear.`,()=>showTab("trading"),"Open");
  setTimeout(watchTick,1500);return true;
}
const tradeApiFor=g=>g==="poe2"?"https://www.pathofexile.com/api/trade2":"https://www.pathofexile.com/api/trade";
let WATCH_BUSY=false;
async function watchTick(){
  if(!DESK||WATCH_BUSY)return;const now=Date.now();
  const due=watchList().filter(w=>w.on&&w.query&&now-(w.last||0)>=Math.max(3,w.every||5)*60e3).sort((a,b)=>(a.last||0)-(b.last||0))[0];
  if(!due)return;
  const url=`${tradeApiFor(due.game)}/search/${due.game==="poe2"?"poe2/":""}${encodeURIComponent(due.league)}`;
  WATCH_BUSY=true;
  try{
    if(DESK.tradeWait){const w=+await DESK.tradeWait(url)||0;if(w>2000)return}   // leave room for your price checks
    due.last=now;
    const r=await DESK.http({url,method:"POST",body:{query:due.query,sort:due.sort}});
    if(r.status===429)return;
    if(!r.data||!r.data.id){due.err=(r.data&&r.data.error&&r.data.error.message)||`The trade site answered ${r.status}.`;save();renderWatch();return}
    due.err=null;due.total=r.data.total||0;due.searchId=r.data.id;
    const ids=(r.data.result||[]).slice(0,20),seen=new Set(due.seen||[]);
    const fresh=due.seen?ids.filter(x=>!seen.has(x)):[];          // the first run only learns what's listed now
    due.seen=[...new Set([...ids,...(due.seen||[])])].slice(0,300);
    if(fresh.length){
      let items=[];
      try{const f=await DESK.http({url:`${tradeApiFor(due.game)}/fetch/${fresh.slice(0,3).join(",")}?query=${r.data.id}`});
        items=((f.data&&f.data.result)||[]).filter(Boolean).map(x=>{const it=x.item||{},pr=x.listing&&x.listing.price;const nm=[it.name,it.typeLine].filter(Boolean).join(" ").replace(/\[([^\]|]+)\|([^\]]+)\]/g,"$2").replace(/\[([^\]]+)\]/g,"$1");
          return {name:nm,price:pr?`${pr.amount} ${pr.currency}`:"no price",seller:(x.listing&&x.listing.account&&x.listing.account.lastCharacterName)||"",whisper:(x.listing&&x.listing.whisper)||""}})}catch(e){}
      due.hits=[{t:Date.now(),n:fresh.length,items},...(due.hits||[])].slice(0,10);due.unread=(due.unread||0)+fresh.length;
      const first=items[0];const body=first?`${first.name} · ${first.price}${fresh.length>1?` (+${fresh.length-1} more)`:""}`:`${fresh.length} new listing${fresh.length===1?"":"s"}`;
      if(DESK.overlayHint)DESK.overlayHint(`Watch "${due.name}": ${body}`);
      if(DESK.notify)DESK.notify({kind:"trades",push:"alerts",title:`New listing: ${due.name}`,body});
      const tc=tradeCfg();if(tc.sound)SND.cue("watch",tc.vol);
    }
    save();renderWatch();
  }catch(e){due.err=e.message;renderWatch()}
  finally{WATCH_BUSY=false}
}
if(DESK){setInterval(watchTick,45e3);if(DESK.onWatchAdd)DESK.onWatchAdd(w=>addWatch(w))}
// a saved trade-site link: read the search from the page once (the same page your browser loads)
async function watchFromUrl(url,name){
  const m=String(url).match(/pathofexile\.com\/(trade2?)\/search\/(?:(poe2)\/)?([^/?#]+)\/([A-Za-z0-9]+)/);
  if(!m){toast("That isn't a trade-site search link.");return}
  const game=m[1]==="trade2"?"poe2":"poe1",league=decodeURIComponent(m[3]);
  try{const r=await DESK.http({url:`https://www.pathofexile.com/${m[1]}/search/${m[2]?"poe2/":""}${m[3]}/${m[4]}`,text:true,cacheMs:0});
    const html=typeof r.data==="string"?r.data:"";const i=html.indexOf('"state":');
    if(i<0)throw new Error("no search in the page");
    // the JSON object that starts after "state":
    let d=0,j=html.indexOf("{",i),k=j;for(;k<html.length;k++){const c=html[k];if(c==="{")d++;else if(c==="}"){d--;if(!d)break}else if(c==='"'){k++;while(k<html.length&&html[k]!=='"'){if(html[k]==="\\")k++;k++}}}
    const state=JSON.parse(html.slice(j,k+1));
    const query={...state};delete query.sort;
    addWatch({name,game,league,query,sort:state.sort||{price:"asc"}});
  }catch(e){toast("Couldn't read that search. Run the search from a price check and press Watch there instead.")}
}
/* ---------- away alerts: trade whispers to your Discord or phone ---------- */
let PUSH={st:null,msg:null,err:null};
async function renderPush(){
  const el=$("deskPush");if(!el||!DESK||!DESK.pushStatus)return;
  if(!PUSH.st){PUSH.st=await DESK.pushStatus();}
  const c=LIVE.cfg||{},st=PUSH.st||{},k=c.pushKinds||{trades:true,whispers:false,alerts:true},mode=c.pushMode||"off";
  el.innerHTML=`<h2>Alerts on your phone or Discord</h2>
    <p class="small" style="margin:0">Step away and still catch buyers: trade requests (and anything else you tick) go to your own Discord channel or your phone.</p>
    <div class="row small"><span>Send</span><div class="seg" role="group" aria-label="When to send">${[["off","Off"],["away","When I'm away"],["always","Always"]].map(([v,l])=>`<button data-pm="${v}" aria-pressed="${mode===v}">${l}</button>`).join("")}</div>
      ${mode==="away"?`<label class="row small" for="pmMin">away after<select id="pmMin">${[1,2,3,5,10,15].map(n=>`<option value="${n}"${(+c.pushAwayMin||3)===n?" selected":""}>${n} min</option>`).join("")}</select></label>`:""}</div>
    ${mode==="away"?`<p class="small muted" style="margin:0">Away means no mouse or keyboard input, or the game in the background, for that long.</p>`:""}
    <div class="row small">${[["trades","Trade requests and sales"],["whispers","Other whispers"],["alerts","Price alerts and new listings"]].map(([v,l])=>`<label class="row"><input type="checkbox" data-pk="${v}"${k[v]?" checked":""}> ${l}</label>`).join("")}</div>
    <div class="row"><input type="password" id="pmUrl" placeholder="${st.has?`${esc(st.kind==="discord"?"Discord webhook":"ntfy")} saved: paste to replace`:"Discord webhook or ntfy address"}" style="flex:1" aria-label="Discord webhook or ntfy address"><button class="btn" id="pmSave">Save</button>${st.has?'<button class="btn" id="pmTest">Send a test</button><button class="btn ghost" id="pmClear">Remove</button>':""}</div>
    ${PUSH.err?`<p class="small" style="margin:0;color:var(--bad)">${esc(PUSH.err)}</p>`:PUSH.msg?`<p class="small" style="margin:0;color:var(--good)">${esc(PUSH.msg)}</p>`:""}
    <details class="small"><summary style="cursor:pointer">How to get an address</summary>
      <p style="margin:6px 0 0"><b>Discord:</b> in your own server, Server settings → Integrations → Webhooks → New webhook → Copy webhook URL. Alerts never ping anyone.</p>
      <p style="margin:6px 0 0"><b>Phone:</b> install the free <b>ntfy</b> app, subscribe to a topic name only you know (for example <code>exile-${Math.random().toString(36).slice(2,8)}</code>), and paste <code>https://ntfy.sh/</code> plus that name. Anyone who knows the name can read the topic, so pick something hard to guess.</p>
      <p style="margin:6px 0 0" class="muted">The address is kept encrypted on this PC and left out of backups and problem reports. Only the alert text goes out, at most one every few seconds and 30 an hour.</p></details>`;
  el.querySelectorAll("[data-pm]").forEach(b=>b.onclick=async()=>{LIVE.cfg=await DESK.setConfig({pushMode:b.dataset.pm});PUSH.msg=PUSH.err=null;renderPush()});
  const mn=$("pmMin");if(mn)mn.onchange=async()=>{LIVE.cfg=await DESK.setConfig({pushAwayMin:+mn.value})};
  el.querySelectorAll("[data-pk]").forEach(b=>b.onchange=async()=>{LIVE.cfg=await DESK.setConfig({pushKinds:{...k,[b.dataset.pk]:b.checked}})});
  $("pmSave").onclick=async()=>{const v=$("pmUrl").value.trim();if(!v)return;const r=await DESK.pushSet(v);if(!r.ok){PUSH.err=r.error;PUSH.msg=null}else{PUSH.st=r;PUSH.err=null;PUSH.msg="Saved. Send a test to check it.";if((LIVE.cfg.pushMode||"off")==="off")LIVE.cfg=await DESK.setConfig({pushMode:"away"})}renderPush()};
  const t=$("pmTest");if(t)t.onclick=async()=>{t.disabled=true;t.textContent="Sending…";const r=await DESK.pushTest();PUSH.err=r.ok?null:r.error;PUSH.msg=r.ok?"Test sent. Check your "+(r.kind==="discord"?"Discord channel.":"phone."):null;renderPush()};
  const cl=$("pmClear");if(cl)cl.onclick=async()=>{PUSH.st=await DESK.pushSet("");PUSH.msg=PUSH.err=null;LIVE.cfg=await DESK.setConfig({pushMode:"off"});renderPush()};
}
function renderWatch(){
  const el=$("deskWatch");if(!el||!DESK)return;const L=watchList();
  const ago=t=>{if(!t)return "not yet";const d=(Date.now()-t)/6e4;return d<1?"just now":d<60?Math.round(d)+"m ago":Math.round(d/60)+"h ago"};
  el.innerHTML=`<h2>Search watch</h2>
    <p class="small" style="margin:0">Get an alert (${OVL()?"overlay, ":""}Windows notification and a sound) when new items appear in a trade search. Press <b>Watch</b> in a price check, or on a saved search below. Each search is checked every few minutes, within the trade site's limits.</p>
    ${L.length?`<ul class="clean small" style="display:grid;gap:6px">${L.map((w,i)=>`<li class="sg">
      <div class="row" style="justify-content:space-between"><b>${esc(w.name)}</b><span class="muted">${w.game==="poe2"?"PoE 2":"PoE 1"} · ${esc(w.league)}</span></div>
      <div class="row"><label class="row" style="gap:4px"><input type="checkbox" data-won="${i}"${w.on?" checked":""}> On</label>
        <label class="row" style="gap:4px;flex-wrap:nowrap;white-space:nowrap">every <select data-wev="${i}" aria-label="How often">${[3,5,10,15,30].map(n=>`<option value="${n}"${(w.every||5)===n?" selected":""}>${n} min</option>`).join("")}</select></label>
        <span class="muted">checked ${ago(w.last)}${w.total!=null?` · ${w.total} listed`:""}</span>${w.unread?`<span class="pill good">${w.unread} new</span>`:""}</div>
      ${w.err?`<div class="small" style="color:var(--bad)">${esc(w.err)}</div>`:""}
      ${(w.hits||[]).length?`<details${w.unread?" open":""}><summary style="cursor:pointer">Recent new listings</summary><ul class="clean">${w.hits.slice(0,5).map(h=>`<li class="muted">${new Date(h.t).toLocaleTimeString()}: ${h.items.length?h.items.map(x=>`<span style="color:var(--text)">${esc(x.name)}</span> ${esc(x.price)}`).join(", "):`${h.n} new`}${h.n>h.items.length?` +${h.n-h.items.length} more`:""}</li>`).join("")}</ul></details>`:""}
      <div class="row"><button class="btn ghost small" data-wopen="${i}"${w.searchId?"":" disabled"}>Open on trade site</button>${(w.hits&&w.hits[0]&&w.hits[0].items[0]&&w.hits[0].items[0].whisper)?`<button class="btn ghost small" data-wwh="${i}">Copy whisper (newest)</button>`:""}<button class="btn ghost small" data-wx="${i}">Remove</button></div></li>`).join("")}</ul>`
      :'<p class="small muted" style="margin:0">Nothing watched yet.</p>'}`;
  el.querySelectorAll("[data-won]").forEach(c=>c.onchange=()=>{L[+c.dataset.won].on=c.checked;save()});
  el.querySelectorAll("[data-wev]").forEach(c=>c.onchange=()=>{L[+c.dataset.wev].every=+c.value;save()});
  el.querySelectorAll("[data-wopen]").forEach(b=>b.onclick=()=>{const w=L[+b.dataset.wopen];w.unread=0;save();renderWatch();DESK.openExternal(`https://www.pathofexile.com/${w.game==="poe2"?"trade2/search/poe2":"trade/search"}/${encodeURIComponent(w.league)}/${w.searchId}`)});
  el.querySelectorAll("[data-wwh]").forEach(b=>b.onclick=()=>{const w=L[+b.dataset.wwh];DESK.copy(w.hits[0].items[0].whisper);w.unread=0;save();b.textContent="Copied"});
  el.querySelectorAll("[data-wx]").forEach(b=>b.onclick=()=>{const i=+b.dataset.wx,w=L.splice(i,1)[0];save();renderWatch();toast(`Stopped watching "${w.name}".`,()=>{L.splice(i,0,w);save();renderWatch()})});
}
