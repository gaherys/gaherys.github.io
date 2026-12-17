#!/usr/bin/env bash
# Compile en WebAssembly les cœurs libretro du jeu à deux : outils/coeurs/compiler.sh [nes|snes|megadrive|playstation]… (tous par défaut)
# Sources officielles, dans D:/Claude projects/tools/libretro (git clone --depth 1) :
#   libretro-fceumm (GPL-2), snes9x (libretro, usage non commercial)
# et, dans D:/Claude projects/tools, gpgx-src (Genesis Plus GX d'ekeeke, usage non commercial) et pcsx_rearmed (libretro, GPL-2). Prérequis : emsdk dans tools.
set -euo pipefail
OUTILS="/d/Claude projects/tools"
ICI="$(cd "$(dirname "$0")" && pwd)"
SITE="$(cd "$ICI/../.." && pwd)"
source "$OUTILS/emsdk/emsdk_env.sh" > /dev/null 2>&1
shopt -s nullglob

construire() { # nom, dossier, licence, mémoire, options de liaison ; utilise FICHIERS et OPTIONS
  local nom="$1" licence="$3" memoire="$4" objets=() f o
  cd "$OUTILS/$2"
  mkdir -p "obj-salle"
  for f in "${FICHIERS[@]}"; do
    o="obj-salle/$(echo "$f" | tr '/' '_').o"
    objets+=("$o")
    if [ ! -f "$o" ] || [ "$f" -nt "$o" ]; then
      case "$f" in
        *.cpp) em++ -std=c++11 -fno-exceptions "${OPTIONS[@]}" -c "$f" -o "$o" & ;;
        *) emcc -std=gnu99 "${OPTIONS[@]}" -c "$f" -o "$o" & ;;
      esac
      while [ "$(jobs -rp | wc -l)" -ge 8 ]; do wait -n; done
    fi
  done
  wait
  local pont=(); [ "$nom" = megadrive ] && pont=("${OPTIONS[@]}") # le pont y lit l'adresse de la cartouche
  emcc -std=gnu11 -O3 -w "-D${nom^^}" -I"$OUTILS/pcsx_rearmed/deps/libretro-common/include" "${pont[@]}" -c "$ICI/web.c" -o obj-salle/web.o
  # mémoire fixe : elle doit être la même, octet pour octet, sur les deux PC
  em++ -O3 "${objets[@]}" obj-salle/web.o \
    -s MODULARIZE=1 -s EXPORT_ES6=1 -s ENVIRONMENT=web,node \
    -s INITIAL_MEMORY="$memoire" -s STACK_SIZE=1MB -s EXPORTED_FUNCTIONS=_malloc "${@:5}" \
    -o "$SITE/vendor/$nom.js"
  cp "$licence" "$SITE/vendor/$nom-LICENSE.txt"
  echo "$nom compilé depuis $(basename "$PWD") $(git log -1 --format='%h du %cd' --date=short) : $(du -k "$SITE/vendor/$nom.wasm" | cut -f1) Ko"
}

nes() {
  cd "$OUTILS/libretro/libretro-fceumm"
  local s=src d=src/drivers/libretro c=src/drivers/libretro/libretro-common
  FICHIERS=($s/boards/*.c $s/input/*.c $d/{libretro,libretro_dipswitch}.c
    $s/{cart,cheat,crc32,fceu-endian,fceu-memory,fceu,fds,fds_apu,file,filter,general,input,md5,nsf,palette,ppu,sound,state,video,vsuni,ines,unif,x6502}.c
    $c/compat/{compat_posix_string,compat_snprintf,compat_strcasestr,compat_strl,fopen_utf8}.c $c/encodings/encoding_utf.c
    $c/file/{file_path,file_path_io}.c $c/streams/{file_stream,file_stream_transforms}.c $c/string/stdstring.c $c/time/rtime.c $c/vfs/vfs_implementation.c)
  OPTIONS=(-O3 -w -I$d -I$c/include -I$s -I$s/input -I$s/boards -D__LIBRETRO__ -DPATH_MAX=1024 -DFCEU_VERSION_NUMERIC=9900
    -DFRONTEND_SUPPORTS_RGB565 -DHAVE_STDINT_H -DINLINE="static inline" -DC99)
  construire nes libretro/libretro-fceumm Copying 32MB "${SANS_FICHIERS[@]}"
}
snes() {
  cd "$OUTILS/libretro/snes9x"
  local c=libretro/libretro-common
  FICHIERS=({c4emu,msu1,zipfile,srtc,obc1,bsflash,tile,bsx,spc7110,fxemu,sdd1,seta,sa1hw,dsp}.c filter/snes_ntsc.c
    apu/apu.cpp apu/bapu/dsp/sdsp.cpp apu/bapu/smp/{smp,smp_state}.cpp
    {cheats2,clip,controls,cpu,cpuexec,cpuops,crosshairs,dma,gfx,globals,loadzip,memmap,ppu,sa1,sa1cpu,snapshot,sha256,bml,fscompat}.cpp libretro/libretro.cpp
    $c/compat/{compat_posix_string,compat_strcasestr,compat_snprintf,compat_strl,fopen_utf8}.c $c/encodings/{encoding_utf,encoding_crc32,encoding_deflate}.c
    $c/features/features_cpu.c $c/file/{file_path,file_path_io,retro_dirent}.c $c/streams/{file_stream,file_stream_transforms}.c
    $c/string/{rstrtod,stdstring}.c $c/time/rtime.c $c/vfs/{vfs_implementation,vfs_hybrid}.c)
  OPTIONS=(-O3 -w -fno-strict-aliasing -Ilibretro -I$c/include -I. -Iapu -Iapu/bapu -D__LIBRETRO__ -DALLOW_CPU_OVERCLOCK
    -DSKIP_STDIO_REDEFINES -DHAVE_STRINGS_H -DHAVE_STDINT_H -DRIGHTSHIFT_IS_SAR)
  construire snes libretro/snes9x LICENSE 64MB "${SANS_FICHIERS[@]}"
}
megadrive() {
  cd "$OUTILS/gpgx-src"
  local c=libretro/libretro-common z=core/cd_hw/libchdr/deps/zlib-1.3.1 d i=()
  FICHIERS=()
  for d in core core/{z80,m68k,ntsc,sound,sound/minimp3,input_hw,cd_hw,cart_hw,cart_hw/svp}; do FICHIERS+=($d/*.c); i+=(-I$d); done
  FICHIERS+=($c/streams/{file_stream,file_stream_transforms}.c $c/compat/{fopen_utf8,compat_strl}.c $c/encodings/encoding_utf.c $c/vfs/vfs_implementation.c
    $z/{adler32,inffast,inflate,inftrees,zutil}.c libretro/{libretro,scrc32}.c)
  OPTIONS=(-O3 -w "${i[@]}" -Ilibretro -I$c/include -I$z -DLSB_FIRST -DALIGN_LONG -DBYTE_ORDER=LITTLE_ENDIAN -DHAVE_ZLIB -DUSE_16BPP_RENDERING
    -D__LIBRETRO__ -DUSE_LIBRETRO_VFS -DM68K_OVERCLOCK_SHIFT=20 -DZ80_OVERCLOCK_SHIFT=20 -DHAVE_YM3438_CORE -DHAVE_OPLL_CORE
    -DMAXROMSIZE=33554432 -DINLINE="static inline")
  construire megadrive gpgx-src LICENSE.txt 128MB "${SANS_FICHIERS[@]}"
}
playstation() { # même cœur que Rayman (outils/psx), mais sans heure réelle et à mémoire fixe
  cd "$OUTILS/pcsx_rearmed"
  echo "#define REV \"$(git log -1 --format=%h)\"" > include/revision.h
  FICHIERS=(libpcsxcore/{cdriso,cdrom,cdrom-async,cheat,database,decode_xa,mdec,misc,plugins,ppf,psxbios,psxcommon,psxcounters,psxdma,psxhw,psxinterpreter,psxmem,psxevents,r3000a,sio,spu,gpu,pad,gte,gte_nf,gte_divider}.c
    libpcsxcore/new_dynarec/emu_if.c plugins/dfsound/{dma,freeze,registers,spu,out,nullsnd}.c plugins/gpulib/{gpu,vout_pl,prim}.c
    plugins/gpu_neon/psx_gpu_if.c plugins/gpu_neon/psx_gpu/psx_gpu_simd.c frontend/{cspace,libretro,main,plugin}.c)
  OPTIONS=(-std=gnu17 -O3 -ffast-math -fno-strict-aliasing -DNDEBUG -Iinclude -Ideps/libretro-common/include
    -DP_HAVE_MMAP=0 -DP_HAVE_POSIX_MEMALIGN=1 -DDISABLE_MEM_LUTS=0 -DDRC_DISABLE -DNO_FRONTEND -DNO_DYLIB -DNO_SOCKET
    -DHAVE_LIBRETRO -DGPU_NEON -DBUILTIN_GPU_NEON -DBUILTIN_GPU=neon -DNEON_BUILD -DSIMD_BUILD
    -DTEXTURE_CACHE_4BPP -DTEXTURE_CACHE_8BPP -msimd128 -msse4.2 -sUSE_ZLIB=1 -D_FILE_OFFSET_BITS=64 -w)
  construire playstation pcsx_rearmed COPYING 64MB -sUSE_ZLIB=1 -msimd128 -s FORCE_FILESYSTEM=1 -s EXPORTED_RUNTIME_METHODS=HEAPU8,FS,stringToNewUTF8
}

SANS_FICHIERS=(-s FILESYSTEM=0 -s EXPORTED_RUNTIME_METHODS=HEAPU8,stringToNewUTF8)

[ $# -gt 0 ] || set -- nes snes megadrive playstation
for coeur in "$@"; do "$coeur"; done
