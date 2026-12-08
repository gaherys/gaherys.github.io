// Décor de la page Sonic, façon zone verte : nuages, anneaux, montagnes, mer scintillante, palmiers,
// herbe et sol en damier, en pixel art dessiné par le navigateur.
import { pixels, forme, dansCercles, poserDecor } from "../../commun/decor.js?v=1";

const HERBE = "#3cb043";
const HERBE_CLAIRE = "#8be05e";
const HERBE_FONCEE = "#0d6b2a";
const DAMIER = "#c86b2b";
const DAMIER_FONCE = "#8f3e12";
const EAU = "#2257c4";
const EAU_CLAIRE = "#5a8ff0";
const ECUME = "#e8f2ff";
const MONT = "#2f7a35";
const MONT_CLAIR = "#5aa63f";
const MONT_FONCE = "#22602a";
const BLANC = "#ffffff";
const BLEU_PALE = "#bfe0ff";
const OR = "#ffd23f";
const OR_CLAIR = "#fff6b0";
const OR_FONCE = "#c78a00";
const TRONC = "#a0602a";
const TRONC_FONCE = "#6d3c14";
const FEUILLE = "#2fa83a";
const FEUILLE_FONCEE = "#1b6b24";

// Herbe sur damier, 32 x 28
const sol = pixels(32, 28, (x, y) => {
  if (y === 0 && x % 4 === 1) return null; // brins d'herbe
  if (y < 6) return y < 3 && (x * 7 + y * 3) % 9 < 2 ? HERBE_CLAIRE : HERBE;
  if (y === 6) return HERBE_FONCEE;
  return (Math.floor(x / 8) + Math.floor((y - 7) / 8)) % 2 ? DAMIER_FONCE : DAMIER;
});

// Mer : bandes plus claires et reflets
const eau = pixels(32, 16, (x, y) => {
  if (y % 8 === 3 && (x + y * 5) % 13 < 3) return ECUME;
  if (y % 5 === 2 && (x + y) % 7 < 4) return EAU_CLAIRE;
  return EAU;
});

// Montagnes : deux sommets, raccord parfait d'une répétition à l'autre
const pic = (x, cx, demi, haut) => {
  const d = Math.min(Math.abs(x - cx), 96 - Math.abs(x - cx));
  return Math.max(0, haut * (1 - d / demi));
};
const hauteurMont = (x) => Math.max(pic(x, 24, 30, 30), pic(x, 70, 32, 38));
const montagnes = pixels(96, 40, (x, y) => {
  const sommet = 40 - hauteurMont(x);
  if (y < sommet) return null;
  if (y < sommet + 3) return MONT_CLAIR;
  return y % 6 === 0 ? MONT_FONCE : MONT;
});

const bullesNuage = dansCercles([[8, 7, 5], [16, 5, 6], [26, 6, 6], [36, 7, 5]]);
const nuage = forme(44, 10, (x, y) => y <= 9 && bullesNuage(x, y), (x, y) => (y >= 8 ? BLEU_PALE : BLANC), null, 90);

// Anneau doré
const anneau = forme(
  12, 12,
  (x, y) => {
    const d = Math.hypot(x - 5.5, y - 5.5);
    return d >= 2.6 && d <= 5.6;
  },
  (x, y) => (x + y < 9 ? OR_CLAIR : OR),
  OR_FONCE, 52,
);

// Palmier : tronc à anneaux un peu penché, grandes palmes et noix de coco
const feuilles = (x, y) =>
  ((x - 10) / 11) ** 2 + ((y - 18) / 4) ** 2 <= 1 ||
  ((x - 30) / 11) ** 2 + ((y - 18) / 4) ** 2 <= 1 ||
  ((x - 13) / 8) ** 2 + ((y - 11) / 4) ** 2 <= 1 ||
  ((x - 27) / 8) ** 2 + ((y - 11) / 4) ** 2 <= 1 ||
  dansCercles([[20, 10, 5], [2, 22, 2], [38, 22, 2]])(x, y);
const noix = dansCercles([[18, 21, 2], [23, 21, 2]]);
const palmier = pixels(40, 64, (x, y) => {
  if (noix(x, y)) return TRONC_FONCE;
  if (feuilles(x, y)) {
    const bord = !feuilles(x, y - 1) || !feuilles(x, y + 1) || !feuilles(x - 1, y) || !feuilles(x + 1, y);
    return bord ? FEUILLE_FONCEE : FEUILLE;
  }
  const centre = 20 + Math.round(Math.sin((y - 22) / 14) * 2);
  if (y >= 20 && x >= centre - 2 && x <= centre + 1) return y % 5 === 0 ? TRONC_FONCE : TRONC;
  return null;
});

const E = 3; // chaque pixel du décor fait 3 pixels à l'écran
const SOL = 28 * E;
const EAU_H = 16 * E;
poserDecor([
  { image: nuage, echelle: E, haut: 30, defile: 200 },
  { image: nuage, echelle: E, haut: 120, decalage: 160, defile: 320 },
  { image: anneau, echelle: E, haut: 200, decalage: 40 },
  { image: montagnes, echelle: E, bas: SOL + EAU_H - 6 },
  { image: eau, echelle: E, bas: SOL },
  { image: palmier, echelle: E, bas: SOL - 6, gauche: 24 },
  { image: palmier, echelle: E, bas: SOL - 6, droite: 40 },
  { image: sol, echelle: E, bas: 0 },
]);
