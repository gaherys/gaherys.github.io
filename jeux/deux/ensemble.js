// Deux PC calculent la même partie, image par image : seules les touches voyagent, jamais l'image.
// Rollback : on n'attend pas les touches de l'autre, on parie qu'il garde les mêmes. Si le pari était faux,
// on revient à l'image où il a changé de touche et on rejoue jusqu'à maintenant, sans que ça se voie.
// `recul` = combien d'images ce PC a le temps de rejouer d'un coup ; à 0 (console trop lourde) on attend simplement l'autre.
// Message (canal sans garantie) : manche u8, retard u8, trous u8, avance i8, prochaine image attendue u32, première image envoyée u32, puis les touches u16.
const ENTETE = 12;
const RETARD_MAX = 12;
const FENETRE = 120; // une image sur 2 secondes : on juge la liaison là-dessus
const CONFORT = 4; // au-delà, les corrections commencent à se voir : mieux vaut retarder un peu les touches
export const RECUL_MAX = 7;

const entre = (min, x, max) => Math.max(min, Math.min(max, x));

export function nouvelEchange(envoyer, maintenant = () => performance.now()) {
  const miennes = new Uint16Array(256);
  const siennes = new Uint16Array(256); // reçues
  const pariees = new Uint16Array(256); // celles avec lesquelles l'image a vraiment été calculée
  let manche = -1;
  let chef, image, prochaine, confirme, attendu, sure, retard, recul, dernierEnvoi;
  let avanceMoi, avanceLui, trous, trousAvant, trousLui, enTrou, calme, patience, rejouees;

  const pari = () => (attendu ? siennes[attendu - 1 & 255] : 0);
  const retardMin = () => (recul ? 1 : 2);

  function expedier(force) {
    if (!force && maintenant() - dernierEnvoi < 7) return;
    dernierEnvoi = maintenant();
    const n = prochaine - confirme; // tout ce qu'il n'a pas encore confirmé : un message perdu est rattrapé par le suivant
    const v = new DataView(new ArrayBuffer(ENTETE + 2 * n));
    v.setUint8(0, manche);
    v.setUint8(1, retard);
    v.setUint8(2, Math.min(255, trousAvant));
    v.setInt8(3, entre(-127, attendu - image, 127));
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
    calme = total === 0 && Math.min(avanceMoi, avanceLui) + Math.min(recul, CONFORT) > 2 ? calme + 1 : 0;
    if (total >= 3) {
      retard = Math.min(retard + 1, RETARD_MAX);
      patience = Math.min(patience * 2, 60); // il avait fallu remonter : on attendra plus avant de redescendre
    } else if (calme >= patience) {
      retard = Math.max(retard - 1, retardMin());
      calme = 0;
    }
  }

  return {
    // Les deux PC viennent de se mettre dans le même état. `ping` en ms ; `estChef` : vrai chez l'hôte.
    commencer(numero, ping, estChef, reculPossible) {
      manche = numero & 255;
      chef = estChef;
      recul = reculPossible;
      image = prochaine = confirme = attendu = sure = rejouees = 0;
      retard = entre(retardMin(), Math.ceil(ping / 2 / 16.7) + 1 - Math.min(recul, CONFORT), RETARD_MAX);
      avanceMoi = avanceLui = retard;
      trous = trousAvant = trousLui = calme = 0;
      patience = 5;
      enTrou = true; // la première attente est normale
      dernierEnvoi = -Infinity;
    },
    // À appeler quand une image est due. null : il faut attendre ses touches. Sinon { depuis, images } :
    // revenir au début de l'image `depuis` (si elle n'est pas null), puis calculer chaque [numéro, mes touches, les siennes, pari].
    avancer(touches, reculPossible) {
      recul = reculPossible;
      const nouvelle = prochaine <= image + retard;
      while (prochaine <= image + retard) miennes[prochaine++ & 255] = touches;
      expedier(nouvelle);
      const avance = attendu - image;
      if (avance <= -recul) {
        if (!enTrou) trous++;
        enTrou = true;
        return null;
      }
      enTrou = false;
      avanceMoi += (avance - avanceMoi) / 30;

      let depuis = null;
      for (; sure < Math.min(attendu, image) && depuis === null; sure++) if (pariees[sure & 255] !== siennes[sure & 255]) depuis = sure;
      sure = Math.min(attendu, image);
      const images = [];
      for (let i = depuis ?? image; i <= image; i++) {
        pariees[i & 255] = i < attendu ? siennes[i & 255] : pari();
        images.push([i, miennes[i & 255], pariees[i & 255], i >= attendu]);
      }
      rejouees += images.length - 1;
      image++;
      reglerRetard();
      return { depuis, images };
    },
    recevoir(tampon) {
      if (!(tampon instanceof ArrayBuffer) || tampon.byteLength < ENTETE || tampon.byteLength % 2) return;
      const v = new DataView(tampon);
      if (v.getUint8(0) !== manche) return;
      if (!chef) retard = entre(1, v.getUint8(1), RETARD_MAX);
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
    // sure : les images avant celle-ci sont définitives chez nous ; rejouees : combien ont été recalculées depuis le début
    etat: () => ({ image, sure, retard, recul, rejouees, avance: attendu - image }),
  };
}
