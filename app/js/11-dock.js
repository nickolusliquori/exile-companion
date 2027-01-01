// Exile Companion main window, part 11: Panels, a dockable layout (1.73).
// Classic script loaded after the others; it shares their global scope.
//
// With Panels on, the page area becomes up to three columns of panels, each column up to three panels high.
// A panel holds one or more pages as tabs. Pages move between panels by dragging their tab (or a sidebar entry)
// onto another panel: its middle adds the page there, an edge splits the panel. The dividers between panels drag
// to resize. In the Windows app a page can also pop out into a window of its own, for a second monitor.
// The pages themselves aren't changed: their <section> moves into the panel and is drawn as usual.
"use strict";

const DOCK_OFF=["browser","media"];   // these need the whole window
const DOCK_MAX_COLS=3,DOCK_MAX_ROWS=3,DOCK_MIN_W=900;
const DOCK_PRESETS=[
  ["build","Build and tree",{cols:[{w:.55,rows:[{h:1,tabs:["build"],act:"build"}]},{w:.45,rows:[{h:1,tabs:["trees"],act:"trees"}]}]}],
  ["level","Levelling",{cols:[{w:.4,rows:[{h:1,tabs:["campaign"],act:"campaign"}]},{w:.6,rows:[{h:.55,tabs:["build"],act:"build"},{h:.45,tabs:["session"],act:"session"}]}]}],
  ["map","Mapping",{cols:[{w:.5,rows:[{h:1,tabs:["maps","atlas"],act:"maps"}]},{w:.5,rows:[{h:.6,tabs:["session"],act:"session"},{h:.4,tabs:["home"],act:"home"}]}]}],
  ["trade","Trading",{cols:[{w:.55,rows:[{h:1,tabs:["trading"],act:"trading"}]},{w:.45,rows:[{h:1,tabs:["league","shop"],act:"league"}]}]}],
  ["poe2","PoE 2",{cols:[{w:.45,rows:[{h:1,tabs:["guide2"],act:"guide2"}]},{w:.55,rows:[{h:.6,tabs:["build"],act:"build"},{h:.4,tabs:["session"],act:"session"}]}]}],
];
let DOCK=null;          // the layout: {cols:[{w,rows:[{h,tabs:[page…],act}]}],focus:[col,row]}
let DOCK_DRAG=null;     // the page being dragged and where it came from

const dockOn=()=>!!DOCK&&document.body.classList.contains("docked");
const dockShows=t=>dockOn()&&DOCK.cols.some(c=>c.rows.some(r=>r.act===t));
const dockHas=t=>DOCK&&DOCK.cols.some(c=>c.rows.some(r=>r.tabs.includes(t)));
const tabLabel=t=>{const b=tabBtn(t);return b?(b.getAttribute("aria-label")||b.textContent||t).trim():t};
const dockable=t=>!DOCK_OFF.includes(t)&&tabVisible(t);

/* ---------- the layout as data ---------- */
function dockClean(L){
  // only pages that exist and can go in a panel, each once; no empty columns; sizes that add up
  const seen=new Set();
  const cols=(L&&Array.isArray(L.cols)?L.cols:[]).slice(0,DOCK_MAX_COLS).map(c=>({w:+c.w||1,rows:(Array.isArray(c.rows)?c.rows:[]).slice(0,DOCK_MAX_ROWS).map(r=>{
    const tabs=(Array.isArray(r.tabs)?r.tabs:[]).filter(t=>typeof t==="string"&&dockable(t)&&!seen.has(t)&&seen.add(t));
    return {h:+r.h||1,tabs,act:tabs.includes(r.act)?r.act:tabs[0]||null}})})).filter(c=>c.rows.length);
  if(!cols.length)cols.push({w:1,rows:[{h:1,tabs:[dockable(CUR_TAB)?CUR_TAB:"home"],act:dockable(CUR_TAB)?CUR_TAB:"home"}]});
  const tw=cols.reduce((a,c)=>a+c.w,0);cols.forEach(c=>{c.w/=tw;const th=c.rows.reduce((a,r)=>a+r.h,0);c.rows.forEach(r=>r.h/=th)});
  let f=L&&Array.isArray(L.focus)?L.focus:[0,0];if(!cols[f[0]]||!cols[f[0]].rows[f[1]])f=[0,0];
  return {cols,focus:f};
}
const dockSave=()=>{try{store.set("dock",{cols:DOCK.cols,focus:DOCK.focus,on:dockOn()})}catch(e){}};
const dockWanted=()=>!!(UI.dock||(store.get("dock",null)||{}).on);
function dockFind(t){for(let c=0;c<DOCK.cols.length;c++)for(let r=0;r<DOCK.cols[c].rows.length;r++)if(DOCK.cols[c].rows[r].tabs.includes(t))return [c,r];return null}
function dockTake(t){   // take a page out of whichever panel holds it (the panel stays, maybe empty)
  const at=dockFind(t);if(!at)return;const p=DOCK.cols[at[0]].rows[at[1]];p.tabs=p.tabs.filter(x=>x!==t);if(p.act===t)p.act=p.tabs[0]||null;
}
function dockPrune(){   // drop empty panels when there are others, and empty columns
  const many=DOCK.cols.reduce((a,c)=>a+c.rows.length,0)>1;
  if(many)DOCK.cols.forEach(c=>{c.rows=c.rows.filter(r=>r.tabs.length)});
  DOCK.cols=DOCK.cols.filter(c=>c.rows.length);
  if(!DOCK.cols.length)DOCK.cols=[{w:1,rows:[{h:1,tabs:[],act:null}]}];
  DOCK=dockClean({...DOCK,cols:DOCK.cols.map(c=>({...c,rows:c.rows.map(r=>({...r}))}))});
}
// put page t into panel [c,r]: "center" adds it as a tab; "left"/"right" make a new column, "top"/"bottom" a new panel
function dockPlace(t,c,r,zone){
  if(!dockable(t))return;
  const src=dockFind(t);
  if(src&&src[0]===c&&src[1]===r&&zone==="center"){DOCK.cols[c].rows[r].act=t;DOCK.focus=[c,r];return}
  dockTake(t);
  const col=DOCK.cols[c];if(!col)return;
  if((zone==="left"||zone==="right")&&DOCK.cols.length<DOCK_MAX_COLS){
    const w=col.w/2;col.w=w;const at=zone==="left"?c:c+1;DOCK.cols.splice(at,0,{w,rows:[{h:1,tabs:[t],act:t}]});DOCK.focus=[at,0];
  }else if((zone==="top"||zone==="bottom")&&col.rows.length<DOCK_MAX_ROWS){
    const p=col.rows[r],h=p.h/2;p.h=h;const at=zone==="top"?r:r+1;col.rows.splice(at,0,{h,tabs:[t],act:t});DOCK.focus=[c,at];
  }else{const p=col.rows[r];if(!p.tabs.includes(t))p.tabs.push(t);p.act=t;DOCK.focus=[c,r]}
  // the focus moves with the splice; prune can shift it again
  const f=dockFind(t);dockPrune();DOCK.focus=dockFind(t)||f||[0,0];
}

/* ---------- drawing ---------- */
function dockHost(){
  let d=$("dock");if(!d){d=document.createElement("div");d.id="dock";$("main").prepend(d)}
  return d;
}
function dockPark(sec){   // a page that isn't in any panel goes back to the page area, hidden
  if(sec&&sec.parentElement!==$("main")){sec.classList.remove("on");$("main").appendChild(sec)}
}
function dockRender(){
  if(!DOCK)return;const host=dockHost(),N=TAB_LIST();
  // every page goes back to the page area before the panels are rebuilt (clearing them would delete a page inside)
  host.querySelectorAll("section.tab").forEach(dockPark);
  host.innerHTML="";
  DOCK.cols.forEach((col,ci)=>{
    if(ci)host.appendChild(dockSplitter("v",ci));
    const ce=document.createElement("div");ce.className="dk-col";ce.style.flex=`${col.w} 1 0`;host.appendChild(ce);
    col.rows.forEach((p,ri)=>{
      if(ri)ce.appendChild(dockSplitter("h",ci,ri));
      const pe=document.createElement("div");pe.className="dk-pane"+(DOCK.focus[0]===ci&&DOCK.focus[1]===ri?" focus":"");pe.style.flex=`${p.h} 1 0`;
      pe.dataset.c=ci;pe.dataset.r=ri;
      const pop=!!(window.DESK&&DESK.popOut);
      pe.innerHTML=`<div class="dk-head"><div class="dk-tabs" role="tablist">${p.tabs.map(t=>`<span class="dk-tab${t===p.act?" on":""}" draggable="true" data-dt="${esc(t)}" role="tab" aria-selected="${t===p.act}" tabindex="0">${esc(tabLabel(t))}<button class="dk-x" data-dx="${esc(t)}" title="Close ${esc(tabLabel(t))}" aria-label="Close ${esc(tabLabel(t))}">×</button></span>`).join("")}</div>
        <div class="dk-acts">${p.act&&pop?`<button class="dk-b" data-da="pop" title="Open ${esc(tabLabel(p.act))} in its own window (for a second monitor)" aria-label="Pop out">⧉</button>`:""}${DOCK.cols.length<DOCK_MAX_COLS?`<button class="dk-b" data-da="right" title="Split: a new panel to the right" aria-label="Split right">▥</button>`:""}${col.rows.length<DOCK_MAX_ROWS?`<button class="dk-b" data-da="down" title="Split: a new panel below" aria-label="Split down">▤</button>`:""}${DOCK.cols.reduce((a,c)=>a+c.rows.length,0)>1?`<button class="dk-b" data-da="close" title="Close this panel" aria-label="Close panel">✕</button>`:""}</div></div>
        <div class="dk-body"></div><div class="dk-zone" hidden></div>`;
      ce.appendChild(pe);
      const body=pe.querySelector(".dk-body");
      if(p.act){const sec=$("tab-"+p.act);if(sec){sec.classList.add("on");body.appendChild(sec)}}
      else body.innerHTML=`<div class="dk-empty"><p class="small muted">Drag a page here from the sidebar or another panel, or pick one:</p><div class="row">${N.filter(t=>dockable(t)&&!dockHas(t)).map(t=>`<button class="btn ghost small" data-dpick="${esc(t)}">${esc(tabLabel(t))}</button>`).join("")}</div></div>`;
    });
  });
  dockBind(host);
  // the sidebar: the focused page is selected, others in panels are marked
  const f=DOCK.cols[DOCK.focus[0]]&&DOCK.cols[DOCK.focus[0]].rows[DOCK.focus[1]];CUR_TAB=(f&&f.act)||CUR_TAB;
  document.querySelectorAll("#tabs button[data-tab]").forEach(b=>{const t=b.dataset.tab;b.setAttribute("aria-selected",String(t===CUR_TAB));b.classList.toggle("indock",dockShows(t)&&t!==CUR_TAB);b.draggable=dockable(t)});
  document.documentElement.dataset.tab=CUR_TAB;document.documentElement.dataset.group=groupOf(CUR_TAB);
  dockSave();
}
function dockSplitter(kind,ci,ri){
  const s=document.createElement("div");s.className="dk-split dk-"+kind;s.setAttribute("role","separator");s.setAttribute("aria-orientation",kind==="v"?"vertical":"horizontal");
  s.onpointerdown=e=>{
    e.preventDefault();s.setPointerCapture(e.pointerId);s.classList.add("drag");
    const host=$("dock"),R=host.getBoundingClientRect();
    const A=kind==="v"?DOCK.cols[ci-1]:DOCK.cols[ci].rows[ri-1],B=kind==="v"?DOCK.cols[ci]:DOCK.cols[ci].rows[ri];
    const key=kind==="v"?"w":"h",sum=A[key]+B[key],start=kind==="v"?e.clientX:e.clientY,a0=A[key];
    const span=kind==="v"?R.width:(s.parentElement.getBoundingClientRect().height);
    const els=kind==="v"?[...host.querySelectorAll(":scope>.dk-col")]:[...s.parentElement.querySelectorAll(":scope>.dk-pane")];
    const ia=kind==="v"?ci-1:ri-1;
    s.onpointermove=m=>{const d=((kind==="v"?m.clientX:m.clientY)-start)/span;const a=Math.min(sum-.12,Math.max(.12,a0+d));A[key]=a;B[key]=sum-a;
      els[ia].style.flex=`${A[key]} 1 0`;els[ia+1].style.flex=`${B[key]} 1 0`};
    s.onpointerup=()=>{s.onpointermove=null;s.classList.remove("drag");dockSave();window.dispatchEvent(new Event("resize"))};
  };
  s.ondblclick=()=>{const A=kind==="v"?DOCK.cols[ci-1]:DOCK.cols[ci].rows[ri-1],B=kind==="v"?DOCK.cols[ci]:DOCK.cols[ci].rows[ri],k=kind==="v"?"w":"h",m=(A[k]+B[k])/2;A[k]=m;B[k]=m;dockRender()};
  return s;
}
function dockZone(pe,x,y){
  const r=pe.getBoundingClientRect(),fx=(x-r.left)/r.width,fy=(y-r.top)/r.height;
  const c=+pe.dataset.c,col=DOCK.cols[c];
  if(fx<.22&&DOCK.cols.length<DOCK_MAX_COLS)return "left";
  if(fx>.78&&DOCK.cols.length<DOCK_MAX_COLS)return "right";
  if(fy>.2&&fy<.4&&col.rows.length<DOCK_MAX_ROWS)return "top";
  if(fy>.75&&col.rows.length<DOCK_MAX_ROWS)return "bottom";
  return "center";
}
function dockBind(host){
  host.querySelectorAll(".dk-pane").forEach(pe=>{
    const c=+pe.dataset.c,r=+pe.dataset.r,p=DOCK.cols[c].rows[r];
    pe.addEventListener("pointerdown",()=>{if(DOCK.focus[0]!==c||DOCK.focus[1]!==r){DOCK.focus=[c,r];host.querySelectorAll(".dk-pane").forEach(x=>x.classList.toggle("focus",x===pe));
      if(p.act){CUR_TAB=p.act;document.querySelectorAll("#tabs button[data-tab]").forEach(b=>{b.setAttribute("aria-selected",String(b.dataset.tab===CUR_TAB));b.classList.toggle("indock",dockShows(b.dataset.tab)&&b.dataset.tab!==CUR_TAB)})}dockSave()}},true);
    pe.querySelectorAll(".dk-tab").forEach(tb=>{
      const t=tb.dataset.dt;
      tb.onclick=e=>{if(e.target.closest(".dk-x"))return;if(p.act!==t){p.act=t;DOCK.focus=[c,r];dockRender();renderPage(t)}};
      tb.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();tb.click()}};
      tb.ondragstart=e=>{DOCK_DRAG={t};e.dataTransfer.setData("text/plain",t);e.dataTransfer.effectAllowed="move";document.body.classList.add("dk-dragging")};
      tb.ondragend=()=>dockDragEnd();
    });
    pe.querySelectorAll("[data-dx]").forEach(x=>x.onclick=e=>{e.stopPropagation();dockTake(x.dataset.dx);dockRender();dockShowActive()});
    pe.querySelectorAll("[data-dpick]").forEach(x=>x.onclick=()=>{dockPlace(x.dataset.dpick,c,r,"center");dockRender();renderPage(x.dataset.dpick)});
    pe.querySelectorAll("[data-da]").forEach(x=>x.onclick=()=>{
      const a=x.dataset.da;
      if(a==="pop"&&p.act){const t=p.act;DESK.popOut(t).then(ok=>{if(ok!==false){dockTake(t);dockPrune();dockRender();dockShowActive()}})}
      else if(a==="right"){const w=DOCK.cols[c].w/2;DOCK.cols[c].w=w;DOCK.cols.splice(c+1,0,{w,rows:[{h:1,tabs:[],act:null}]});DOCK.focus=[c+1,0];dockRender()}
      else if(a==="down"){const h=p.h/2;p.h=h;DOCK.cols[c].rows.splice(r+1,0,{h,tabs:[],act:null});DOCK.focus=[c,r+1];dockRender()}
      else if(a==="close"){DOCK.cols[c].rows.splice(r,1);dockPrune();dockRender();dockShowActive()}
    });
    const zone=pe.querySelector(".dk-zone");
    pe.ondragover=e=>{if(!DOCK_DRAG)return;e.preventDefault();e.dataTransfer.dropEffect="move";const z=dockZone(pe,e.clientX,e.clientY);zone.hidden=false;zone.dataset.z=z};
    pe.ondragleave=e=>{if(!pe.contains(e.relatedTarget))zone.hidden=true};
    pe.ondrop=e=>{e.preventDefault();zone.hidden=true;const t=DOCK_DRAG&&DOCK_DRAG.t||e.dataTransfer.getData("text/plain");if(!t)return;
      dockPlace(t,c,r,dockZone(pe,e.clientX,e.clientY));dockDragEnd();dockRender();renderPage(t)};
  });
}
function dockDragEnd(){DOCK_DRAG=null;document.body.classList.remove("dk-dragging");document.querySelectorAll(".dk-zone").forEach(z=>z.hidden=true)}
function dockShowActive(){DOCK.cols.forEach(c=>c.rows.forEach(r=>{if(r.act)renderPage(r.act)}))}

/* ---------- opening pages, turning Panels on and off ---------- */
// showTab calls this when Panels are on; false means "show it the usual way"
function dockOpen(t){
  if(!dockable(t)){if(DOCK_OFF.includes(t)){dockSet(false);toast(`${tabLabel(t)} needs the whole window, so Panels are off for now.`)}return false}
  const at=dockFind(t);
  if(at){DOCK.cols[at[0]].rows[at[1]].act=t;DOCK.focus=at}
  else{const [c,r]=DOCK.focus;dockPlace(t,c,r,"center")}
  dockRender();renderPage(t);
  if(location.hash!=="#"+t)history.replaceState(null,"","#"+t);
  return true;
}
function dockSet(on,preset){
  if(on&&window.innerWidth<DOCK_MIN_W){toast("Panels need a wider window.");return}
  UI.dock=!!on;save();
  if(on){
    DOCK=dockClean(preset||store.get("dock",null)||{cols:[{w:1,rows:[{h:1,tabs:[CUR_TAB],act:CUR_TAB}]}]});
    document.body.classList.add("docked");dockRender();dockShowActive();
    if(location.hash!=="#"+CUR_TAB)history.replaceState(null,"","#"+CUR_TAB);
  }else{
    document.body.classList.remove("docked");
    try{const d=store.get("dock",null);if(d){d.on=false;store.set("dock",d)}}catch(e){}
    const t=CUR_TAB;document.querySelectorAll("section.tab").forEach(dockPark);
    const h=$("dock");if(h)h.remove();
    document.querySelectorAll("#tabs button[data-tab]").forEach(b=>{b.classList.remove("indock");b.draggable=false});
    showTab(dockable(t)||DOCK_OFF.includes(t)?t:"home");
  }
  dockButton();
}
function dockButton(){
  const b=$("dockBtn");if(!b)return;const on=dockOn();
  b.setAttribute("aria-pressed",String(on));b.title=on?"Panels on: drag pages between panels. Click for layouts or to turn Panels off (Ctrl+Shift+L).":"Panels: show several pages side by side (Ctrl+Shift+L)";
}
function dockMenu(){
  let m=$("dockMenu");if(m){m.remove();return}
  m=document.createElement("div");m.id="dockMenu";m.className="dk-menu";m.setAttribute("role","menu");
  const on=dockOn(),mine=dockMine();
  m.innerHTML=`<div class="small muted" style="padding:4px 8px">Panels: several pages side by side. Drag a page's tab, or a page from the sidebar, onto a panel: the middle adds it, an edge splits the panel. Drag the dividers to resize.</div>
    <button role="menuitem" data-dm="toggle">${on?"Turn Panels off":"Turn Panels on"}</button>
    <div class="small muted" style="padding:6px 8px 2px">Layouts</div>
    ${DOCK_PRESETS.filter(p=>p[2].cols.every(c=>c.rows.every(r=>r.tabs.some(dockable)))).map(p=>`<button role="menuitem" data-dm="p:${p[0]}">${esc(p[1])}</button>`).join("")}
    ${on?`<button role="menuitem" data-dm="reset">One panel</button>`:""}
    ${mine.length?`<div class="small muted" style="padding:6px 8px 2px">Your layouts</div>${mine.map((x,i)=>`<div class="dk-mine"><button role="menuitem" data-dm="m:${i}">${esc(x.name)}</button><button class="dk-x" data-dmx="${i}" title="Delete ${esc(x.name)}" aria-label="Delete ${esc(x.name)}">×</button></div>`).join("")}`:""}
    ${on?`<form class="dk-save" id="dkSave"><input id="dkSaveName" maxlength="40" placeholder="Name this layout" aria-label="Name for this layout"><button class="btn small" type="submit">Save</button></form>`:""}`;
  document.body.appendChild(m);
  const r=$("dockBtn").getBoundingClientRect();m.style.top=(r.bottom+6)+"px";m.style.right=Math.max(8,innerWidth-r.right)+"px";
  m.querySelectorAll("[data-dm]").forEach(x=>x.onclick=()=>{const a=x.dataset.dm;m.remove();
    if(a==="toggle")dockSet(!on);
    else if(a==="reset")dockSet(true,{cols:[{w:1,rows:[{h:1,tabs:[CUR_TAB],act:CUR_TAB}]}]});
    else if(a.startsWith("p:")){const p=DOCK_PRESETS.find(q=>q[0]===a.slice(2));if(p)dockSet(true,JSON.parse(JSON.stringify(p[2])))}
    else if(a.startsWith("m:")){const x=mine[+a.slice(2)];if(x){dockSet(true,JSON.parse(JSON.stringify(x.L)));const miss=x.L.cols.flatMap(c=>c.rows.flatMap(r=>r.tabs)).filter(t=>!dockable(t));if(miss.length)toast(`Some of its pages aren't in ${typeof isP2==="function"&&isP2()?"PoE 2":"PoE 1"} mode, so they were left out.`)}}});
  m.querySelectorAll("[data-dmx]").forEach(x=>x.onclick=e=>{e.stopPropagation();const l=dockMine();const gone=l.splice(+x.dataset.dmx,1)[0];store.set("dockSaved",l);m.remove();dockMenu();if(gone)toast(`Deleted the layout “${gone.name}”.`)});
  const f=$("dkSave");if(f)f.onsubmit=e=>{e.preventDefault();const n=$("dkSaveName").value.trim().slice(0,40);if(!n){$("dkSaveName").focus();return}
    const l=dockMine().filter(x=>x.name.toLowerCase()!==n.toLowerCase());l.unshift({name:n,L:{cols:JSON.parse(JSON.stringify(DOCK.cols))}});store.set("dockSaved",l.slice(0,12));m.remove();toast(`Saved the layout “${n}”. It's in the Panels menu.`)};
  setTimeout(()=>document.addEventListener("pointerdown",function off(e){if(!m.contains(e.target)&&e.target!==$("dockBtn")){m.remove();document.removeEventListener("pointerdown",off)}}),0);
}
// your own layouts (1.74): up to 12, named, newest first
function dockMine(){const l=store.get("dockSaved",[]);return Array.isArray(l)?l.filter(x=>x&&typeof x.name==="string"&&x.L&&Array.isArray(x.L.cols)).slice(0,12):[]}
function dockInit(){
  if(window.EC_SOLO)return;
  // the button in the top bar
  const bar=document.querySelector("header .bar");
  if(bar&&!$("dockBtn")){const b=document.createElement("button");b.id="dockBtn";b.className="btn ghost small dk-btn";b.setAttribute("aria-pressed","false");
    b.innerHTML=`<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M10 4v16M10 12h11" stroke="currentColor" stroke-width="1.8"/></svg><span>Panels</span>`;
    b.onclick=dockMenu;bar.appendChild(b)}
  // sidebar entries drag onto panels
  document.querySelectorAll("#tabs button[data-tab]").forEach(b=>{
    b.addEventListener("dragstart",e=>{if(!dockOn()||!dockable(b.dataset.tab)){e.preventDefault();return}DOCK_DRAG={t:b.dataset.tab};e.dataTransfer.setData("text/plain",b.dataset.tab);document.body.classList.add("dk-dragging")});
    b.addEventListener("dragend",dockDragEnd);
  });
  // too narrow for panels: back to one page; wide again: back to the panels
  let narrow=innerWidth<DOCK_MIN_W;   // a window that starts narrow docks once it's widened
  window.addEventListener("resize",()=>{if(!dockWanted())return;const n=innerWidth<DOCK_MIN_W;if(n===narrow)return;narrow=n;
    if(n){document.body.classList.remove("docked");document.querySelectorAll("section.tab").forEach(dockPark);const h=$("dock");if(h)h.remove();showTab(CUR_TAB)}
    else{DOCK=dockClean(store.get("dock",null));document.body.classList.add("docked");dockRender();dockShowActive()}});
  document.addEventListener("keydown",e=>{if(e.ctrlKey&&e.shiftKey&&!e.altKey&&(e.key==="L"||e.key==="l")&&!/input|textarea|select/i.test((e.target&&e.target.tagName)||"")){e.preventDefault();dockSet(!dockOn())}});
  dockButton();
  // back to the panels at start (the window's width may only be known once it has laid out)
  const boot=()=>{if(dockWanted()&&!dockOn()&&innerWidth>=DOCK_MIN_W){narrow=false;dockSet(true)}};
  setTimeout(boot,0);window.addEventListener("load",boot);setTimeout(boot,1500);
}

/* ---------- a page in its own window (Windows app) ----------
   The pop-out loads this same page with ?solo=<page>: no sidebar, just that page. The two windows share saved data,
   so a change in one shows up in the other. Live game events still go to the main window, which saves them. */
function soloInit(){
  const q=new URLSearchParams(location.search),t=q.get("solo");if(!t)return;
  window.EC_SOLO=t;document.body.classList.add("solo");
  document.title=`${tabLabel(t)} · Exile Companion`;
  setTimeout(()=>showTab(t),0);
}
// both windows: when the other one saves, take its changes
let SYNC_T=0;
window.addEventListener("storage",e=>{
  if(!e.key||!e.key.startsWith("ec330."))return;const k=e.key.slice(6);
  if(k==="state"){
    let n=null;try{n=JSON.parse(e.newValue)}catch(err){}
    if(!n||typeof n!=="object")return;
    for(const x of Object.keys(S))if(!(x in n))delete S[x];Object.assign(S,n);
    clearTimeout(SYNC_T);SYNC_T=setTimeout(()=>{try{renderAll()}catch(err){}if(dockOn())dockShowActive();else renderPage(CUR_TAB)},250);
  }
  // a build or character changed in the other window: the pop-out starts over with it; the main window does the same
  // only when the pop-out was the one that changed it (the main window is where builds are usually imported)
  else if(/^(chars|char\.|xml\.)/.test(k)&&window.EC_SOLO){clearTimeout(SYNC_T);SYNC_T=setTimeout(()=>location.reload(),300)}
  else if(/^(chars|char\.|xml\.)/.test(k)&&!window.EC_SOLO&&document.hasFocus()===false){clearTimeout(SYNC_T);SYNC_T=setTimeout(()=>location.reload(),300)}
});
soloInit();
dockInit();
