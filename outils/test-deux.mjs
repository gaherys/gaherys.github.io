// Vérifie le jeu à deux : deux émulateurs reliés par un faux réseau (retard, gigue, pertes) doivent rester identiques.
// node outils/test-deux.mjs [coeur fichier]… ; par défaut les jeux de ref/ (PlayStation : le .cue, les .bin à côté)
import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ouvrir } from "../jeux/deux/moteur.js";
import { lireJeu } from "../jeux/deux/fichier.js";
import { nouvelEchange } from "../jeux/deux/ensemble.js";

const ICI = import.meta.url;
const essais = process.argv.length > 2 ? process.argv.slice(2) : ["nes", new URL("../ref/smb-test.nes", ICI), "megadrive", new URL("../ref/sonic-test.md", ICI)];

// hasard qui se répète, pour que le test donne toujours le même résultat
let graine = 1;
const hasard = () => ((graine = Math.imul(graine, 48271) >>> 0) % 10000) / 10000;

for (let k = 0; k < essais.length; k += 2) {
  const [coeur, fichier] = [essais[k], essais[k + 1]];
  const fabrique = (await import(`../vendor/${coeur}.js`)).default;
  const wasmBinary = fs.readFileSync(new URL(`../vendor/${coeur}.wasm`, ICI));
  const chemin = fichier instanceof URL ? fileURLToPath(fichier) : fichier;
  const choisis = coeur === "playstation" ? fs.readdirSync(path.dirname(chemin)).filter((f) => /\.(cue|bin)$/i.test(f)).map((f) => path.join(path.dirname(chemin), f)) : [chemin];
  const jeu = await lireJeu(await Promise.all(choisis.map(async (f) => new File([await fs.openAsBlob(f)], path.basename(f)))));
  const nouveau = () => ouvrir(fabrique, jeu, { wasmBinary });
  const [hote, invite] = [await nouveau(), await nouveau()];
  assert.equal(hote.empreinte, invite.empreinte);

  // l'hôte joue seul dix secondes, puis l'invité arrive et reçoit l'état
  const touches = (t, qui) => (Math.floor(t / 400) + qui) % 5 === 0 ? 1 << 3 : (hasard() < 0.5 ? 1 << 7 : 0) | (hasard() < 0.3 ? 1 << 0 : 0) | (hasard() < 0.2 ? 1 << 8 : 0);
  for (let i = 0; i < 600; i++) hote.avancer([touches(i * 16, 0), 0]);
  const debut = performance.now();
  const etat = await hote.sauver();
  const msEtat = performance.now() - debut;
  await invite.restaurer(etat);
  assert.equal(hote.somme(), invite.somme(), "l'invité doit voir la même image en arrivant");

  // une minute de jeu : 25 à 60 ms de trajet, 5 % de pertes, et une coupure d'une demi-seconde
  for (const recul of coeur === "playstation" ? [0] : [0, 6]) {
  let t = 0;
  const courrier = [];
  const poster = (vers) => (b) => { if (hasard() > 0.05 && !(t > 20000 && t < 20500)) courrier.push({ t: t + 25 + hasard() * 35, vers, b }); };
  const e = [nouvelEchange(poster(1), () => t), nouvelEchange(poster(0), () => t)];
  const jeux = [hote, invite];
  e.forEach((x, j) => x.commencer(1, 80, j === 0, recul));
  const horloge = [0, 130]; // l'invité démarre un peu après
  const images = [0, 0];
  const sommes = [new Map(), new Map()];
  let attentes = 0;
  for (; t < 60000; t += 4) {
    for (let i = courrier.length - 1; i >= 0; i--) if (courrier[i].t <= t) e[courrier[i].vers].recevoir(courrier.splice(i, 1)[0].b);
    for (const j of [0, 1]) {
      e[j].entretenir();
      if (t - horloge[j] > 250) horloge[j] = t;
      while (t - horloge[j] >= 1000 / 60) {
        const suite = e[j].avancer(touches(t, j), recul);
        if (!suite) { if (t > 2000) attentes++; break; }
        jeux[j].jouer(suite, j === 1, (n) => { if (n % 60 === 0) sommes[j].set(n, jeux[j].somme()); });
        images[j]++;
        horloge[j] += 1000 / 60 * e[j].rythme();
      }
    }
  }
  const communes = [...sommes[0].keys()].filter((n) => sommes[1].has(n) && n < Math.min(e[0].etat().sure, e[1].etat().sure));
  for (const n of communes) assert.equal(sommes[0].get(n), sommes[1].get(n), `image ${n} différente`);
  assert(new Set(communes.map((n) => sommes[0].get(n))).size > 10, "le jeu doit vraiment bouger");
  assert(images[0] > 3400, `trop lent : ${images[0]} images en une minute`);
  console.log(`${coeur} ${recul ? "rollback" : "attente"} ok : ${communes.length} contrôles identiques, ${images[0]} images/min, attente ${(attentes * 4 / 2 / 580).toFixed(1)} %, retard ${e[0].etat().retard} images, ${(e[0].etat().rejouees / images[0]).toFixed(2)} image rejouée par image`);
  await invite.restaurer(await hote.sauver()); // la manche suivante repart du même point
  }
  const avant = hote.somme();
  hote.recommencer();
  hote.avancer([0, 0]);
  assert.notEqual(hote.somme(), avant);
  console.log(`${coeur} : état complet ${(etat.length / 1024).toFixed(0)} Ko en ${msEtat.toFixed(0)} ms`);
}
