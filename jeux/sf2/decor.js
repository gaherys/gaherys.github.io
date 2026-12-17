// Décor de la page Street Fighter II Turbo : un combat de rue au crépuscule. Soleil couchant, immeubles,
// foule en ombres chinoises et plancher en bois, en pixel art dessiné par le navigateur (rien de repris du jeu).
import { pixels, forme, dansCercles, poserDecor } from "../../commun/decor.js?v=1";

const SOLEIL_CLAIR = "#ffe07a";
const SOLEIL = "#ffb347";
const SOLEIL_FONCE = "#ff7a3d";
const IMMEUBLE = "#2e1440";
const IMMEUBLE_BORD = "#4a2160";
const FENETRE = "#ffcf5a";
const FENETRE_ETEINTE = "#3d1c52";
const FOULE_LOIN = "#4f1f4a";
const FOULE = "#1a0a22";
const BOIS = "#a8643a";
const BOIS_CLAIR = "#d89058";
const BOIS_FONCE = "#8a4f2c";
const JOINT = "#5a2e1a";
const AMPOULE = "#fff1b8";
const FIL = "#8a4a6a";

// Soleil rayé de bandes, bas sur l'horizon
const soleil = forme(48, 48, (x, y) => (x - 23.5) ** 2 + (y - 23.5) ** 2 <= 24 ** 2 && !(y > 26 && y % 5 === 0),
  (x, y) => (y < 16 ? SOLEIL_CLAIR : y < 30 ? SOLEIL : SOLEIL_FONCE), null);

// Immeubles : une hauteur par tranche de 8 colonnes, des fenêtres allumées çà et là (toujours les mêmes)
const HAUTEURS = [30, 44, 22, 38, 50, 26, 34, 46, 20, 40, 28, 52, 36, 24, 42, 32];
const ville = pixels(128, 60, (x, y) => {
  const h = HAUTEURS[x >> 3];
  const toit = 60 - h;
  const cx = x % 8;
  if (h > 45 && cx === 3 && y >= toit - 5 && y < toit) return IMMEUBLE_BORD; // antenne
  if (y < toit || cx === 7) return null;
  if (y === toit || cx === 0) return IMMEUBLE_BORD;
  if (cx % 2 && (y - toit) % 4 === 2) return (x * 31 + y * 17) % 7 < 2 ? FENETRE : FENETRE_ETEINTE;
  return IMMEUBLE;
});

// La foule : tête, cou, épaules carrées, sur deux rangs ; quelques bras levés
function rang(gens) {
  return (x, y) => gens.some(([cx, tete, bras]) => {
    const dx = Math.abs(x - cx);
    return (x - cx) ** 2 + (y - tete) ** 2 <= 8
      || (dx <= 1 && y > tete && y <= tete + 4)
      || (y >= tete + 4 && dx <= Math.min(6, 3 + y - tete - 4))
      || (bras && Math.abs(x - cx - bras) < 1 && y > tete - 5 && y < tete + 6)
      || (bras && (x - cx - bras) ** 2 + (y - tete + 6) ** 2 <= 2);
  });
}
const devant = rang([[5, 13, 0], [17, 11, 6], [29, 14, 0], [41, 12, 0], [53, 13, -6]]);
const derriere = rang([[11, 8, 0], [23, 7, -6], [35, 9, 0], [47, 7, 6], [59, 8, 0]]);
const foule = pixels(64, 28, (x, y) => (devant(x, y) ? FOULE : derriere(x, y) ? FOULE_LOIN : null));

// Guirlande d'ampoules tendue au-dessus de la rue
const guirlande = pixels(32, 12, (x, y) => {
  const fil = Math.round(2 + 5 * (1 - ((x - 16) / 16) ** 2));
  if (y === fil) return FIL;
  return dansCercles([[16, 9, 2]])(x, y) ? AMPOULE : null;
});

// Plancher : planches à joints décalés, bord éclairé
const plancher = pixels(48, 21, (x, y) => {
  if (y === 0) return BOIS_CLAIR;
  const planche = Math.floor((y - 1) / 5);
  if ((y - 1) % 5 === 4 || (x + planche * 17) % 48 === 0) return JOINT;
  return (x * 7 + y * 13) % 19 < 2 ? BOIS_FONCE : BOIS;
});

const E = 3; // chaque pixel du décor fait 3 pixels à l'écran
const SOL = 21 * E;
poserDecor([
  { image: guirlande, echelle: E, haut: 0 },
  { image: soleil, echelle: E, bas: SOL + 100, droite: 60 },
  { image: ville, echelle: E, bas: SOL },
  { image: foule, echelle: E, bas: SOL - 3 },
  { image: plancher, echelle: E, bas: 0 },
]);
