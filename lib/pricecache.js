// The hourly price cache. poe.ninja asks desktop apps not to call its API from every player's computer, so a
// GitHub Action (scripts/cache-prices.js, .github/workflows/prices.yml) saves the responses the app uses once an
// hour to this repo's "prices" branch, and the app reads that copy. Same JSON as poe.ninja, wrapped as {at, data}.
"use strict";

const REPO_RAW = "https://raw.githubusercontent.com/nickolusliquori/exile-companion/prices/";
const MAX_AGE_MS = 3 * 3600e3;   // older than this: try poe.ninja directly first
const STALE_OK_MS = 24 * 3600e3; // kept for older callers; the app now shows copies up to SHOW_OLD_MS old

// What the app asks poe.ninja for, per game. kind: the API path; types: the "type=" values.
const ENDPOINTS = {
  poe1: {
    currency: ["Currency", "Fragment"],
    exchange: ["DivinationCard", "Essence", "Oil", "Fossil", "Resonator", "DeliriumOrb", "Omen", "Tattoo", "Artifact", "Thread", "AllflameEmber", "Astrolabe", "Runegraft", "DjinnCoin"],
    item: ["UniqueWeapon", "UniqueArmour", "UniqueAccessory", "UniqueFlask", "UniqueJewel", "UniqueMap", "SkillGem", "ClusterJewel", "Invitation", "Memory",
      "Incubator", "Vial", "Map", "BlightedMap", "BlightRavagedMap", "ValdoMap", "UniqueTincture", "UniqueRelic", "ForbiddenJewel", "ShrineBelt", "ImbuedGem", "Wombgift", "BaseType"],
  },
  poe2: {
    exchange: ["Currency", "Fragments", "Abyss", "UncutGems", "LineageSupportGems", "Essences", "SoulCores", "Idols", "Runes", "Ritual", "Expedition", "Delirium", "Breach", "Verisium"],
    item: ["UniqueWeapons", "UniqueArmours", "UniqueAccessories", "UniqueFlasks", "UniqueCharms", "UniqueJewels", "UniqueSanctumRelics", "UniqueTablets", "PrecursorTablets"],
  },
};
const PATHS = { currency: "stash/current/currency/overview", item: "stash/current/item/overview", exchange: "exchange/current/overview" };

const slug = (league) => String(league || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "x";

// poe.ninja URL -> path of its copy in the cache (relative to REPO_RAW), or null when it isn't cached
function cachePath(url) {
  let u; try { u = new URL(url); } catch (e) { return null; }
  if (u.hostname !== "poe.ninja") return null;
  const m = u.pathname.match(/^\/(poe1|poe2)\/api\/economy\/(.+)$/);
  if (!m) return null;
  const [, game, rest] = m;
  if (rest === "leagues") return `${game}/leagues.json`;
  const kind = Object.keys(PATHS).find((k) => PATHS[k] === rest);
  const league = u.searchParams.get("league"), type = u.searchParams.get("type");
  if (!kind || !league || !type || !/^[A-Za-z]+$/.test(type)) return null;
  if (!(ENDPOINTS[game][kind] || []).includes(type)) return null;
  return `${game}/${slug(league)}/${kind}/${type}.json`;
}
const cacheUrl = (url) => { const p = cachePath(url); return p ? REPO_RAW + p : null; };

// every poe.ninja URL the Action saves for one league
function urlsFor(game, league) {
  const out = [];
  for (const [kind, types] of Object.entries(ENDPOINTS[game])) for (const t of types) out.push(`https://poe.ninja/${game}/api/economy/${PATHS[kind]}?league=${encodeURIComponent(league)}&type=${t}`);
  return out;
}

// what a cached file holds, if it's usable now
function unwrap(json, now = Date.now(), maxAge = MAX_AGE_MS) {
  if (!json || typeof json !== "object" || typeof json.at !== "number" || !("data" in json)) return null;
  if (now - json.at > maxAge) return null;
  return json.data;
}

// how old a copy the app still shows (with its age) when no newer copy exists; the app never asks poe.ninja itself
const SHOW_OLD_MS = 7 * 24 * 3600e3;
module.exports = { REPO_RAW, MAX_AGE_MS, STALE_OK_MS, ENDPOINTS, PATHS, slug, cachePath, cacheUrl, urlsFor, unwrap, SHOW_OLD_MS };
