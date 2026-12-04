#!/usr/bin/env node
// Saves the poe.ninja responses the app uses, for every league poe.ninja lists, into ./out (see lib/pricecache.js).
// Run hourly by .github/workflows/prices.yml, which publishes ./out as the "prices" branch.
"use strict";
const fs = require("fs");
const path = require("path");
const { urlsFor, cachePath, ENDPOINTS } = require("../lib/pricecache");

const OUT = path.resolve(process.argv[2] || "out");
const UA = "ExileCompanion-price-cache/1.0 (+https://github.com/nickolusliquori/exile-companion; hourly cache so desktop apps don't call poe.ninja directly)";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" } });
      if (res.status === 429) { await sleep(30e3 * (i + 1)); continue; }
      if (!res.ok) return { status: res.status };
      return { status: 200, data: await res.json() };
    } catch (e) { await sleep(5e3); }
  }
  return { status: 0 };
}
function save(rel, data) {
  const f = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, JSON.stringify({ at: Date.now(), data }));
}

(async () => {
  let ok = 0, bad = 0, bytes = 0;
  const report = {};
  for (const game of Object.keys(ENDPOINTS)) {
    const lu = `https://poe.ninja/${game}/api/economy/leagues`;
    const lr = await get(lu);
    if (lr.status !== 200 || !Array.isArray(lr.data)) { console.error(`${game}: no league list (${lr.status})`); bad++; continue; }
    save(cachePath(lu), lr.data);
    report[game] = {};
    for (const lg of lr.data) {
      const id = lg.id || lg.name; if (!id) continue;
      let n = 0;
      for (const url of urlsFor(game, id)) {
        const r = await get(url);
        if (r.status === 200 && r.data) { save(cachePath(url), r.data); n++; ok++; bytes += JSON.stringify(r.data).length; } else bad++;
        await sleep(400);
      }
      report[game][id] = n;
      console.log(`${game} · ${id}: ${n} files`);
    }
  }
  fs.writeFileSync(path.join(OUT, "meta.json"), JSON.stringify({ at: Date.now(), leagues: report, ok, missing: bad }, null, 1));
  fs.writeFileSync(path.join(OUT, "README.md"), "Hourly copy of the poe.ninja prices Exile Companion uses, so the app doesn't call poe.ninja from every player's computer. Rebuilt every hour by .github/workflows/prices.yml on the main branch; this branch keeps only the latest copy.\n\nPrices: poe.ninja (https://poe.ninja). This product isn't affiliated with or endorsed by Grinding Gear Games in any way.\n");
  console.log(`saved ${ok} files (${(bytes / 1048576).toFixed(1)} MB), ${bad} missing`);
  if (!ok) process.exit(1);
})();
