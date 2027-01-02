// Exile Companion: which rule of your own loot filter shows an item (1.75). Read-only: the filter file is never changed.
// Works on the text of a .filter file and an item read from the game's Ctrl+C text (the price window's parseItem).
// Conditions it can't know from the copied text (area level, drop level, size...) are assumed to match and listed,
// so the answer can say "if the area level fits".
(function (root) {
  "use strict";
  const RAR = { normal: 0, magic: 1, rare: 2, unique: 3 };
  // split a line into words, keeping "quoted strings" together
  function words(line) {
    const out = []; const re = /"([^"]*)"|(\S+)/g; let m;
    while ((m = re.exec(line))) out.push(m[1] != null ? { q: true, v: m[1] } : { q: false, v: m[2] });
    return out;
  }
  const OPS = /^(==|!=|<=|>=|<|>|=)$/;
  function parseFilter(text) {
    const blocks = []; let cur = null;
    String(text || "").split(/\r?\n/).forEach((raw, i) => {
      const hash = raw.indexOf("#"), note = hash >= 0 ? raw.slice(hash + 1).trim() : "", line = (hash >= 0 ? raw.slice(0, hash) : raw).trim();
      const kw = /^(Show|Hide|Minimal)\b/.exec(line);
      if (kw) { cur = { line: i + 1, kind: kw[1], note, conds: [], acts: [], cont: false }; blocks.push(cur); return; }
      if (!cur || !line) return;
      const w = words(line); if (!w.length) return;
      const key = w[0].v;
      if (key === "Continue") { cur.cont = true; return; }
      if (/^(Set|Play|Minimap|Custom|Disable|Enable)/.test(key)) { cur.acts.push({ key, args: w.slice(1).map((x) => x.v) }); return; }
      let op = "=", vals = w.slice(1);
      if (vals.length && !vals[0].q && OPS.test(vals[0].v)) { op = vals[0].v; vals = vals.slice(1); }
      // "Sockets >= 5" style: an operator glued to the number
      else if (vals.length && !vals[0].q && /^(==|!=|<=|>=|<|>|=)\d/.test(vals[0].v)) { const g = /^(==|!=|<=|>=|<|>|=)(.*)$/.exec(vals[0].v); op = g[1]; vals = [{ q: false, v: g[2] }, ...vals.slice(1)]; }
      cur.conds.push({ key, op, vals: vals.map((x) => x.v) });
    });
    return blocks;
  }
  const num = (op, a, b) => op === "=" || op === "==" ? a === b : op === "!=" ? a !== b : op === "<" ? a < b : op === "<=" ? a <= b : op === ">" ? a > b : a >= b;
  const txt = (op, vals, s) => {
    s = String(s || "").toLowerCase();
    const hit = vals.some((v) => op === "==" ? s === String(v).toLowerCase() : s.includes(String(v).toLowerCase()));
    return op === "!=" ? !hit : hit;
  };
  const bool = (vals, b) => /^true$/i.test(vals[0]) === !!b;
  const NUMERIC = { ItemLevel: "ilvl", Quality: "quality", StackSize: "stack", GemLevel: "gemLevel", MapTier: "mapTier", WaystoneTier: "mapTier", LinkedSockets: "links", Sockets: "sockets" };
  // true / false, or null when the copied text can't say
  function test(c, it) {
    const k = c.key;
    if (k === "Class") return txt(c.op, c.vals, it.cls);
    if (k === "BaseType") return txt(c.op, c.vals, it.base);
    if (k === "Rarity") {
      const r = RAR[it.rarity] != null ? RAR[it.rarity] : 0;
      if (c.op === "=" || c.op === "==" || c.op === "!=") { const hit = c.vals.some((v) => RAR[String(v).toLowerCase()] === r); return c.op === "!=" ? !hit : hit; }
      const v = RAR[String(c.vals[0] || "").toLowerCase()]; return v == null ? null : num(c.op, r, v);
    }
    if (NUMERIC[k]) {
      const v = it[NUMERIC[k]];
      if (k === "Sockets" && c.vals.some((x) => /[A-Za-z]/.test(x))) return null;   // socket colours
      if (v == null) return k === "StackSize" ? num(c.op, 1, +c.vals[0]) : k === "Quality" ? num(c.op, 0, +c.vals[0]) : k === "LinkedSockets" || k === "Sockets" ? num(c.op, 0, +c.vals[0]) : null;
      return c.vals.length > 1 && (c.op === "=" || c.op === "==") ? c.vals.some((x) => v === +x) : num(c.op, v, +c.vals[0]);
    }
    if (k === "Identified") return bool(c.vals, !it.unid);
    if (k === "UnidentifiedItemTier") return it.unid ? null : false;   // only for unidentified items
    if (k === "Corrupted") return bool(c.vals, !!it.corrupted);
    if (k === "Mirrored") return bool(c.vals, !!it.mirrored);
    if (k === "FracturedItem") return bool(c.vals, !!it.fractured);
    if (k === "SynthesisedItem") return bool(c.vals, !!it.synth);
    if (k === "AnyEnchantment") return bool(c.vals, !!it.enchanted);
    if (k === "HasInfluence") {
      const f = (it.flags || []).map((x) => x.toLowerCase());
      if (/^none$/i.test(c.vals[0])) return !f.length;
      const hit = c.op === "==" ? c.vals.every((v) => f.includes(String(v).toLowerCase())) : c.vals.some((v) => f.includes(String(v).toLowerCase()));
      return hit;
    }
    if (/^(Shaper|Elder)Item$/.test(k)) return bool(c.vals, (it.flags || []).includes(k.replace("Item", "")));
    // a yes/no the copied text doesn't show (TwiceCorrupted, Scourged, ...): the item is taken not to have it
    if (/^(true|false)$/i.test(c.vals[0] || "")) return /^false$/i.test(c.vals[0]);
    // named mods, enchantments, implicit counts: rules for special items, taken not to apply
    if (/^Has(Explicit|Implicit|Enchant|Searing|Eater|Crucible|Veiled|Influence)/.test(k) || /^(Transfigured|Memory|Imbued|Enchantment)/.test(k)) return k === "HasImplicitMod" ? null : false;
    return null;   // AreaLevel, DropLevel, Width, Height, SocketGroup, BaseArmour, ... : not in the copied text, assumed to fit
  }
  // the block that decides how the item shows (the first that matches and doesn't say Continue), plus Continue blocks
  // that matched on the way and the conditions it had to assume
  function matchItem(blocks, it) {
    const via = [];
    for (const b of blocks) {
      const unsure = []; let ok = true;
      for (const c of b.conds) { const r = test(c, it); if (r === false) { ok = false; break; } if (r === null) unsure.push(c.key); }
      if (!ok) continue;
      if (b.cont) { via.push({ block: b, unsure }); continue; }
      return { block: b, unsure: [...new Set(unsure)], via };
    }
    return { block: null, unsure: [], via };
  }
  // the look: text/border/background colours, font size, sound, minimap icon, beam
  function looks(res) {
    const all = [...res.via.map((v) => v.block), res.block].filter(Boolean), out = {};
    all.forEach((b) => b.acts.forEach((a) => { out[a.key] = a.args; }));
    return out;
  }
  const api = { parseFilter, matchItem, looks, test };
  if (typeof module === "object" && module.exports) module.exports = api; else root.FilterMatch = api;
})(typeof window !== "undefined" ? window : globalThis);
