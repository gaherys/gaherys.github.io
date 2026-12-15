// Branche un disque PlayStation (.cue + pistes .bin) sur l'émulateur compilé par nous (outils/psx),
// sans le charger en mémoire : les secteurs sont lus au fur et à mesure dans les fichiers.
// Utilisable dans un Worker (FileReaderSync) et dans Node (tests).

// fichiers : [{ nom, taille, lire(vue, position) → octets lus }]. Renvoie le chemin du .cue pour _demarrer.
export function monterDisque(M, cue, fichiers) {
  const nomSeul = (n) => n.split(/[\\/]/).pop().toLowerCase();
  let i = 0;
  const texte = cue.replace(/^(\s*FILE\s+)"([^"]+)"/gim, (_, debut, nom) => {
    const f = fichiers.find((x) => nomSeul(x.nom) === nomSeul(nom));
    if (!f) throw new Error(`il manque le fichier « ${nom} »`);
    const court = `p${++i}.bin`;
    const noeud = M.FS.createFile("/", court, {}, true, false);
    noeud.usedBytes = f.taille;
    noeud.stream_ops = {
      ...noeud.stream_ops,
      read: (flux, memoire, adresse, longueur, position) => {
        const n = Math.min(longueur, f.taille - position);
        return n > 0 ? f.lire(new Uint8Array(memoire.buffer, memoire.byteOffset + adresse, n), position) : 0;
      },
    };
    return `${debut}"${court}"`;
  });
  M.FS.writeFile("/jeu.cue", texte);
  return M.stringToNewUTF8("/jeu.cue");
}
