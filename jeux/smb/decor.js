// Décor de la page Mario : un petit niveau en pixel art (ciel, nuages, collines, buissons, tuyau, sol en briques).
import { pixels, forme, dansCercles, poserDecor } from "../../commun/decor.js?v=1";

const NOIR = "#000000";
const BLANC = "#fcfcfc";
const BLEU_PALE = "#a4e4fc";
const BRIQUE = "#c84c0c";
const BRIQUE_CLAIRE = "#fcbcb0";
const VERT = "#00a800";
const VERT_CLAIR = "#80d010";
const VERT_FONCE = "#005800";

// Briques 16 x 16 : joints décalés d'une rangée à l'autre
const sol = pixels(16, 16, (x, y) => {
  const ly = y % 8;
  if (ly === 7 || x % 8 === (y < 8 ? 7 : 3)) return NOIR;
  return ly === 0 ? BRIQUE_CLAIRE : BRIQUE;
});

const bullesNuage = dansCercles([[9, 10, 7], [17, 8, 8], [26, 10, 7]]);
const nuage = forme(34, 16, (x, y) => y <= 14 && bullesNuage(x, y), (x, y) => (y >= 12 ? BLEU_PALE : BLANC), NOIR, 70);

const taches = dansCercles([[20, 14, 2], [41, 12, 2], [31, 23, 2], [48, 24, 2]]);
const colline = forme(
  64, 34,
  (x, y) => y <= 33 && ((x - 32) / 31) ** 2 + ((y - 34) / 33) ** 2 <= 1,
  (x, y) => (taches(x, y) ? VERT_FONCE : VERT),
  NOIR, 200,
);

const bullesBuisson = dansCercles([[8, 12, 7], [19, 9, 9], [31, 12, 7]]);
const buisson = forme(40, 16, (x, y) => y <= 15 && bullesBuisson(x, y), (x, y) => (y < 6 && x % 7 === 3 ? VERT : VERT_CLAIR), NOIR, 150);

// Tuyau : un rebord de 32 de large, un corps de 28
const tuyau = forme(
  32, 48,
  (x, y) => x >= 0 && x < 32 && y >= 0 && y < 48 && (y < 14 || (x >= 2 && x <= 29)),
  (x, y) => {
    const d = y < 14 ? x : x - 2;
    if (d >= 3 && d <= 5) return VERT_CLAIR;
    if (d >= 22 && d <= 24) return VERT_FONCE;
    return VERT;
  },
  NOIR,
);

const E = 3; // chaque pixel du décor fait 3 pixels à l'écran
poserDecor([
  { image: nuage, echelle: E, haut: 40, defile: 120 },
  { image: nuage, echelle: E, haut: 140, decalage: 170, defile: 190 },
  { image: colline, echelle: E, bas: 96, decalage: 40 },
  { image: buisson, echelle: E, bas: 96, decalage: 380 },
  { image: tuyau, echelle: E, bas: 96, droite: 48 },
  { image: sol, echelle: E, bas: 48 },
  { image: sol, echelle: E, bas: 0 },
]);
