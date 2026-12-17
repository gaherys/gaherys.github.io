// Un émulateur ou un jeu compilé par nous (outils/coeurs), avec sauvegarde complète de son état.
// L'état, c'est toute sa mémoire : on n'envoie que les pages qui ont changé depuis le lancement, identique chez les deux.
import { monterDisque } from "../../commun/psx.js?v=1";

const PAGE = 4096;

const passer = async (octets, transformation) => new Uint8Array(await new Response(new Blob([octets]).stream().pipeThrough(transformation)).arrayBuffer());

// fabrique : le module de vendor/ ; jeu : voir lireJeu ; options : celles d'Emscripten
export async function ouvrir(fabrique, jeu, options) {
  const M = await fabrique(options);
  let adresse = 0;
  if (jeu.pistes) { // le pont ouvre « /jeu.cue », là où monterDisque le pose
    monterDisque(M, jeu.cue, jeu.pistes.map(({ nom, octets }) => ({
      nom, taille: octets.length,
      lire(vue, position) { vue.set(octets.subarray(position, position + vue.length)); return vue.length; },
    })));
    // la date des fichiers finit dans la mémoire du jeu : la même pour tout le monde
    const jamais = new Date(0);
    for (const noeud of [M.FS.root, ...Object.values(M.FS.root.contents)]) {
      const { getattr } = noeud.node_ops;
      noeud.node_ops = { ...noeud.node_ops, getattr: (n) => ({ ...getattr(n), atime: jamais, mtime: jamais, ctime: jamais }) };
    }
  } else {
    adresse = M._malloc(jeu.octets.length);
    M.HEAPU8.set(jeu.octets, adresse);
  }
  if (!M._demarrer(M.stringToNewUTF8(jeu.ext), adresse, jeu.octets?.length ?? 0)) throw new Error("ce fichier ne se lance pas");
  const memoire = M.HEAPU8;
  const depart = memoire.slice();
  const mots = new Uint32Array(memoire.buffer);
  const motsDepart = new Uint32Array(depart.buffer);
  const cote = (adr) => new Float32Array(memoire.buffer, adr, M._nombre_son()).slice();

  return {
    ips: M._images_par_seconde(),
    frequence: M._frequence_son(),
    proportions: M._proportions(),
    // même jeu, même version ? (deux fichiers différents donneraient deux parties différentes)
    empreinte: [...new Uint8Array(await crypto.subtle.digest("SHA-256", depart))].slice(0, 12).map((o) => o.toString(16).padStart(2, "0")).join(""),
    avancer(touches) {
      touches.forEach((t, port) => M._mettre_manette(port, t));
      M._image_suivante();
    },
    image: () => ({ l: M._largeur(), h: M._hauteur(), octets: new Uint8ClampedArray(memoire.buffer, M._adr_pixels(), M._largeur() * M._hauteur() * 4) }),
    son: () => [cote(M._son_gauche()), cote(M._son_droit())],
    // résumé de l'image affichée, pour vérifier que les deux PC voient la même chose
    somme() {
      const n = M._largeur() * M._hauteur();
      const debut = M._adr_pixels() >> 2;
      let s = 0x811c9dc5;
      for (let i = debut; i < debut + n; i++) s = Math.imul(s ^ mots[i], 0x01000193);
      return s >>> 0;
    },
    recommencer() { memoire.set(depart); },
    async sauver() {
      const numeros = [];
      for (let p = 0; p < mots.length; p += PAGE / 4) {
        for (let i = p; i < p + PAGE / 4; i++) {
          if (mots[i] !== motsDepart[i]) { numeros.push(p / (PAGE / 4)); break; }
        }
      }
      const brut = new Uint8Array(4 + 4 * numeros.length + PAGE * numeros.length);
      new Uint32Array(brut.buffer, 0, 1 + numeros.length).set([numeros.length, ...numeros]);
      numeros.forEach((n, k) => brut.set(memoire.subarray(n * PAGE, (n + 1) * PAGE), 4 + 4 * numeros.length + k * PAGE));
      return passer(brut, new CompressionStream("gzip"));
    },
    async restaurer(etat) {
      const brut = await passer(etat, new DecompressionStream("gzip"));
      const n = new Uint32Array(brut.buffer, 0, 1)[0];
      const numeros = new Uint32Array(brut.buffer, 4, n);
      if (brut.length !== 4 + 4 * n + PAGE * n || numeros.some((x) => (x + 1) * PAGE > memoire.length)) throw new Error("état abîmé");
      memoire.set(depart);
      numeros.forEach((p, k) => memoire.set(brut.subarray(4 + 4 * n + k * PAGE, 4 + 4 * n + (k + 1) * PAGE), p * PAGE));
    },
  };
}
