#!/usr/bin/env python3
"""Build app/itemart.js: the picture of each equippable base item and unique, from a RePoE export (MIT licence).

Usage: python3 scripts/itemart.py <PoE 1 RePoE data folder> <PoE 2 RePoE data folder> <version label>

The pictures themselves are GGG's, served from web.poecdn.com/image/Art/2DItems/<path>.png; this file only maps names
to those paths and to the item's inventory size (for the paper doll). Output per game: b (bases) and u (uniques),
name -> [path without "Art/2DItems/" and ".dds", width, height]; g (gems), name -> [path or "", colour r/g/b/w],
under the gem's name and, for supports, also without " Support" (how Path of Building names them); m (maps,
waystones and divination cards), name -> path.
"""
import json, os, sys

CLASSES = {"One Hand Sword", "Thrusting One Hand Sword", "One Hand Axe", "One Hand Mace", "Sceptre", "Dagger", "Rune Dagger",
           "Claw", "Wand", "Two Hand Sword", "Two Hand Axe", "Two Hand Mace", "Bow", "Staff", "Warstaff", "Crossbow",
           "Quarterstaff", "Spear", "Flail", "Talisman", "Fishing Rod", "Body Armour", "Helmet", "Gloves", "Boots",
           "Shield", "Buckler", "Focus", "Quiver", "Amulet", "Ring", "Belt", "LifeFlask", "ManaFlask", "HybridFlask",
           "UtilityFlask", "Jewel", "AbyssJewel", "Charm", "Tincture", "Graft", "Trinket", "Relic"}

def short(dds):
    p = dds or ""
    if p.startswith("Art/2DItems/"): p = p[len("Art/2DItems/"):]
    return p[:-4] if p.endswith(".dds") else p

def one(folder):
    B = json.load(open(os.path.join(folder, "base_items.json"), encoding="utf-8"))
    U = json.load(open(os.path.join(folder, "uniques.json"), encoding="utf-8"))
    b, u = {}, {}
    m = {}
    for k, v in B.items():
        # maps and waystones (the current atlas series wins over older map art), divination cards
        if v.get("item_class") in ("Map", "DivinationCard") and v.get("name") and v.get("visual_identity") and not v["name"].startswith("["):
            p = short(v["visual_identity"]["dds_file"])
            if v["name"] not in m or "MapWorlds" in k: m[v["name"]] = p
    for v in B.values():
        if v.get("item_class") not in CLASSES or not v.get("name") or not v.get("visual_identity"): continue
        if v.get("release_state") == "unreleased" or v["name"].startswith("["): continue
        b.setdefault(v["name"], [short(v["visual_identity"]["dds_file"]), v.get("inventory_width", 1), v.get("inventory_height", 1)])
    for v in U.values():
        if v.get("is_alternate_art") or not v.get("visual_identity") or v.get("item_class") not in CLASSES: continue
        u.setdefault(v["name"], [short(v["visual_identity"]["dds_file"]), v.get("inventory_width", 1), v.get("inventory_height", 1)])
    g = {}
    gems = []
    for f in ("gems_minimal.json", "skill_gems.json"):
        p = os.path.join(folder, f)
        if os.path.exists(p):
            d = json.load(open(p, encoding="utf-8")); gems = d if isinstance(d, list) else list(d.values()); break
    for v in gems:
        bi = v.get("base_item") or {}
        name = bi.get("display_name") or v.get("display_name")
        if not name or bi.get("release_state") not in (None, "released", "legacy"): continue
        base = B.get(bi.get("id") or "", {})
        art = short(((base.get("visual_identity") or {}).get("dds_file")) or "")
        col = (v.get("color") or "w").lower()[:1]
        g.setdefault(name, [art, col])
        if name.endswith(" Support"): g.setdefault(name[:-8], [art, col])
    return {"b": b, "u": u, "g": g, "m": m}

if __name__ == "__main__":
    p1, p2, label = sys.argv[1:4]
    out = {"poe1": one(p1), "poe2": one(p2), "v": label}
    app = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "app")
    with open(os.path.join(app, "itemart.js"), "w", encoding="utf-8") as f:
        f.write("/* Item pictures: names -> GGG's art paths on web.poecdn.com (from RePoE, MIT). See scripts/itemart.py. */\n")
        f.write("window.ITEMART=" + json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";\n")
    print("item art:", {g: (len(out[g]["b"]), len(out[g]["u"])) for g in ("poe1", "poe2")})
