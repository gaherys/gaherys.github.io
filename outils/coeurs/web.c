// Pont entre la page et n'importe quel cœur libretro : charger, avancer d'une image, lire image et son.
// Tout doit être identique sur les deux PC (jeu à deux par échange de touches) : pas d'heure réelle ni de hasard extérieur.
#include <stdint.h>
#include <stdio.h>
#include <string.h>
#include <time.h>
#include <sys/time.h>
#include <unistd.h>
#include <emscripten.h>
#include <emscripten/stack.h>
#include "libretro.h"
#ifdef MEGADRIVE
#include "shared.h"
#endif

#define PIXELS_MAX (1024 * 512)
#define SON_MAX 8192
#define PORTS 4

static uint32_t pixels[PIXELS_MAX]; // octets R,G,B,A, lignes collées
static int vue_l = 320, vue_h = 240;
static float gauche[SON_MAX], droite[SON_MAX];
static int nb_son;
static uint16_t boutons[PORTS];
static double images; // sert d'horloge
static enum retro_pixel_format format = RETRO_PIXEL_FORMAT_0RGB1555;
static struct retro_game_info_ext jeu_ext = {.dir = "/", .name = "jeu", .persistent_data = true};

int clock_gettime(clockid_t id, struct timespec *t) {
  double s = 1e9 + images / 60;
  t->tv_sec = (time_t)s;
  t->tv_nsec = (long)((s - (double)t->tv_sec) * 1e9);
  return 0;
}
time_t time(time_t *t) {
  struct timespec s;
  clock_gettime(CLOCK_REALTIME, &s);
  if (t) *t = s.tv_sec;
  return s.tv_sec;
}
int gettimeofday(struct timeval *restrict t, void *restrict zone) {
  struct timespec s;
  clock_gettime(CLOCK_REALTIME, &s);
  t->tv_sec = s.tv_sec;
  t->tv_usec = s.tv_nsec / 1000;
  return 0;
}
struct tm *localtime(const time_t *t) { return gmtime(t); } // pas de fuseau horaire : il pourrait différer
struct tm *localtime_r(const time_t *restrict t, struct tm *restrict r) { return gmtime_r(t, r); }
clock_t clock(void) { return (clock_t)(images / 60 * CLOCKS_PER_SEC); }

static void journal(enum retro_log_level niveau, const char *fmt, ...) {}

#ifdef PLAYSTATION
static const char *reglage(const char *cle) {
  if (!strcmp(cle, "pcsx_rearmed_bios")) return "HLE"; // pas de BIOS Sony : celui de l'émulateur
  if (!strcmp(cle, "pcsx_rearmed_show_bios_bootlogo")) return "disabled";
  if (!strcmp(cle, "pcsx_rearmed_frameskip_type")) return "disabled"; // sauter des images selon la vitesse du PC casserait l'égalité
  if (!strcmp(cle, "pcsx_rearmed_memcard1")) return "libretro";
  if (!strcmp(cle, "pcsx_rearmed_memcard2")) return "none";
  return NULL;
}
#else
static const char *reglage(const char *cle) { return NULL; } // réglages d'origine du cœur
#endif

static bool environnement(unsigned cmd, void *data) {
  switch (cmd) {
    case RETRO_ENVIRONMENT_SET_PIXEL_FORMAT:
      format = *(enum retro_pixel_format *)data;
      return true;
    case RETRO_ENVIRONMENT_GET_LOG_INTERFACE:
      ((struct retro_log_callback *)data)->log = journal;
      return true;
    case RETRO_ENVIRONMENT_GET_SYSTEM_DIRECTORY:
    case RETRO_ENVIRONMENT_GET_SAVE_DIRECTORY:
      *(const char **)data = "/";
      return true;
    case RETRO_ENVIRONMENT_GET_GAME_INFO_EXT: // certains cœurs ouvriraient sinon le fichier eux-mêmes
      *(const struct retro_game_info_ext **)data = &jeu_ext;
      return jeu_ext.data != NULL;
    case RETRO_ENVIRONMENT_GET_VARIABLE: {
      struct retro_variable *v = data;
      v->value = reglage(v->key);
      return v->value != NULL;
    }
    case RETRO_ENVIRONMENT_GET_VARIABLE_UPDATE:
      *(bool *)data = false;
      return true;
    default:
      return false;
  }
}

static void image(const void *data, unsigned l, unsigned h, size_t pas) {
  if (!data || l * h > PIXELS_MAX) return;
  vue_l = l;
  vue_h = h;
  for (unsigned y = 0; y < h; y++) {
    const uint8_t *ligne = (const uint8_t *)data + y * pas;
    uint32_t *dest = pixels + y * l;
    for (unsigned x = 0; x < l; x++) {
      uint32_t r, v, b;
      if (format == RETRO_PIXEL_FORMAT_XRGB8888) {
        uint32_t p = ((const uint32_t *)ligne)[x];
        r = p >> 16 & 0xff; v = p >> 8 & 0xff; b = p & 0xff;
      } else {
        uint32_t p = ((const uint16_t *)ligne)[x];
        if (format == RETRO_PIXEL_FORMAT_RGB565) { r = p >> 11; v = p >> 6 & 31; } else { r = p >> 10 & 31; v = p >> 5 & 31; }
        b = p & 31;
        r = r << 3 | r >> 2; v = v << 3 | v >> 2; b = b << 3 | b >> 2;
      }
      dest[x] = 0xff000000 | b << 16 | v << 8 | r;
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
  if (port >= PORTS || (appareil & RETRO_DEVICE_MASK) != RETRO_DEVICE_JOYPAD) return 0;
  if (id == RETRO_DEVICE_ID_JOYPAD_MASK) return boutons[port];
  return id < 16 ? boutons[port] >> id & 1 : 0;
}

// `ext` : extension du fichier, les cœurs s'en servent pour reconnaître la console. `jeu` doit rester en mémoire.
EMSCRIPTEN_KEEPALIVE int demarrer(const char *ext, const void *jeu, int taille) {
  static char chemin[32];
  snprintf(chemin, sizeof chemin, "/jeu.%s", ext);
  jeu_ext.full_path = chemin;
  jeu_ext.ext = ext;
  jeu_ext.data = jeu;
  jeu_ext.size = taille;
  retro_set_environment(environnement);
  retro_set_video_refresh(image);
  retro_set_audio_sample(son_un);
  retro_set_audio_sample_batch(son_lot);
  retro_set_input_poll(lire_manettes);
  retro_set_input_state(manette);
  retro_init();
  struct retro_game_info info = {.path = chemin, .data = jeu, .size = taille};
  if (!retro_load_game(&info)) return 0;
  for (int i = 0; i < 2; i++) retro_set_controller_port_device(i, RETRO_DEVICE_JOYPAD);
  return 1;
}
EMSCRIPTEN_KEEPALIVE void image_suivante(void) { nb_son = 0; images++; retro_run(); }
EMSCRIPTEN_KEEPALIVE void mettre_manette(int port, int b) { if (port >= 0 && port < PORTS) boutons[port] = b; } // bits libretro
// Pour photographier la mémoire utile : où elle s'arrête, et les grosses zones inutiles (début et longueur).
// On n'utilise pas les sauvegardes des cœurs : elles oublient des détails (minutage sur Mega Drive) et les deux PC divergeraient.
EMSCRIPTEN_KEEPALIVE char *fin_memoire(void) { return sbrk(0); }
EMSCRIPTEN_KEEPALIVE uintptr_t zone_inutile(int i, int longueur) {
  switch (i) {
    case 0: return longueur ? sizeof pixels : (uintptr_t)pixels;
    case 1: return longueur ? emscripten_stack_get_base() - emscripten_stack_get_end() : emscripten_stack_get_end(); // vide entre deux images
#ifdef MEGADRIVE
    case 2: return longueur ? sizeof cart.rom : (uintptr_t)cart.rom; // 32 Mo réservés à la cartouche
#endif
    default: return 0;
  }
}
// place réservée par le cœur pour sa copie du jeu : le reste de cette place ne sert pas non plus
EMSCRIPTEN_KEEPALIVE int place_du_jeu(void) {
#ifdef SNES
  return 0xC00000; // MAX_ROM_SIZE, memmap.h
#else
  return 0;
#endif
}
EMSCRIPTEN_KEEPALIVE uint32_t *adr_pixels(void) { return pixels; }
EMSCRIPTEN_KEEPALIVE int largeur(void) { return vue_l; }
EMSCRIPTEN_KEEPALIVE int hauteur(void) { return vue_h; }
EMSCRIPTEN_KEEPALIVE int nombre_son(void) { return nb_son; }
EMSCRIPTEN_KEEPALIVE float *son_gauche(void) { return gauche; }
EMSCRIPTEN_KEEPALIVE float *son_droit(void) { return droite; }
static struct retro_system_av_info infos(void) { struct retro_system_av_info i = {0}; retro_get_system_av_info(&i); return i; }
EMSCRIPTEN_KEEPALIVE double images_par_seconde(void) { return infos().timing.fps; }
EMSCRIPTEN_KEEPALIVE double frequence_son(void) { return infos().timing.sample_rate; }
EMSCRIPTEN_KEEPALIVE double proportions(void) { return infos().geometry.aspect_ratio; }
