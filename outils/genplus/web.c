/* Interface entre Genesis Plus GX et la page web : une image à la fois, son, manette,
   et accès direct à la mémoire de travail du 68000 (64 Ko, octets échangés deux à deux). */
#include <emscripten/emscripten.h>
#include "shared.h"

#define FREQUENCE_SON 44100
#define LARGEUR_MAX 400   /* Mega Drive : 320 x 240 au plus, sans bordures */
#define HAUTEUR_MAX 320

uint8 *rom_web = NULL;
int taille_rom_web = 0;

static uint32 image[LARGEUR_MAX * HAUTEUR_MAX];
static int16 son[4096];
static float son_g[2048];
static float son_d[2048];
static uint16 manette = 0;

/* Journal d'erreurs : rien à écrire sur le web. */
void error_init(void) {}
void error_shutdown(void) {}
void error(char *format, ...) {}

EMSCRIPTEN_KEEPALIVE uint8 *preparer_rom(int taille)
{
  free(rom_web);
  rom_web = malloc(taille);
  taille_rom_web = taille;
  return rom_web;
}

EMSCRIPTEN_KEEPALIVE void demarrer(void)
{
  error_init();
  set_config_defaults();
  memset(&bitmap, 0, sizeof(bitmap));
  bitmap.width = LARGEUR_MAX;
  bitmap.height = HAUTEUR_MAX;
  bitmap.pitch = LARGEUR_MAX * 4;
  bitmap.data = (uint8 *)image;
  bitmap.viewport.changed = 3;
  load_rom("jeu.md");
  audio_init(FREQUENCE_SON, 0);
  system_init();
  system_reset();
}

EMSCRIPTEN_KEEPALIVE void image_suivante(void) { system_frame_gen(0); }

/* Bouton Reset de la console : le jeu repart de zéro (logo SEGA). */
EMSCRIPTEN_KEEPALIVE void recommencer(void) { system_reset(); }

/* Échantillons produits pour cette image (à lire dans son_gauche / son_droit). */
EMSCRIPTEN_KEEPALIVE int son_suivant(void)
{
  int n = audio_update(son);
  for (int i = 0; i < n; i++)
  {
    son_g[i] = son[2 * i] / 32768.0f;
    son_d[i] = son[2 * i + 1] / 32768.0f;
  }
  return n;
}

/* Boutons de la manette 1, mêmes bits que INPUT_* (haut 0x01 … start 0x80). */
EMSCRIPTEN_KEEPALIVE void manette_1(int boutons) { manette = boutons; }
int web_input_update(void)
{
  input.pad[0] = manette;
  return 1;
}

EMSCRIPTEN_KEEPALIVE uint32 *pixels(void) { return image; }      /* 0xAARRGGBB, LARGEUR_MAX par ligne */
EMSCRIPTEN_KEEPALIVE int largeur_ligne(void) { return LARGEUR_MAX; }
EMSCRIPTEN_KEEPALIVE int vue_x(void) { return bitmap.viewport.x; }
EMSCRIPTEN_KEEPALIVE int vue_y(void) { return bitmap.viewport.y; }
EMSCRIPTEN_KEEPALIVE int vue_l(void) { return bitmap.viewport.w; }
EMSCRIPTEN_KEEPALIVE int vue_h(void) { return bitmap.viewport.h; }
EMSCRIPTEN_KEEPALIVE int images_par_seconde(void) { return vdp_pal ? 50 : 60; }
EMSCRIPTEN_KEEPALIVE float *son_gauche(void) { return son_g; }
EMSCRIPTEN_KEEPALIVE float *son_droit(void) { return son_d; }
EMSCRIPTEN_KEEPALIVE uint8 *memoire_68k(void) { return work_ram; }
