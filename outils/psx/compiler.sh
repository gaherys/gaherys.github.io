#!/usr/bin/env bash
# Compile PCSX-ReARMed (sources officielles github.com/libretro/pcsx_rearmed, GPL-2) en WebAssembly
# pour le site : vendor/psx.js + vendor/psx.wasm. BIOS de remplacement intégré, aucun BIOS Sony nécessaire.
# Prérequis : emsdk et pcsx_rearmed dans D:/Claude projects/tools.
set -euo pipefail
OUTILS="/d/Claude projects/tools"
SRC="$OUTILS/pcsx_rearmed"
ICI="$(cd "$(dirname "$0")" && pwd)"
SITE="$(cd "$ICI/../.." && pwd)"
OBJ="$SRC/obj/salle-de-jeux"
source "$OUTILS/emsdk/emsdk_env.sh" > /dev/null 2>&1
mkdir -p "$OBJ"
echo "#define REV \"$(git -C "$SRC" log -1 --format=%h)\"" > "$SRC/include/revision.h"

FICHIERS=(
  libpcsxcore/{cdriso,cdrom,cdrom-async,cheat,database,decode_xa,mdec,misc,plugins,ppf,psxbios,psxcommon,psxcounters,psxdma,psxhw,psxinterpreter,psxmem,psxevents,r3000a,sio,spu,gpu,pad,gte,gte_nf,gte_divider}.c
  libpcsxcore/new_dynarec/emu_if.c
  plugins/dfsound/{dma,freeze,registers,spu,out,nullsnd}.c
  plugins/gpulib/{gpu,vout_pl,prim}.c
  plugins/gpu_neon/psx_gpu_if.c plugins/gpu_neon/psx_gpu/psx_gpu_simd.c
  frontend/{cspace,libretro,main,plugin}.c
)
# mêmes options que la cible « emscripten » de leur Makefile.libretro
OPTIONS=(-O3 -ffast-math -fno-strict-aliasing -DNDEBUG -Iinclude -Ideps/libretro-common/include
  -DP_HAVE_MMAP=0 -DP_HAVE_POSIX_MEMALIGN=1 -DDISABLE_MEM_LUTS=0 -DDRC_DISABLE -DNO_FRONTEND -DNO_DYLIB -DNO_SOCKET
  -DHAVE_LIBRETRO -DGPU_NEON -DBUILTIN_GPU_NEON -DBUILTIN_GPU=neon -DNEON_BUILD -DSIMD_BUILD
  -DTEXTURE_CACHE_4BPP -DTEXTURE_CACHE_8BPP -msimd128 -msse4.2 -sUSE_ZLIB=1 -D_FILE_OFFSET_BITS=64 -w)

cd "$SRC"
cp "$ICI/web.c" frontend/web_salle.c
OBJETS=()
for f in "${FICHIERS[@]}" frontend/web_salle.c; do
  o="$OBJ/$(echo "${f%.c}" | tr / _).o"
  OBJETS+=("$o")
  if [ "$f" -nt "$o" ] || [ "$ICI/compiler.sh" -nt "$o" ]; then
    echo "  $f"
    emcc "${OPTIONS[@]}" -c "$f" -o "$o" &
    while [ "$(jobs -rp | wc -l)" -ge 8 ]; do wait -n; done
  fi
done
wait
emcc "${OPTIONS[@]}" "${OBJETS[@]}" \
  -s MODULARIZE=1 -s EXPORT_ES6=1 -s ENVIRONMENT=web,worker,node \
  -s INITIAL_MEMORY=64MB -s ALLOW_MEMORY_GROWTH=1 -s STACK_SIZE=1MB -s FORCE_FILESYSTEM=1 \
  -s EXPORTED_FUNCTIONS=_malloc,_free -s EXPORTED_RUNTIME_METHODS=HEAPU8,HEAPU32,HEAPF32,FS,stringToNewUTF8 \
  -o "$SITE/vendor/psx.js"
cp COPYING "$SITE/vendor/psx-LICENSE.txt"
echo "Compilé depuis pcsx_rearmed $(git log -1 --format='%h du %cd' --date=short)"
ls -la "$SITE/vendor/psx.js" "$SITE/vendor/psx.wasm"
