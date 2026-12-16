// Vérifie le programme de l'hôte en jouant à la fois la page du site et Dolphin.
// Lancer d'abord jeux/distance/SalleDeJeux-manette.bat, puis : node outils/test-pont.mjs
import assert from "node:assert/strict";
import dgram from "node:dgram";
import http from "node:http";
import { crc32 } from "node:zlib";
import { randomBytes } from "node:crypto";
import { encoder } from "../jeux/distance/manette.js";

// --- Faux Dolphin (mêmes paquets que DualShockUDPProto.h) ---
const dolphin = dgram.createSocket("udp4");
const recus = [];
dolphin.on("message", (m) => {
  const annonce = m.readUInt32LE(8);
  m.writeUInt32LE(0, 8);
  assert.equal(crc32(m), annonce, "CRC");
  assert.equal(m.toString("latin1", 0, 4), "DSUS");
  assert.equal(m.readUInt16LE(6), m.length - 16);
  recus.push(m);
});
function demander(type, contenu) {
  const m = Buffer.concat([Buffer.alloc(20), Buffer.from(contenu)]);
  m.write("DSUC", 0);
  m.writeUInt16LE(1001, 4);
  m.writeUInt16LE(m.length - 16, 6);
  m.writeUInt32LE(type, 16);
  m.writeUInt32LE(crc32(m), 8);
  dolphin.send(m, 26770, "127.0.0.1");
}
const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
const derniere = () => recus.filter((m) => m.readUInt32LE(16) === 0x100002).at(-1);

// --- Fausse page : WebSocket à la main, pour pouvoir choisir l'origine ---
const brancher = (origin) => new Promise((ok) => {
  const r = http.get("http://localhost:26771/", { headers: { Origin: origin, Connection: "Upgrade", Upgrade: "websocket", "Sec-WebSocket-Version": 13, "Sec-WebSocket-Key": randomBytes(16).toString("base64") } });
  r.on("upgrade", (_, prise) => ok(prise));
  r.on("response", (rep) => { rep.destroy(); ok(rep.statusCode); });
});
const envoyer = (prise, octets) => prise.write(Buffer.concat([Buffer.from([0x82, 0x80 | octets.byteLength, 0, 0, 0, 0]), Buffer.from(octets)])); // masque nul

demander(0x100001, [4, 0, 0, 0, 0, 1, 2, 3]);
await pause(200);
const ports = recus.filter((m) => m.readUInt32LE(16) === 0x100001);
assert.deepEqual(ports.map((m) => [m.length, m[20], m[21]]), [[32, 0, 2], [32, 1, 0], [32, 2, 0], [32, 3, 0]]);
demander(0x100002, [1, 0, 0, 0, 0, 0, 0, 0]);
await pause(200);
assert.equal(derniere().length, 100);
assert.deepEqual([...derniere().subarray(36, 56)], [0, 0, 0, 0, 128, 128, 128, 128, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);

assert.equal(await brancher("https://exemple.com"), 403, "un autre site est refusé");
const page = await brancher("https://gaherys.github.io");
let texte = "";
page.on("data", (d) => { texte += d.toString("latin1"); });
// A + X + droite + Guide, stick gauche en haut à droite, gâchette gauche à moitié
const etat = encoder(1, { boutons: 1 | 1 << 2 | 1 << 15 | 1 << 16, axes: [1, -1, 0, 0.5], gachettes: [0.5, 1] });
const avant = recus.length, t = performance.now();
envoyer(page, etat);
while (recus.length === avant || derniere()[49] === 0) await pause(0);
console.log(`page -> Dolphin : ${(performance.now() - t).toFixed(1)} ms`);
const p = derniere();
assert.equal(p[36], 0x20); // droite
assert.equal(p[37], 0x40 | 0x80); // croix + carré
assert.equal(p[38], 1); // PS
assert.deepEqual([...p.subarray(40, 44)], [255, 255, 128, 64]); // vers le haut = plus grand
assert.deepEqual([...p.subarray(44, 56)], [0, 0, 255, 0, 255, 255, 0, 0, 0, 0, 255, 128]); // gauche bas droite haut, carré croix rond triangle, R1 L1 R2 L2

await pause(1300); // la page se tait (et le programme donne son état une fois par seconde) : tout doit se relâcher
assert.deepEqual([...derniere().subarray(36, 42)], [0, 0, 0, 0, 128, 128]);
assert(texte.includes("dolphin"), "la page sait que Dolphin est branché");
envoyer(page, Buffer.alloc(5, 255)); // mauvaise taille : ignorée
await pause(150);
assert.equal(derniere()[37], 0);
page.destroy();
dolphin.close();
console.log("ok");
