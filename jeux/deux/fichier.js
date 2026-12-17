// Ouvre le fichier du jeu, même rangé dans un .zip, et le remet au propre pour que deux copies identiques se reconnaissent.
// Les disques PlayStation (.cue + .bin, ou un seul .bin) sont lus en entier en mémoire.
import { consoleDe } from "./touches.js?v=2";

const CARTOUCHE_MAX = 8 * 1024 * 1024; // au-delà, un .bin est un disque
const resume = async (octets) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", octets))].slice(0, 12).map((o) => o.toString(16).padStart(2, "0")).join("");

const extension = (nom) => nom.split(".").pop().toLowerCase();

async function dezipper(octets) {
  const v = new DataView(octets.buffer, octets.byteOffset, octets.length);
  let fin = octets.length - 22;
  while (fin >= 0 && v.getUint32(fin, true) !== 0x06054b50) fin--;
  if (fin < 0) throw new Error("ce .zip est abîmé");
  let p = v.getUint32(fin + 16, true);
  for (let n = v.getUint16(fin + 10, true); n > 0; n--) {
    const longueur = v.getUint16(p + 28, true);
    const nom = new TextDecoder().decode(octets.subarray(p + 46, p + 46 + longueur));
    if (consoleDe(extension(nom))) {
      const local = v.getUint32(p + 42, true);
      const debut = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
      const contenu = octets.subarray(debut, debut + v.getUint32(p + 20, true));
      const methode = v.getUint16(p + 10, true);
      if (methode !== 0 && methode !== 8) throw new Error("ce .zip utilise un format rare : dézippe-le d'abord");
      const clair = methode === 0 ? contenu.slice()
        : new Uint8Array(await new Response(new Blob([contenu]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
      return { nom: nom.split("/").pop(), octets: clair };
    }
    p += 46 + longueur + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  throw new Error("pas de jeu NES, Super Nintendo ou Mega Drive dans ce .zip (un jeu PlayStation doit être dézippé)");
}

async function lireDisque(fichiers, fCue) {
  const nomSeul = (n) => n.split(/[\\/]/).pop().toLowerCase();
  const cue = fCue ? await fCue.text() : `FILE "${fichiers[0].name}" BINARY\n  TRACK 01 MODE2/2352\n    INDEX 01 00:00:00\n`;
  const noms = [...cue.matchAll(/^\s*FILE\s+"([^"]+)"/gim)].map((m) => nomSeul(m[1]));
  if (!noms.length) throw new Error("ce .cue est vide");
  const pistes = [];
  for (const n of noms) {
    const f = fichiers.find((x) => nomSeul(x.name) === n);
    if (!f) throw new Error(`il manque « ${n} » : sélectionne le .cue et tous ses .bin en même temps`);
    pistes.push({ nom: f.name, octets: new Uint8Array(await f.arrayBuffer()) });
  }
  const codes = [];
  for (const p of pistes) codes.push(await resume(p.octets));
  return {
    nom: (fCue ?? fichiers[0]).name.replace(/\.\w+$/, "").slice(0, 80), ext: "cue", cue, pistes,
    code: pistes.length === 1 ? codes[0] : await resume(new TextEncoder().encode(codes.join())),
  };
}

// fichiers : ce que l'utilisateur a choisi. → { nom, ext, code } avec `octets` (cartouche) ou `cue` et `pistes` (disque) ;
// `code` est le même pour deux copies du même jeu
export async function lireJeu(fichiers) {
  const fCue = fichiers.find((f) => extension(f.name) === "cue");
  if (fCue || (extension(fichiers[0].name) === "bin" && fichiers[0].size > CARTOUCHE_MAX)) return lireDisque(fichiers, fCue);
  if (fichiers.length > 1) throw new Error("choisis un seul jeu");
  let nom = fichiers[0].name;
  let octets = new Uint8Array(await fichiers[0].arrayBuffer());
  if (extension(nom) === "zip") ({ nom, octets } = await dezipper(octets));
  const ext = extension(nom);
  const console_ = consoleDe(ext);
  if (!console_) throw new Error("choisis un jeu NES, Super Nintendo, Mega Drive ou PlayStation (.cue et .bin)");
  if (octets.length > CARTOUCHE_MAX || octets.length < 8192) throw new Error("ce fichier n'a pas la taille d'un jeu de ces consoles");
  if (console_ === "snes" && octets.length % 1024 === 512) octets = octets.slice(512); // en-tête de vieux copieur
  return { nom: nom.replace(/\.\w+$/, "").slice(0, 80), ext, octets, code: await resume(octets) };
}
