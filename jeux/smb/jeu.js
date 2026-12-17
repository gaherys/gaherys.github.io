// Super Mario Bros : tout ce qui touche à l'émulateur, sans rien de la page.
// Adresses RAM tirées du désassemblage de SMB1 (les mêmes en version US et européenne).

export const PERSOS = {
  mario: { nom: "Mario", couleurs: [0x16, 0x27, 0x18] },
  luigi: { nom: "Luigi", couleurs: [0x30, 0x27, 0x19] },
  wario: { nom: "Wario", couleurs: [0x28, 0x27, 0x14] },
  waluigi: { nom: "Waluigi", couleurs: [0x13, 0x27, 0x03] },
  peach: { nom: "Peach", couleurs: [0x25, 0x37, 0x28] },
  schtroumpf: { nom: "Schtroumpf", couleurs: [0x30, 0x21, 0x30] },
  hulk: { nom: "Hulk", couleurs: [0x13, 0x2a, 0x1a] },
  zombie: { nom: "Zombie", couleurs: [0x00, 0x3a, 0x0f] },
  dore: { nom: "Mario en or", couleurs: [0x28, 0x38, 0x17] },
  gameboy: { nom: "Game Boy", couleurs: [0x0a, 0x3a, 0x1a] },
  negatif: { nom: "Négatif", couleurs: [0x2c, 0x12, 0x31] },
  soleil: { nom: "Coup de soleil", couleurs: [0x16, 0x26, 0x06] },
  fantome: { nom: "Fantôme", couleurs: [0x30, 0x30, 0x10] },
  ninja: { nom: "Ninja", couleurs: [0x0f, 0x27, 0x0f] }, // tout noir : quasi invisible sous terre, c'est le but
};
// Couleurs NES : [casquette + salopette, peau, cheveux + chemise + chaussures]
const COULEURS_FEU = [0x37, 0x27, 0x16];
const TABLE_COULEURS = [0x22, 0x16, 0x27, 0x18, 0x22, 0x30, 0x27, 0x19]; // Mario puis Luigi, dans la ROM
// Début de chaque monde dans la table des 36 zones de la ROM (qui suit juste après) ;
// les mondes 1, 2, 4 et 7 ont 5 zones : la petite scène du tuyau avant le niveau 2.
const DEBUT_MONDES = [0x00, 0x05, 0x0a, 0x0e, 0x13, 0x17, 0x1b, 0x20];

function chercher(octets, motif) {
  for (let i = 0; i <= octets.length - motif.length; i++) {
    if (motif.every((v, k) => octets[i + k] === v)) return i;
  }
  return -1;
}

// null si ce n'est pas une ROM de Super Mario Bros.
export function lireRom(donnees, nomFichier = "") {
  const octets = new Uint8Array(donnees);
  if (String.fromCharCode(...octets.subarray(0, 4)) !== "NES\x1a") return null;
  const table = chercher(octets, TABLE_COULEURS);
  if (table < 0) return null;
  const nes2 = (octets[7] & 0x0c) === 0x08;
  const pal = nes2 ? (octets[12] & 3) === 1 : (octets[9] & 1) === 1 || /europe|\(e\)/i.test(nomFichier);
  const z = chercher(octets, [...DEBUT_MONDES, 0x25, 0x29]); // null si absente (ROM modifiée) : pas de téléportation
  const zones = z < 0 ? null : octets.subarray(z + DEBUT_MONDES.length, z + DEBUT_MONDES.length + 36);
  return { octets, table, pal, chr: octets.subarray(16 + octets[4] * 16384), zones };
}

// Envoie le joueur au début d'un niveau (0 = 1-1 … 31 = 8-4) : le jeu recharge la zone
// et affiche « WORLD x-y » comme d'habitude. À faire seulement quand le joueur est en contrôle.
export function teleporter(ram, rom, niveau) {
  const monde = niveau >> 2;
  const n = niveau & 3;
  const debut = DEBUT_MONDES[monde];
  const intro = (DEBUT_MONDES[monde + 1] ?? 36) - debut === 5;
  const zone = n + (intro && n >= 2 ? 1 : 0); // x-2 = la scène du tuyau, qui mène au niveau
  ram[0x75f] = monde;
  ram[0x75c] = n;
  ram[0x760] = zone;
  ram[0x750] = rom.zones[debut + zone]; // pointeur de zone
  ram[0x75b] = 0; // départ au début du niveau, pas au milieu
  ram[0x752] = 0; // entrée normale
  ram[0x757] = 1; // TIME du niveau remis à neuf
  ram[0x769] = 0; // afficher l'écran « WORLD x-y »
  ram[0x772] = 0; // tâche 0 : charger la zone
}

// Copie de la ROM où la tenue de Mario prend les couleurs du perso choisi.
export function recolorer(rom, perso) {
  const copie = rom.octets.slice();
  copie.set(PERSOS[perso].couleurs, rom.table + 1);
  return copie;
}

// Sur NES, le TIME perd 1 unité toutes les 0,4 s (20 images PAL, 24 NTSC), réglé par `lda #n / sta $0787`.
// Ici 1 unité = 1 seconde réelle : n = images par seconde. La vitesse du jeu ne change pas.
export function tempsEnSecondes(octets, pal) {
  for (let i = 0; i < octets.length - 4; i++) {
    if (octets[i] === 0xa9 && octets[i + 2] === 0x8d && octets[i + 3] === 0x87 && octets[i + 4] === 0x07) {
      octets[i + 1] = pal ? 50 : 60;
    }
  }
  return octets;
}

// jsnes n'émule que la NES américaine. La NES européenne a 312 lignes par image (50 Hz)
// et un processeur un peu plus lent (3,2 points d'écran par cycle au lieu de 3).
export function passerEnPal(nes) {
  nes.pal = true;
  const ppu = Object.getPrototypeOf(nes.ppu);
  if (!ppu.finLigneNtsc) {
    ppu.finLigneNtsc = ppu.endScanline;
    ppu.endScanline = function () {
      // ligne 10 = en plein vblank : on la rejoue 50 fois pour passer de 262 à 312 lignes
      if (this.nes.pal && this.scanline === 10 && (this.lignesPal | 0) < 50) {
        this.lignesPal = (this.lignesPal | 0) + 1;
        this.regsToAddress();
        this.cntsToAddress();
        return;
      }
      if (this.scanline === 10) this.lignesPal = 0;
      this.finLigneNtsc();
    };
    ppu.pointsNtsc = ppu.advanceDots;
    ppu.advanceDots = function (points) {
      if (this.nes.pal && points === 3 && (this.cyclePal = ((this.cyclePal | 0) + 1) % 5) === 0) points = 4;
      this.pointsNtsc(points);
    };
  }
  // le son doit suivre l'horloge PAL (1,662607 MHz) pour que la musique ne sonne pas faux
  nes.papu.sampleTimerMax = Math.floor((1024 * 1662607) / nes.opts.sampleRate);
}

// À appeler à chaque image : remet les vies à 3 dès qu'il en manque.
export function viesInfinies(ram) {
  if (ram[0x770] === 1 && ram[0x75a] < 2) ram[0x75a] = 2;
}

export function cameraX(ram) {
  return ram[0x71a] * 256 + ram[0x71c];
}

// Le joueur a la main (pas en pause, ni en train de mourir, rapetisser, entrer dans un tuyau…)
// et ne clignote pas après un coup : il peut toucher les autres et être touché.
const solide = (ram) => ram[0x0e] === 8 && ram[0x79e] === 0 && ram[0x776] === 0;
// Boule de feu i (0 ou 1) : [x dans le niveau, y, tuile, attributs], comme les sprites
const boule = (ram, i) => [ram[0x74 + i] * 256 + ram[0x8d + i], ram[0xd5 + i] + 1, ram[0x201 + ram[0x6f1 + i]], ram[0x202 + ram[0x6f1 + i]]];

// Ce que les autres joueurs ont besoin de savoir pour dessiner notre perso (et le heurter).
export function lireEtat(ram) {
  if (ram[0x770] !== 1 || ram[0x772] !== 3) return { zone: null }; // menu, écran de niveau…
  const camX = cameraX(ram);
  const debut = 0x200 + ram[0x6e4];
  const spr = [];
  for (let a = debut; a < debut + 32; a += 4) {
    // 0xFC = tuile vide (haut du petit Mario) : inutile à envoyer
    if (ram[a] < 0xef && ram[a + 1] !== 0xfc) spr.push([camX + ram[a + 3], ram[a] + 1, ram[a + 1], ram[a + 2]]);
  }
  return {
    zone: `${ram[0x75f] + 1}-${ram[0x75c] + 1}-${ram[0x750]}`,
    feu: ram[0x756] === 2,
    solide: solide(ram),
    spr,
    boules: [0, 1].filter((i) => ram[0x24 + i] === 1).map((i) => boule(ram, i)), // 1 = lancée ; 0x80 et plus = explose
  };
}

// Rectangle couvert par des sprites 8×8 (en pixels du niveau), décalé de dx, dy ; null s'il n'y en a pas.
// `spr` peut venir du réseau : chaque valeur est bornée.
export function boite(spr, dx = 0, dy = 0) {
  const s = Array.isArray(spr) ? spr.slice(0, 8).filter(Array.isArray) : [];
  if (!s.length) return null;
  const xs = s.map((v) => (v[0] | 0) + dx);
  const ys = s.map((v) => (v[1] | 0) + dy);
  return { x0: Math.min(...xs), x1: Math.max(...xs) + 8, y0: Math.min(...ys), y1: Math.max(...ys) + 8 };
}
const chevauche = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
const signe = (v) => (v << 24) >> 24;

// Contact entre notre perso (`etat` = lireEtat(ram)) et celui d'un pote tel qu'on le voit (`lui` : sa boîte, ou null).
// Chaque jeu ne décide que pour son perso : on rebondit (comme sur un Goomba) ou on est repoussé.
// `aGauche` départage deux persos presque l'un dans l'autre, pareil des deux côtés (sinon le retard du réseau
// fait que chacun voit l'autre derrière lui, et ils partent ensemble du même côté).
// Renvoie true si le pote prend un coup (on lui tombe sur la tête, on a l'étoile, ou une de nos boules de feu
// le touche) : c'est son jeu qui l'appliquera.
export function heurter(ram, etat, lui, aGauche) {
  if (!lui) return false;
  let coup = false;
  for (const i of [0, 1]) {
    if (ram[0x24 + i] === 1 && chevauche(boite([boule(ram, i)]), lui)) {
      ram[0x24 + i] = 0x80; // la boule explose, comme sur un ennemi
      coup = true;
    }
  }
  const moi = solide(ram) && boite(etat.spr);
  if (!moi || !chevauche(moi, lui)) return coup;
  if (ram[0x79f]) return true; // étoile : lui est touché, pas nous
  if (moi.y1 - lui.y0 <= (lui.y1 - lui.y0) / 2) { // nos pieds dans le haut de sa boîte
    if (signe(ram[0x9f]) <= 0) return coup; // on monte : rien
    ram[0x9f] = 0xfc; // rebond, comme le jeu après un Goomba écrasé
    ram[0xff] = 0x04; // et son bruit
    return true;
  }
  if (lui.y1 - moi.y0 <= (moi.y1 - moi.y0) / 2) return coup; // c'est lui qui nous tombe dessus : son jeu décide
  const ecart = moi.x0 + moi.x1 - lui.x0 - lui.x1;
  const cote = Math.abs(ecart) < 8 ? (aGauche ? -1 : 1) : Math.sign(ecart);
  if (cote * signe(ram[0x57]) < 0x18) ram[0x57] = (cote * 0x18) & 0xff; // vitesse de marche, en s'éloignant
  return coup;
}

// Un pote nous a touchés : comme un ennemi (InjurePlayer du désassemblage), grand ou en feu → petit
// avec le clignotement d'invincibilité, petit → mort. `couleurs` : la tenue normale du perso.
// false si on ne pouvait pas être touché (étoile, clignotement, pas en jeu…).
export function blesser(ram, couleurs) {
  if (ram[0x770] !== 1 || !solide(ram) || ram[0x79f]) return false;
  if (ram[0x756]) {
    if (ram[0x756] === 2) { // fin de la fleur : remettre la tenue normale, par le tampon que le jeu envoie à l'écran
      const o = ram[0x300];
      [0x3f, 0x11, 3, ...couleurs, 0].forEach((v, k) => (ram[0x301 + o + k] = v));
      ram[0x300] = o + 6;
    }
    ram[0x756] = 0; // petit (la taille change pendant l'animation)
    ram[0x79e] = 8; // invincible un moment
    ram[0xff] = 0x10; // bruit du coup
    ram[0x0e] = 0x0a; // animation : rapetisser en clignotant
  } else {
    ram[0x57] = 0;
    ram[0xfc] = 1; // musique de la mort
    ram[0x9f] = 0xfc; // petit saut
    ram[0x0e] = 0x0b; // animation de la mort
  }
  ram[0x1d] = 1;
  ram[0x747] = 0xff; // le jeu se fige le temps de l'animation
  ram[0x775] = 0;
  return true;
}

export function couleursDe(etat, palette) {
  const indices = etat.feu ? COULEURS_FEU : (PERSOS[etat.perso]?.couleurs ?? PERSOS.mario.couleurs);
  return indices.map((i) => {
    const v = palette[i] ?? 0; // jsnes range ses couleurs en 0xBBGGRR
    return `rgb(${v & 255},${(v >> 8) & 255},${(v >> 16) & 255})`;
  });
}

// Dessine des sprites 8×8 de la ROM. `spr` vient du réseau : chaque valeur est bornée.
export function dessinerSprites(ctx, chr, couleurs, spr, decalageX, decalageY = 0) {
  for (const s of Array.isArray(spr) ? spr.slice(0, 8) : []) {
    const [wx, wy, tuile, attr] = Array.isArray(s) ? s.map((v) => v | 0) : [];
    const x = wx - decalageX;
    const y = wy + decalageY;
    if (x < -8 || x > 256) continue;
    const base = (tuile & 0xff) * 16;
    for (let py = 0; py < 8; py++) {
      const ly = attr & 0x80 ? 7 - py : py;
      for (let px = 0; px < 8; px++) {
        const lx = attr & 0x40 ? px : 7 - px;
        const c = ((chr[base + ly] >> lx) & 1) | (((chr[base + ly + 8] >> lx) & 1) << 1);
        if (c) {
          ctx.fillStyle = couleurs[c - 1];
          ctx.fillRect(x + px, y + py, 1, 1);
        }
      }
    }
  }
}

// Grand Mario debout (tuiles 0 à 7), pour les vignettes de choix du perso.
export const MARIO_DEBOUT = [0, 1, 2, 3, 4, 5, 6, 7].map((t) => [(t % 2) * 8, (t >> 1) * 8, t, 0]);
