// Ce que la page sait de Street Fighter II Turbo (Super Nintendo, Europe, 50 Hz).
export const NOM = "Street Fighter II Turbo (Europe)";
export const CODE = "b8ee1b5b9deae5c84fa20981"; // voir lireJeu (jeux/deux/fichier.js) : les deux joueurs doivent avoir ce fichier-là

// De l'allumage au choix des combattants du mode V.S. BATTLE : les mêmes touches aux mêmes images donnent le même écran partout.
// Start pendant le logo Capcom, puis pendant le logo du jeu (menu), Start sur TURBO, Bas et Start sur V.S. BATTLE.
const START = 1 << 3, BAS = 1 << 5; // bits libretro
const CHEMIN = [[0, 400], [START, 5], [0, 100], [START, 5], [0, 100], [START, 5], [0, 40], [BAS, 5], [0, 20], [START, 5], [0, 150]]; // [touches du joueur 1, images]

export async function allerAuChoix(moteur) {
  moteur.recommencer();
  let n = 0;
  for (const [touches, images] of CHEMIN) {
    for (let i = 0; i < images; i++) {
      moteur.avancer([touches, 0]);
      if (++n % 100 === 0) await new Promise((ok) => setTimeout(ok)); // la page reste fluide pendant ce temps
    }
  }
}
