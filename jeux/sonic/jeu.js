// Sonic the Hedgehog (Mega Drive) : tout ce qui touche à l'émulateur et à la ROM, sans rien de la page.
// Adresses RAM : wiki Sonic Retro (SCHG RAM Editing) et TASVideos, vérifiées sur la ROM USA/Europe.

// Skins = la palette de Sonic (ligne 0) avec ses 4 bleus remplacés (couleurs Mega Drive 0BGR).
export const PERSOS = {
  sonic: { nom: "Sonic", bleus: [0x822, 0xa44, 0xc66, 0xe88] },
  knuckles: { nom: "Knuckles", bleus: [0x006, 0x226, 0x44a, 0x66e] },
  shadow: { nom: "Shadow", bleus: [0x000, 0x222, 0x444, 0x666] },
  super: { nom: "Super Sonic", bleus: [0x08a, 0x0ac, 0x2ce, 0x6ee] },
  amy: { nom: "Amy", bleus: [0x608, 0x82a, 0xa6c, 0xc8e] },
  manic: { nom: "Manic", bleus: [0x040, 0x262, 0x484, 0x6a6] },
  metal: { nom: "Metal Sonic", bleus: [0x622, 0x844, 0xa88, 0xccc] },
  fantome: { nom: "Fantôme", bleus: [0xaaa, 0xccc, 0xeee, 0xeee] },
};
const PALETTE_SONIC = [0x000, 0x000, 0x822, 0xa44, 0xc66, 0xe88, 0xeee, 0xaaa, 0x888, 0x444, 0x8ae, 0x46a, 0x00e, 0x008, 0x004, 0x0ee];

// Mémoire de travail 68000 vue par l'émulateur : octets échangés deux à deux.
export const octet = (ram, adresse) => ram[(adresse & 0xffff) ^ 1];
export const mot = (ram, adresse) => (octet(ram, adresse) << 8) | octet(ram, adresse + 1);
const ecrireOctet = (ram, adresse, v) => (ram[(adresse & 0xffff) ^ 1] = v);

function chercher(rom, motif, depuis = 0) {
  for (let i = depuis; i <= rom.length - motif.length; i++) {
    if (motif.every((v, k) => v === null || rom[i + k] === v)) return i;
  }
  return -1;
}
const long = (rom, i) => ((rom[i] << 24) | (rom[i + 1] << 16) | (rom[i + 2] << 8) | rom[i + 3]) >>> 0;
const mot16 = (rom, i) => (rom[i] << 8) | rom[i + 1];
const signe = (v) => (v > 127 ? v - 256 : v);

// null si ce n'est pas Sonic 1. On retrouve les dessins de Sonic en suivant le code du jeu :
//   move.l #Map_Sonic,obMap(a0) / move.w #$780,obGfx(a0)       → 21 7C aaaaaaaa 00 04 31 7C 07 80 00 02
//   cmp.b (v_sonframenum).w,d0 … lea (SonicDynPLC).l,a2         → B0 38 F7 66 … 45 F9 aaaaaaaa
//   lea (Art_Sonic).l,a1                                        → 43 F9 aaaaaaaa
export function lireRom(octets) {
  const rom = new Uint8Array(octets);
  if (rom.length < 0x200 || !String.fromCharCode(...rom.subarray(0x100, 0x110)).includes("SEGA")) return null;
  const iMap = chercher(rom, [0x21, 0x7c, null, null, null, null, 0x00, 0x04, 0x31, 0x7c, 0x07, 0x80, 0x00, 0x02]);
  const iCmp = chercher(rom, [0xb0, 0x38, 0xf7, 0x66]);
  const iPlc = iCmp < 0 ? -1 : chercher(rom, [0x45, 0xf9], iCmp);
  const iArt = iPlc < 0 ? -1 : chercher(rom, [0x43, 0xf9], iPlc);
  const iPal = chercher(rom, PALETTE_SONIC.flatMap((c) => [c >> 8, c & 0xff]));
  if (iMap < 0 || iArt < 0 || iPal < 0) return null;
  return { octets: rom, map: long(rom, iMap + 2), dplc: long(rom, iPlc + 2), art: long(rom, iArt + 2), palette: iPal };
}

// Copie de la ROM où la tenue de Sonic prend les couleurs du skin choisi.
export function recolorer(rom, perso) {
  const copie = rom.octets.slice();
  PERSOS[perso].bleus.forEach((c, k) => {
    copie[rom.palette + (2 + k) * 2] = c >> 8;
    copie[rom.palette + (2 + k) * 2 + 1] = c & 0xff;
  });
  // Le jeu vérifie au démarrage la somme de contrôle de l'en-tête (somme des mots après 0x200) : on la remet juste.
  let somme = 0;
  for (let i = 0x200; i + 1 < copie.length; i += 2) somme = (somme + mot16(copie, i)) & 0xffff;
  copie[0x18e] = somme >> 8;
  copie[0x18f] = somme & 0xff;
  return copie;
}

export function couleursDe(perso) {
  const bleus = PERSOS[perso]?.bleus ?? PERSOS.sonic.bleus;
  return PALETTE_SONIC.map((c, i) => {
    const v = i >= 2 && i <= 5 ? bleus[i - 2] : c;
    const canal = (decalage) => ((v >> decalage) & 0xe) * 17; // comme l'émulateur : 0xE → 0xEE
    return `rgb(${canal(0)},${canal(4)},${canal(8)})`;
  });
}

// À appeler à chaque image : jamais moins de 3 vies.
export function viesInfinies(ram) {
  if (octet(ram, 0xfff600) === 0x0c && octet(ram, 0xfffe12) < 3) {
    ecrireOctet(ram, 0xfffe12, 3);
    ecrireOctet(ram, 0xfffe1c, 1); // demande au jeu de réafficher le compteur
  }
}

export const camera = (ram) => ({ x: mot(ram, 0xfff700), y: mot(ram, 0xfff704) });

const ecrireMot = (ram, adresse, v) => {
  ecrireOctet(ram, adresse, (v >> 8) & 0xff);
  ecrireOctet(ram, adresse + 1, v & 0xff);
};

// Spin dash, absent de Sonic 1 : ajouté comme dans Sonic 2, mais géré entre deux images (la ROM n'est pas touchée).
// Accroupi + saut : Sonic se met en boule sur place ; chaque saut charge ; lâcher bas le lance.
// Objet Sonic ($D000) : $08 x, $0A sous-pixel x, $0C y, $10 vitesse x, $14 vitesse au sol, $16/$17 taille,
// $1C animation (2 boule, 8 accroupi), $22 statut (bit 0 vers la gauche, 1 en l'air, 2 en boule), $24 état (2 = jouable).
const SAUT = 0x70; // A, B ou C
const BAS = 0x02;
export const nouveauSpinDash = () => ({ actif: false, revs: 0, x: 0, xSub: 0, sautAvant: false });

// Avant l'image : renvoie les boutons à donner au jeu (on lui cache le saut qui lance ou charge le spin dash).
export function spinDash(sd, ram, boutons) {
  const saut = (boutons & SAUT) !== 0;
  const nouveauSaut = saut && !sd.sautAvant;
  sd.sautAvant = saut;
  const jouable = octet(ram, 0xfff600) === 0x0c && octet(ram, 0xffd024) === 2 && !(octet(ram, 0xffd022) & 2);
  if (!sd.actif) {
    if (!(jouable && nouveauSaut && boutons & BAS && octet(ram, 0xffd01c) === 8)) return boutons;
    // en boule sur place (comme la roulade du jeu : statut boule, taille réduite, 5 pixels plus bas)
    sd.actif = true;
    sd.revs = 0;
    sd.x = mot(ram, 0xffd008);
    sd.xSub = mot(ram, 0xffd00a);
    ecrireOctet(ram, 0xffd022, octet(ram, 0xffd022) | 4);
    ecrireOctet(ram, 0xffd016, 0x0e);
    ecrireOctet(ram, 0xffd017, 0x07);
    ecrireOctet(ram, 0xffd01c, 2);
    ecrireMot(ram, 0xffd00c, mot(ram, 0xffd00c) + 5);
    ecrireOctet(ram, 0xfff00b, 0xbe); // bruit de roulade
    tenirSpinDash(sd, ram); // une boule à l'arrêt complet se redresse : petite vitesse dès maintenant
    return 0;
  }
  if (!jouable) {
    sd.actif = false;
    return boutons;
  }
  if (nouveauSaut) {
    sd.revs = Math.min(sd.revs + 0x200, 0x800);
    ecrireOctet(ram, 0xfff00b, 0xbe);
  }
  if (!(boutons & BAS)) {
    // lancement : vitesse de Sonic 2 ($800 à $C00 selon la charge), dans le sens où il regarde
    sd.actif = false;
    const vitesse = 0x800 + (sd.revs >> 8) * 0x80;
    const v = octet(ram, 0xffd022) & 1 ? -vitesse : vitesse;
    ecrireMot(ram, 0xffd014, v & 0xffff);
    ecrireMot(ram, 0xffd010, v & 0xffff);
    ecrireOctet(ram, 0xfff00b, 0xbe);
  }
  return 0;
}

// Après l'image : pendant la charge, Sonic reste en boule à sa place (une petite vitesse l'empêche de se redresser).
export function tenirSpinDash(sd, ram) {
  if (!sd.actif) return;
  sd.revs -= sd.revs >> 5; // la charge retombe doucement, comme dans Sonic 2
  ecrireMot(ram, 0xffd008, sd.x);
  ecrireMot(ram, 0xffd00a, sd.xSub);
  ecrireMot(ram, 0xffd010, 0);
  ecrireMot(ram, 0xffd014, octet(ram, 0xffd022) & 1 ? 0xfff0 : 0x0010);
}

// Ordre réel des niveaux : les numéros de zone en mémoire ne suivent pas l'ordre du jeu,
// et Scrap Brain 3 est rangé en « Labyrinth 4 ».
export const PARCOURS = ["0-0", "0-1", "0-2", "2-0", "2-1", "2-2", "4-0", "4-1", "4-2", "1-0", "1-1", "1-2", "3-0", "3-1", "3-2", "5-0", "5-1", "1-3", "5-2"];
export const NOMS_NIVEAUX = ["Green Hill", "Marble", "Spring Yard", "Labyrinth", "Star Light", "Scrap Brain"]
  .flatMap((z) => [1, 2, 3].map((a) => `${z} ${a}`))
  .concat("Final Zone");

// La course : chrono et morts, du Start sur l'écran titre jusqu'à la cinématique de fin.
export const nouvelleCourse = () => ({ enCours: false, images: 0, morts: 0, fini: null, vies: 0, modeAvant: 0, niveau: null });
export function suivreCourse(course, ram, imagesParSeconde) {
  const mode = octet(ram, 0xfff600); // $04 écran titre, $08 démo, $0C/$8C niveau, $10 étape spéciale, $18 fin
  const enNiveau = (mode & 0x7f) === 0x0c;
  if (enNiveau && course.modeAvant === 0x04 && course.fini === null) Object.assign(course, { enCours: true, images: 0, morts: 0 });
  if (course.enCours && course.fini === null) {
    course.images++;
    if (enNiveau && (course.modeAvant & 0x7f) === 0x0c && octet(ram, 0xfffe12) === course.vies - 1) course.morts++;
    if (mode === 0x18) course.fini = course.images / imagesParSeconde;
  }
  const n = PARCOURS.indexOf(niveauActuel(ram));
  if (n >= 0) course.niveau = n;
  course.modeAvant = mode;
  viesInfinies(ram);
  course.vies = octet(ram, 0xfffe12);
}

// Zone en cours ("zone-acte"), y compris pendant le panneau de titre ($8C) ; null hors des niveaux.
export const niveauActuel = (ram) =>
  (octet(ram, 0xfff600) & 0x7f) === 0x0c ? `${octet(ram, 0xfffe10)}-${octet(ram, 0xfffe11)}` : null;

// Ce que les autres joueurs ont besoin de savoir pour dessiner notre Sonic.
export function lireEtat(ram) {
  if (octet(ram, 0xfff600) !== 0x0c) return { zone: null }; // pas en train de jouer un niveau
  return {
    zone: `${octet(ram, 0xfffe10)}-${octet(ram, 0xfffe11)}`,
    x: mot(ram, 0xffd008),
    y: mot(ram, 0xffd00c),
    f: octet(ram, 0xffd01a), // image d'animation
    r: octet(ram, 0xffd001) & 3, // retourné horizontalement / verticalement
  };
}

// Dessine l'image d'animation `f` de Sonic, centrée en (x, y) à l'écran, comme le ferait la console :
// les « DPLC » disent quelles tuiles de Art_Sonic charger, les « mappings » comment les assembler.
// `f` et `r` viennent du réseau : tout est borné.
export function dessinerSonic(ctx, rom, f, r, x, y, couleurs) {
  const o = rom.octets;
  f &= 0x7f;
  const tuiles = [];
  let q = rom.dplc + mot16(o, rom.dplc + f * 2);
  for (let n = o[q++]; n > 0 && q + 1 < o.length; n--, q += 2) {
    const w = mot16(o, q);
    for (let k = 0; k <= w >> 12; k++) tuiles.push((w & 0x7ff) + k);
  }
  let p = rom.map + mot16(o, rom.map + f * 2);
  for (let n = Math.min(o[p++], 32); n > 0 && p + 4 < o.length; n--, p += 5) {
    const taille = o[p + 1];
    const mot0 = mot16(o, p + 2);
    const larg = ((taille >> 2) & 3) + 1;
    const haut = (taille & 3) + 1;
    let px = signe(o[p + 4]);
    let py = signe(o[p]);
    let hf = (mot0 >> 11) & 1;
    let vf = (mot0 >> 12) & 1;
    if (r & 1) { px = -px - larg * 8; hf ^= 1; }
    if (r & 2) { py = -py - haut * 8; vf ^= 1; }
    for (let c = 0; c < larg; c++) {
      for (let l = 0; l < haut; l++) {
        const t = tuiles[(mot0 & 0x7ff) + c * haut + l];
        if (t === undefined) continue;
        const ox = x + px + (hf ? larg - 1 - c : c) * 8;
        const oy = y + py + (vf ? haut - 1 - l : l) * 8;
        dessinerTuile(ctx, o, rom.art + t * 32, ox, oy, hf, vf, couleurs);
      }
    }
  }
}

function dessinerTuile(ctx, o, debut, x, y, hf, vf, couleurs) {
  if (x < -8 || x > 320 || y < -8 || y > 240) return;
  for (let ly = 0; ly < 8; ly++) {
    for (let lx = 0; lx < 8; lx++) {
      const sx = hf ? 7 - lx : lx;
      const sy = vf ? 7 - ly : ly;
      const b = o[debut + sy * 4 + (sx >> 1)];
      const c = sx & 1 ? b & 0xf : b >> 4;
      if (c) {
        ctx.fillStyle = couleurs[c];
        ctx.fillRect(x + lx, y + ly, 1, 1);
      }
    }
  }
}
