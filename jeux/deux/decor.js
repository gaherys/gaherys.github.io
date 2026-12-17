// Le salon d'un vieux joueur : meuble en bois, cartouches rangées, étoiles à la fenêtre. Tout est dessiné ici.
import { pixels, poserDecor } from "../../commun/decor.js?v=1";

const COULEURS = ["#d8504d", "#3f7fd1", "#e0a63a", "#58a866", "#8a63c9", "#c9c4d8"];
const etoiles = pixels(160, 90, (x, y) => ((x * 73 + y * 151) % 997 < 2 ? "#fff6d8" : null));
// une cartouche : 13 de large, étiquette de couleur ; hauteurs un peu différentes
const cartouches = pixels(96, 22, (x, y) => {
  const n = Math.floor(x / 16);
  const c = x % 16;
  const haut = [2, 5, 3, 2, 6, 4][n];
  if (c > 12 || y < haut) return null;
  if (c === 0 || c === 12 || y === haut) return "#1c1330";
  if (c > 2 && c < 10 && y > haut + 3 && y < haut + 12) return y < haut + 6 ? "#f3eedf" : COULEURS[n];
  return y > 19 && c % 3 === 0 ? "#3a3250" : "#57506e";
});
const meuble = pixels(64, 26, (x, y) => {
  if (y < 2) return "#b8774a";
  if (y < 4) return "#8a5233";
  if (x % 32 === 0 || y === 24) return "#45261c";
  return (x * 7 + y * 31) % 23 < 2 ? "#64392a" : "#734231";
});

poserDecor([
  { image: etoiles, echelle: 3, haut: 0 },
  { image: cartouches, echelle: 4, bas: 100 },
  { image: meuble, echelle: 4, bas: 0 },
]);
