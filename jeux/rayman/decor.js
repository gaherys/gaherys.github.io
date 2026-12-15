// Décor de la page Rayman, façon forêt de rêve : nuages roses, orbes bleus, collines rondes,
// fleurs géantes, champignons et mousse, en pixel art dessiné par le navigateur.
import { pixels, forme, dansCercles, poserDecor } from "../../commun/decor.js?v=1";

const MOUSSE = "#7cc13a";
const MOUSSE_CLAIRE = "#c4ec6a";
const MOUSSE_FONCEE = "#3f7a1f";
const TERRE = "#4a2c3d";
const TERRE_FONCEE = "#34202e";
const COLLINE = "#3a8f7d";
const COLLINE_CLAIRE = "#63b79a";
const COLLINE_FONCEE = "#2c7268";
const ROSE = "#d95c9f";
const ROSE_CLAIR = "#f79bc8";
const ROSE_FONCE = "#8f2f70";
const TIGE = "#5aa436";
const TIGE_FONCEE = "#34701f";
const JAUNE = "#ffd95a";
const ORANGE = "#e8862e";
const ORANGE_FONCE = "#a8511a";
const CREME = "#f7e6c4";
const BLEU = "#3f7dff";
const BLEU_CLAIR = "#d6ecff";
const BLEU_FONCE = "#1d3fa8";

// Mousse qui coule sur la terre, 48 x 30
const coulure = (x) => 8 + Math.round(3 * Math.sin(x * Math.PI / 12) + 2 * Math.sin(x * Math.PI / 6 + 1));
const sol = pixels(48, 30, (x, y) => {
  if (y === 0 && x % 5 < 3) return null;
  if (y < coulure(x)) return y < 3 ? MOUSSE_CLAIRE : MOUSSE;
  if (y < coulure(x) + 2) return MOUSSE_FONCEE;
  return (x * 5 + y * 11) % 23 < 3 ? TERRE_FONCEE : TERRE;
});

// Collines rondes, raccord parfait d'une répétition à l'autre
const hauteurColline = (x) => 24 + 9 * Math.sin(x * Math.PI / 60) + 5 * Math.sin(x * Math.PI / 20 + 2);
const collines = pixels(120, 42, (x, y) => {
  const sommet = 42 - hauteurColline(x);
  if (y < sommet) return null;
  if (y < sommet + 3) return COLLINE_CLAIRE;
  return (x * 3 + y * 7) % 29 < 4 ? COLLINE_FONCEE : COLLINE;
});

const bullesNuage = dansCercles([[9, 8, 5], [18, 6, 6], [29, 7, 6], [38, 8, 4]]);
const nuage = forme(46, 11, (x, y) => y <= 10 && bullesNuage(x, y), (x, y) => (y >= 8 ? "#e3a9d6" : "#ffdff2"), null, 110);

const orbe = forme(13, 13, dansCercles([[6, 6, 5]]), (x, y) => (Math.hypot(x - 4, y - 4) < 2 ? BLEU_CLAIR : x + y < 12 ? "#7fb0ff" : BLEU), BLEU_FONCE, 150);

// Fleur géante : six pétales autour d'un cœur jaune, tige ondulée et deux feuilles
const petales = dansCercles([0, 1, 2, 3, 4, 5].map((k) => [20 + 9 * Math.cos(k * Math.PI / 3), 17 + 9 * Math.sin(k * Math.PI / 3), 6.5]));
const coeur = dansCercles([[20, 17, 6]]);
const feuille = (x, y) => ((x - 10) / 9) ** 2 + ((y - 52) / 3.5) ** 2 <= 1 || ((x - 31) / 9) ** 2 + ((y - 45) / 3.5) ** 2 <= 1;
const fleur = pixels(41, 70, (x, y) => {
  if (coeur(x, y)) return x + y < 35 ? JAUNE : ORANGE;
  if (petales(x, y)) {
    const bord = !petales(x - 1, y) || !petales(x + 1, y) || !petales(x, y - 1) || !petales(x, y + 1);
    return bord ? ROSE_FONCE : (x + 2 * y) % 7 < 2 ? ROSE_CLAIR : ROSE;
  }
  const tige = 20 + Math.round(2 * Math.sin((y - 25) / 9));
  if (y > 25 && x >= tige - 1 && x <= tige + 1) return x === tige + 1 ? TIGE_FONCEE : TIGE;
  if (feuille(x, y)) return feuille(x, y + 1) ? TIGE : TIGE_FONCEE;
  return null;
});

// Champignon à pois
const chapeau = (x, y) => y <= 15 && ((x - 17) / 16) ** 2 + ((y - 15) / 13) ** 2 <= 1;
const pois = dansCercles([[10, 10, 2], [18, 6, 2.5], [26, 11, 2]]);
const champignon = pixels(35, 36, (x, y) => {
  if (chapeau(x, y)) {
    if (!chapeau(x - 1, y) || !chapeau(x + 1, y) || !chapeau(x, y - 1) || y === 15) return ORANGE_FONCE;
    return pois(x, y) ? CREME : ORANGE;
  }
  return y > 15 && Math.abs(x - 17) <= 4 + (y > 30 ? 2 : 0) ? (x > 18 ? "#d6b98a" : CREME) : null;
});

const E = 3; // chaque pixel du décor fait 3 pixels à l'écran
const SOL = 30 * E;
poserDecor([
  { image: nuage, echelle: E, haut: 36, defile: 260 },
  { image: nuage, echelle: E, haut: 130, decalage: 210, defile: 380 },
  { image: orbe, echelle: E, haut: 220, decalage: 60 },
  { image: collines, echelle: E, bas: SOL - 12 },
  { image: fleur, echelle: E, bas: SOL - 9, gauche: 16 },
  { image: champignon, echelle: E, bas: SOL - 9, gauche: 150 },
  { image: fleur, echelle: E, bas: SOL - 9, droite: 120 },
  { image: champignon, echelle: E, bas: SOL - 9, droite: 18 },
  { image: sol, echelle: E, bas: 0 },
]);
