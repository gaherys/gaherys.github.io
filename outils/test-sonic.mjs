// Vérifie sans navigateur : dessins de Sonic retrouvés dans la ROM, dessin identique à celui de la console,
// skin, vies infinies. Usage : node outils/test-sonic.mjs "chemin/vers/Sonic The Hedgehog.md"
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { lireRom, recolorer, couleursDe, viesInfinies, lireEtat, camera, dessinerSonic, octet, mot, nouvelleCourse, suivreCourse, NOMS_NIVEAUX, PARCOURS, nouveauSpinDash, spinDash, tenirSpinDash } from "../jeux/sonic/jeu.js";

const Genplus = createRequire(import.meta.url)("../vendor/genplus.js");
const rom = lireRom(readFileSync(process.argv[2]));
assert.ok(rom, "ROM reconnue comme Sonic 1");
console.log("dessins :", { map: rom.map.toString(16), dplc: rom.dplc.toString(16), art: rom.art.toString(16), palette: rom.palette.toString(16) });

const g = await Genplus({});
const octets = recolorer(rom, "knuckles");
g.HEAPU8.set(octets, g._preparer_rom(octets.length));
g._demarrer();
const ram = () => new Uint8Array(g.HEAPU8.buffer, g._memoire_68k(), 0x10000);
const images = (n, boutons = 0) => {
  g._manette_1(boutons);
  for (let i = 0; i < n; i++) { g._image_suivante(); g._son_suivant(); viesInfinies(ram()); }
  g._manette_1(0);
};
images(300); images(6, 0x80); images(200); images(6, 0x80); images(400);
assert.equal(lireEtat(ram()).zone, "0-0", "Green Hill acte 1");
images(90, 0x08); // à droite
images(180); // le laisser s'arrêter : l'écran a une image de retard sur la mémoire, à l'arrêt c'est égal

// Skin : la palette en mémoire porte les couleurs de Knuckles
const bleus = [0, 1, 2, 3].map((k) => mot(ram(), 0xfffb04 + k * 2));
assert.deepEqual(bleus, [0x006, 0x226, 0x44a, 0x66e], "palette Knuckles en mémoire");

// Dessin : mêmes pixels que l'émulateur, là où notre Sonic est opaque
const e = lireEtat(ram());
const cam = camera(ram());
const nous = new Map();
const ctx = { fillStyle: "", fillRect(x, y) { nous.set(y * 320 + x, this.fillStyle); } };
dessinerSonic(ctx, rom, e.f, e.r, e.x - cam.x, e.y - cam.y, couleursDe("knuckles"));
const L = g._largeur_ligne();
const ecran = new Uint32Array(g.HEAPU8.buffer, g._pixels(), L * 240);
let pareil = 0;
for (const [i, rgb] of nous) {
  const [r, v, b] = rgb.match(/\d+/g).map(Number);
  const p = ecran[Math.floor(i / 320) * L + (i % 320)];
  if (((p >> 16) & 255) === r && ((p >> 8) & 255) === v && (p & 255) === b) pareil++;
}
console.log(`Sonic image ${e.f} en (${e.x - cam.x}, ${e.y - cam.y}) : ${pareil}/${nous.size} pixels identiques à l'écran de la console`);
assert.ok(nous.size > 150 && pareil / nous.size > 0.9, "dessin fidèle");

// Tous les mouvements de Sonic 1 (pas de spin dash : il n'existe qu'à partir de Sonic 2).
// Animation $D01C : 2/3 roulé, 7 regarde en haut, 8 baissé ; statut $D022 : bit 1 en l'air, bit 2 en boule.
const anim = () => octet(ram(), 0xffd01c);
const statut = () => octet(ram(), 0xffd022);
const mouvements = {};
images(30, 0x01); mouvements.regarderEnHaut = anim() === 7; images(30);
images(30, 0x02); mouvements.seBaisser = anim() === 8; images(30);
for (const [nom, bouton] of [["sauterA", 0x40], ["sauterB", 0x10], ["sauterC", 0x20]]) {
  images(4, bouton);
  mouvements[nom] = (statut() & 2) !== 0;
  images(90);
}
images(60, 0x08); images(4, 0x02); // courir, lâcher la direction et appuyer sur bas : roulade (Sonic 1 la refuse si on tient encore gauche/droite)
mouvements.roulade = (statut() & 4) !== 0 && (anim() === 2 || anim() === 3);
images(120);
console.log("mouvements :", mouvements);
assert.ok(Object.values(mouvements).every(Boolean), "tous les mouvements marchent");

// Vies infinies
const r = ram();
r[0xfe12 ^ 1] = 1;
viesInfinies(r);
assert.equal(octet(r, 0xfffe12), 3, "vies remises à 3");

// Course : départ au Start de l'écran titre, morts comptées, Reset de la console
assert.equal(PARCOURS.length, NOMS_NIVEAUX.length, "19 niveaux nommés");
const course = nouvelleCourse();
const jouer = (n, boutons = 0) => {
  g._manette_1(boutons);
  for (let i = 0; i < n; i++) { g._image_suivante(); g._son_suivant(); suivreCourse(course, ram(), 60); }
  g._manette_1(0);
};
g._recommencer();
jouer(30);
assert.equal(octet(ram(), 0xfff600), 0x00, "Reset : retour au logo SEGA");
jouer(300); jouer(6, 0x80); jouer(200); jouer(6, 0x80); jouer(400);
assert.ok(course.enCours && course.niveau === 0, "chrono lancé en Green Hill 1");
let x0 = mot(ram(), 0xffd008);
jouer(400, 0x08); // foncer à droite : le premier Motobug finit par nous avoir
console.log("course :", { morts: course.morts, chrono: (course.images / 60).toFixed(1) + " s", niveau: NOMS_NIVEAUX[course.niveau], vies: octet(ram(), 0xfffe12), x: `${x0} → ${mot(ram(), 0xffd008)}` });
assert.ok(course.morts >= 1, "mort comptée");
assert.equal(octet(ram(), 0xfffe12), 3, "toujours 3 vies");

// Spin dash : accroupi + saut = boule sur place, deux recharges, lâcher bas = départ en trombe
const sd = nouveauSpinDash();
const jouerSD = (n, b = 0) => {
  for (let i = 0; i < n; i++) { g._manette_1(spinDash(sd, ram(), b)); g._image_suivante(); g._son_suivant(); tenirSpinDash(sd, ram()); suivreCourse(course, ram(), 60); }
  g._manette_1(0);
};
jouerSD(300); // retour en jeu après la mort, Sonic à l'arrêt
jouerSD(20, 0x02);
const xDepart = mot(ram(), 0xffd008);
jouerSD(2, 0x02 | 0x20);
const charge = { actif: sd.actif, enBoule: (octet(ram(), 0xffd022) & 4) !== 0, enLair: (octet(ram(), 0xffd022) & 2) !== 0 };
jouerSD(3, 0x02); jouerSD(2, 0x22); jouerSD(3, 0x02); jouerSD(2, 0x22); jouerSD(20, 0x02);
const surPlace = mot(ram(), 0xffd008) === xDepart && (octet(ram(), 0xffd022) & 4) !== 0;
jouerSD(1);
jouerSD(30);
const parcouru = mot(ram(), 0xffd008) - xDepart;
console.log("spin dash :", { ...charge, surPlace, parcouru: `${parcouru} px en 30 images` });
assert.ok(charge.actif && charge.enBoule && !charge.enLair, "accroupi + saut : en boule, sans sauter");
assert.ok(surPlace, "reste en boule sur place pendant la charge");
assert.ok(parcouru > 150, "part en trombe au lâcher");
console.log("OK");
