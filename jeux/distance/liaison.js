// Liaison directe entre deux navigateurs (WebRTC) : l'hôte envoie image et son, l'invité envoie sa manette.
// Sert aussi sans image (jeux/deux) : `flux` et `video` valent alors null et le canal « manette » marche dans les deux sens.
// Le relais MQTT ne sert qu'à se trouver. Il est public : tout y passe chiffré avec la clé du lien d'invitation,
// donc seul celui qui a le lien peut voir l'écran de l'hôte (et les adresses IP échangées restent cachées).
import { rejoindre } from "../../commun/salle.js?v=11";

const STUN = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun.cloudflare.com:3478"] }];
// shortcut: pas de relais vidéo (TURN) ; s'il arrive que deux box refusent la liaison directe, en ajouter un ici

export const enTexte = (octets) => btoa(String.fromCharCode(...octets)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const enOctets = (texte) => Uint8Array.from(atob(texte.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
export const nouvelleCle = () => enTexte(crypto.getRandomValues(new Uint8Array(16)));
export const cleValide = (c) => /^[\w-]{22}$/.test(c);

export async function coffre(cle) {
  const secret = await crypto.subtle.importKey("raw", enOctets(cle), "AES-GCM", false, ["encrypt", "decrypt"]);
  return {
    async fermer(objet) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const c = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, secret, new TextEncoder().encode(JSON.stringify(objet)));
      let s = "";
      for (const o of new Uint8Array(c)) s += String.fromCharCode(o);
      return { iv: enTexte(iv), c: btoa(s) };
    },
    // null si le message n'a pas été chiffré avec cette clé
    async ouvrir(m) {
      try {
        const clair = await crypto.subtle.decrypt({ name: "AES-GCM", iv: enOctets(m.iv) }, secret, Uint8Array.from(atob(m.c), (x) => x.charCodeAt(0)));
        return JSON.parse(new TextDecoder().decode(clair));
      } catch {
        return null;
      }
    },
  };
}

// Boîte aux lettres chiffrée du salon : envoyer(objet), et `recevoir(objet, id)` pour chaque message valable.
async function courrier(cle, recevoir, salon) {
  const c = await coffre(cle);
  const empreinte = new Uint8Array(await crypto.subtle.digest("SHA-256", enOctets(cle)));
  const reseau = rejoindre("distance-" + enTexte(empreinte.slice(0, 9)), async (m) => {
    const objet = await c.ouvrir(m);
    if (objet && !ferme) recevoir(objet, m.id);
  }, salon);
  let ferme = false;
  return { id: reseau.id, connecte: reseau.connecte, fermer() { ferme = true; reseau.quitter(); }, envoyer: async (o) => reseau.envoyer({ ...(await c.fermer(o)), pseudo: "" }, true) };
}

// Attend que toutes les adresses soient trouvées : un seul message au lieu de dix (le relais limite le débit)
const adressesPretes = (pc) => new Promise((ok) => {
  if (pc.iceGatheringState === "complete") return ok();
  pc.addEventListener("icegatheringstatechange", () => { if (pc.iceGatheringState === "complete") ok(); });
  setTimeout(ok, 2500);
});

// --- L'hôte. `flux()` renvoie { video, son } (pistes ou null) ; actions : etat(texte, nom), pret(), manette(buffer), message(objet), octets(buffer) ---
// `salon` : seulement si les deux joueurs ne sont pas dans le même (adversaires du lobby de jeux/deux)
export async function heberger(cle, nom, flux, actions, salon) {
  let pc = null;
  let invite = null;
  let texte = null;
  let manette = null;
  let appele = -Infinity;
  const boite = await courrier(cle, async (m, id) => {
    if (m.type === "coucou") {
      if (pc?.connectionState === "connected" && texte?.readyState === "open") return; // la place est déjà prise
      if (performance.now() - appele < 8000) return; // appel en cours ; passé ce délai un message s'est perdu, on rappelle
      appele = performance.now();
      invite = id;
      await appeler(String(m.nom).slice(0, 16));
    } else if (m.type === "reponse" && id === invite && pc?.signalingState === "have-local-offer") {
      await pc.setRemoteDescription({ type: "answer", sdp: m.sdp });
    }
  }, salon);
  const fermer = () => { const p = pc; pc = null; boite.fermer(); p?.close(); };
  addEventListener("pagehide", fermer);

  async function appeler(nomInvite) {
    pc?.close();
    const p = pc = new RTCPeerConnection({ iceServers: STUN });
    p.addEventListener("connectionstatechange", () => { if (p === pc) actions.etat(p.connectionState, nomInvite); });
    let tv = null;
    if (flux) {
      const { video, son } = flux();
      tv = p.addTransceiver(video ?? "video", { direction: "sendonly" });
      p.addTransceiver(son ?? "audio", { direction: "sendonly" });
      const codecs = RTCRtpSender.getCapabilities("video")?.codecs ?? [];
      const h264 = (c) => c.mimeType === "video/H264";
      tv.setCodecPreferences?.([...codecs.filter(h264), ...codecs.filter((c) => !h264(c))]); // souvent encodé par la carte graphique
    }
    texte = p.createDataChannel("texte");
    const t = texte;
    t.binaryType = "arraybuffer";
    t.addEventListener("open", () => actions.pret());
    manette = p.createDataChannel("manette", { ordered: false, maxRetransmits: 0 }); // une position perdue est remplacée par la suivante
    manette.binaryType = "arraybuffer";
    manette.addEventListener("message", (e) => actions.manette(e.data));
    t.addEventListener("message", (e) => {
      if (e.data instanceof ArrayBuffer) return actions.octets?.(e.data);
      const m = lireJson(e.data);
      if (m?.type === "ping") t.send(JSON.stringify({ type: "pong", t: m.t }));
      else if (m) actions.message(m);
    });
    t.addEventListener("close", () => { if (p === pc) actions.etat("closed", nomInvite); });
    await p.setLocalDescription(await p.createOffer());
    await adressesPretes(p);
    if (p !== pc) return;
    const r = tv?.sender.getParameters();
    if (r?.encodings?.[0]) {
      Object.assign(r.encodings[0], { maxBitrate: 15e6, maxFramerate: 60, priority: "high", networkPriority: "high" });
      r.degradationPreference = "maintain-framerate"; // mieux vaut une image moins nette qu'une image en retard
      await tv.sender.setParameters(r).catch(() => {});
    }
    actions.etat("appel", nomInvite);
    await boite.envoyer({ type: "offre", nom, sdp: p.localDescription.sdp, pour: invite });
  }
  return {
    connecte: boite.connecte,
    pc: () => pc,
    fermer() { removeEventListener("pagehide", fermer); fermer(); },
    envoyer: (o) => { if (texte?.readyState === "open") texte.send(JSON.stringify(o)); },
    envoyerOctets: (b) => { if (texte?.readyState === "open") texte.send(b); },
    envoyerManette: (b) => { if (manette?.readyState === "open") manette.send(b); },
    // changer ce qui est partagé sans couper la liaison
    changerFlux: () => Promise.all((pc?.getTransceivers() ?? []).map((t, i) => t.sender.replaceTrack([flux().video, flux().son][i] ?? null))),
  };
}

// --- L'invité ---
export async function rejoindreHote(cle, nom, video, actions, salon) {
  let pc = null;
  let texte = null;
  let manette = null;
  const boite = await courrier(cle, async (m, id) => {
    if (m.type !== "offre" || m.pour !== boite.id) return;
    pc?.close();
    const p = pc = new RTCPeerConnection({ iceServers: STUN });
    const nomHote = String(m.nom).slice(0, 16);
    p.addEventListener("connectionstatechange", () => { if (p === pc) actions.etat(p.connectionState, nomHote); });
    p.addEventListener("datachannel", ({ channel }) => {
      channel.binaryType = "arraybuffer";
      if (channel.label === "manette") {
        manette = channel;
        channel.addEventListener("message", (e) => actions.manette?.(e.data));
        return;
      }
      texte = channel;
      channel.addEventListener("message", (e) => { if (e.data instanceof ArrayBuffer) return actions.octets?.(e.data); const o = lireJson(e.data); if (o) actions.message(o); });
      channel.addEventListener("close", () => { if (p === pc) actions.etat("closed", nomHote); });
    });
    const recu = new MediaStream();
    p.addEventListener("track", ({ track, receiver }) => {
      receiver.jitterBufferTarget = 0; // afficher l'image dès qu'elle arrive
      receiver.playoutDelayHint = 0;
      recu.addTrack(track);
      video.srcObject = recu;
    });
    await p.setRemoteDescription({ type: "offer", sdp: m.sdp });
    const reponse = await p.createAnswer();
    const sdp = reponse.sdp.replace(/useinbandfec=1/g, "useinbandfec=1;stereo=1;maxaveragebitrate=192000") // son du jeu, pas une voix
      .replace(/(level-asymmetry-allowed=1[^\r\n]*)/g, "$1;x-google-start-bitrate=8000;x-google-min-bitrate=2500"); // net dès le départ (Chrome partait de 300 kbit/s)
    await p.setLocalDescription({ type: "answer", sdp });
    await adressesPretes(p);
    if (p === pc) await boite.envoyer({ type: "reponse", sdp: p.localDescription.sdp });
  }, salon);
  const sonner = () => { if (!pc || ["failed", "closed", "disconnected"].includes(pc.connectionState) || texte?.readyState === "closed") boite.envoyer({ type: "coucou", nom }); };
  const reveil = setInterval(sonner, 2000);
  const fermer = () => { const p = pc; pc = null; clearInterval(reveil); boite.fermer(); p?.close(); };
  addEventListener("pagehide", fermer);
  return {
    connecte: boite.connecte,
    pc: () => pc,
    fermer() { removeEventListener("pagehide", fermer); fermer(); },
    envoyer: (o) => { if (texte?.readyState === "open") texte.send(JSON.stringify(o)); },
    envoyerManette: (b) => { if (manette?.readyState === "open" && manette.bufferedAmount < 2000) manette.send(b); },
  };
}

function lireJson(d) {
  try {
    const o = JSON.parse(d);
    return o && typeof o === "object" ? o : null;
  } catch {
    return null;
  }
}

// Chiffres de la liaison : { ping (ms), relais, ipv6, images, largeur, hauteur, debit (Mbit/s), codec, son (force moyenne du son envoyé, 0 à 1) }
let avant = null;
let avantSon = { e: 0, d: 0 };
export async function chiffres(pc) {
  const s = [...(await pc.getStats()).values()];
  const transport = s.find((x) => x.type === "transport");
  const paire = s.find((x) => x.id === transport?.selectedCandidatePairId);
  const image = s.find((x) => x.kind === "video" && (x.type === "inbound-rtp" || x.type === "outbound-rtp"));
  const local = s.find((x) => x.id === paire?.localCandidateId);
  const octets = image?.bytesReceived ?? image?.bytesSent ?? 0;
  const piste = s.find((x) => x.type === "media-source" && x.kind === "audio");
  const energie = { e: piste?.totalAudioEnergy ?? 0, d: piste?.totalSamplesDuration ?? 0 };
  const duree = energie.d - avantSon.d;
  const son = duree > 0 ? Math.sqrt(Math.max(0, energie.e - avantSon.e) / duree) : 0;
  avantSon = energie;
  const debit = avant && image ? (octets - avant.octets) * 8 / (image.timestamp - avant.t) / 1000 : 0;
  avant = image && { octets, t: image.timestamp };
  return {
    ping: paire?.currentRoundTripTime === undefined ? null : Math.round(paire.currentRoundTripTime * 1000),
    ipv6: (local?.address ?? "").includes(":"),
    images: Math.round(image?.framesPerSecond ?? 0), largeur: image?.frameWidth ?? 0, hauteur: image?.frameHeight ?? 0, debit: Math.max(0, debit), son,
    codec: s.find((x) => x.id === image?.codecId)?.mimeType?.replace("video/", "") ?? "",
  };
}
