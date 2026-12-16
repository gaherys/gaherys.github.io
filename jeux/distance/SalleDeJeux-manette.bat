<# : La Salle de Jeux - passe la manette de ton pote a Dolphin. Lisible en entier dans le bloc-notes.
@echo off
title Salle de Jeux - manette du pote
set "SALLE_FICHIER=%~f0"
powershell -NoProfile -Command "Invoke-Expression ([IO.File]::ReadAllText($env:SALLE_FICHIER))"
pause
exit /b
#>
# 1. Ajoute à Dolphin deux profils de manette et l'adresse de ce programme (les autres réglages ne bougent pas).
# 2. Reçoit la manette de l'invité depuis la page du site (ws://localhost:26771, site refusé si ce n'est pas le nôtre)
#    et la donne à Dolphin avec le protocole « cemuhook / DSU » (udp 127.0.0.1:26770). Rien n'est ouvert vers internet.
$ErrorActionPreference = 'Stop'
try {

# --- Réglages de Dolphin ---
$ici = Split-Path $env:SALLE_FICHIER
$mesDocs = Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'Dolphin Emulator'
$choisi = (Get-ItemProperty 'HKCU:\Software\Dolphin Emulator' -ErrorAction SilentlyContinue).UserConfigPath
# Même ordre que Dolphin ; pour un Dolphin « portable », mettre ce fichier à côté de Dolphin.exe
$dossier = if (Test-Path (Join-Path $ici 'portable.txt')) { Join-Path $ici 'User' }
  elseif ($choisi) { $choisi }
  elseif (Test-Path $mesDocs) { $mesDocs }
  else { Join-Path ([Environment]::GetFolderPath('ApplicationData')) 'Dolphin Emulator' }
$config = Join-Path $dossier 'Config'
$profils = Join-Path $config 'Profiles\Wiimote'
New-Item -ItemType Directory -Force $profils | Out-Null

# Wiimote + Nunchuk : stick = bouger, A = sauter, X ou gâchette droite = coup d'épée, gâchette gauche = se protéger, B = Soul Surge.
# Auto-Hide : sans lui, le pointeur posé au milieu de l'écran change la sélection dans les menus
$commun = @'
Extension = Nunchuk
Nunchuk/Stick/Up = `Left Y+`
Nunchuk/Stick/Down = `Left Y-`
Nunchuk/Stick/Left = `Left X-`
Nunchuk/Stick/Right = `Left X+`
IR/Up = `Right Y+`
IR/Down = `Right Y-`
IR/Left = `Right X-`
IR/Right = `Right X+`
IR/Auto-Hide = True
D-Pad/Up = `Pad N`
D-Pad/Down = `Pad S`
D-Pad/Left = `Pad W`
D-Pad/Right = `Pad E`
'@
$pote = @'
[Profile]
Device = DSUClient/0/SalleDeJeux
Buttons/A = `Cross`
Buttons/B = `Circle`
Buttons/1 = `Triangle`
Buttons/2 = `L3`
Buttons/- = `Share`
Buttons/+ = `Options`
Buttons/Home = `PS`
Nunchuk/Buttons/C = `L1`
Nunchuk/Buttons/Z = `L2`
Shake/X = `Square` | `R1` | `R2`
Shake/Y = `Square` | `R1` | `R2`
Shake/Z = `Square` | `R1` | `R2`
'@
$hote = @'
[Profile]
Device = XInput/0/Gamepad
Buttons/A = `Button A`
Buttons/B = `Button B`
Buttons/1 = `Button Y`
Buttons/2 = `Thumb L`
Buttons/- = `Back`
Buttons/+ = `Start`
Buttons/Home = `Guide`
Nunchuk/Buttons/C = `Shoulder L`
Nunchuk/Buttons/Z = `Trigger L`
Shake/X = `Button X` | `Shoulder R` | `Trigger R`
Shake/Y = `Button X` | `Shoulder R` | `Trigger R`
Shake/Z = `Button X` | `Shoulder R` | `Trigger R`
'@
# Créés une seule fois : si l'hôte les modifie dans Dolphin, on garde ses changements
foreach ($p in @(@('Salle de jeux - pote', $pote), @('Salle de jeux - hote (manette Xbox)', $hote))) {
  $f = Join-Path $profils ($p[0] + '.ini')
  if (-not (Test-Path $f)) { [IO.File]::WriteAllText($f, $p[1] + "`r`n" + $commun + "`r`n") }
}

$ini = Join-Path $config 'DSUClient.ini'
$texte = if (Test-Path $ini) { [IO.File]::ReadAllText($ini) } else { '' }
$serveur = 'SalleDeJeux:127.0.0.1:26770;'
$entrees = if ($texte -match '(?m)^\s*Entries\s*=[ \t]*(.*?)\s*$') { $Matches[1] } else { '' }
if ($entrees -notlike "*$serveur*" -or $texte -notmatch '(?m)^\s*Enabled\s*=\s*True\s*$') {
  if (Get-Process Dolphin -ErrorAction SilentlyContinue) {
    Write-Host "Ferme Dolphin : il doit être fermé pour que je le règle (juste cette fois)." -ForegroundColor Yellow
    while (Get-Process Dolphin -ErrorAction SilentlyContinue) { Start-Sleep 1 }
  }
  if ($entrees -and -not $entrees.EndsWith(';')) { $entrees += ';' }
  if ($entrees -notlike "*$serveur*") { $entrees += $serveur }
  $autres = $texte -split "\r?\n" | Where-Object { $_.Trim() -and $_ -notmatch '^\s*(\[Server\]|Enabled\s*=|Entries\s*=)' }
  [IO.File]::WriteAllText($ini, ((@('[Server]', 'Enabled = True', "Entries = $entrees") + $autres) -join "`r`n") + "`r`n")
}
Write-Host "Dolphin est réglé ($dossier)."

# --- Le pont entre la page et Dolphin ---
Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Net;
using System.Net.Sockets;
using System.Net.WebSockets;
using System.Text;
using System.Threading;
using System.Threading.Tasks;

public static class Pont {
  static readonly string[] Sites = { "https://gaherys.github.io" };
  static readonly object verrou = new object();
  static readonly Dictionary<IPEndPoint, DateTime> abonnes = new Dictionary<IPEndPoint, DateTime>();
  static byte[] manette = new byte[13]; // dernier état reçu : voir jeux/distance/manette.js
  static bool repos = true;
  static DateTime recu, vuDolphin;
  static uint compteur;
  static UdpClient udp;
  static WebSocket page;

  public static void Lancer() {
    udp = new UdpClient(new IPEndPoint(IPAddress.Loopback, 26770));
    udp.Client.IOControl(-1744830452, new byte[4], null); // ne pas planter quand Dolphin se ferme
    var ecoute = new HttpListener();
    ecoute.Prefixes.Add("http://localhost:26771/");
    ecoute.Start();
    new Thread(EcouterDolphin) { IsBackground = true }.Start();
    new Thread(Surveiller) { IsBackground = true }.Start();
    while (true) { var ignore = Page(ecoute.GetContext()); }
  }

  static async Task Page(HttpListenerContext c) {
    if (!c.Request.IsLocal || !c.Request.IsWebSocketRequest || Array.IndexOf(Sites, c.Request.Headers["Origin"]) < 0) {
      c.Response.StatusCode = 403;
      c.Response.Close();
      return;
    }
    WebSocket ws = null;
    try {
      ws = (await c.AcceptWebSocketAsync(null)).WebSocket;
      page = ws;
      var b = new byte[64];
      while (ws.State == WebSocketState.Open) {
        var r = await ws.ReceiveAsync(new ArraySegment<byte>(b), CancellationToken.None);
        if (r.MessageType == WebSocketMessageType.Close) break;
        if (r.MessageType == WebSocketMessageType.Binary && r.EndOfMessage && r.Count == 13 && page == ws)
          lock (verrou) { Array.Copy(b, manette, 13); recu = DateTime.UtcNow; repos = false; Envoyer(); }
      }
    } catch (Exception) { // page fermée d'un coup : pareil qu'une fermeture normale
    } finally {
      if (page == ws) page = null;
      if (ws != null) ws.Dispose();
    }
  }

  // Relâche tout si la page se tait, et tient l'hôte au courant (ici et sur la page)
  static void Surveiller() {
    string avant = "";
    for (int tour = 0; ; tour++) {
      Thread.Sleep(100);
      bool dolphin;
      lock (verrou) {
        if (!repos && DateTime.UtcNow - recu > TimeSpan.FromMilliseconds(500)) { manette = new byte[13]; repos = true; }
        Envoyer();
        dolphin = DateTime.UtcNow - vuDolphin < TimeSpan.FromSeconds(3);
      }
      var p = page;
      string etat = "Page du site : " + (p == null ? "pas encore branchée" : "branchée") + " | Dolphin : " + (dolphin ? "branché" : "pas encore ouvert");
      if (etat != avant) Console.WriteLine(avant = etat);
      if (p != null && tour % 10 == 0) {
        try { p.SendAsync(new ArraySegment<byte>(Encoding.UTF8.GetBytes(dolphin ? "dolphin" : "attente")), WebSocketMessageType.Text, true, CancellationToken.None).Wait(500); }
        catch (Exception) { } // la page vient de partir
      }
    }
  }

  static void EcouterDolphin() {
    while (true) {
      try {
        IPEndPoint de = null;
        byte[] m = udp.Receive(ref de);
        if (m.Length < 20 || Encoding.ASCII.GetString(m, 0, 4) != "DSUC") continue;
        lock (verrou) {
          vuDolphin = DateTime.UtcNow;
          switch (BitConverter.ToUInt32(m, 16)) {
            case 0x100000: Repondre(0x100000, new byte[] { 0xE9, 3, 0, 0 }, de); break;
            case 0x100001:
              if (m.Length < 24) break;
              int n = Math.Min(4, BitConverter.ToInt32(m, 20));
              for (int i = 0; i < n && 24 + i < m.Length; i++) {
                var info = new byte[12];
                info[0] = m[24 + i];
                if (info[0] == 0) Identite(info);
                Repondre(0x100001, info, de);
              }
              break;
            case 0x100002: abonnes[de] = DateTime.UtcNow; Envoyer(); break;
          }
        }
      } catch (SocketException) { }
    }
  }

  // Une seule manette, toujours « branchée » pour que Dolphin ne perde pas son réglage entre deux parties
  static void Identite(byte[] d) { d[1] = 2; d[2] = 2; d[3] = 1; d[9] = 1; d[10] = 5; }

  static void Envoyer() {
    if (abonnes.Count == 0) return;
    foreach (var a in new List<IPEndPoint>(abonnes.Keys))
      if (DateTime.UtcNow - abonnes[a] > TimeSpan.FromSeconds(5)) abonnes.Remove(a);
    int b = (manette[4] & 1) << 16 | manette[5] << 8 | manette[6];
    Func<int, int> bouton = i => b >> i & 1;
    var d = new byte[80];
    Identite(d);
    d[11] = 1;
    BitConverter.GetBytes(++compteur).CopyTo(d, 12);
    // boutons du navigateur -> manette PlayStation, l'ordre que Dolphin attend
    d[16] = (byte)(bouton(8) | bouton(10) << 1 | bouton(11) << 2 | bouton(9) << 3 | bouton(12) << 4 | bouton(15) << 5 | bouton(13) << 6 | bouton(14) << 7);
    d[17] = (byte)(bouton(6) | bouton(7) << 1 | bouton(4) << 2 | bouton(5) << 3 | bouton(3) << 4 | bouton(1) << 5 | bouton(0) << 6 | bouton(2) << 7);
    d[18] = (byte)bouton(16);
    for (int i = 0; i < 4; i++) d[20 + i] = (byte)(128 + (i % 2 == 0 ? 1 : -1) * Math.Max(-127, (int)(sbyte)manette[7 + i]));
    int[] analogiques = { 14, 13, 15, 12, 2, 0, 1, 3, 5, 4 }; // gauche bas droite haut, carré croix rond triangle, R1 L1
    for (int i = 0; i < 10; i++) d[24 + i] = (byte)(255 * bouton(analogiques[i]));
    d[34] = manette[12];
    d[35] = manette[11];
    foreach (var a in abonnes.Keys) Repondre(0x100002, d, a);
  }

  static void Repondre(uint type, byte[] contenu, IPEndPoint a) {
    var m = new byte[20 + contenu.Length];
    Encoding.ASCII.GetBytes("DSUS").CopyTo(m, 0);
    BitConverter.GetBytes((ushort)1001).CopyTo(m, 4);
    BitConverter.GetBytes((ushort)(m.Length - 16)).CopyTo(m, 6);
    BitConverter.GetBytes(type).CopyTo(m, 16);
    contenu.CopyTo(m, 20);
    uint crc = 0xFFFFFFFF;
    foreach (byte o in m) {
      crc ^= o;
      for (int k = 0; k < 8; k++) crc = (crc & 1) == 1 ? crc >> 1 ^ 0xEDB88320 : crc >> 1;
    }
    BitConverter.GetBytes(~crc).CopyTo(m, 8);
    udp.Send(m, m.Length, a);
  }
}
'@
Write-Host "Laisse cette fenêtre ouverte pendant que vous jouez. Pour arrêter, ferme-la.`n"
[Pont]::Lancer()

} catch {
  $m = $_.Exception.GetBaseException().Message
  Write-Host "Ça n'a pas marché : $m" -ForegroundColor Red
  Write-Host "Si ce programme est déjà ouvert dans une autre fenêtre, ferme-la puis réessaie."
}
