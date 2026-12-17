// Vérifie le lobby : qui peut défier qui, et que les deux joueurs trouvent la même clé. node outils/test-lobby.mjs
import assert from "node:assert";

globalThis.location = { search: "?salon=test" }; // salle.js attend un navigateur
const { ouvrirLobby, PERIODE, PATIENCE } = await import("../jeux/deux/lobby.js");

let t = 0;
const bus = [];
const branches = [];
async function joueur(id, fiche) {
  const j = { id, fiche: fiche && { jeu: "Jeu", code: "a".repeat(24), mode: "combat", version: 2, libre: true, depart: false, ...fiche }, infos: [], match: null };
  j.lobby = await ouvrirLobby((recevoir) => {
    branches.push({ id, recevoir });
    return { id, connecte: () => true, envoyer: (m) => bus.push(JSON.stringify({ pseudo: id, ...m, id })) };
  }, { fiche: () => j.fiche, change() {}, info: (x) => j.infos.push(x), match(m) { j.match = m; j.fiche.libre = false; } }, () => t);
  return j;
}
const tous = [];
async function passer(ms) {
  for (const fin = t + ms; t < fin; t += 100) {
    tous.forEach((j) => j.lobby.battre());
    for (const m of bus.splice(0)) for (const b of branches) if (b.id !== JSON.parse(m).id) b.recevoir(JSON.parse(m));
    await new Promise((ok) => setTimeout(ok, 1)); // laisse la cryptographie finir
  }
}
const a = await joueur("ana"), b = await joueur("bob", {}), c = await joueur("cleo", { code: "b".repeat(24) }), d = await joueur("dan", { mode: "coop" });
tous.push(a, b, c, d);
await passer(PERIODE + 500);
assert.equal(a.lobby.joueurs().length, 3); // Ana regarde sans être vue
assert.equal(b.lobby.joueurs().length, 2);
assert(a.lobby.joueurs().every((j) => j.obstacle));

a.fiche = { ...b.fiche, depart: true };
a.lobby.annoncer();
await passer(500);
assert.deepEqual(b.lobby.joueurs().map((j) => [j.id, !j.obstacle]), [["ana", true], ["cleo", false], ["dan", false]]);
a.lobby.defier("cleo"); // pas le même jeu
assert.equal(a.lobby.envoye(), null);

// refus, puis défi oublié
a.lobby.defier("bob");
await passer(300);
assert.equal(b.lobby.recu().nom, "ana");
b.lobby.refuser();
await passer(300);
assert.match(a.infos.pop(), /ne peut pas/);
a.lobby.defier("bob");
await passer(300);
assert.equal(b.lobby.recu(), null); // refusé d'office pendant une minute
await passer(60000);
a.lobby.defier("bob");
await passer(PATIENCE + 500);
assert.match(a.infos.pop(), /pas répondu/);
assert.equal(b.lobby.recu(), null);

// défi accepté : même clé des deux côtés, un seul hôte (Ana, la seule à avoir un départ de match)
a.lobby.defier("bob");
await passer(300);
b.lobby.accepter();
await passer(500);
assert.match(a.match.cle, /^[\w-]{22}$/);
assert.equal(a.match.cle, b.match.cle);
assert.deepEqual([a.match.hote, b.match.hote], [true, false]);
d.fiche.mode = "combat";
d.lobby.annoncer();
a.lobby.annoncer();
await passer(1500);
assert.equal(d.lobby.joueurs().find((j) => j.id === "ana").obstacle, "en match");

// deux défis qui se croisent : un seul match
const cle = a.match.cle;
for (const j of [a, b]) { j.match = null; j.fiche.libre = true; j.fiche.depart = false; j.lobby.annoncer(); }
await passer(300);
a.lobby.defier("bob");
b.lobby.defier("ana");
await passer(500);
assert.equal(a.match.cle, b.match.cle);
assert.notEqual(a.match.cle, cle);
assert.notEqual(a.match.hote, b.match.hote);

// messages tordus, joueur qui sort, joueur qui disparaît
for (const m of [{ type: "ici" }, { type: "ici", code: "<b>", cle: 3 }, { type: "oui", pour: "ana", numero: {} }, { type: "defi", pour: "ana" }]) branches[0].recevoir({ id: "pirate", ...m });
assert(!a.lobby.joueurs().some((j) => j.id === "pirate"));
c.fiche = null; // sort du lobby
tous.splice(tous.indexOf(d), 1);
await passer(4 * PERIODE);
assert.deepEqual(a.lobby.joueurs().map((j) => j.id), ["bob"]);
console.log("ok");
