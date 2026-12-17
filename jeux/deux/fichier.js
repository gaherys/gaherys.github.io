// Ouvre le fichier du jeu, même rangé dans un .zip, et le remet au propre pour que deux copies identiques se reconnaissent.
import { consoleDe } from "./touches.js?v=1";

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
  throw new Error("pas de jeu NES, Super Nintendo ou Mega Drive dans ce .zip");
}

// → { nom, ext, octets, code } ; `code` est le même pour deux copies du même jeu
export async function lireJeu(nomFichier, brut) {
  let nom = nomFichier;
  let octets = brut;
  if (extension(nom) === "zip") ({ nom, octets } = await dezipper(octets));
  const ext = extension(nom);
  const console_ = consoleDe(ext);
  if (!console_) throw new Error("choisis un jeu NES, Super Nintendo ou Mega Drive");
  if (octets.length > 8 * 1024 * 1024 || octets.length < 8192) throw new Error("ce fichier n'a pas la taille d'un jeu de ces consoles");
  if (console_ === "snes" && octets.length % 1024 === 512) octets = octets.slice(512); // en-tête de vieux copieur
  const code = [...new Uint8Array(await crypto.subtle.digest("SHA-256", octets))].slice(0, 12).map((o) => o.toString(16).padStart(2, "0")).join("");
  return { nom: nom.replace(/\.\w+$/, "").slice(0, 80), ext, octets, code };
}
