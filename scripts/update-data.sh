#!/usr/bin/env bash
# Fetches the latest game data sources and regenerates the app's data files:
#   GGG skilltree-export / atlastree-export -> app/treedata.js, app/atlasdata.js   (scripts/trees.py)
#   RePoE export (repoe-fork)                -> app/craftdata.js, app/mapmods.js     (scripts/craftdata.py, mapmods.py)
#   Path of Building Community               -> app/timelessdata.js, app/clusterdata.js (scripts/timeless.py, clusters.py)
#   Path of Building for PoE 2 tree            -> app/tree2data.js (scripts/tree2.py, the PoE 2 Build page's tree)
#   RePoE PoE 1 + PoE 2 (repoe-fork)          -> app/itemart.js (item pictures), app/poe2ids.js (scripts/itemart.py, poe2ids.py)
#   RePoE PoE 2 waystone mods                 -> app/waystone2.js (scripts/waystone2.py, the waystone search builder)
# Writes data/sources.json with what was used. Files whose data didn't change (only their version label would)
# are left as they were, so a quiet week produces no diff. Usage: scripts/update-data.sh [work folder]
set -euo pipefail
cd "$(dirname "$0")/.."
W="${1:-$(mktemp -d)}"
clone() { rm -rf "$2"; git clone -q --depth 1 --filter=blob:none --sparse "$1" "$2"; }

echo "Fetching GGG tree exports"
clone https://github.com/grindinggear/skilltree-export "$W/skill"; git -C "$W/skill" sparse-checkout set --no-cone /data.json
clone https://github.com/grindinggear/atlastree-export "$W/atlas"; git -C "$W/atlas" sparse-checkout set --no-cone /data.json
ver() { git -C "$1" log -1 --format=%s | grep -oE '[0-9]+\.[0-9]+\.[0-9]+[a-z]?' | head -1; }
SV="$(ver "$W/skill")"; AV="$(ver "$W/atlas")"; SV="${SV:-$(git -C "$W/skill" rev-parse --short HEAD)}"; AV="${AV:-$(git -C "$W/atlas" rev-parse --short HEAD)}"

echo "Fetching RePoE export"
clone https://github.com/repoe-fork/repoe-fork.github.io "$W/repoe"
git -C "$W/repoe" sparse-checkout set --no-cone /exported-version.txt /data/mods.json /data/base_items.json /data/essences.json /data/fossils.json /data/crafting_bench_options.json /data/item_classes.json
RV="$(tr -d '\r\n ' < "$W/repoe/exported-version.txt")"
git -C "$W/repoe" sparse-checkout add /data/uniques.json /data/gems_minimal.json
clone https://github.com/repoe-fork/poe2 "$W/repoe2"
git -C "$W/repoe2" sparse-checkout set --no-cone /exported-version.txt /data/mods.json /data/base_items.json /data/uniques.json /data/skill_gems.json /data/passive_skill_trees/Default.json
RV2="$(tr -d '\r\n ' < "$W/repoe2/exported-version.txt")"

echo "Fetching Path of Building data"
clone https://github.com/PathOfBuildingCommunity/PathOfBuilding "$W/pob"
TD="$(git -C "$W/pob" ls-tree -d --name-only HEAD src/TreeData/ | sed 's#.*/##' | grep -E '^[0-9]+_[0-9]+$' | sort -t_ -k1,1n -k2,2n | tail -1)"
git -C "$W/pob" sparse-checkout set --no-cone /LICENSE.md /src/Data/TimelessJewelData/ /src/Data/ClusterJewels.lua /src/Data/ModJewelCluster.lua "/src/TreeData/$TD/tree.lua"
PV="$(git -C "$W/pob" rev-parse --short HEAD)"
clone https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2 "$W/pob2"
TD2="$(git -C "$W/pob2" ls-tree -d --name-only HEAD src/TreeData/ | sed 's#.*/##' | grep -E '^[0-9]+_[0-9]+$' | sort -t_ -k1,1n -k2,2n | tail -1)"
git -C "$W/pob2" sparse-checkout set --no-cone "/src/TreeData/$TD2/tree.json" "/src/TreeData/$TD2/tree.lua"
# a brand-new tree may come as tree.lua before tree.json
T2F="$W/pob2/src/TreeData/$TD2/tree.json"; [ -f "$T2F" ] || T2F="$W/pob2/src/TreeData/$TD2/tree.lua"

echo "Regenerating (trees $SV / $AV, RePoE $RV, PoB $PV)"
FILES="app/treedata.js app/atlasdata.js app/ascdata.js app/classart.js app/craftdata.js app/mapmods.js app/timelessdata.js app/clusterdata.js app/itemart.js app/gemtips.js app/poe2ids.js app/tree2data.js app/waystone2.js"
B="$W/before"; mkdir -p "$B"; for f in $FILES; do cp "$f" "$B/$(basename "$f")"; done
python3 scripts/trees.py "$W/skill" "$W/atlas" "$SV" "$AV"
python3 scripts/craftdata.py "$W/repoe/data" "$RV"
python3 scripts/mapmods.py "$W/repoe/data" "$RV"
python3 scripts/clusters.py "$W/pob" "$PV"
python3 scripts/timeless.py "$W/pob" "$PV"
python3 scripts/itemart.py "$W/repoe/data" "$W/repoe2/data" "$RV / $RV2"
python3 scripts/gemtips.py "$W/repoe/data" "$W/repoe2/data" "$RV / $RV2"
python3 scripts/poe2ids.py "$W/repoe2/data" "$T2F" "$RV2 / $TD2"
python3 scripts/tree2.py "$T2F" "Path of Building for PoE 2 $TD2"
python3 scripts/waystone2.py "$W/repoe2/data" "$RV2"
python3 scripts/keep-if-same.py "$B" $FILES

python3 - "$SV" "$AV" "$RV" "$PV" "$TD" "$RV2" "$TD2" <<'PY'
import json, sys
sv, av, rv, pv, td, rv2, td2 = sys.argv[1:]
import re
out = {"skilltree": sv, "atlastree": av, "repoe": rv, "pob": pv, "pobTree": td, "repoe2": rv2, "pob2Tree": td2}
# keep-if-same may have kept a file whose only change was its label: record the versions the shipped files really carry
def label(f):
    m = re.search(r'"v":"([^"]+)"', open("app/" + f, encoding="utf-8").read())
    return m and m.group(1)
for key, f in (("skilltree", "treedata.js"), ("atlastree", "atlasdata.js"), ("repoe", "craftdata.js")):
    if label(f): out[key] = label(f)
p2 = label("poe2ids.js")
if p2 and " / " in p2: out["repoe2"], out["pob2Tree"] = p2.split(" / ", 1)
json.dump(out, open("data/sources.json", "w"), indent=2)
open("data/sources.json", "a").write("\n")
PY
echo "Done."
