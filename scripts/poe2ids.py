#!/usr/bin/env python3
"""Build app/poe2ids.js: GGG's own IDs for a PoE 2 build, so the app can write a .build file for the game's Build Planner.

Usage: python3 scripts/poe2ids.py <PoE 2 RePoE data folder> <PathOfBuilding-PoE2 tree.json> <version label>

Path of Building stores passives by number (hash) and ascendancies by name; GGG's .build format wants the PassiveSkills
ID (like "lightning14") and the ascendancy ID (like "Ranger1"). Gems already carry GGG's item ID in the PoB export.
Output: p (hash -> passive ID), a (ascendancy name -> ID), n (item ID without "Metadata/Items/" -> name, for things traded
on GGG's currency exchange, whose PoE 2 history names items by these IDs).
"""
import json, re, os, sys

CX_CLASSES = {"StackableCurrency", "SoulCore", "Omen", "MapFragment", "Breachstone", "UniqueFragment", "Support Skill Gem",
              "Active Skill Gem", "Meta Skill Gem", "Talisman", "IncubatorStackable", "Incubator", "VaultKey", "MiscMapItem", "AtlasUpgradeItem"}
def names(repoe):
    B = json.load(open(os.path.join(repoe, "base_items.json"), encoding="utf-8"))
    return {k.replace("Metadata/Items/", "", 1): v["name"] for k, v in sorted(B.items())
            if v.get("item_class") in CX_CLASSES and v.get("name") and v.get("release_state") != "unreleased"}

if __name__ == "__main__":
    repoe, pobtree, label = sys.argv[1:4]
    T = json.load(open(os.path.join(repoe, "passive_skill_trees", "Default.json"), encoding="utf-8"))
    p = {str(v["hash"]): v["id"] for v in T["passives"].values() if v.get("id") and v.get("hash") is not None}
    a = {}
    if pobtree.endswith(".json"):
        P = json.load(open(pobtree, encoding="utf-8"))
        for c in P.get("classes", []):
            for asc in c.get("ascendancies", []):
                if asc.get("internalId"): a[asc.get("name") or asc.get("id")] = asc["internalId"]
    else:
        # a new tree may ship as tree.lua only: read each ascendancy's internalId and name from it
        L = open(pobtree, encoding="utf-8").read()
        for iid, name in re.findall(r'internalId="([^"]+)",\s*name="([^"]+)"', L): a[name] = iid
    out = {"p": p, "a": a, "n": names(repoe), "v": label}
    app = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "app")
    with open(os.path.join(app, "poe2ids.js"), "w", encoding="utf-8") as f:
        f.write("/* GGG's IDs for PoE 2 passives and ascendancies (RePoE, MIT; Path of Building PoE 2, MIT). See scripts/poe2ids.py. */\n")
        f.write("window.POE2IDS" + "=" + json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";\n")
    print(f"poe2 ids: {len(p)} passives, {len(a)} ascendancies")
