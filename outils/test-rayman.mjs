// Vérifie sans navigateur : le disque démarre, une partie se sauvegarde, notre dessin de Rayman est identique à l'écran du jeu,
// couleurs, vies infinies, course. Usage : node outils/test-rayman.mjs "dossier/de/Rayman (Europe)" (2 min environ)
import { readFileSync, readdirSync, openSync, fstatSync, readSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
import Psx from "../vendor/psx.js";
import { monterDisque } from "../commun/psx.js";
import { A, enRgba, lireEtat, dessinerJoueur, teinteDe, recolorerMoi, nouvelleCourse, suivreCourse, etapeDe, ETAPES, PERSOS } from "../jeux/rayman/jeu.js";

// Étapes : les niveaux bonus comptent pour l'étape d'où l'on vient
assert.equal(etapeDe(1, 4), 0);
assert.equal(etapeDe(1, 5), 1);
assert.equal(etapeDe(1, 18), 2, "bonus des marais de l'oubli");
assert.equal(etapeDe(6, 4), ETAPES.length - 1);
// Couleurs : la peau et les gants ne changent jamais, la tunique change pour tous les persos sauf le classique
for (const p of Object.keys(PERSOS)) {
  const t = teinteDe(p);
  for (const c of [0x7fff, 23 | 15 << 5 | 10 << 10, 24 | 27 << 5 | 30 << 10]) assert.equal(t(c), c, `${p} : peau et gants`);
  assert.equal(t(17 | 3 << 5 | 15 << 10) === (17 | 3 << 5 | 15 << 10), p === "rayman", `${p} : tunique`);
}

const dossier = process.argv[2];
const noms = readdirSync(dossier);
const fichiers = noms.filter((n) => /\.bin$/i.test(n)).map((nom) => {
  const f = openSync(join(dossier, nom), "r");
  return { nom, taille: fstatSync(f).size, lire: (vue, position) => readSync(f, vue, 0, vue.length, position) };
});
const g = await Psx({ printErr() {} });
assert.ok(g._demarrer(monterDisque(g, readFileSync(join(dossier, noms.find((n) => /\.cue$/i.test(n))), "utf8"), fichiers), 1), "disque accepté");
const v = new DataView(g.HEAPU8.buffer, g._adr_ram(), 0x200000);
const vram = new Uint16Array(g.HEAPU8.buffer, g._adr_vram(), 1024 * 512);
const perso = teinteDe("foret");
const course = nouvelleCourse();
const passe = []; // l'écran montre la mémoire d'il y a 2 images
function images(n, boutons = 0) {
  g._mettre_manette(0, boutons);
  for (let i = 0; i < n; i++) {
    recolorerMoi(v, vram, perso);
    g._image_suivante();
    suivreCourse(course, v);
    passe.unshift({ e: lireEtat(v), x: v.getInt16(A.camX, true), y: v.getInt16(A.camY, true) });
    passe.length = Math.min(passe.length, 3);
  }
}
const appui = (bouton, attente) => { images(7, bouton); images(attente); };
const X = 1, START = 8, BAS = 32, DROITE = 128;

// Menus : français, vidéos passées, nouvelle partie « AAA » sur la carte mémoire, premier niveau
images(1700); appui(BAS, 75); appui(X, 300);
for (let k = 0; k < 3; k++) appui(START, 300);
appui(X, 400); appui(X, 600);
for (let k = 0; k < 10; k++) appui(X, 350);
assert.equal(lireEtat(v).m, 1, "monde 1");
assert.equal(lireEtat(v).n, 1, "niveau 1");
const carte = Buffer.from(g.HEAPU8.buffer, g._adr_carte(), 0x20000);
assert.ok(carte.includes("BESLES-00049"), "partie sauvegardée sur la carte mémoire");

// Dessin : mêmes couleurs que l'écran, avec le perso vert
images(70, DROITE); images(40);
const L = g._largeur(), H = g._hauteur();
const ecran = new Uint32Array(g.HEAPU8.buffer, g._adr_pixels(), L * H);
const nous = new Uint32Array(L * H);
const { e, x, y } = passe.at(-1);
dessinerJoueur(nous, L, H, v, vram, e, x, y, (c) => enRgba(perso(c)));
const proche = (a, b) => [0, 8, 16].every((d) => Math.abs((a >> d & 255) - (b >> d & 255)) < 10);
let total = 0, pareil = 0;
nous.forEach((c, i) => { if (c) { total++; if (proche(c, ecran[i])) pareil++; } });
console.log(`Rayman animation ${e.a}, image ${e.i} : ${pareil}/${total} pixels identiques à l'écran du jeu`);
assert.ok(total > 500 && pareil / total > 0.95, "dessin fidèle");

// Mort : on marche jusqu'à tomber à l'eau ; une mort comptée, aucune vie perdue
const vies = v.getInt16(A.vies, true);
for (let k = 0; k < 40 && !course.morts; k++) images(50, DROITE);
images(200);
assert.equal(course.morts, 1, "mort comptée une fois");
assert.equal(v.getInt16(A.vies, true), vies, "vies infinies");
assert.equal(course.etape, 0);
assert.equal(course.fini, null);

// Fin du jeu, puis redémarrage : la sauvegarde reste
v.setUint8(A.gagne, 1); images(1); v.setUint8(A.gagne, 0);
assert.ok(course.fini > 0, "victoire vue");
g._recommencer(); images(300);
assert.ok(carte.includes("BESLES-00049"), "la carte mémoire survit au redémarrage");
assert.equal(lireEtat(v).m, 0, "retour au début du jeu");
console.log("Tout est bon.");
