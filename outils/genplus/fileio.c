/* Chargement de fichiers pour la plateforme web : la seule « archive » est la ROM
   que la page a déposée en mémoire (voir web.c). Pas de BIOS, pas de zip. */
#include "shared.h"

extern uint8 *rom_web;
extern int taille_rom_web;

int load_archive(char *filename, unsigned char *buffer, int maxsize, char *extension)
{
  if (strcmp(filename, "jeu.md") != 0 || !rom_web) return 0;
  int taille = taille_rom_web < maxsize ? taille_rom_web : maxsize;
  memcpy(buffer, rom_web, taille);
  if (extension) strcpy(extension, "md");
  return taille;
}
