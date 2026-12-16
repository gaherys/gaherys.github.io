// Manette de l'invité : lue chez lui (manette standard ou clavier), envoyée en 13 octets, relue chez l'hôte.
// Boutons dans l'ordre du navigateur : 0 A, 1 B, 2 X, 3 Y, 4 LB, 5 RB, 6 LT, 7 RT, 8 Select, 9 Start, 10-11 sticks, 12-15 croix, 16 Guide.
export const NOMS = ["A", "B", "X", "Y", "LB", "RB", "LT", "RT", "Select", "Start", "Stick G", "Stick D", "Haut", "Bas", "Gauche", "Droite", "Guide"];

// Clavier, par place des touches (KeyW = Z en AZERTY) : boutons, et [axe, sens] pour le stick gauche
export const TOUCHES = { Space: 0, KeyC: 1, KeyX: 2, KeyV: 3, KeyQ: 4, KeyE: 5, KeyF: 6, KeyG: 7, Backspace: 8, Enter: 9, Digit1: 12, Digit2: 13, Digit3: 14, Digit4: 15 };
export const STICK = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [1, -1], ArrowDown: [1, 1], KeyA: [0, -1], KeyD: [0, 1], KeyW: [1, -1], KeyS: [1, 1] };

// État : { boutons (17 bits), axes [gauche x, y, droite x, y] de -1 à 1, gachettes [LT, RT] de 0 à 1 }
export function lire(pad, appuyees) {
  const e = { boutons: 0, axes: [0, 0, 0, 0], gachettes: [0, 0] };
  if (pad) {
    pad.buttons.slice(0, 17).forEach((b, i) => { if (b.pressed) e.boutons |= 1 << i; });
    e.axes = e.axes.map((_, i) => (Math.abs(pad.axes[i] ?? 0) > 0.12 ? pad.axes[i] : 0)); // petit jeu des sticks au repos
    e.gachettes = [pad.buttons[6]?.value ?? 0, pad.buttons[7]?.value ?? 0];
  }
  for (const c of appuyees) {
    if (c in TOUCHES) e.boutons |= 1 << TOUCHES[c];
    if (c in STICK) e.axes[STICK[c][0]] = STICK[c][1];
  }
  for (const i of [0, 1]) if (e.boutons >> 6 + i & 1 && !e.gachettes[i]) e.gachettes[i] = 1;
  return e;
}

export function encoder(numero, e) {
  const v = new DataView(new ArrayBuffer(13));
  v.setUint32(0, numero);
  v.setUint8(4, e.boutons >> 16);
  v.setUint16(5, e.boutons & 0xffff);
  e.axes.forEach((a, i) => v.setInt8(7 + i, Math.round(a * 127)));
  e.gachettes.forEach((g, i) => v.setUint8(11 + i, Math.round(g * 255)));
  return v.buffer;
}

// Renvoie null si le message n'a pas la bonne forme.
export function decoder(tampon) {
  if (!(tampon instanceof ArrayBuffer) || tampon.byteLength !== 13) return null;
  const v = new DataView(tampon);
  return {
    numero: v.getUint32(0),
    boutons: (v.getUint8(4) & 1) << 16 | v.getUint16(5),
    axes: [7, 8, 9, 10].map((o) => Math.max(-1, v.getInt8(o) / 127)),
    gachettes: [v.getUint8(11) / 255, v.getUint8(12) / 255],
  };
}
