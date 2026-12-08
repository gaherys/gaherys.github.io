// Affichage fluide des autres joueurs (« snapshot interpolation », cf. Gaffer on Games) :
// chaque pote est affiché avec un petit retard constant, adapté à la gigue du réseau, et on glisse
// entre ses positions reçues. Les états doivent porter t (horloge de jeu du pote, en ms), x et y.

export const nouveauFantome = () => ({ tampon: [], gigue: 0 });

// `etats` vient du réseau : on ne garde que ceux qui ont une heure valide et plus récente.
export function recevoirEtats(p, etats) {
  for (const e of etats) {
    const dernier = p.tampon.at(-1);
    if (e && Number.isFinite(e.t) && (!dernier || e.t > dernier.t)) p.tampon.push(e);
  }
  if (p.tampon.length > 120) p.tampon.splice(0, p.tampon.length - 120);
  const dernier = p.tampon.at(-1);
  if (!dernier) return;
  const ecart = performance.now() - dernier.t; // notre horloge moins celle du pote
  if (p.decalage === undefined || ecart < p.decalage || ecart - p.decalage > 1000) p.decalage = ecart; // 1er message, ou retour de pause
  else p.decalage += 0.05; // suit lentement un réseau devenu plus lent
  p.gigue = Math.max(ecart - p.decalage, p.gigue * 0.995);
}

// État à afficher à l'heure `maintenant` (horloge du jeu local), avec x et y interpolés.
// `parMessage` : durée couverte par un message (ms), pour toujours avoir l'état suivant en réserve.
export function etatAffiche(p, maintenant, parMessage) {
  const tampon = p.tampon;
  if (!tampon.length) return null;
  const voulu = Math.min(600, p.gigue + parMessage + 40);
  p.retard = (p.retard ?? voulu) + Math.max(-0.2, Math.min(2, voulu - (p.retard ?? voulu))); // varie en douceur
  const cible = maintenant - p.decalage - p.retard;
  while (tampon.length > 2 && tampon[1].t <= cible) tampon.shift();
  const [a, b] = tampon;
  if (!b || cible <= a.t) return { ...a };
  const f = Math.min(1, (cible - a.t) / (b.t - a.t));
  const etat = { ...(f < 0.5 ? a : b) };
  // grand écart (mort, téléporteur…) : pas de glissade
  if (Number.isFinite(a.x) && Number.isFinite(b.x) && Math.abs(b.x - a.x) < 64 && Math.abs(b.y - a.y) < 64) {
    etat.x = Math.round(a.x + (b.x - a.x) * f);
    etat.y = Math.round(a.y + (b.y - a.y) * f);
  }
  return etat;
}
