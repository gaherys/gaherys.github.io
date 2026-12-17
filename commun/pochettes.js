// Pochettes de la bibliothèque, dessinées par nous en pixel art avec des formes simples (aucune image des jeux).
import { pixels, dansCercles } from "./decor.js?v=1";

const L = 60, H = 44; // taille de l'illustration, agrandie sans flou
const hasard = (x, y) => (Math.imul(x * 73856093 ^ y * 19349663, 2654435761) >>> 0) % 1000 / 1000;
const ellipse = (cx, cy, rx, ry) => (x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;

const DESSINS = {
  smb() {
    const nuage = dansCercles([[11, 9, 4], [16, 7, 5], [21, 9, 4]]);
    const colline = ellipse(14, 37, 13, 11);
    const point = [[30, 16], [31, 15], [32, 15], [33, 16], [33, 17], [32, 18], [31, 19], [31, 21]];
    return (x, y) => {
      if (y >= 36) return (y - 36) % 4 === 3 || (x + ((y - 36) >> 2) % 2 * 4) % 8 === 7 ? "#000000" : y === 36 ? "#fcbcb0" : "#c84c0c";
      if (x >= 40 && x <= 50 && y >= 24) { // tuyau
        if (y < 28 || (x >= 41 && x <= 49)) return x === 40 || x === 50 || y === 24 || y === 27 || x === 41 && y > 27 || x === 49 && y > 27 ? "#000000" : x <= 43 ? "#80d010" : "#00a800";
      }
      if (x >= 28 && x <= 36 && y >= 13 && y <= 22) { // bloc ?
        if (x === 28 || x === 36 || y === 13 || y === 22) return "#000000";
        return point.some(([a, b]) => a === x && b === y) ? "#fcfcfc" : "#fc9838";
      }
      if (colline(x, y)) return ellipse(14, 37, 12, 10)(x, y) ? (hasard(x >> 1, y >> 1) < 0.08 ? "#005800" : "#00a800") : "#000000";
      if (y <= 12 && nuage(x, y)) return "#fcfcfc";
      return "#5c94fc";
    };
  },
  sonic() {
    const anneau = (x, y) => { const d = (x - 18) ** 2 + (y - 15) ** 2; return d <= 16 && d >= 6; };
    const feuilles = dansCercles([[40, 10, 3], [50, 10, 3], [37, 13, 2], [53, 13, 2], [45, 8, 3]]);
    return (x, y) => {
      const sol = 29 + Math.round(2 * Math.sin(x / 7));
      if (y >= sol) return y <= sol + 1 ? "#00c800" : ((x >> 2) + (y >> 2)) % 2 ? "#c86418" : "#8c3c00";
      if (x >= 44 && x <= 46 && y >= 10) return y % 3 ? "#d88020" : "#a85000"; // palmier
      if (feuilles(x, y)) return "#00a800";
      if (anneau(x, y)) return x + y < 31 ? "#fcfc9c" : "#fcd800";
      if (y >= 21) return y % 3 === 0 && (x + y * 3) % 11 < 4 ? "#fcfcfc" : "#6cb4fc"; // mer
      return y < 8 ? "#0024a8" : y < 15 ? "#1c4cd8" : "#3c7cf0";
    };
  },
  melee() {
    return (x, y) => {
      const d = y - 30;
      if (y >= 30 && y <= 33 && x >= 8 + d && x <= 52 - d) return y === 30 ? "#c8c8f0" : "#6c6c9c";
      if (y > 33 && y <= 42 && x >= 14 + (y - 33) * 1.5 && x <= 46 - (y - 33) * 1.5) return "#3c3c64";
      if ((y === 21 || y === 22) && (x >= 12 && x <= 23 || x >= 37 && x <= 48)) return y === 21 ? "#c8c8f0" : "#6c6c9c";
      if ((y === 13 || y === 14) && x >= 24 && x <= 36) return y === 13 ? "#c8c8f0" : "#6c6c9c";
      if (hasard(x, y) < 0.025) return "#fcfcfc";
      return y < 15 ? "#100830" : y < 28 ? "#1c1050" : "#2c1868";
    };
  },
  rayman() {
    const chapeau = (cx, cy, r) => (x, y) => y <= cy && (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
    const grand = chapeau(16, 27, 10), petit = chapeau(31, 32, 6);
    const pois = dansCercles([[12, 22, 1.5], [19, 20, 1.5], [22, 25, 1.2], [29, 29, 1.2], [33, 30, 1]]);
    const prune = ellipse(46, 15, 5, 5.5);
    return (x, y) => {
      if (y >= 39) return hasard(x, 0) < 0.3 && y === 39 ? "#5cc85c" : "#2c8c3c";
      if (grand(x, y) || petit(x, y)) return pois(x, y) ? "#fcf0f8" : "#e83c7c";
      if (x >= 14 && x <= 18 && y > 27 || x >= 30 && x <= 32 && y > 32) return "#f8e0c0";
      if (prune(x, y)) return (x - 44) ** 2 + (y - 13) ** 2 <= 2 ? "#d8a8fc" : "#7c2cbc";
      if (x >= 46 && x <= 48 && y >= 7 && y <= 9) return "#5cc85c";
      if (hasard(x >> 2, y >> 2) < 0.12 && y > 8) return "#4c3494";
      return y < 20 ? "#2c1c6c" : "#3c2c84";
    };
  },
  chevalier() {
    const lune = dansCercles([[50, 8, 5]]);
    const rocher = ellipse(48, 38, 8, 5);
    return (x, y) => {
      if (x >= 47 && x <= 48 && y >= 16 && y <= 34) return y < 20 ? "#7c3c1c" : "#dce4f4"; // épée plantée
      if (y === 20 && x >= 44 && x <= 51) return "#d8a838";
      if (rocher(x, y)) return y < 36 ? "#8c8c9c" : "#5c5c6c";
      if (y >= 37) return "#2c4424";
      const tour = x >= 3 && x <= 9 && y >= 16 || x >= 28 && x <= 34 && y >= 14 || x >= 14 && x <= 23 && y >= 20 || x >= 3 && x <= 34 && y >= 26;
      const creneau = (x % 2 === 0) && (x >= 3 && x <= 9 && y === 15 || x >= 28 && x <= 34 && y === 13 || x >= 14 && x <= 23 && y === 19);
      if (tour || creneau) return (x === 6 || x === 31 || x === 18) && (y === 22 || y === 29) ? "#f8d060" : x % 9 === 0 || y === 26 ? "#262640" : "#34345a";
      if (lune(x, y)) return "#f8f0c8";
      if (hasard(x, y) < 0.03) return "#c8d0f8";
      return y < 22 ? "#080c24" : "#121c44";
    };
  },
  sf2() {
    return (x, y) => {
      if (y >= 33) return (y - 33) % 3 === 2 ? "#8c5424" : (x + (y - 33) * 7) % 13 === 0 ? "#8c5424" : "#c88848";
      if (y >= 28) return dansCercles(Array.from({ length: 16 }, (_, i) => [i * 4 + 1, 29, 2]))(x, y) || y >= 31 ? "#1c1024" : "#6c2c4c";
      const haut = 10 + Math.floor(hasard(x >> 3, 7) * 10);
      if (y > haut) return hasard(x, y) < 0.06 && x % 8 > 1 ? "#f8c858" : "#2c1c3c";
      return y < 6 ? "#3c1c5c" : y < 12 ? "#9c2c5c" : y < 18 ? "#e8584c" : "#f8984c";
    };
  },
};
const images = {};
export const illustration = (id) => (images[id] ??= pixels(L, H, DESSINS[id]()).url);
