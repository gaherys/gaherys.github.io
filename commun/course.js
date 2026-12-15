// Panneau « La course », commun aux jeux : une ligne par joueur avec sa piste de niveaux, son chrono et ses morts.
// CSS attendu dans la page : .piste (grille), .piste i, .fait, .ici, .fini.

export const duree = (s) => {
  const h = Math.floor(s / 3600);
  const min = Math.floor(s / 60) % 60;
  const sec = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(min).padStart(2, "0")}:${sec}` : `${min}:${sec}`;
};

// Valeur venue du réseau : un entier entre 0 et max, sinon null.
export const entier = (v, max) => (Number.isInteger(v) && v >= 0 && v <= max ? v : null);

// j : { pseudo, moi, perso, niveau (index ou null), lieu (texte, si différent du nom du niveau), morts, chrono (s ou null), fini (s ou null) }
// jeu : { cases, nomNiveau(i), nomPerso(perso), couleur(perso) }
export function ligneJoueur(j, jeu) {
  const li = document.createElement("li");
  const nom = document.createElement("strong");
  nom.textContent = j.pseudo + (j.moi ? " (toi)" : "");
  const ou = document.createElement("span");
  ou.className = "doux";
  const niveau = j.lieu ?? (j.niveau === null ? "écran titre" : jeu.nomNiveau(j.niveau));
  ou.textContent = ` · ${jeu.nomPerso(j.perso)} · ${j.fini !== null ? "terminé !" : niveau}`;
  const piste = document.createElement("div");
  piste.className = "piste";
  piste.setAttribute("role", "img");
  piste.setAttribute("aria-label", `Progression : ${niveau}`);
  piste.style.setProperty("--c", jeu.couleur(j.perso));
  for (let i = 0; i < jeu.cases; i++) {
    const c = piste.appendChild(document.createElement("i"));
    if (j.fini !== null || (j.niveau !== null && i < j.niveau)) c.className = "fait";
    else if (i === j.niveau) c.className = "ici";
  }
  const stats = document.createElement("div");
  const morts = `${j.morts} mort${j.morts > 1 ? "s" : ""}`;
  stats.className = j.fini !== null ? "fini" : "doux";
  stats.textContent = j.fini !== null ? `Terminé en ${duree(j.fini)} · ${morts}` : j.chrono !== null ? `${duree(j.chrono)} · ${morts}` : "";
  li.append(nom, ou, piste, stats);
  return li;
}
