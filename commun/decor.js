// Décors de page en pixel art, dessinés par le navigateur à partir de formes simples (aucune image externe).
// Chaque jeu décrit ses calques (sol, nuages, collines…) ; poserDecor() les fixe derrière la page.

// Dessine une image de `largeur` x `hauteur` pixels : couleur(x, y) renvoie une couleur CSS ou null (transparent).
// `marge` ajoute du vide à droite, pour espacer les répétitions.
export function pixels(largeur, hauteur, couleur, marge = 0) {
  const toile = document.createElement("canvas");
  toile.width = largeur + marge;
  toile.height = hauteur;
  const ctx = toile.getContext("2d");
  for (let y = 0; y < hauteur; y++) {
    for (let x = 0; x < largeur; x++) {
      const c = couleur(x, y);
      if (c) {
        ctx.fillStyle = c;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  return { url: toile.toDataURL(), largeur: largeur + marge, hauteur };
}

// Forme pleine avec un contour : dedans(x, y) dit si le pixel est dans la forme ;
// peinture(x, y) donne la couleur de l'intérieur, `contour` celle du bord.
export function forme(largeur, hauteur, dedans, peinture, contour, marge = 0) {
  const bord = (x, y) => !dedans(x - 1, y) || !dedans(x + 1, y) || !dedans(x, y - 1) || !dedans(x, y + 1);
  return pixels(largeur, hauteur, (x, y) => (!dedans(x, y) ? null : contour && bord(x, y) ? contour : peinture(x, y)), marge);
}

// Vrai si (x, y) est dans l'un des cercles [cx, cy, rayon].
export const dansCercles = (cercles) => (x, y) => cercles.some(([cx, cy, r]) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r);

// Calques : { image (résultat de pixels/forme), echelle, bas | haut (px), gauche | droite (px, sinon répété sur toute la largeur), defile (s) }
export function poserDecor(calques) {
  const boite = document.createElement("div");
  boite.className = "decor";
  boite.setAttribute("aria-hidden", "true");
  for (const c of calques) {
    const d = document.createElement("div");
    const l = c.image.largeur * c.echelle;
    const h = c.image.hauteur * c.echelle;
    const seul = c.gauche !== undefined || c.droite !== undefined;
    Object.assign(d.style, {
      height: `${h}px`,
      backgroundImage: `url(${c.image.url})`,
      backgroundSize: `${l}px ${h}px`,
      backgroundRepeat: seul ? "no-repeat" : "repeat-x",
      backgroundPositionX: `${c.decalage ?? 0}px`,
    });
    if (c.haut !== undefined) d.style.top = `${c.haut}px`;
    else d.style.bottom = `${c.bas ?? 0}px`;
    if (seul) {
      d.style.width = `${l}px`;
      if (c.gauche !== undefined) d.style.left = `${c.gauche}px`;
      else d.style.right = `${c.droite}px`;
    } else {
      d.style.left = d.style.right = "0";
    }
    if (c.defile) {
      d.style.setProperty("--depart", `${c.decalage ?? 0}px`);
      d.style.setProperty("--arrivee", `${(c.decalage ?? 0) - l}px`);
      d.style.animation = `decor-defile ${c.defile}s linear infinite`;
    }
    boite.append(d);
  }
  document.body.prepend(boite);
}
