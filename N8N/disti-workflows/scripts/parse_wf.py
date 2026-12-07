import json
import re
from pathlib import Path

p = Path("/Users/yash.rathor/.cursor/projects/Users-yash-rathor-Desktop-disti-183-disti-product-manager/agent-tools/737a3836-57d8-4ff8-9056-105dfd5cf71f.txt")
with p.open() as f:
    d = json.load(f)
wf = d["workflow"]
for n in wf.get("nodes", []):
    notes = n.get("notes") or "-"
    print(f"{n['name']}")

print("--- nodeGroups ---")
print(json.dumps(wf.get("nodeGroups"), indent=2)[:2000])

con = wf.get("connections", {})
for src, outs in con.items():
    for typ, branches in outs.items():
        for bi, targets in enumerate(branches):
            for t in targets:
                print(f"{src} -> {t.get('node')}")

for n in wf.get("nodes", []):
    s = json.dumps(n.get("parameters", {}))
    refs = re.findall(r"\$\('([^']+)'\)", s)
    bad = [r for r in refs if "Code" in r or r == "HTTP Request"]
    if bad:
        print("BAD REFS", n["name"], bad)