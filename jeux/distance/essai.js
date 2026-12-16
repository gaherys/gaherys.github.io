// Mini-arène d'essai, dessinée chez l'hôte et filmée pour l'invité : chacun bouge son chevalier (un rond),
// pour sentir le retard sans installer de jeu. Le carré en haut à gauche change de couleur sur demande : il sert à mesurer.
export const CARRE = 48; // taille du carré témoin dans l'image de 1280 x 720

export function lancerEssai(toile, manettes) {
  const L = toile.width = 1280, H = toile.height = 720;
  const ctx = toile.getContext("2d", { alpha: false });
  const joueurs = [{ x: 420, y: 400, c: "#ff6b6b", n: "Hôte" }, { x: 860, y: 400, c: "#5ee0ff", n: "Invité" }];
  let avant = performance.now();
  let actif = true;
  const etat = { temoin: 0 };
  (function dessiner(t) {
    if (!actif) return;
    requestAnimationFrame(dessiner);
    const dt = Math.min(0.05, (t - avant) / 1000 || 0);
    avant = t;
    ctx.fillStyle = "#2a2440";
    ctx.fillRect(0, 0, L, H);
    ctx.strokeStyle = "#453c66";
    ctx.beginPath();
    for (let x = 0; x <= L; x += 80) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
    for (let y = 0; y <= H; y += 80) { ctx.moveTo(0, y); ctx.lineTo(L, y); }
    ctx.stroke();
    manettes().forEach((m, i) => {
      const j = joueurs[i];
      const croix = (a, b) => (m.boutons >> b & 1) - (m.boutons >> a & 1);
      j.x = Math.max(50, Math.min(L - 50, j.x + (m.axes[0] || croix(14, 15)) * 620 * dt));
      j.y = Math.max(50, Math.min(H - 50, j.y + (m.axes[1] || croix(12, 13)) * 620 * dt));
      const appui = m.boutons & 0xfff;
      ctx.fillStyle = j.c;
      ctx.beginPath();
      ctx.arc(j.x, j.y, appui ? 60 : 42, 0, 7);
      ctx.fill();
      ctx.lineWidth = 8;
      ctx.strokeStyle = appui ? "#fff" : "#1a1530";
      ctx.stroke();
      ctx.lineWidth = 1;
      ctx.fillStyle = "#fff";
      ctx.font = "24px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(j.n, j.x, j.y - 72);
    });
    ctx.fillStyle = etat.temoin % 2 ? "#fff" : "#000";
    ctx.fillRect(0, 0, CARRE, CARRE);
  })(avant);
  const piste = toile.captureStream(60).getVideoTracks()[0];
  return { piste, etat, arreter() { actif = false; piste.stop(); } };
}
