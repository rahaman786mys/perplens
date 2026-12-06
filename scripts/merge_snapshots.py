#!/usr/bin/env python3
"""Merge two Jupiter snapshots (union by owner; prefer the newer file on conflicts)."""
import json, sys
a_path, b_path, out = sys.argv[1], sys.argv[2], sys.argv[3]
a = json.load(open(a_path)); b = json.load(open(b_path))
newer, older = (a, b) if a["generatedAt"] >= b["generatedAt"] else (b, a)
merged = {}
for acc in older["accounts"]: merged[acc["owner"]] = acc
for acc in newer["accounts"]: merged[acc["owner"]] = acc
accounts = sorted(merged.values(), key=lambda x: -sum(abs(p["notionalUsd"]) for p in x["positions"]))[:140]
markets = {}
for a in accounts:
    for p in a["positions"]:
        markets[p["market"]] = {"oraclePrice": p["oraclePrice"]}
outd = {"generatedAt": newer["generatedAt"], "slot": newer.get("slot", 0), "source": newer["source"], "accounts": accounts, "markets": markets}
json.dump(outd, open(out, "w"), indent=1)
g = sum(sum(abs(p["notionalUsd"]) for p in x["positions"]) for x in accounts)
print(f"merged {len(accounts)} accounts, gross ${g/1e6:.2f}M")
