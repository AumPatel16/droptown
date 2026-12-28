#!/bin/bash
# Balance report. Usage: sim/run.sh [games] [rules-json] [sections...]   Runs sections in parallel.
cd "$(dirname "$0")/.."
JSC=/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc
G=${1:-400}; R=${2:-"{}"}; shift; shift
S=("$@"); [ ${#S[@]} -eq 0 ] && S=(main style:builder style:schemer style:detective style:drifter style:miser style:casual style:random)
T=$(mktemp -d); i=0
for x in "${S[@]}"; do
  "$JSC" js/engine.js js/bots.js -e "globalThis.SIM={section:'$x',games:$G,rules:$R,smartBuild:${SB:-0}}" sim/simulate.js > "$T/$(printf %02d $i)" 2>&1 &
  i=$((i+1)); [ $((i % 10)) -eq 0 ] && wait
done
wait; cat "$T"/*; rm -r "$T"
