// Vérifie la manette et le chiffrement du jeu à distance : node outils/test-distance.mjs
import assert from "node:assert";

// salle.js (importé par liaison.js) attend un navigateur
globalThis.location = { search: "?salon=test" };
const { lire, encoder, decoder } = await import("../jeux/distance/manette.js");
const { coffre, nouvelleCle, cleValide } = await import("../jeux/distance/liaison.js");

const pad = { buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === 0 || i === 16, value: i === 6 ? 0.5 : 0 })), axes: [0.05, -1, 1, 0.5] };
const m = decoder(encoder(70000, lire(pad, new Set(["KeyC", "KeyG"]))));
assert.equal(m.numero, 70000);
assert.equal(m.boutons, 1 | 1 << 1 | 1 << 7 | 1 << 16); // A, B (clavier), RT (clavier), Guide
assert.deepEqual(m.axes.map((a) => +a.toFixed(1)), [0, -1, 1, 0.5]); // le petit jeu du stick au repos est ignoré
assert.deepEqual(m.gachettes.map((g) => +g.toFixed(1)), [0.5, 1]);
assert.equal(decoder(new ArrayBuffer(5)), null);
assert.equal(decoder("texte"), null);

const cle = nouvelleCle();
assert(cleValide(cle) && !cleValide("") && !cleValide(cle + "x"));
const c = await coffre(cle);
const ferme = await c.fermer({ type: "offre", sdp: "é".repeat(9000) });
assert.equal((await c.ouvrir(ferme)).sdp.length, 9000);
assert(!JSON.stringify(ferme).includes("offre"));
assert.equal(await (await coffre(nouvelleCle())).ouvrir(ferme), null); // mauvaise clé
assert.equal(await c.ouvrir({ type: "offre" }), null); // message en clair d'un inconnu
console.log("ok");
