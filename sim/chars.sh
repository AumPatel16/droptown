#!/bin/bash
# Does any secret character win too often? Usage: sim/chars.sh [games] [rules-json]   Splits the games over 8 processes.
cd "$(dirname "$0")/.."; JSC=/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc
G=${1:-1600}; R=${2:-"{}"}; P=$((G/8))
for i in 0 1 2 3 4 5 6 7; do "$JSC" js/engine.js js/bots.js -e "globalThis.SIM={section:'chars',games:$P,from:$((i*P)),rules:$R}" sim/simulate.js 2>&1 & done | python3 -c '
import sys, json
T = {k: {} for k in "wnus"}; b = g = 0
for line in sys.stdin:
    if not line.startswith("CHARS "): print(line, end=""); continue
    d = json.loads(line[6:]); b += d["bets"]; g += d["games"]
    for k in T:
        for c, v in d[k].items(): T[k][c] = T[k].get(c, 0) + v
print("%d games of 7. Fair share of wins: 14.3%%. Side bets per game: %.1f" % (g, b / g))
for c in sorted(T["n"], key=lambda c: -T["w"].get(c, 0) / T["n"][c]): print("%-11s wins %.1f%%  average score %.1f  revealed in %d%% of games" % (c, 100 * T["w"].get(c, 0) / T["n"][c], T["s"][c] / T["n"][c], 100 * T["u"][c] / T["n"][c]))'
