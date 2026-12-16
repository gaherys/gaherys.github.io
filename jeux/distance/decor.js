// Décor de la page « Jeu à distance » : château au crépuscule, lune, nuages, collines et rempart, en pixel art dessiné par le navigateur.
import { pixels, forme, dansCercles, poserDecor } from "../../commun/decor.js?v=1";

const PIERRE = "#6d6591";
const PIERRE_CLAIRE = "#8f87b5";
const PIERRE_FONCEE = "#4a436b";
const JOINT = "#3a3456";
const LOIN = "#3c2a5e";
const FENETRE = "#ffd36b";
const ETENDARD = "#c9363f";
const ETENDARD_FONCE = "#8c2030";
const OR = "#f5c451";
const COLLINE = "#33214f";
const COLLINE_CLAIRE = "#4a2f66";

// Rempart : créneaux et grosses pierres décalées, 48 x 34
const rempart = pixels(48, 34, (x, y) => {
  if (y < 8) return x % 16 < 10 ? (y === 0 ? PIERRE_CLAIRE : PIERRE) : null;
  if (y === 8) return PIERRE_CLAIRE;
  const rang = Math.floor((y - 9) / 8);
  if ((y - 9) % 8 === 7 || (x + rang * 6) % 12 === 0) return JOINT;
  return (x * 7 + y * 13) % 31 < 4 ? PIERRE_FONCEE : PIERRE;
});

// Château au loin : des tours [x, largeur, hauteur, toit pointu]
const TOURS = [[4, 14, 34, true], [18, 26, 22, false], [44, 18, 46, true], [62, 24, 26, false], [86, 14, 38, true]];
const chateau = pixels(104, 66, (x, y) => {
  const bas = 66 - y;
  for (const [tx, l, h, toit] of TOURS) {
    const dx = x - tx;
    if (dx < 0 || dx >= l) continue;
    if (bas <= h) return dx >= l / 2 - 1 && dx < l / 2 + 1 && bas % 12 > 6 && bas > 8 ? FENETRE : LOIN;
    if (toit && Math.abs(dx - (l - 1) / 2) <= (l / 2 + 2) * (1 - (bas - h) / 16)) return LOIN;
    if (!toit && bas <= h + 3 && dx % 6 < 3) return LOIN;
  }
  return null;
});

const collines = pixels(120, 30, (x, y) => {
  const sommet = 30 - (16 + 7 * Math.sin(x * Math.PI / 60) + 4 * Math.sin(x * Math.PI / 30 + 1));
  return y < sommet ? null : y < sommet + 2 ? COLLINE_CLAIRE : COLLINE;
});

// Étendard : hampe dorée, tissu en pointe avec une épée claire
const etendard = pixels(24, 64, (x, y) => {
  if (x < 2) return y < 3 ? "#fff1b8" : OR;
  const bord = y >= 4 && y < 40 - Math.abs(x - 12.5) * -0.6 - 6;
  if (!bord || x > 22) return null;
  if (Math.abs(x - 12.5) < 1 && y > 9 && y < 30) return "#fdf6e6";
  if (y >= 13 && y < 15 && Math.abs(x - 12.5) < 5) return OR;
  return x === 22 || y === 4 ? ETENDARD_FONCE : ETENDARD;
});

const lune = forme(30, 30, dansCercles([[15, 15, 13]]), (x, y) => (dansCercles([[10, 10, 2.5], [19, 17, 3.5], [11, 20, 2]])(x, y) ? "#e5cfa0" : "#fbeccb"), null);
const bulles = dansCercles([[8, 7, 4], [17, 6, 5], [27, 7, 5], [35, 8, 3]]);
const nuage = forme(42, 10, (x, y) => y <= 9 && bulles(x, y), (x, y) => (y >= 7 ? "#7a4570" : "#a0608a"), null, 130);

const E = 3; // chaque pixel du décor fait 3 pixels à l'écran
const MUR = 34 * E;
poserDecor([
  { image: lune, echelle: E, haut: 40, droite: 60 },
  { image: nuage, echelle: E, haut: 70, defile: 300 },
  { image: nuage, echelle: E, haut: 170, decalage: 240, defile: 420 },
  { image: chateau, echelle: E, bas: MUR + 12, gauche: 40 },
  { image: collines, echelle: E, bas: MUR - 18 },
  { image: rempart, echelle: E, bas: 0 },
  { image: etendard, echelle: E, bas: MUR - 24, gauche: 24 },
  { image: etendard, echelle: E, bas: MUR - 24, droite: 24 },
]);
