#!/bin/bash
# Rule-breaking test. Usage: sim/fuzz.sh [games]   Splits the seeds over 8 processes.
cd "$(dirname "$0")/.."; JSC=/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc
G=${1:-8000}; P=$((G/8))
for i in 0 1 2 3 4 5 6 7; do "$JSC" js/engine.js -e "globalThis.SIM={from:$((i*P+1)),to:$(((i+1)*P+1))}" sim/fuzz.js 2>&1 | cut -c1-600 & done; wait
