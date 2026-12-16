#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# scripts/sync-vditor-assets.sh -- ported from NoteNode's script of the same
# name (its P7 row 1 / ASK 45 "vendored cdn" fix), 2026-12-16.
#
# WHAT IT DOES, in one sentence: it copies Vditor's whole runtime asset tree
# out of node_modules and into public/vditor, so every asset URL Vditor builds
# (cdn + "/dist/js/...") resolves against this app instead of unpkg.com.
# Without it, every editor mount fetches js/lute/lute.min.js (~3.7 MB),
# js/icons/ant.js and the highlight.js style css from a public CDN.
#
# WHY IT EXISTS: ScopedChat2 sets no `cdn` option today and only pre-loads the
# i18n tables inline (VEditor.vue), so lute, icons and the hljs css still land
# from the network on each mount. NoteNode already serves them from its own
# copy; this reuses that practice.
#
# WHAT IT REFUSES TO DO, each refusal an exit 1 with the reason printed:
#   1. run when node_modules/vditor/dist is absent -- run `npm ci` first;
#   2. run when the installed vditor version is not the version package.json
#      pins (caret/tilde prefix stripped, the pinned number must match exactly)
#      -- a bump without a re-sync is a mismatch, not a silent drift;
#   3. run on a destination that exists but does not carry this script's own
#      stamp file -- it never deletes a directory it did not create;
#   4. finish when the copied tree disagrees with the source in file count or
#      in byte count.
#
# NOTHING COPIED BY THIS SCRIPT IS COMMITTED: public/vditor/ is git-ignored.
# The committed parts of the mechanism are this script, the `cdn` line in
# VEditor.vue and the ignore line in .gitignore.
# ---------------------------------------------------------------------------
set -eu

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SRC="$REPO_ROOT/node_modules/vditor"
DEST_ROOT="$REPO_ROOT/public/vditor"
DEST="$DEST_ROOT/dist"
STAMP="$DEST_ROOT/.vditor-sync.stamp"

pin=$(sed -n 's/^[[:space:]]*"vditor":[[:space:]]*"\([^"]*\)".*/\1/p' "$REPO_ROOT/package.json" | head -1)
pin=${pin#^}; pin=${pin#~}; pin=${pin#=}
inst=$(sed -n 's/^[[:space:]]*"version":[[:space:]]*"\([^"]*\)".*/\1/p' "$SRC/package.json" 2>/dev/null | head -1)

if [ ! -d "$SRC/dist" ]; then
  echo "REFUSED: $SRC/dist is absent. Run 'npm ci' in $REPO_ROOT first." >&2
  exit 1
fi

if [ -z "$pin" ] || [ -z "$inst" ]; then
  echo "REFUSED: could not read both versions -- package.json vditor pin='$pin', installed='$inst'." >&2
  exit 1
fi

if [ "$pin" != "$inst" ]; then
  echo "REFUSED: version lock. package.json pins vditor $pin; node_modules holds $inst. Re-sync after any vditor bump." >&2
  exit 1
fi

if [ -e "$DEST_ROOT" ] && [ ! -e "$STAMP" ]; then
  echo "REFUSED: $DEST_ROOT exists without this script's stamp ($STAMP). Nothing here removes a directory it did not create." >&2
  exit 1
fi

if [ -e "$DEST_ROOT" ]; then
  # Only reachable when STAMP proves this script made DEST_ROOT.
  rm -rf "$DEST_ROOT"
fi

mkdir -p "$DEST_ROOT"
cp -R "$SRC/dist" "$DEST"
printf 'vditor %s synced by scripts/sync-vditor-assets.sh\n' "$inst" > "$STAMP"

src_files=$(find "$SRC/dist" -type f | wc -l)
dst_files=$(find "$DEST" -type f | wc -l)
src_bytes=$(find "$SRC/dist" -type f -exec cat {} + | wc -c)
dst_bytes=$(find "$DEST" -type f -exec cat {} + | wc -c)

if [ "$src_files" != "$dst_files" ] || [ "$src_bytes" != "$dst_bytes" ]; then
  echo "REFUSED: the copy disagrees with the source -- source $src_files files / $src_bytes bytes, copy $dst_files files / $dst_bytes bytes." >&2
  exit 1
fi

echo "OK vditor $inst: $dst_files files / $dst_bytes bytes copied into public/vditor/dist/ (git-ignored)."
echo "   runtime cdn base: /vditor  (set in src/components/VEditor.vue), so Vditor asks this app for /vditor/dist/js/<group>/..."
echo "   nothing was fetched; the source is the installed package at node_modules/vditor/dist."
