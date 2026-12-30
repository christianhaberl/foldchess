#!/usr/bin/env bash
# Fetches the official Stockfish 19 build for Android (GPL-3.0) and checks it against the published checksum.
# It is packaged as lib*.so because Android only lets apps run programs from their native library folder.
set -euo pipefail
cd "$(dirname "$0")"
sum=ebb24051aa4a222b4daaf049b882ecf1163d370c128fe02316602643f4d5e426
out=app/src/main/jniLibs/arm64-v8a/libstockfish.so
[ -f "$out" ] && exit 0
tmp=$(mktemp -d); trap 'find "$tmp" -delete' EXIT
curl -fsSL -o "$tmp/sf.tgz" https://github.com/official-stockfish/Stockfish/releases/download/sf_19/stockfish-android-arm64-universal.tar.gz
echo "$sum  $tmp/sf.tgz" | sha256sum -c -
tar -xzf "$tmp/sf.tgz" -C "$tmp"
mkdir -p "$(dirname "$out")"
cp "$(find "$tmp" -type f -name 'stockfish-android*' ! -name '*.tgz' ! -name '*.gz' | head -1)" "$out"
chmod 755 "$out"
