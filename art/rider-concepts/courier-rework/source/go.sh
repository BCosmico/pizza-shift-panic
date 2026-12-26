# bash go.sh "A B C" looks views : gen+build one by one (shared src), shoot in parallel
for o in $1; do python gen.py $o && (cd art/ps1-look && python riders.py >/dev/null) && npx vite build --outDir dist-$o 2>&1 | grep -iE "error|built"; done
for o in $1; do timeout 90 node shoot.mjs dist-$o shots-$o $2 $3 & done; wait
