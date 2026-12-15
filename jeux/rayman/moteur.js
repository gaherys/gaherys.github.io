// Une partie de Rayman dans un Worker : émulateur, horloge, dessin de l'écran et des autres joueurs.
// Un Worker par joueur : à deux sur le même PC, les deux parties tournent en parallèle.
import Psx from "../../vendor/psx.js?v=1";
import { monterDisque } from "../../commun/psx.js?v=1";
import { nouveauFantome, recevoirEtats, etatAffiche } from "../../commun/fantome.js?v=1";
import { A, enRgba, lireEtat, dessinerJoueur, teinteDe, recolorerMoi, nouvelleCourse, suivreCourse } from "./jeu.js?v=1";

const PAR_MESSAGE = 8; // images par message : le relais n'accepte que 10 messages/s
const RETARD_ECRAN = 2; // l'image affichée montre la mémoire du jeu d'il y a 2 images

let g = null;
let ctx;
let teinte = teinteDe("rayman");
let course = nouvelleCourse();
let actif = true;
const potes = new Map();

const memoire = () => new DataView(g.HEAPU8.buffer, g._adr_ram(), 0x200000);
const video = () => new Uint16Array(g.HEAPU8.buffer, g._adr_vram(), 1024 * 512);
const carte = () => new Uint8Array(g.HEAPU8.buffer, g._adr_carte(), 0x20000);

const infos = () => ({
  etape: course.etape, avance: course.avance, cages: course.cages, morts: course.morts,
  chrono: course.enCours ? Math.round(course.images / 50) : null,
  fini: course.fini === null ? null : Math.round(course.fini),
});

// Lecture d'un fichier du disque par blocs de 256 Ko : le jeu demande des secteurs de 2 Ko qui se suivent.
function lecteur(fichier) {
  const synchrone = new FileReaderSync();
  let debut = 0;
  let bloc = new Uint8Array(0);
  return {
    nom: fichier.name,
    taille: fichier.size,
    lire(vue, position) {
      let n = 0;
      while (n < vue.length) {
        const p = position + n;
        if (p < debut || p >= debut + bloc.length) {
          debut = p;
          bloc = new Uint8Array(synchrone.readAsArrayBuffer(fichier.slice(p, p + 262144)));
          if (!bloc.length) break;
        }
        const morceau = bloc.subarray(p - debut, p - debut + vue.length - n);
        vue.set(morceau, n);
        n += morceau.length;
      }
      return n;
    },
  };
}

async function demarrer({ toile, cue, fichiers, sauvegarde, perso, musique }) {
  ctx = toile.getContext("2d");
  teinte = teinteDe(perso);
  g = await Psx({ locateFile: (f) => new URL(`../../vendor/${f}?v=1`, import.meta.url).href });
  if (!g._demarrer(monterDisque(g, cue, fichiers.map(lecteur)), musique ? 1 : 0)) throw new Error("le disque n'a pas pu être lu");
  if (sauvegarde?.length === 0x20000) carte().set(sauvegarde);
  boucle();
}

let horloge = 0; // heure de la dernière image calculée (horloge de jeu)
let n = 0;
let lot = [];
let cameras = [];
let carteVue = null;

function imageSuivante(intervalle) {
  const v = memoire();
  recolorerMoi(v, video(), teinte);
  g._image_suivante();
  suivreCourse(course, v);
  const k = g._nombre_son();
  const gauche = new Float32Array(g.HEAPF32.buffer, g._son_gauche(), k).slice();
  const droite = new Float32Array(g.HEAPF32.buffer, g._son_droit(), k).slice();
  postMessage({ type: "son", gauche, droite }, [gauche.buffer, droite.buffer]);

  const etat = lireEtat(v);
  cameras.unshift({ m: etat.m, n: etat.n, x: v.getInt16(A.camX, true), y: v.getInt16(A.camY, true) });
  cameras.length = Math.min(cameras.length, RETARD_ECRAN + 1);
  etat.t = Math.round(++n * intervalle);
  lot.push(etat);
  if (lot.length >= PAR_MESSAGE) {
    postMessage({ type: "etats", etats: lot, infos: infos() });
    lot = [];
  }
  if (n % 100 === 0) garderCarte();
}

// Sauvegardes du jeu : la page garde la carte mémoire dès qu'elle change.
function garderCarte() {
  const c = carte();
  if (carteVue?.every((o, i) => o === c[i])) return;
  const premiere = !carteVue;
  carteVue = c.slice();
  if (!premiere) postMessage({ type: "carte", octets: carteVue });
}

function afficher() {
  const l = g._largeur();
  const h = g._hauteur();
  const H = Math.max(h, 240); // les vidéos sont moins hautes : on garde leurs bandes noires
  if (ctx.canvas.width !== l || ctx.canvas.height !== H) Object.assign(ctx.canvas, { width: l, height: H });
  const image = ctx.createImageData(l, H);
  const dest = new Uint32Array(image.data.buffer).fill(0xff000000);
  dest.set(new Uint32Array(g.HEAPU8.buffer, g._adr_pixels(), l * h), l * ((H - h) >> 1));
  const noms = dessinerPotes(dest, l, H);
  ctx.putImageData(image, 0, 0);
  Object.assign(ctx, { font: "8px monospace", textAlign: "center", lineWidth: 2, strokeStyle: "#000", fillStyle: "#fff" });
  for (const [nom, x, y] of noms) {
    ctx.strokeText(nom, x, y);
    ctx.fillText(nom, x, y);
  }
}

function dessinerPotes(dest, l, h) {
  const cam = cameras.at(-1);
  const noms = [];
  if (!cam?.m) return noms;
  const v = memoire();
  for (const p of potes.values()) {
    if (performance.now() - p.vu > 3000) continue;
    const e = etatAffiche(p, horloge, PAR_MESSAGE * 20);
    if (!e || e.m !== cam.m || e.n !== cam.n || !Number.isFinite(e.x) || !Number.isFinite(e.y)) continue;
    try {
      dessinerJoueur(dest, l, h, v, video(), e, cam.x, cam.y, p.couleur);
      noms.push([p.pseudo, e.x - cam.x + 80, e.y - cam.y + (e.p ? 42 : 12)]);
    } catch {
      // état incohérent venu du réseau : on saute ce pote pour cette image
    }
  }
  return noms;
}

// horloge fixe : on calcule exactement les images dues, sans jamais s'emballer
function boucle() {
  const intervalle = 1000 / g._images_par_seconde();
  const t = performance.now();
  if (!horloge || t - horloge > 250) horloge = t; // départ, pause : on ne rattrape pas
  let dues = 0;
  while (actif && t - horloge >= intervalle && dues++ < 4) {
    imageSuivante(intervalle);
    horloge += intervalle;
  }
  if (dues) afficher();
  setTimeout(boucle, Math.max(1, horloge + intervalle - performance.now()));
}

const ACTIONS = {
  demarrer: (m) => demarrer(m).catch((e) => postMessage({ type: "erreur", message: e.message })),
  manette: (m) => g?._mettre_manette(0, m.boutons),
  perso: (m) => { teinte = teinteDe(m.perso); },
  actif: (m) => { actif = m.actif; },
  pote(m) {
    const p = potes.get(m.id) ?? nouveauFantome();
    if (p.perso !== m.perso) {
      const t = teinteDe(m.perso);
      p.couleur = (c) => enRgba(t(c));
      p.perso = m.perso;
    }
    p.pseudo = m.pseudo;
    p.vu = performance.now();
    recevoirEtats(p, m.etats);
    potes.set(m.id, p);
  },
  oublier: (m) => potes.delete(m.id),
  recommencer() {
    course = nouvelleCourse();
    g?._recommencer();
  },
};
addEventListener("message", ({ data }) => ACTIONS[data.type](data));
