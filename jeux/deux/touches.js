// Manette ou clavier de ce PC → boutons des consoles (numéros de bits libretro).
const B = 0, Y = 1, SELECT = 2, START = 3, HAUT = 4, BAS = 5, GAUCHE = 6, DROITE = 7, A = 8, X = 9, L = 10, R = 11, L2 = 12, R2 = 13;

// Boutons du navigateur : 0 A, 1 B, 2 X, 3 Y, 4 LB, 5 RB, 6 LT, 7 RT, 8 Select, 9 Start, 12-15 croix.
const PLACE = { 0: B, 1: A, 2: Y, 3: X, 4: L, 5: R, 6: L2, 7: R2, 8: SELECT, 9: START, 12: HAUT, 13: BAS, 14: GAUCHE, 15: DROITE }; // même place que sur la vraie manette
const NES = { ...PLACE, 0: A, 2: B, 1: B, 3: A };

// Clavier, par place des touches (KeyW = Z en AZERTY, KeyQ = A) : numéro de bouton de manette équivalent
const CLAVIER = {
  ArrowUp: 12, ArrowDown: 13, ArrowLeft: 14, ArrowRight: 15, KeyW: 12, KeyS: 13, KeyA: 14, KeyD: 15,
  Space: 0, KeyC: 1, KeyX: 2, KeyV: 3, KeyQ: 4, KeyE: 5, KeyF: 6, KeyG: 7, Backspace: 8, Enter: 9,
};

export const CONSOLES = {
  nes: {
    nom: "NES", fichiers: ["nes"], boutons: NES,
    aide: [["A", "Bouton A : sauter (Espace)"], ["X ou B", "Bouton B : courir, taper (X ou C)"]],
  },
  snes: {
    nom: "Super Nintendo", fichiers: ["sfc", "smc"], boutons: PLACE,
    aide: [["A", "Bouton B (Espace)"], ["B", "Bouton A (C)"], ["X", "Bouton Y (X)"], ["Y", "Bouton X (V)"], ["LB et RB", "L et R (A et E)"]],
  },
  megadrive: {
    nom: "Mega Drive", fichiers: ["md", "gen", "smd", "bin", "sms", "gg"], boutons: PLACE,
    aide: [["X", "Bouton A (X)"], ["A", "Bouton B (Espace)"], ["B", "Bouton C (C)"], ["LB, Y, RB", "Boutons X, Y, Z (A, V, E)"]],
  },
  playstation: {
    nom: "PlayStation", fichiers: ["cue"], boutons: PLACE,
    aide: [["A", "Croix (Espace)"], ["B", "Rond (C)"], ["X", "Carré (X)"], ["Y", "Triangle (V)"], ["LB et RB", "L1 et R1 (A et E)"], ["LT et RT", "L2 et R2 (F et G)"]],
  },
};
export const consoleDe = (ext) => Object.keys(CONSOLES).find((c) => CONSOLES[c].fichiers.includes(ext));

export const toucheConnue = (code) => code in CLAVIER;

export function lire(pad, appuyees, boutons) {
  const enfonces = new Set([...appuyees].map((c) => CLAVIER[c]));
  if (pad) {
    pad.buttons.forEach((b, i) => { if (b.pressed) enfonces.add(i); });
    const [x = 0, y = 0] = pad.axes;
    if (x < -0.5) enfonces.add(14);
    if (x > 0.5) enfonces.add(15);
    if (y < -0.5) enfonces.add(12);
    if (y > 0.5) enfonces.add(13);
  }
  let t = 0;
  for (const i of enfonces) if (i in boutons) t |= 1 << boutons[i];
  return t;
}
