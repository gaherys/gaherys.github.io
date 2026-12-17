// Vérifie sans navigateur : timing PAL, adresses RAM, vies infinies, collisions entre joueurs.
// Usage : node outils/test-smb.mjs "chemin/vers/Super Mario Bros.nes"
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { lireRom, recolorer, tempsEnSecondes, passerEnPal, viesInfinies, lireEtat, PERSOS, boite, heurter, blesser } from "../jeux/smb/jeu.js";

const jsnes = createRequire(import.meta.url)("../vendor/jsnes.min.js");
const chemin = process.argv[2];
const rom = lireRom(readFileSync(chemin), chemin);
assert.ok(rom, "ROM reconnue comme Super Mario Bros");
console.log("PAL :", rom.pal);

let echantillons = 0;
const nes = new jsnes.NES({ onAudioSample: () => echantillons++, sampleRate: 48000 });
nes.loadROM(tempsEnSecondes(recolorer(rom, "wario"), rom.pal));
if (rom.pal) passerEnPal(nes);
let ram = nes.cpu.mem;
const B = jsnes.Controller;

const images = (n, f = () => {}) => { for (let i = 0; i < n; i++) { nes.frame(); viesInfinies(ram); f(i); } };

images(10);
echantillons = 0;
images(50);
const parImage = echantillons / 50;
console.log("échantillons son par image :", parImage, "(attendu", 48000 / (rom.pal ? 50 : 60.1) | 0, ")");
assert.ok(Math.abs(parImage - 48000 / (rom.pal ? 50.007 : 60.098)) < 3, "cadence audio cohérente");

// Écran titre → Start
images(60);
nes.buttonDown(1, B.BUTTON_START); images(5); nes.buttonUp(1, B.BUTTON_START);
const taches = new Set();
images(250, () => taches.add(`${ram[0x770]}/${ram[0x772]}`));
console.log("OperMode/tâche vus pendant l'intro :", [...taches].join(" "));
assert.equal(ram[0x770], 1, "en partie");
assert.equal(ram[0x772], 3, "boucle de jeu active");
const enJeu = structuredClone(nes.toJSON()); // pour les collisions, à la fin
console.log("motifs sprites en", nes.ppu.f_spPatternTable ? "$1000" : "$0000");

// TIME : 1 unité par seconde réelle
const temps = () => ram[0x7f8] * 100 + ram[0x7f9] * 10 + ram[0x7fa];
let t0 = temps(), k = 0;
while (temps() === t0) { images(1); k++; }
t0 = temps(); k = 0;
while (temps() === t0) { images(1); k++; }
console.log("images par unité de TIME :", k);
assert.equal(k, rom.pal ? 50 : 60, "le TIME suit les secondes réelles");

// Courir à droite pendant 3 s
const x0 = ram[0x6d] * 256 + ram[0x86];
nes.buttonDown(1, B.BUTTON_RIGHT); nes.buttonDown(1, B.BUTTON_B);
images(150);
const x1 = ram[0x6d] * 256 + ram[0x86];
const etat = lireEtat(ram);
console.log("x joueur", x0, "→", x1, "| état :", JSON.stringify(etat));
assert.ok(x1 > x0 + 100, "Mario avance");
assert.equal(etat.zone.slice(0, 3), "1-1");
assert.ok(etat.spr.length >= 4, "sprites du joueur trouvés");
const camX = ram[0x71a] * 256 + ram[0x71c];
assert.ok(Math.abs(etat.spr[0][0] - x1) < 16, "sprites à la position du joueur");
console.log("caméra", camX, "| couleurs sprite 0 en PPU :", [1, 2, 3].map((i) => nes.ppu.vramMem[0x3f10 + i].toString(16)), "attendu wario", PERSOS.wario.couleurs.map((c) => c.toString(16)));

// Mourir plusieurs fois : la partie ne doit jamais finir
let viesMin = 9;
images(50 * 60, () => { viesMin = Math.min(viesMin, ram[0x75a]); });
console.log("vies minimum vues :", viesMin, "| OperMode final :", ram[0x770], "| zone", lireEtat(ram).zone);
assert.notEqual(ram[0x770], 3, "pas de game over");
console.log("palette jsnes, couleur 0x16 =", nes.ppu.palTable.curTable[0x16].toString(16));

// Collisions entre joueurs : le pote est une boîte posée près de Mario, comme son fantôme
const revenir = () => { nes.fromJSON(structuredClone(enJeu)); ram = nes.cpu.mem; };
const s8 = (v) => (v << 24) >> 24;
const moi = () => boite(lireEtat(ram).spr);
const contre = (pote, aGauche = false) => heurter(ram, lireEtat(ram), pote, aGauche);
const decale = (b, dx, dy = 0) => ({ x0: b.x0 + dx, x1: b.x1 + dx, y0: b.y0 + dy, y1: b.y1 + dy });
revenir();
nes.buttonUp(1, B.BUTTON_RIGHT); nes.buttonUp(1, B.BUTTON_B);
images(3);
let m = moi();
let pote = decale(m, 10);
assert.equal(contre(pote), false, "se bousculer ne blesse pas");
assert.ok(s8(ram[0x57]) < 0, "un pote à droite repousse à gauche");
images(12, () => contre(pote));
assert.ok(moi().x1 <= pote.x0 + 2, `Mario s'écarte du pote (${moi().x1} / ${pote.x0})`);
contre(moi(), true);
assert.ok(s8(ram[0x57]) < 0, "l'un dans l'autre : aGauche part à gauche");
contre(moi(), false);
assert.ok(s8(ram[0x57]) > 0, "et l'autre à droite");
// Mario tombe, les pieds dans le haut du pote : il rebondit et le pote prend un coup
ram[0x57] = 0; ram[0x1d] = 2; ram[0x9f] = 3;
m = moi();
pote = { x0: m.x0 + 4, x1: m.x1 + 4, y0: m.y1 - 4, y1: m.y1 + 12 };
assert.equal(contre(pote), true, "écrasé");
assert.equal(ram[0x9f], 0xfc, "rebond");
const yAvant = moi().y0;
images(6);
assert.ok(moi().y0 < yAvant - 6, "Mario remonte après l'écrasement");
// le pote nous tombe dessus : notre jeu ne fait rien, c'est le sien qui décide
images(60);
m = moi();
ram[0x57] = 0;
assert.equal(contre({ x0: m.x0 + 3, x1: m.x1 + 3, y0: m.y0 - 12, y1: m.y0 + 4 }), false);
assert.equal(ram[0x57], 0, "pas de bousculade sous un pote qui tombe");
// étoile : le pote est touché, nous pas repoussés
ram[0x79f] = 0x20;
assert.equal(contre(moi()), true, "l'étoile blesse");
ram[0x79f] = 0;
// Blessé par un pote : en feu → petit (tenue normale, clignotement, invincible un moment) → mort
ram[0x756] = 2; ram[0x754] = 0;
images(3);
assert.equal(blesser(ram, PERSOS.wario.couleurs), true);
images(40);
const tenue = [0x3f11, 0x3f12, 0x3f13].map((a) => nes.ppu.vramMem[a]);
console.log("blessé : taille", ram[0x754], "statut", ram[0x756], "invincible", ram[0x79e], "tenue", tenue.map((c) => c.toString(16)));
assert.equal(ram[0x754], 1, "devenu petit");
assert.deepEqual(tenue, PERSOS.wario.couleurs, "tenue normale remise");
assert.equal(blesser(ram, PERSOS.wario.couleurs), false, "invincible juste après");
let attente = 0;
while (ram[0x79e] && attente++ < 400) images(1);
assert.equal(blesser(ram, PERSOS.wario.couleurs), true, "touchable de nouveau");
images(2);
assert.equal(ram[0x0e], 0x0b, "petit et touché : mort");
// Boule de feu : elle explose sur le pote et le blesse
revenir();
ram[0x756] = 2; ram[0x754] = 0;
nes.buttonUp(1, B.BUTTON_B); images(3);
nes.buttonDown(1, B.BUTTON_B); images(4); nes.buttonUp(1, B.BUTTON_B);
const feu = lireEtat(ram).boules;
assert.equal(feu.length, 1, "une boule de feu lancée");
assert.equal(contre(decale(boite(feu), 4, 0)), true, "la boule touche le pote");
assert.ok(ram[0x24] & 0x80, "et explose");
console.log("collisions OK");
console.log("OK");
