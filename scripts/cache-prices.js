#!/usr/bin/env node
// Saves the poe.ninja responses the app uses, for every league poe.ninja lists, into ./out (see lib/pricecache.js).
// Run hourly by .github/workflows/prices.yml, which publishes ./out as the "prices" branch.
"use strict";
const fs = require("fs");
const path = require("path");
const { urlsFor, cachePath, ENDPOINTS } = require("../lib/pricecache");

const OUT = path.resolve(process.argv[2] || "out");
// poe.ninja asks for a descriptive User-Agent with a contact, conditional requests, and desktop apps to go through
// their own backend: this job is that backend (the app never calls poe.ninja itself).
const UA = "ExileCompanion-price-cache/1.1 (+https://github.com/nickolusliquori/exile-companion; contact: https://github.com/nickolusliquori/exile-companion/issues; hourly cache so desktop apps don't call poe.ninja directly)";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// the copy saved last time (this hour's run starts from the published branch), for its ETag
function previous(rel) { try { const j = JSON.parse(fs.readFileSync(path.join(OUT, rel), "utf8")); return j && "data" in j ? j : null; } catch (e) { return null; } }
let notModified = 0;
async function get(url, prev, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const headers = { "User-Agent": UA, Accept: "application/json" };
      if (prev && prev.etag) headers["If-None-Match"] = prev.etag;
      const res = await fetch(url, { headers });
      if (res.status === 304 && prev) { notModified++; return { status: 200, data: prev.data, etag: prev.etag }; }
      if (res.status === 429) { await sleep(30e3 * (i + 1)); continue; }
      if (!res.ok) return { status: res.status };
      return { status: 200, data: await res.json(), etag: res.headers.get("etag") || null };
    } catch (e) { await sleep(5e3); }
  }
  return { status: 0 };
}
function save(rel, data, etag) {
  const f = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, JSON.stringify({ at: Date.now(), ...(etag ? { etag } : {}), data }));
}

(async () => {
  let ok = 0, bad = 0, bytes = 0;
  const report = {};
  for (const game of Object.keys(ENDPOINTS)) {
    const lu = `https://poe.ninja/${game}/api/economy/leagues`;
    const lr = await get(lu, previous(cachePath(lu)));
    if (lr.status !== 200 || !Array.isArray(lr.data)) { console.error(`${game}: no league list (${lr.status})`); bad++; continue; }
    save(cachePath(lu), lr.data, lr.etag);
    // leagues poe.ninja no longer lists: drop their copies
    const keep = new Set(lr.data.map((l) => path.dirname(path.dirname(cachePath(urlsFor(game, l.id || l.name)[0]) || "")).split("/").pop()));
    try { for (const d of fs.readdirSync(path.join(OUT, game))) if (fs.statSync(path.join(OUT, game, d)).isDirectory() && !keep.has(d)) fs.rmSync(path.join(OUT, game, d), { recursive: true, force: true }); } catch (e) {}
    report[game] = {};
    for (const lg of lr.data) {
      const id = lg.id || lg.name; if (!id) continue;
      let n = 0;
      for (const url of urlsFor(game, id)) {
        const rel = cachePath(url), r = await get(url, previous(rel));
        if (r.status === 200 && r.data) { save(rel, r.data, r.etag); n++; ok++; bytes += JSON.stringify(r.data).length; } else bad++; // a failed file keeps last hour's copy
        await sleep(400);
      }
      report[game][id] = n;
      console.log(`${game} · ${id}: ${n} files`);
    }
  }
  fs.writeFileSync(path.join(OUT, "meta.json"), JSON.stringify({ at: Date.now(), leagues: report, ok, missing: bad, notModified }, null, 1));
  fs.writeFileSync(path.join(OUT, "README.md"), "Hourly copy of the poe.ninja prices Exile Companion uses, so the app doesn't call poe.ninja from every player's computer. Rebuilt every hour by .github/workflows/prices.yml on the main branch; this branch keeps only the latest copy.\n\nPrices: poe.ninja (https://poe.ninja). This product isn't affiliated with or endorsed by Grinding Gear Games in any way.\n");
  console.log(`saved ${ok} files (${(bytes / 1048576).toFixed(1)} MB; ${notModified} unchanged since last hour), ${bad} missing`);
  if (!ok) process.exit(1);
})();
