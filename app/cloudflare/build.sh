#!/bin/sh
# Usage: build.sh <store-repo-dir> <out-dir>
set -e
SRC="$1"; OUT="$2"; HERE="$(cd "$(dirname "$0")" && pwd)"
rm -rf "$OUT"; mkdir -p "$OUT"
cp -r "$SRC/frontend/." "$OUT/"
cp "$HERE/_worker.js" "$OUT/_worker.js"
cp "$HERE/_routes.json" "$OUT/_routes.json"
rm -f "$OUT/_redirects"
# Deck buttons point at the Netlify address; on the backup keep them on the same site.
sed -i 's#https://hala-dhafra-store.netlify.app/judges#/judges#g; s#href="https://hala-dhafra-store.netlify.app"#href="/"#g' "$OUT/deck.html" "$OUT/deck-ar.html"
echo "built $OUT"
