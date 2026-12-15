// Rayman (PlayStation, version européenne SLES-00049) : lecture de la mémoire du jeu et dessin des autres joueurs.
// Adresses et structures : github.com/RayCarrot/rayman-ps1-modding (MIT). Le dessin reprend display2(), la routine du jeu.

export const A = { // adresses en mémoire, moins 0x80000000
  ray: 0x1f8e50, // Rayman
  rms: 0x1f8ee0, // en mini, le jeu y range le grand Rayman
  objets: 0x1d6fc0, idMini: 0x1f71c0, idPoing: 0x1f69c8, poing: 0x1d8008,
  pouvoirs: 0x1f5f70, monde: 0x1fd360, niveau: 0x1fc730, camX: 0x1fb170, camY: 0x1fb178,
  mondeChoisi: 0x1e6a30, chargement: 0x1fc6b0, // sur la carte du monde, mondeChoisi = 0
  vies: 0x1e4230, gagne: 0x1f5f38, cages: 0x1fadf0, carte: 0x1c281c,
};

const ptr = (v, a) => v.getUint32(a, true) & 0x1fffff;
const s16 = (v, a) => v.getInt16(a, true);
const mini = (v) => v.getUint8(A.pouvoirs + 1) >> 1 & 1;

// Dans un niveau (ni menu, ni carte du monde, ni chargement) ?
export const enJeu = (v) => s16(v, A.mondeChoisi) > 0 && s16(v, A.chargement) === 0 && s16(v, A.monde) > 0;

// Objet du jeu (structure Obj) : position, animation, image et côté
const objet = (v, o) => [s16(v, o + 0x1c), s16(v, o + 0x1e), v.getUint8(o + 0x54), v.getUint8(o + 0x55), v.getUint32(o + 0x6c, true) >> 14 & 1];

// Tout ce qu'il faut pour dessiner le joueur chez l'autre (m = 0 hors d'un niveau). v : DataView sur les 2 Mo de mémoire.
export function lireEtat(v) {
  const [x, y, a, i, g] = objet(v, A.ray);
  const e = { m: enJeu(v) ? s16(v, A.monde) : 0, n: s16(v, A.niveau), x, y, a, i, g, p: mini(v) };
  if (v.getUint8(A.poing + 14)) e.q = objet(v, ptr(v, A.objets) + s16(v, A.idPoing) * 0x70); // poing lancé
  return e;
}

// Dessine un objet animé du jeu dans `dest` (Uint32 RGBA, L x H), avec les images de la mémoire vidéo (Uint16, 1024 par ligne).
// source : objet dont on prend les images ; anims : celui dont on prend les animations.
function dessiner(dest, L, H, v, vram, source, anims, [x, y, a, i, g], petit, couleur) {
  const anim = ptr(v, anims + 4) + a * 12;
  const n = v.getUint16(anim + 8, true) & 0x3fff;
  if (n > 64 || i >= v.getUint16(anim + 10, true)) return; // état incohérent venu du réseau
  const couches = ptr(v, anim) + i * n * 4;
  const bx = v.getUint8(source + 0x52), by = v.getUint8(source + 0x53);
  const reduire = (d) => petit ? Math.trunc(d / 2) : d; // en mini, seuls les écarts entre les morceaux rétrécissent
  for (let c = 0; c < n; c++) {
    const o = couches + c * 4;
    const s = ptr(v, source) + v.getUint8(o + 3) * 20;
    if (!v.getUint8(o + 3) || !v.getUint8(s + 4)) continue;
    const l = v.getUint8(s + 5), h = v.getUint8(s + 6);
    const c0 = v.getUint16(s + 12, true), clut = c0 === PALETTE_MOI ? PALETTE_JEU : c0; // repart des couleurs d'origine
    const page = v.getUint16(s + 14, true), u0 = v.getUint8(s + 16), v0 = v.getUint8(s + 17);
    const dx = v.getUint8(o + 1);
    const decale = petit && c === 5 && a >= 14 && a <= 16 ? -16 : 0; // exception du jeu
    const gauche = x + bx + reduire((g ? 2 * bx - dx - l + decale : dx) - bx);
    const haut = y + by + reduire(v.getUint8(o + 2) - by);
    const miroir = !!v.getUint8(o) !== !!g;
    const px = (page & 15) * 64, py = (page >> 4 & 1) * 256, huit = page >> 7 & 1;
    const pal = (clut >> 6) * 1024 + (clut & 63) * 16;
    for (let j = 0; j < h; j++) {
      const Y = haut + j;
      if (Y < 0 || Y >= H) continue;
      const ligne = (py + (v0 + j & 255)) * 1024 + px;
      for (let k = 0; k < l; k++) {
        const X = gauche + (miroir ? l - 1 - k : k);
        if (X < 0 || X >= L) continue;
        const u = u0 + k & 255;
        const t = huit ? vram[ligne + (u >> 1)] >> (u & 1) * 8 & 255 : vram[ligne + (u >> 2)] >> (u & 3) * 4 & 15;
        const teinte = vram[pal + t];
        if (teinte) dest[Y * L + X] = couleur(teinte);
      }
    }
  }
}

// Dessine le joueur dans l'état e, vu par une caméra en camX, camY.
export function dessinerJoueur(dest, L, H, v, vram, e, camX, camY, couleur = enRgba) {
  const niveau = ptr(v, A.objets), id = s16(v, A.idMini);
  let source = A.ray;
  if (e.p && !mini(v)) { if (id < 0) return; source = niveau + id * 0x70; }
  else if (!e.p && mini(v)) source = A.rms;
  dessiner(dest, L, H, v, vram, source, A.ray, [e.x - camX, e.y - camY, e.a, e.i, e.g], e.p, couleur);
  if (e.q) { const o = niveau + s16(v, A.idPoing) * 0x70; dessiner(dest, L, H, v, vram, o, o, [e.q[0] - camX, e.q[1] - camY, e.q[2], e.q[3], e.q[4]], 0, couleur); }
}

// Couleur PlayStation (15 bits) → RGBA
export const enRgba = (c) => {
  const r = c & 31, v = c >> 5 & 31, b = c >> 10 & 31;
  return (0xff000000 | (b << 3 | b >> 2) << 16 | (v << 3 | v >> 2) << 8 | (r << 3 | r >> 2)) >>> 0;
};

// --- Couleurs des joueurs : on change la teinte de la tunique, du foulard et des cheveux, rien d'autre ---
// [teinte 0-360, saturation x, luminosité x]
export const PERSOS = {
  rayman: { nom: "Classique" },
  foret: { nom: "Forêt", tunique: [130, 1, 1], foulard: [35, 1, 1.1], cheveux: [18, 1, 0.8] },
  ocean: { nom: "Océan", tunique: [215, 1.2, 1.2], foulard: [50, 0.9, 1.15], cheveux: [185, 0.7, 1] },
  braise: { nom: "Braise", tunique: [8, 1.3, 1], foulard: [44, 1, 1.2], cheveux: [4, 1.1, 0.85] },
  neon: { nom: "Néon", tunique: [178, 1.3, 1.25], foulard: [312, 0.9, 1.2], cheveux: [300, 0.6, 1.05] },
  nuit: { nom: "Nuit", tunique: [235, 0.5, 0.65], foulard: [275, 0.8, 1], cheveux: [220, 0.2, 1] },
};
const ZONES = { // couleurs d'origine de chaque partie : teinte min et max, saturation min
  tunique: [290, 345, 0.4], foulard: [345, 12, 0.75], cheveux: [29, 52, 0.5],
};
const PALETTE_JEU = 31408; // palette de Rayman dans la mémoire vidéo (ligne 490)
const PALETTE_MOI = 31344; // ligne 489 : libre dans les 70 niveaux du jeu, on y met la palette recolorée

// Couleur PlayStation → couleur PlayStation du perso
export function teinteDe(perso) {
  const p = PERSOS[perso] ?? PERSOS.rayman;
  const deja = new Map();
  return (c) => {
    if (!p.tunique || !c) return c;
    if (!deja.has(c)) deja.set(c, teinter(c, p));
    return deja.get(c);
  };
}
function teinter(c, p) {
  const [r, g, b] = [c & 31, c >> 5 & 31, c >> 10 & 31].map((x) => x / 31);
  const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  if (!d) return c;
  const h = (max === r ? (g - b) / d + 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4) % 6 * 60;
  const partie = Object.keys(ZONES).find((k) => {
    const [de, a, sat] = ZONES[k];
    return d / max >= sat && (de < a ? h >= de && h < a : h >= de || h < a);
  });
  if (!partie) return c;
  const [teinte, ks, kl] = p[partie];
  const v = Math.min(1, max * kl), s = Math.min(1, d / max * ks);
  const canal = (n) => { const k = (n + teinte / 60) % 6; return Math.round((v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 31); };
  return c & 0x8000 | canal(1) << 10 | canal(3) << 5 | canal(5);
}
export const couleurCss = (c) => `rgb(${[c & 31, c >> 5 & 31, c >> 10 & 31].map((x) => x << 3 | x >> 2)})`;

// Recolore le Rayman du joueur dans son propre jeu : ses images pointent vers notre palette, refaite à chaque image
// (le jeu recharge tout à chaque niveau). Les autres objets, qui partagent la palette d'origine, ne changent pas.
export function recolorerMoi(v, vram, teinte) {
  if (!enJeu(v)) return;
  const sprites = ptr(v, A.ray), n = v.getUint16(A.ray + 0x30, true);
  if (n > 512) return;
  for (let k = 0; k < 256; k++) vram[489 * 1024 + 768 + k] = teinte(vram[490 * 1024 + 768 + k]);
  for (let k = 0; k < n; k++) if (v.getUint16(sprites + k * 20 + 12, true) === PALETTE_JEU) v.setUint16(sprites + k * 20 + 12, PALETTE_MOI, true);
}

// --- La course ---
export const ETAPES = [ // ordre du jeu : monde, premier niveau, nom affiché par le jeu
  [1, 1, "La forêt primordiale"], [1, 5, "Le lagon de l'angoisse"], [1, 9, "Les marais de l'oubli"], [1, 12, "L'antre de Moskito"],
  [2, 1, "La butte aux bongos"], [2, 7, "Allegro presto"], [2, 12, "Gongs célestes"], [2, 14, "Le charivari de Mr Sax"],
  [3, 1, "Le ravin du crépuscule"], [3, 3, "Le chaos du cauchemar"], [3, 6, "Les cimes de Mr Stone"],
  [4, 1, "La crique aux crayons"], [4, 5, "Panique aux punaises"], [4, 8, "Le cratère de Space Mama"],
  [5, 1, "Le palais de cristal"], [5, 3, "Mangez chez Joe"], [5, 9, "Les stalactites de Skops"],
  [6, 1, "Le défi de Mr Dark"],
];
const BONUS = { 1: { 18: 11, 19: 12, 20: 4, 21: 2 }, 2: { 17: 4, 18: 9 }, 3: { 12: 4, 13: 9 }, 4: { 12: 3, 13: 9 }, 5: { 12: 2 } }; // niveau bonus → niveau d'où l'on vient

export function etapeDe(monde, niveau) {
  const n = BONUS[monde]?.[niveau] ?? niveau;
  return ETAPES.findLastIndex(([m, premier]) => m === monde && premier <= n);
}

export const nouvelleCourse = () => ({ enCours: false, images: 0, morts: 0, cages: 0, etape: null, avance: 0, fini: null, vies: null });

// À appeler après chaque image : chrono, morts, avancée, et vies infinies.
export function suivreCourse(c, v) {
  const joue = enJeu(v);
  if (joue) c.enCours = true; // le chrono part au premier niveau
  if (c.enCours && c.fini === null) c.images++;
  if (!joue) { c.vies = null; return; }
  const etape = etapeDe(s16(v, A.monde), s16(v, A.niveau));
  if (etape >= 0) c.etape = etape;
  c.cages = v.getUint8(A.cages);
  c.avance = ETAPES.findLastIndex((_, k) => k === 0 || v.getUint8(A.carte + k * 20 + 8) & 1); // dernière étape ouverte sur la carte
  if (v.getUint8(A.gagne) && c.fini === null) c.fini = c.images / 50;
  const vies = s16(v, A.vies);
  if (c.vies !== null && vies === c.vies - 1) {
    if (c.fini === null) c.morts++;
    v.setInt16(A.vies, c.vies, true);
  } else c.vies = vies;
}
