#!/usr/bin/env python3
"""Build app/poe2ids.js: GGG's own IDs for a PoE 2 build, so the app can write a .build file for the game's Build Planner.

Usage: python3 scripts/poe2ids.py <PoE 2 RePoE data folder> <PathOfBuilding-PoE2 tree.json> <version label>

Path of Building stores passives by number (hash) and ascendancies by name; GGG's .build format wants the PassiveSkills
ID (like "lightning14") and the ascendancy ID (like "Ranger1"). Gems already carry GGG's item ID in the PoB export.
Output: p (hash -> passive ID), a (ascendancy name -> ID).
"""
import json, os, sys

if __name__ == "__main__":
    repoe, pobtree, label = sys.argv[1:4]
    T = json.load(open(os.path.join(repoe, "passive_skill_trees", "Default.json"), encoding="utf-8"))
    p = {str(v["hash"]): v["id"] for v in T["passives"].values() if v.get("id") and v.get("hash") is not None}
    P = json.load(open(pobtree, encoding="utf-8"))
    a = {}
    for c in P.get("classes", []):
        for asc in c.get("ascendancies", []):
            if asc.get("internalId"): a[asc.get("name") or asc.get("id")] = asc["internalId"]
    out = {"p": p, "a": a, "v": label}
    app = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "app")
    with open(os.path.join(app, "poe2ids.js"), "w", encoding="utf-8") as f:
        f.write("/* GGG's IDs for PoE 2 passives and ascendancies (RePoE, MIT; Path of Building PoE 2, MIT). See scripts/poe2ids.py. */\n")
        f.write("window.POE2IDS" + "=" + json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";\n")
    print(f"poe2 ids: {len(p)} passives, {len(a)} ascendancies")
