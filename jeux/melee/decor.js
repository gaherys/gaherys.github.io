// Décor de la page Melee : arène flottante dans l'espace (étoiles, planète à anneau, plateformes), en pixel art.
import { pixels, forme, dansCercles, poserDecor } from "../../commun/decor.js?v=1";

const BLANC = "#ffffff";
const BLEU_PALE = "#b9c8ff";
const CYAN = "#5ee0ff";
const ACIER = "#cfd8ff";
const ACIER_MOYEN = "#7d89c9";
const COQUE = "#2b2f6b";
const COQUE_FONCEE = "#1b1d4a";
const PLANETE = "#e0703c";
const PLANETE_CLAIRE = "#ffb27a";
const PLANETE_FONCEE = "#8f3420";
const ANNEAU = "#f3d38a";

// Champ d'étoiles 80 x 80 : quelques points fixes, deux étoiles en croix
const croix = (x, y, cx, cy) => (x === cx && Math.abs(y - cy) <= 2) || (y === cy && Math.abs(x - cx) <= 2);
const etoiles = pixels(80, 80, (x, y) => {
  if (croix(x, y, 17, 23) || croix(x, y, 61, 58)) return x % 2 ? BLANC : BLEU_PALE;
  const h = (x * 73 + y * 151 + x * y * 7) % 997;
  if (h < 4) return BLANC;
  return h < 9 ? BLEU_PALE : null;
});

// Planète à anneau
const disque = dansCercles([[24, 20, 13]]);
const anneau = (x, y) => {
  const d = ((x - 24) / 23) ** 2 + ((y - 20) / 5) ** 2;
  return d >= 0.7 && d <= 1 && !(y < 20 && disque(x, y));
};
const planete = pixels(48, 40, (x, y) => {
  if (anneau(x, y)) return ANNEAU;
  if (!disque(x, y)) return null;
  if (x + y < 36) return PLANETE_CLAIRE;
  return x + y > 54 ? PLANETE_FONCEE : PLANETE;
});

// Grande plateforme : dessus en acier, liseré lumineux, coque qui s'affine vers le bas
const plateforme = pixels(120, 36, (x, y) => {
  if (y < 3) return ACIER;
  if (y === 3) return CYAN;
  if (y < 7) return ACIER_MOYEN;
  const retrait = (y - 7) * 1.6;
  if (x < retrait || x > 119 - retrait) return null;
  return x % 12 === 0 || y % 9 === 0 ? COQUE_FONCEE : COQUE;
});

// Petite plateforme flottante
const petite = forme(44, 6, (x, y) => x >= 0 && x < 44 && y >= 0 && y < 6, (x, y) => (y < 2 ? ACIER : ACIER_MOYEN), CYAN);

const E = 3; // chaque pixel du décor fait 3 pixels à l'écran
const ETOILES = 80 * 2;
poserDecor([
  ...[0, 1, 2, 3, 4, 5].map((i) => ({ image: etoiles, echelle: 2, haut: i * ETOILES, decalage: i * 37 })),
  { image: planete, echelle: E, haut: 70, droite: 40 },
  { image: petite, echelle: E, bas: 190, droite: 70 },
  { image: plateforme, echelle: E, bas: 24, gauche: 32 },
]);
