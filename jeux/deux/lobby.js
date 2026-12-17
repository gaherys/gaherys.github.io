// Le lobby public : chacun annonce son jeu et son mode, et défie ceux qui ont exactement les mêmes.
// Tout passe en clair par le relais public : chaque message est vérifié, et la clé du match ne voyage jamais
// (chacun la calcule de son côté, par échange de clés ECDH).
import { enTexte, enOctets } from "../distance/liaison.js?v=7";

export const MODES = { combat: "Combat 1 contre 1", coop: "Coopération", course: "Course", autre: "Autre" };
export const PERIODE = 8000; // ms entre deux annonces
const OUBLI = 3.5 * PERIODE; // sans nouvelles, le joueur est parti
export const PATIENCE = 30000; // pour répondre à un défi
const MAX = 200; // joueurs affichés

const texte = (x, max) => (typeof x === "string" ? x.trim().slice(0, max) : "");
function lireFiche(m) {
  const f = { pseudo: texte(m.pseudo, 16) || "?", jeu: texte(m.jeu, 80), code: m.code, mode: m.mode, version: m.version, cle: m.cle, libre: m.libre === true, depart: m.depart === true };
  return /^[0-9a-f]{24}$/.test(f.code) && Object.hasOwn(MODES, f.mode) && Number.isInteger(f.version) && /^[\w-]{87}$/.test(f.cle) ? f : null;
}

// `rejoindre(recevoir)` : voir commun/salle.js, avec { type: "parti" } comme adieu. Actions :
//   fiche() → { jeu, code, mode, version, libre, depart }, ou null pour regarder sans être vu ;
//   change() : la liste ou un défi a changé ; info(texte) ; match({ nom, cle, hote })
export async function ouvrirLobby(rejoindre, actions, maintenant = () => performance.now()) {
  const paire = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, false, ["deriveBits"]);
  const maCle = enTexte(new Uint8Array(await crypto.subtle.exportKey("raw", paire.publicKey)));
  const joueurs = new Map(); // id → fiche
  const refuses = new Map(); // id → quand : on ne repropose pas tout de suite un défi refusé
  let envoye = null; // mon défi en attente : { id, nom, fin }
  let recu = null; // celui qu'on me lance : pareil
  let prochaine = 0; // quand s'annoncer
  let visible = false;

  const reseau = rejoindre(recevoir);
  const dire = (type, pour, suite) => reseau.envoyer({ type, pour, ...suite }, true);

  async function cleDuMatch(cle, numero) {
    const autre = await crypto.subtle.importKey("raw", enOctets(cle), { name: "ECDH", namedCurve: "P-256" }, false, []);
    const secret = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: autre }, paire.privateKey, 256));
    const h = await crypto.subtle.digest("SHA-256", new Uint8Array([...secret, ...new TextEncoder().encode(numero)]));
    return enTexte(new Uint8Array(h, 0, 16));
  }
  async function commencer(autre, numero, hote) {
    envoye = recu = null;
    const cle = await cleDuMatch(autre.cle, numero).catch(() => null);
    if (cle) actions.match({ nom: autre.pseudo, cle, hote });
    else actions.info(`Le match contre ${autre.pseudo} n'a pas pu commencer.`);
  }

  // pourquoi on ne peut pas défier ce joueur ; "" si on peut
  function obstacle(f) {
    const moi = actions.fiche();
    if (!moi) return "lance un jeu et entre dans le lobby";
    if (f.code !== moi.code) return "autre jeu, ou autre version du jeu";
    if (f.mode !== moi.mode) return "cherche un autre mode";
    if (f.version !== moi.version) return "page pas à jour : rechargez tous les deux";
    return f.libre ? "" : "en match";
  }

  async function accepter() {
    const autre = joueurs.get(recu?.id);
    const moi = actions.fiche();
    if (!autre || !moi?.libre) return refuser();
    // celui qui est défié calcule la partie de référence, sauf si seul l'autre a réglé un départ de match
    const hote = moi.depart || !autre.depart;
    const numero = enTexte(crypto.getRandomValues(new Uint8Array(9)));
    dire("oui", recu.id, { numero, hote: !hote });
    await commencer(autre, numero, hote);
  }
  function refuser() {
    if (!recu) return;
    refuses.set(recu.id, maintenant());
    dire("non", recu.id);
    recu = null;
    actions.change();
  }

  function recevoir(m) {
    const t = maintenant();
    if (m.type === "ici") {
      const f = lireFiche(m);
      const avant = joueurs.get(m.id);
      if (!f || (avant ? avant.cle !== f.cle : joueurs.size >= MAX)) return;
      joueurs.set(m.id, { ...f, vu: t });
      if (!avant) prochaine = Math.min(prochaine, t + 1000 * Math.random()); // un nouveau : qu'il nous voie vite
      return actions.change();
    }
    if (m.type === "parti" && joueurs.delete(m.id)) {
      if (envoye?.id === m.id) { actions.info(`${envoye.nom} est parti.`); envoye = null; }
      if (recu?.id === m.id) recu = null;
      return actions.change();
    }
    const autre = joueurs.get(m.id);
    if (m.pour !== reseau.id || !autre) return;
    if (m.type === "defi") {
      if (envoye?.id === m.id) { // on s'est défiés en même temps : un seul des deux accepte
        if (reseau.id < m.id) { recu = envoye; accepter(); }
        return;
      }
      if (obstacle(autre) || !actions.fiche().libre || recu || envoye || t - (refuses.get(m.id) ?? -Infinity) < 60000) return dire("non", m.id);
      recu = { id: m.id, nom: autre.pseudo, fin: t + PATIENCE };
      actions.change();
    } else if (m.type === "annule" && recu?.id === m.id) {
      recu = null;
      actions.change();
    } else if (envoye?.id === m.id && m.type === "non") {
      actions.info(`${envoye.nom} ne peut pas jouer maintenant.`);
      envoye = null;
      actions.change();
    } else if (envoye?.id === m.id && m.type === "oui" && /^[\w-]{12}$/.test(m.numero)) {
      commencer(autre, m.numero, m.hote === true);
    }
  }

  return {
    // à appeler souvent : pas de minuteur ici, ceux d'un onglet caché sont ralentis
    battre() {
      const t = maintenant();
      const nombre = joueurs.size;
      for (const [id, f] of joueurs) if (t - f.vu > OUBLI) joueurs.delete(id);
      let change = joueurs.size !== nombre;
      if (recu && t > recu.fin) { recu = null; change = true; }
      if (envoye && t > envoye.fin) { actions.info(`${envoye.nom} n'a pas répondu.`); envoye = null; change = true; }
      if (change) actions.change();
      if (t < prochaine || !reseau.connecte()) return;
      prochaine = t + PERIODE;
      const fiche = actions.fiche();
      if (fiche) reseau.envoyer({ type: "ici", ...fiche, cle: maCle });
      else if (visible) reseau.envoyer({ type: "parti" }, true);
      visible = !!fiche;
    },
    annoncer() { prochaine = 0; }, // ma fiche a changé
    // ceux qu'on peut défier d'abord
    joueurs: () => [...joueurs].map(([id, f]) => ({ id, ...f, obstacle: obstacle(f) })).sort((a, b) => !!a.obstacle - !!b.obstacle || a.pseudo.localeCompare(b.pseudo)),
    defier(id) {
      const autre = joueurs.get(id);
      if (!autre || envoye || recu || obstacle(autre) || !actions.fiche().libre) return;
      envoye = { id, nom: autre.pseudo, fin: maintenant() + PATIENCE };
      dire("defi", id);
      actions.change();
    },
    annuler() {
      if (!envoye) return;
      dire("annule", envoye.id);
      envoye = null;
      actions.change();
    },
    accepter, refuser,
    recu: () => recu,
    envoye: () => envoye,
  };
}
