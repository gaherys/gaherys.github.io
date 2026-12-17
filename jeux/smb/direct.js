// Liaison directe (WebRTC) avec chaque pote du salon : quelques dizaines de ms au lieu de ~200 par le relais,
// assez pour se cogner. Le relais public ne voit passer que nos clés publiques (ECDH, comme jeux/deux/lobby.js) :
// offres et réponses, qui contiennent les adresses IP, sont chiffrées avec une clé propre à chaque paire
// que personne d'autre ne peut calculer.
import { heberger, rejoindreHote, enTexte, enOctets } from "../distance/liaison.js?v=7";

// `recevoir(id, donnees)` : une chaîne JSON (état d'une image, canal rapide) ou un objet (message sûr).
export async function ouvrirDirect(nom, recevoir) {
  const paire = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, false, ["deriveBits"]);
  const cle = enTexte(new Uint8Array(await crypto.subtle.exportKey("raw", paire.publicKey)));
  const liens = new Map(); // id du pote → liaison (null tant qu'elle se prépare)
  // shortcut: on garde la première clé vue pour un id (comme le lobby) ; quelqu'un sur le relais qui se fait passer
  // pour un pote peut se lier à sa place, à revoir si des inconnus s'invitent dans les salons

  async function lier(id, saCle) {
    const autre = await crypto.subtle.importKey("raw", enOctets(saCle), { name: "ECDH", namedCurve: "P-256" }, false, []);
    const secret = await crypto.subtle.deriveBits({ name: "ECDH", public: autre }, paire.privateKey, 256);
    const cleLien = enTexte(new Uint8Array(await crypto.subtle.digest("SHA-256", secret), 0, 16));
    const actions = { etat() {}, pret() {}, manette: (d) => recevoir(id, d), message: (o) => recevoir(id, o) };
    // un seul des deux appelle : celui qui a la plus petite clé
    const lien = await (cle < saCle ? heberger(cleLien, nom, null, actions) : rejoindreHote(cleLien, nom, null, actions));
    if (liens.has(id)) liens.set(id, lien);
    else lien.fermer(); // parti pendant ce temps
  }

  return {
    cle,
    // pour chaque message d'un pote : la première fois, on prépare la liaison avec lui
    voir(id, saCle) {
      if (liens.has(id) || typeof saCle !== "string" || !/^[\w-]{87}$/.test(saCle) || saCle === cle) return;
      liens.set(id, null);
      lier(id, saCle).catch(() => {}); // clé invalide : pas de liaison directe, le relais suffira
    },
    fermer(id) {
      liens.get(id)?.fermer();
      liens.delete(id);
    },
    envoyerEtat(json) { for (const l of liens.values()) l?.envoyerManette(json); }, // une image perdue est remplacée par la suivante
    envoyer(id, o) { liens.get(id)?.envoyer(o); },
  };
}
