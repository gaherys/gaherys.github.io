// Vérifie la page Street Fighter II Turbo : le chemin automatique mène au choix des combattants, le même sur deux PC,
// puis un combat sur un faux réseau (retard, gigue, pertes) reste identique des deux côtés, avec et sans rollback.
// node outils/test-sf2.mjs "chemin/Street Fighter II Turbo (Europe).zip" (ou le .sfc)
import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { ouvrir } from "../jeux/deux/moteur.js";
import { lireJeu } from "../jeux/deux/fichier.js";
import { nouvelEchange } from "../jeux/deux/ensemble.js";
import { CODE, allerAuChoix } from "../jeux/sf2/jeu.js";

const ECRAN_CHOIX = 437052718; // somme de l'image du choix des combattants V.S. BATTLE (vérifiée à l'œil)

const fichier = process.argv[2];
assert(fichier, "donne le chemin du jeu");
const jeu = await lireJeu([new File([await fs.openAsBlob(fichier)], path.basename(fichier))]);
assert.equal(jeu.code, CODE, "ce n'est pas Street Fighter II Turbo (Europe)");
const fabrique = (await import("../vendor/snes.js")).default;
const wasmBinary = fs.readFileSync(new URL("../vendor/snes.wasm", import.meta.url));
const [hote, invite] = [await ouvrir(fabrique, jeu, { wasmBinary }), await ouvrir(fabrique, jeu, { wasmBinary })];

// l'invité a déjà joué un peu : le chemin doit repartir de l'allumage
for (let i = 0; i < 900; i++) invite.avancer([i & 8, 0]);
await allerAuChoix(hote);
await allerAuChoix(invite);
assert.equal(hote.somme(), invite.somme(), "les deux PC doivent arriver au même écran");
assert.equal(hote.somme(), ECRAN_CHOIX, "ce n'est pas le choix des combattants");
const depart = await hote.sauver();
console.log(`chemin ok : choix des combattants, départ ${(depart.length / 1024).toFixed(0)} Ko`);

// une minute de combat : 25 à 60 ms de trajet, 5 % de pertes, une coupure d'une demi-seconde
let graine = 1;
const hasard = () => ((graine = Math.imul(graine, 48271) >>> 0) % 10000) / 10000;
const COUPS = [1, 9, 10, 0, 8, 11]; // Y X L B A R : poings et pieds
const touches = () => (hasard() < 0.6 ? 1 << (4 + Math.floor(hasard() * 4)) : 0) | (hasard() < 0.2 ? 1 << COUPS[Math.floor(hasard() * 6)] : 0); // jamais Start (pause)
const prelude = (t) => (t >= 500 && t < 600 ? 1 : t >= 3500 && t < 3600 ? 1 << 3 : 0); // B : chacun prend son combattant ; Start : on valide l'écran suivant
for (const recul of [0, 6]) {
  await hote.restaurer(depart);
  await invite.restaurer(depart);
  let t = 0;
  const courrier = [];
  const poster = (vers) => (b) => { if (hasard() > 0.05 && !(t > 20000 && t < 20500)) courrier.push({ t: t + 25 + hasard() * 35, vers, b }); };
  const e = [nouvelEchange(poster(1), () => t), nouvelEchange(poster(0), () => t)];
  const jeux = [hote, invite];
  e.forEach((x, j) => x.commencer(1, 80, j === 0, recul));
  const horloge = [0, 130];
  const tenues = [0, 0]; // chacun garde ses touches un moment, comme un vrai joueur
  const sommes = [new Map(), new Map()];
  let images = 0;
  for (; t < 60000; t += 4) {
    for (let i = courrier.length - 1; i >= 0; i--) if (courrier[i].t <= t) e[courrier[i].vers].recevoir(courrier.splice(i, 1)[0].b);
    for (const j of [0, 1]) {
      e[j].entretenir();
      if (t % 100 === 0) tenues[j] = t < 4000 ? prelude(t) : touches();
      if (t - horloge[j] > 250) horloge[j] = t;
      while (t - horloge[j] >= 1000 / hote.ips) {
        const suite = e[j].avancer(tenues[j], recul);
        if (!suite) break;
        jeux[j].jouer(suite, j === 1, (n) => { if (n % 50 === 0) sommes[j].set(n, jeux[j].somme()); });
        if (j === 0) images++;
        horloge[j] += 1000 / hote.ips * e[j].rythme();
      }
    }
  }
  const communes = [...sommes[0].keys()].filter((n) => sommes[1].has(n) && n < Math.min(e[0].etat().sure, e[1].etat().sure));
  for (const n of communes) assert.equal(sommes[0].get(n), sommes[1].get(n), `image ${n} différente`);
  assert(new Set(communes.map((n) => sommes[0].get(n))).size > 40, "le combat doit vraiment bouger");
  assert(images > 2800, `trop lent : ${images} images en une minute`);
  if (recul) assert(e[0].etat().rejouees > 0, "le rollback doit avoir servi");
  console.log(`${recul ? "rollback" : "attente"} ok : ${communes.length} contrôles identiques, ${images} images/min, retard ${e[0].etat().retard} images, ${(e[0].etat().rejouees / images).toFixed(2)} image rejouée par image`);
}
