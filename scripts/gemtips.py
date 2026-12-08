#!/usr/bin/env python3
"""Build app/gemtips.js: what the game shows in a gem's tooltip, from RePoE (MIT).

Usage: python3 scripts/gemtips.py <PoE 1 RePoE data folder> <PoE 2 RePoE data folder> <version label>

Per game, gem name -> [tags, description, stat lines (as the game words them at the gem's base level), cast time ms].
Supports are also listed without " Support" (how Path of Building names them).
"""
import json, os, sys

def tags_of(t):
    skip = {"grants_active_skill", "support", "strength", "dexterity", "intelligence", "low_max_level", "exceptional", "random_element"}
    return ", ".join(x.replace("_", " ").title() for x in (t or []) if x not in skip)

def poe1(folder):
    out = {}
    for g in json.load(open(os.path.join(folder, "gems_minimal.json"), encoding="utf-8")):
        bi = g.get("base_item") or {}
        name = bi.get("display_name") or g.get("display_name")
        if not name or bi.get("release_state") not in (None, "released", "legacy"): continue
        act = g.get("active_skill") or {}
        st = (g.get("static") or {}).get("stat_text") or {}
        lines = [l for v in st.values() for l in str(v).split("\n") if l.strip()][:8]
        e = [tags_of(g.get("tags")), act.get("description") or "", lines, g.get("cast_time") or 0]
        out.setdefault(name, e)
        if name.endswith(" Support"): out.setdefault(name[:-8], e)
    return out

def poe2(folder):
    out = {}
    d = json.load(open(os.path.join(folder, "skill_gems.json"), encoding="utf-8"))
    for g in (d.values() if isinstance(d, dict) else d):
        bi = g.get("base_item") or {}
        name = bi.get("display_name")
        if not name or bi.get("release_state") not in (None, "released", "legacy"): continue
        out.setdefault(name, [tags_of(g.get("tags")), g.get("support_text") or "", [], 0])
    return out

if __name__ == "__main__":
    p1, p2, label = sys.argv[1:4]
    out = {"poe1": poe1(p1), "poe2": poe2(p2), "v": label}
    app = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "app")
    with open(os.path.join(app, "gemtips.js"), "w", encoding="utf-8") as f:
        f.write("/* Gem tooltip text (tags, description, stats) from RePoE (MIT). See scripts/gemtips.py. */\n")
        f.write("window.GEMTIPS" + "=" + json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";\n")
    print("gem tips:", len(out["poe1"]), len(out["poe2"]))
