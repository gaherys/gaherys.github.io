// Pont entre la page et PCSX-ReARMed (cœur libretro) : charger le disque, avancer d'une image, lire image/son/mémoire.
#include <stdint.h>
#include <string.h>
#include <stdio.h>
#include <stdarg.h>
#include <emscripten.h>
#include "libretro.h"
#include "../plugins/gpulib/gpu.h"

#define LARGEUR_MAX 1024
#define HAUTEUR_MAX 512
#define SON_MAX 8192

static uint32_t pixels[LARGEUR_MAX * HAUTEUR_MAX]; // octets R,G,B,A, lignes collées (largeur = vue_l)
static int vue_l = 320, vue_h = 240;
static float gauche[SON_MAX], droite[SON_MAX];
static int nb_son;
static uint16_t boutons[2];
static enum retro_pixel_format format = RETRO_PIXEL_FORMAT_0RGB1555;

static int musique = 1;

static const char *reglage(const char *cle) {
  if (!strcmp(cle, "pcsx_rearmed_bios")) return "HLE"; // pas de BIOS Sony : celui de l'émulateur
  if (!strcmp(cle, "pcsx_rearmed_show_bios_bootlogo")) return "disabled";
  if (!strcmp(cle, "pcsx_rearmed_frameskip_type")) return "disabled";
  if (!strcmp(cle, "pcsx_rearmed_memcard1")) return "libretro"; // carte lue et gardée par la page (adr_carte)
  if (!strcmp(cle, "pcsx_rearmed_memcard2")) return "none";
  if (!strcmp(cle, "pcsx_rearmed_nocdaudio")) return musique ? "enabled" : "disabled"; // « enabled » = musique du CD jouée
  return NULL; // valeurs par défaut du cœur pour le reste
}

static void journal(enum retro_log_level niveau, const char *fmt, ...) {
  if (niveau < RETRO_LOG_WARN) return;
  va_list a;
  va_start(a, fmt);
  vfprintf(stderr, fmt, a);
  va_end(a);
}

static bool environnement(unsigned cmd, void *data) {
  switch (cmd) {
    case RETRO_ENVIRONMENT_SET_PIXEL_FORMAT:
      format = *(enum retro_pixel_format *)data;
      return true;
    case RETRO_ENVIRONMENT_GET_VARIABLE: {
      struct retro_variable *v = data;
      v->value = reglage(v->key);
      return v->value != NULL;
    }
    case RETRO_ENVIRONMENT_GET_LOG_INTERFACE:
      ((struct retro_log_callback *)data)->log = journal;
      return true;
    case RETRO_ENVIRONMENT_GET_SYSTEM_DIRECTORY:
    case RETRO_ENVIRONMENT_GET_SAVE_DIRECTORY:
      *(const char **)data = "/";
      return true;
    case RETRO_ENVIRONMENT_GET_VARIABLE_UPDATE:
      *(bool *)data = false;
      return true;
    default:
      return false;
  }
}

static void image(const void *data, unsigned l, unsigned h, size_t pas) {
  if (!data || l > LARGEUR_MAX || h > HAUTEUR_MAX) return;
  vue_l = l;
  vue_h = h;
  for (unsigned y = 0; y < h; y++) {
    const uint8_t *ligne = (const uint8_t *)data + y * pas;
    uint32_t *dest = pixels + y * l;
    if (format == RETRO_PIXEL_FORMAT_XRGB8888) {
      for (unsigned x = 0; x < l; x++) {
        uint32_t p = ((const uint32_t *)ligne)[x];
        dest[x] = 0xff000000 | (p & 0xff) << 16 | (p & 0xff00) | (p >> 16 & 0xff);
      }
    } else {
      for (unsigned x = 0; x < l; x++) { // RGB565
        uint32_t p = ((const uint16_t *)ligne)[x], r = p >> 11, v = p >> 5 & 63, b = p & 31;
        dest[x] = 0xff000000 | (b << 3 | b >> 2) << 16 | (v << 2 | v >> 4) << 8 | (r << 3 | r >> 2);
      }
    }
  }
}

static size_t son_lot(const int16_t *s, size_t n) {
  for (size_t i = 0; i < n && nb_son < SON_MAX; i++, nb_son++) {
    gauche[nb_son] = s[2 * i] / 32768.f;
    droite[nb_son] = s[2 * i + 1] / 32768.f;
  }
  return n;
}
static void son_un(int16_t g, int16_t d) { int16_t s[2] = {g, d}; son_lot(s, 1); }
static void lire_manettes(void) {}
static int16_t manette(unsigned port, unsigned appareil, unsigned index, unsigned id) {
  if (port > 1 || appareil != RETRO_DEVICE_JOYPAD) return 0;
  if (id == RETRO_DEVICE_ID_JOYPAD_MASK) return boutons[port];
  return id < 16 ? boutons[port] >> id & 1 : 0;
}

EMSCRIPTEN_KEEPALIVE int demarrer(const char *chemin, int avec_musique) {
  musique = avec_musique;
  retro_set_environment(environnement);
  retro_set_video_refresh(image);
  retro_set_audio_sample(son_un);
  retro_set_audio_sample_batch(son_lot);
  retro_set_input_poll(lire_manettes);
  retro_set_input_state(manette);
  retro_init();
  struct retro_game_info jeu = {.path = chemin};
  return retro_load_game(&jeu);
}
EMSCRIPTEN_KEEPALIVE void image_suivante(void) { nb_son = 0; retro_run(); }
EMSCRIPTEN_KEEPALIVE void mettre_manette(int port, int b) { if (port == 0 || port == 1) boutons[port] = b; } // bits libretro
EMSCRIPTEN_KEEPALIVE void recommencer(void) { retro_reset(); }
EMSCRIPTEN_KEEPALIVE uint32_t *adr_pixels(void) { return pixels; }
EMSCRIPTEN_KEEPALIVE int largeur(void) { return vue_l; }
EMSCRIPTEN_KEEPALIVE int hauteur(void) { return vue_h; }
EMSCRIPTEN_KEEPALIVE int nombre_son(void) { return nb_son; }
EMSCRIPTEN_KEEPALIVE float *son_gauche(void) { return gauche; }
EMSCRIPTEN_KEEPALIVE float *son_droit(void) { return droite; }
EMSCRIPTEN_KEEPALIVE double images_par_seconde(void) {
  struct retro_system_av_info i;
  retro_get_system_av_info(&i);
  return i.timing.fps;
}
EMSCRIPTEN_KEEPALIVE void *adr_ram(void) { return retro_get_memory_data(RETRO_MEMORY_SYSTEM_RAM); } // 2 Mo
EMSCRIPTEN_KEEPALIVE void *adr_carte(void) { return retro_get_memory_data(RETRO_MEMORY_SAVE_RAM); } // carte mémoire 1, 128 Ko
EMSCRIPTEN_KEEPALIVE void *adr_vram(void) { return gpu.vram; } // 1024 x 512 en 15 bits
EMSCRIPTEN_KEEPALIVE int etat_taille(void) { return retro_serialize_size(); }
EMSCRIPTEN_KEEPALIVE int etat_sauver(void *p, int n) { return retro_serialize(p, n); }
EMSCRIPTEN_KEEPALIVE int etat_charger(const void *p, int n) { return retro_unserialize(p, n); }
