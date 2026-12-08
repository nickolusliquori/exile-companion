#!/usr/bin/env python3
"""Build app/treedata.js and app/atlasdata.js from GGG's official tree exports.

Usage: python3 scripts/trees.py <skilltree-export folder> <atlastree-export folder> <skill version> <atlas version>
       (https://github.com/grindinggear/skilltree-export and .../atlastree-export, each with data.json)

Node positions follow GGG's documented orbit layout. Ascendancy nodes, cluster-jewel proxies and the sockets
inside cluster jewels are left out. Output: nodes [id, x, y, type, name, stats, group, orbit] with type
c(lass start) m(astery) j(ewel socket) k(eystone) n(otable) s(mall); edges [a, b, arc] by node index.
"""
import json, math, os, sys

A16 = [0, 30, 45, 60, 90, 120, 135, 150, 180, 210, 225, 240, 270, 300, 315, 330]
A40 = [0, 10, 20, 30, 40, 45, 50, 60, 70, 80, 90, 100, 110, 120, 130, 135, 140, 150, 160, 170, 180, 190, 200, 210, 220,
       225, 230, 240, 250, 260, 270, 280, 290, 300, 310, 315, 320, 330, 340, 350]

def build(D):
    C = D["constants"]; R = C["orbitRadii"]; SPO = C["skillsPerOrbit"]
    def ang(o, i):
        n = SPO[o]
        return A16[i] if n == 16 else A40[i] if n == 40 else 360 * i / n
    def pos(nd):
        g = D["groups"][str(nd["group"])]; o = nd.get("orbit", 0); a = math.radians(ang(o, nd.get("orbitIndex", 0)))
        return round(g["x"] + R[o] * math.sin(a)), round(g["y"] - R[o] * math.cos(a))
    def ntype(nd):
        if "classStartIndex" in nd: return "c"
        if nd.get("isMastery"): return "m"
        if nd.get("isJewelSocket"): return "j"
        if nd.get("isKeystone"): return "k"
        if nd.get("isNotable"): return "n"
        return "s"
    keep = [(k, v) for k, v in D["nodes"].items()
            if k != "root" and "group" in v and not v.get("ascendancyName") and not v.get("isProxy")
            and not (v.get("expansionJewel") or {}).get("parent")]
    nodes, idx = [], {}
    for k, v in keep:
        x, y = pos(v); idx[k] = len(nodes)
        nodes.append([int(k), x, y, ntype(v), v.get("name", ""), "\n".join(v.get("stats", [])), v["group"], v.get("orbit", 0)])
    edges, seen = set(), set()
    for k, v in keep:
        for o in v.get("out", []):
            if o not in idx: continue
            w = D["nodes"][o]
            if ntype(v) == "m" or ntype(w) == "m" or ("classStartIndex" in v and "classStartIndex" in w): continue
            arc = 1 if v["group"] == w["group"] and v.get("orbit", 0) == w.get("orbit", 0) and v.get("orbit", 0) > 0 else 0
            a, b = sorted((idx[k], idx[o])); edges.add((a, b, arc))
    out = {"nodes": nodes, "edges": [list(e) for e in sorted(edges)],
           "groups": {k: [round(g["x"]), round(g["y"])] for k, g in D["groups"].items()},
           "radii": C["orbitRadii"], "bounds": [D["min_x"], D["min_y"], D["max_x"], D["max_y"]]}
    cs = {str(v["classStartIndex"]): int(k) for k, v in keep if "classStartIndex" in v}
    if cs: out["classStarts"] = cs
    art = build_art(D, keep, idx)
    if art: out["art"] = art
    asc = build_asc(D, pos)
    if asc: out["_asc"] = asc   # written to its own file (app/ascdata.js), not into the tree data
    return out

# Each ascendancy drawn like the game's ascendancy panel: its nodes relative to its start node (the centre of its
# circle art), the edges (arcs where GGG draws arcs), and GGG's sprites for the art, frames and icons at one zoom.
def build_asc(D, pos):
    S = D.get("sprites") or {}; z = "0.3835"
    sheet = (S.get("ascendancy") or {}).get(z)
    if not sheet: return None
    R = D["constants"]["orbitRadii"]
    by = {}
    for k, v in D["nodes"].items():
        if v.get("ascendancyName") and "group" in v and not v.get("isMultipleChoiceOption"): by.setdefault(v["ascendancyName"], []).append((k, v))
    icons, ix = [], {}
    def ico(p):
        if p not in ix: ix[p] = len(icons); icons.append(p)
        return ix[p]
    out = {}
    for name, nodes in by.items():
        start = next((v for k, v in nodes if v.get("isAscendancyStart")), None)
        if not start: continue
        sx, sy = pos(start); idx = {}; arr = []
        for k, v in nodes:
            x, y = pos(v); idx[k] = len(arr)
            t = "start" if v.get("isAscendancyStart") else ("n" if v.get("isNotable") else "s")
            arr.append([int(k), x - sx, y - sy, t, v.get("name", ""), "\n".join(v.get("stats", [])), ico(v.get("icon", "")) if v.get("icon") else -1])
        edges = set()
        for k, v in nodes:
            for o in v.get("out", []):
                if o not in idx: continue
                w = D["nodes"][o]
                if v["group"] == w["group"] and v.get("orbit", 0) == w.get("orbit", 0) and v.get("orbit", 0) > 0:
                    g = D["groups"][str(v["group"])]
                    a, b = sorted((idx[k], idx[o])); edges.add((a, b, round(g["x"] - sx), round(g["y"] - sy), R[v.get("orbit", 0)]))
                else:
                    a, b = sorted((idx[k], idx[o])); edges.add((a, b))
        key = "Classes" + name.replace(" ", "")
        art = sheet["coords"].get(key)
        out[name] = {"nodes": arr, "edges": [list(e) for e in sorted(edges)], "art": [art["x"], art["y"], art["w"], art["h"]] if art else None}
    if not out: return None
    def lv(k):
        l = (S.get(k) or {}).get(z)
        return [l["filename"], l["w"], l["h"]] if l else None
    coords = {}
    for k in ("normalActive", "normalInactive", "notableActive", "notableInactive"):
        l = (S.get(k) or {}).get(z)
        if l: coords[k] = {str(ix[p]): [c["x"], c["y"], c["w"], c["h"]] for p, c in l["coords"].items() if p in ix}
    frames = {k: [c["x"], c["y"], c["w"], c["h"]] for k, c in sheet["coords"].items() if k.startswith("Ascendancy")}
    return {"z": float(z), "sheet": [sheet["filename"], sheet["w"], sheet["h"]], "frames": frames,
            "iconSheets": {k: lv(k) for k in coords}, "icons": coords, "asc": out}

# GGG ships sprite sheets with each tree release (hosted on web.poecdn.com) for tools to draw the tree like the game.
# Two of the five zoom levels are kept: a small one for the overview and a sharp one for close up.
ART_ZOOMS = ("0.1246", "0.3835")
ART_SHEETS = ["normalActive", "normalInactive", "notableActive", "notableInactive", "keystoneActive", "keystoneInactive",
              "masteryInactive", "masteryActiveSelected", "frame", "groupBackground", "startNode", "jewel", "background"]
def build_art(D, keep, idx):
    S = D.get("sprites")
    if not S: return None
    icons, ix = [], {}
    def ico(path):
        if not path: return -1
        if path not in ix: ix[path] = len(icons); icons.append(path)
        return ix[path]
    ni, ma = [0] * len(idx), {}
    for k, v in keep:
        i = idx[k]
        if v.get("isMastery"):
            ni[i] = ico(v.get("icon"))
            ma[str(i)] = [ico(v.get("inactiveIcon")), ico(v.get("activeIcon"))]
        else:
            ni[i] = ico(v.get("icon"))
    zooms = [z for z in ART_ZOOMS if all(z in S.get(k, {}) for k in ("normalActive", "frame"))]
    if not zooms: return None
    sheets, coords = {}, {}
    for key in ART_SHEETS:
        if key not in S: continue
        lv = [S[key].get(z) for z in zooms]
        if not all(lv): continue
        sheets[key] = [[l["filename"], l["w"], l["h"]] for l in lv]
        per = []
        for l in lv:
            m = {}
            for name, c in l["coords"].items():
                kname = str(ix[name]) if name in ix else (name if not name.startswith("Art/") else None)
                if kname is None: continue
                m[kname] = [c["x"], c["y"], c["w"], c["h"]]
            per.append(m)
        coords[key] = per
    gb = {}
    for gid, g in D["groups"].items():
        bg = g.get("background")
        if bg and bg.get("image"):
            gb[gid] = [bg["image"], 1 if bg.get("isHalfImage") else 0, round(bg.get("offsetX", 0)), round(bg.get("offsetY", 0))]
    classes = [c.get("name", "").lower() for c in D.get("classes", [])]
    return {"z": [float(z) for z in zooms], "sheets": sheets, "c": coords, "icons": icons, "ni": ni, "ma": ma, "gb": gb, "classes": classes}

# Atlas nodes carry a mechanic category (the Atlas page colours and counts by it). It isn't in GGG's data:
# existing nodes keep the category they already had (node ids survive patches); new nodes get one by keyword.
ATLAS_WORDS = [("heretics", r"torment|heretic|exodus of souls"), ("rares", r"rare monster"), ("mercenaries", r"mercenar"),
    ("betrayal", r"betrayal|syndicate|jun\b|junnotable|safehouse"), ("divcards", r"divination"), ("expedition", r"expedition|logbook|kalguur|runic monster|gwennen|tujen|dannig|\brog\b"),
    ("threads", r"thread"), ("strongbox", r"strongbox"), ("essence", r"essence"), ("breach", r"breach"), ("ultimatum", r"ultimatum"),
    ("blight", r"blight"), ("ritual", r"ritual"), ("abyss", r"abyss"), ("shrine", r"shrine"), ("harvest", r"harvest|sacred grove|lifeforce|sacred flora"),
    ("legion", r"legion"), ("rogue", r"rogue exile"), ("incursion", r"incursion|alva|temple"), ("bestiary", r"bestiary|beast"),
    ("exarch", r"exarch|cleansing fire"), ("eater", r"eater of worlds|tangle"), ("delirium", r"delirium|delirious"), ("beyond", r"beyond"),
    ("eldershaper", r"elder|shaper"), ("azmeri", r"azmeri|wildwood|wisp"), ("sentinel", r"sentinel"), ("mirage", r"mirage"), ("monsters", r"monster"), ("maps", r"map")]
def atlas_categories(data, D, previous):
    import re
    for n in data["nodes"]:
        if n[0] in previous: n.append(previous[n[0]]); continue
        d = D["nodes"][str(n[0])]
        if n[3] == "m": n.append("general"); continue
        txt = " ".join([d.get("name", ""), " ".join(d.get("stats", [])), d.get("icon", "")]).lower()
        n.append(next((c for c, rx in ATLAS_WORDS if re.search(rx, txt)), "general"))

# small portraits for the header chips: each ascendancy's circle art and each class's centre art, at the smallest
# zoom of GGG's sprite sheets (web.poecdn.com)
def write_classart(path, D, label):
    S = D.get("sprites") or {}
    out = {"asc": {}, "cls": {}, "big": {}, "v": label}
    z = "0.1246"
    a = (S.get("ascendancy") or {}).get(z); s = (S.get("startNode") or {}).get(z)
    ab = (S.get("ascendancy") or {}).get("0.3835")   # a larger copy for the Build page header
    for c in D.get("classes", []):
        if s and ("center" + c["name"].lower()) in s["coords"]:
            k = s["coords"]["center" + c["name"].lower()]
            out["cls"][c["name"]] = [s["filename"], k["x"], k["y"], k["w"], k["h"], s["w"], s["h"]]
        for asc in c.get("ascendancies", []):
            key = "Classes" + asc["name"].replace(" ", "")
            if a and key in a["coords"]:
                k = a["coords"][key]
                out["asc"][asc["name"]] = [a["filename"], k["x"], k["y"], k["w"], k["h"], a["w"], a["h"]]
            if ab and key in ab["coords"]:
                k = ab["coords"][key]
                out["big"][asc["name"]] = [ab["filename"], k["x"], k["y"], k["w"], k["h"], ab["w"], ab["h"]]
    with open(path, "w", encoding="utf-8") as f:
        f.write("/* Class and ascendancy portraits from GGG's passive tree sprite sheets (web.poecdn.com). See scripts/trees.py. */\n")
        f.write("window.CLASSART" + "=" + json.dumps(out, separators=(",", ":")) + ";\n")

def write(path, var, label, data):
    with open(path, "w", encoding="utf-8") as f:
        f.write(f"/* From GGG's official {label}. Node positions follow GGG's documented orbit layout. */\n")
        f.write(f"window.{var}=" + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n")

if __name__ == "__main__":
    skill, atlas, sv, av = sys.argv[1:5]
    app = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "app")
    s = build(json.load(open(os.path.join(skill, "data.json"), encoding="utf-8")))
    AD = json.load(open(os.path.join(atlas, "data.json"), encoding="utf-8"))
    a = build(AD)
    prev = {}
    try:
        old = open(os.path.join(app, "atlasdata.js"), encoding="utf-8").read()
        prev = {n[0]: n[8] for n in json.loads(old[old.index("{"):old.rindex("}") + 1])["nodes"] if len(n) > 8}
    except Exception:
        pass
    atlas_categories(a, AD, prev)
    s["v"] = sv; a["v"] = av
    asc = s.pop("_asc", None); a.pop("_asc", None)
    if asc:
        asc["v"] = sv
        write(os.path.join(app, "ascdata.js"), "ASCTREE", f"skilltree-export ({sv})", asc)
    write(os.path.join(app, "treedata.js"), "SKILLTREE", f"skilltree-export ({sv})", s)
    write_classart(os.path.join(app, "classart.js"), json.load(open(os.path.join(skill, "data.json"), encoding="utf-8")), sv)
    write(os.path.join(app, "atlasdata.js"), "ATLASTREE", f"atlastree-export ({av})", a)
    print(f"passive tree: {len(s['nodes'])} nodes, {len(s['edges'])} edges; atlas tree: {len(a['nodes'])} nodes, {len(a['edges'])} edges")
