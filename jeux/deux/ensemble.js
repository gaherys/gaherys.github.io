// Deux PC calculent la même partie, image par image : seules les touches voyagent, jamais l'image.
// Chacun joue ses propres touches avec un petit retard, le temps qu'elles arrivent chez l'autre.
// Message (canal sans garantie) : manche u8, retard u8, trous u8, avance i8, prochaine image attendue u32, première image envoyée u32, puis les touches u16.
const ENTETE = 12;
const RETARD_MIN = 2;
const RETARD_MAX = 12;
const FENETRE = 120; // une image sur 2 secondes : on juge la liaison là-dessus

export function nouvelEchange(envoyer, maintenant = () => performance.now()) {
  const miennes = new Uint16Array(256);
  const siennes = new Uint16Array(256);
  let manche = -1;
  let chef, image, prochaine, confirme, attendu, retard, dernierEnvoi;
  let avanceMoi, avanceLui, trous, trousAvant, trousLui, enTrou, calme, patience;

  function expedier(force) {
    if (!force && maintenant() - dernierEnvoi < 7) return;
    dernierEnvoi = maintenant();
    const n = prochaine - confirme; // tout ce qu'il n'a pas encore confirmé : un message perdu est rattrapé par le suivant
    const v = new DataView(new ArrayBuffer(ENTETE + 2 * n));
    v.setUint8(0, manche);
    v.setUint8(1, retard);
    v.setUint8(2, Math.min(255, trousAvant));
    v.setInt8(3, Math.max(-127, Math.min(127, attendu - image)));
    v.setUint32(4, attendu);
    v.setUint32(8, confirme);
    for (let i = 0; i < n; i++) v.setUint16(ENTETE + 2 * i, miennes[confirme + i & 255]);
    envoyer(v.buffer);
  }

  // L'hôte choisit le retard pour les deux : le même pour chacun, sinon l'un serait avantagé.
  function reglerRetard() {
    if (image % FENETRE) return;
    trousAvant = trous;
    trous = 0;
    if (!chef) return;
    const total = Math.max(trousAvant, trousLui);
    calme = total === 0 && Math.min(avanceMoi, avanceLui) > 2 ? calme + 1 : 0;
    if (total >= 3) {
      retard = Math.min(retard + 1, RETARD_MAX);
      patience = Math.min(patience * 2, 60); // il avait fallu remonter : on attendra plus avant de redescendre
    } else if (calme >= patience) {
      retard = Math.max(retard - 1, RETARD_MIN);
      calme = 0;
    }
  }

  return {
    // Les deux PC viennent de se mettre dans le même état. `ping` en ms ; `estChef` : vrai chez l'hôte.
    commencer(numero, ping, estChef) {
      manche = numero & 255;
      chef = estChef;
      image = prochaine = confirme = attendu = 0;
      retard = Math.max(RETARD_MIN, Math.min(RETARD_MAX, Math.ceil(ping / 2 / 16.7) + 1));
      avanceMoi = avanceLui = retard;
      trous = trousAvant = trousLui = calme = 0;
      patience = 5;
      enTrou = true; // la première attente est normale
      dernierEnvoi = -Infinity;
    },
    // À appeler quand une image est due : [mes touches, les siennes], ou null s'il faut attendre les siennes.
    avancer(touches) {
      const nouvelle = prochaine <= image + retard;
      while (prochaine <= image + retard) miennes[prochaine++ & 255] = touches;
      expedier(nouvelle);
      const avance = attendu - image;
      if (avance <= 0) {
        if (!enTrou) trous++;
        enTrou = true;
        return null;
      }
      enTrou = false;
      avanceMoi += (avance - avanceMoi) / 30;
      const deux = [miennes[image & 255], siennes[image & 255]];
      image++;
      reglerRetard();
      return deux;
    },
    recevoir(tampon) {
      if (!(tampon instanceof ArrayBuffer) || tampon.byteLength < ENTETE || tampon.byteLength % 2) return;
      const v = new DataView(tampon);
      if (v.getUint8(0) !== manche) return;
      if (!chef) retard = Math.max(RETARD_MIN, Math.min(RETARD_MAX, v.getUint8(1)));
      trousLui = v.getUint8(2);
      avanceLui += (v.getInt8(3) - avanceLui) / 30;
      const accuse = v.getUint32(4);
      if (accuse > confirme && accuse <= prochaine) confirme = accuse;
      const premiere = v.getUint32(8);
      for (let i = 0; i < (tampon.byteLength - ENTETE) / 2; i++) {
        if (premiere + i === attendu && attendu < image + 200) siennes[attendu++ & 255] = v.getUint16(ENTETE + 2 * i);
      }
    },
    // À appeler très souvent : renvoie les touches entre deux images, pour qu'une perte ne coûte que quelques ms.
    entretenir: () => expedier(false),
    // Celui qui est en avance sur l'autre ralentit un tout petit peu, pour que l'attente soit partagée.
    rythme: () => (avanceMoi < avanceLui - 0.5 ? 1.02 : 1),
    etat: () => ({ image, retard, avance: attendu - image }),
  };
}
