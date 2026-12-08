/* Plateforme « web » de Genesis Plus GX pour La Salle de Jeux (remplace sdl/osd.h).
   Réutilise config.h, error.h, fileio.h du portage SDL officiel et scrc32.h du portage libretro. */
#ifndef _OSD_H_
#define _OSD_H_

#include <stdio.h>
#include <string.h>
#include <stdarg.h>
#include <stdlib.h>
#include <time.h>

#define MAX_INPUTS 8
extern int web_input_update(void);
#define osd_input_update web_input_update

#include "config.h"
#include "error.h"
#include "fileio.h"
#include "scrc32.h"

/* Aucun BIOS ni accessoire sur le web : load_archive() renvoie 0 pour ces fichiers. */
#define GG_ROM      "./ggenie.bin"
#define AR_ROM      "./areplay.bin"
#define SK_ROM      "./sk.bin"
#define SK_UPMEM    "./sk2chip.bin"
#define CD_BIOS_US  "./bios_CD_U.bin"
#define CD_BIOS_EU  "./bios_CD_E.bin"
#define CD_BIOS_JP  "./bios_CD_J.bin"
#define MD_BIOS     "./bios_MD.bin"
#define MS_BIOS_US  "./bios_U.sms"
#define MS_BIOS_EU  "./bios_E.sms"
#define MS_BIOS_JP  "./bios_J.sms"
#define GG_BIOS     "./bios.gg"

#endif /* _OSD_H_ */
