// Un émulateur ou un jeu compilé par nous (outils/coeurs), avec sauvegarde complète de son état.
// L'état, c'est toute sa mémoire : on n'envoie que les pages qui ont changé depuis le lancement, identique chez les deux.
import { monterDisque } from "../../commun/psx.js?v=1";
import { RECUL_MAX } from "./ensemble.js?v=2";

const PAGE = 4096;

async function passer(octets, transformation, max = Infinity) { // max : un adversaire inconnu pourrait envoyer un état piégé, énorme une fois décompressé
  let total = 0;
  const garde = new TransformStream({ transform(b, c) { if ((total += b.length) > max) throw new Error("état trop gros"); c.enqueue(b); } });
  return new Uint8Array(await new Response(new Blob([octets]).stream().pipeThrough(transformation).pipeThrough(garde)).arrayBuffer());
}

// Morceaux de mémoire [début, fin[ à photographier : tout, sauf ce qui ne change jamais (le jeu) ou ne sert pas entre deux images.
function memoireUtile(M, adresse, longueur) {
  const trous = [];
  for (let i = 0; M._zone_inutile(i, 0); i++) trous.push([M._zone_inutile(i, 0), M._zone_inutile(i, 1)]);
  if (longueur) {
    trous.push([adresse, longueur]);
    // la copie du jeu que le cœur s'est faite
    const debut = M.HEAPU8.subarray(adresse, adresse + longueur);
    const n = longueur >> 2;
    const [mots, voulus] = [new Uint32Array(M.HEAPU8.buffer, 0, M._fin_memoire() >> 2), new Uint32Array(debut.slice(0, n * 4).buffer)];
    for (let i = mots.indexOf(voulus[0]); i >= 0; i = mots.indexOf(voulus[0], i + 1)) {
      if (i * 4 !== adresse && i + n <= mots.length && voulus.every((v, k) => mots[i + k] === v)) trous.push([i * 4, Math.max(n * 4, M._place_du_jeu())]);
    }
  }
  const gardees = [];
  let a = 0;
  for (const [debut, l] of trous.sort((x, y) => x[0] - y[0])) {
    if (debut > a) gardees.push([a, debut]);
    a = Math.max(a, debut + l);
  }
  gardees.push([a, Infinity]);
  return gardees;
}

// fabrique : le module de vendor/ ; jeu : voir lireJeu ; options : celles d'Emscripten
export async function ouvrir(fabrique, jeu, options) {
  // l'émulateur SNES écrit la langue du navigateur dans sa mémoire (LANG) : « fr » chez l'un, « fr-FR » chez l'autre,
  // et les deux PC ne partent plus de la même mémoire. Le temps de l'allumage, même langue pour tout le monde.
  const nav = globalThis.navigator;
  if (nav) Object.defineProperty(nav, "language", { value: "C", configurable: true });
  try {
    return await allumer(fabrique, jeu, options);
  } finally {
    if (nav) delete nav.language;
  }
}

async function allumer(fabrique, jeu, options) {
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
  const photos = Array.from({ length: RECUL_MAX + 1 }, () => new Uint8Array(0));
  const gardees = memoireUtile(M, adresse, jeu.octets?.length ?? 0);
  let cout = 0; // ms pour calculer une image, en moyenne
  const depart = memoire.slice();
  const mots = new Uint32Array(memoire.buffer);
  const motsDepart = new Uint32Array(depart.buffer);
  const cote = (adr) => new Float32Array(memoire.buffer, adr, M._nombre_son()).slice();

  const moteur = {
    ips: M._images_par_seconde(),
    frequence: M._frequence_son(),
    proportions: M._proportions(),
    // même jeu, même version ? (deux fichiers différents donneraient deux parties différentes)
    empreinte: [...new Uint8Array(await crypto.subtle.digest("SHA-256", depart))].slice(0, 12).map((o) => o.toString(16).padStart(2, "0")).join(""),
    avancer(touches) {
      const debut = performance.now();
      touches.forEach((t, port) => M._mettre_manette(port, t));
      M._image_suivante();
      const ms = Math.min(30, performance.now() - debut);
      cout = cout ? cout + (ms - cout) / 60 : ms;
    },
    // Rollback : garder l'état au début de l'image n, et y revenir (les RECUL_MAX dernières seulement)
    photographier(n) {
      const fin = M._fin_memoire();
      const taille = gardees.reduce((s, [a, b]) => s + Math.min(b, fin) - a, 0);
      const i = n % photos.length;
      if (photos[i].length !== taille) photos[i] = new Uint8Array(taille);
      let p = 0;
      for (const [a, b] of gardees) {
        const morceau = memoire.subarray(a, Math.min(b, fin));
        photos[i].set(morceau, p);
        p += morceau.length;
      }
    },
    revenir(n) {
      const photo = photos[n % photos.length];
      let p = 0;
      for (const [a, b] of gardees) {
        const morceau = photo.subarray(p, p + b - a);
        memoire.set(morceau, a);
        p += morceau.length;
      }
    },
    // Fait ce que demande echange.avancer ; `deuxieme` : ce PC est le joueur 2 ; `chaque(n)` après l'image n
    jouer({ depuis, images }, deuxieme, chaque) {
      if (depuis !== null) moteur.revenir(depuis);
      for (const [n, miennes, siennes, pari] of images) {
        if (pari) moteur.photographier(n);
        moteur.avancer(deuxieme ? [siennes, miennes] : [miennes, siennes]);
        chaque(n);
      }
    },
    // combien d'images ce PC peut recalculer d'un coup sans que l'affichage saute (12 ms) ; moins de 2 n'apporte rien
    recul() {
      const n = Math.min(RECUL_MAX, Math.floor(12 / (cout + 0.3)) - 1);
      return n < 2 ? 0 : n;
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
      const brut = await passer(etat, new DecompressionStream("gzip"), memoire.length * 1.01);
      const n = new Uint32Array(brut.buffer, 0, 1)[0];
      const numeros = new Uint32Array(brut.buffer, 4, n);
      if (brut.length !== 4 + 4 * n + PAGE * n || numeros.some((x) => (x + 1) * PAGE > memoire.length)) throw new Error("état abîmé");
      memoire.set(depart);
      numeros.forEach((p, k) => memoire.set(brut.subarray(4 + 4 * n + k * PAGE, 4 + 4 * n + (k + 1) * PAGE), p * PAGE));
    },
  };
  return moteur;
}
