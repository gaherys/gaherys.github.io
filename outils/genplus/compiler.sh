#!/usr/bin/env bash
# Compile Genesis Plus GX (sources officielles github.com/ekeeke/Genesis-Plus-GX) en WebAssembly
# pour le site : vendor/genplus.js + vendor/genplus.wasm.
# Prérequis : emsdk dans D:/Claude projects/tools/emsdk et les sources dans D:/Claude projects/tools/gpgx-src.
set -euo pipefail
OUTILS="/d/Claude projects/tools"
SRC="$OUTILS/gpgx-src"
ICI="$(cd "$(dirname "$0")" && pwd)"
SITE="$ICI/../.."
source "$OUTILS/emsdk/emsdk_env.sh" > /dev/null 2>&1

DOSSIERS=(core core/z80 core/m68k core/ntsc core/sound core/input_hw core/cd_hw core/cart_hw core/cart_hw/svp)
INCLURE=(-I"$ICI" -I"$SRC/sdl" -I"$SRC/libretro" -I"$SRC/core/sound/minimp3")   # notre osd.h passe avant ceux des portages
FICHIERS=()
for d in "${DOSSIERS[@]}"; do
  INCLURE+=(-I"$SRC/$d")
  FICHIERS+=("$SRC/$d"/*.c)
done
FICHIERS+=("$SRC/sdl/config.c" "$SRC/libretro/scrc32.c" "$ICI/fileio.c" "$ICI/web.c")

emcc -O3 -std=gnu11 \
  -DLSB_FIRST -DBYTE_ORDER=LITTLE_ENDIAN -DUSE_32BPP_RENDERING -DHAVE_YM3438_CORE -DHAVE_OPLL_CORE '-DINLINE=static inline' \
  -Wno-unused-parameter -Wno-unused-function -Wno-sign-compare -Wno-implicit-function-declaration \
  "${INCLURE[@]}" "${FICHIERS[@]}" \
  -s MODULARIZE=1 -s EXPORT_NAME=Genplus -s ENVIRONMENT=web,node \
  -s ALLOW_MEMORY_GROWTH=1 -s FILESYSTEM=0 \
  -s EXPORTED_RUNTIME_METHODS=HEAPU8,HEAPU32,HEAPF32 \
  -o "$SITE/vendor/genplus.js"

cp "$SRC/LICENSE.txt" "$SITE/vendor/genplus-LICENSE.txt"
echo "Compilé depuis Genesis-Plus-GX $(git -C "$SRC" log -1 --format='%h du %cd' --date=short)"
ls -la "$SITE/vendor/genplus.js" "$SITE/vendor/genplus.wasm"
