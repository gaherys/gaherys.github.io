// Relie la page de l'hôte au petit programme SalleDeJeux-manette.bat, qui donne la manette de l'invité à Dolphin.
// `dire` reçoit "absent" (programme pas ouvert), "attente" (Dolphin pas ouvert) ou "dolphin" (tout est branché).
export function brancherPont(dire) {
  let prise = null;
  (function ouvrir() {
    prise = new WebSocket("ws://localhost:26771");
    prise.addEventListener("message", (e) => dire(e.data === "dolphin" ? "dolphin" : "attente"));
    prise.addEventListener("close", () => { dire("absent"); setTimeout(ouvrir, 2000); });
  })();
  return (tampon) => { if (prise.readyState === WebSocket.OPEN) prise.send(tampon); };
}
