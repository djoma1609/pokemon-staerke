# Die Stärke der Pokémon – Einrichtung

So arbeitet die App, genau wie bei Verträge:

```
Handy (Web-App)  ──Fotos + Auftrag──▶  OneDrive  ──sofort──▶  Wächter am Laptop → Claude Code
       ▲                               App-Ordner                         bewertet, Preis
       └──────────── Ergebnis ◀────────────┘  ◀──────── Ergebnis ─────────┘
```

- Das **Handy** fotografiert nur und zeigt das Album.
- Am **Laptop** läuft ein unsichtbarer **Wächter**. Sobald ein Auftrag ankommt, startet er die Bewertung mit **Claude Code** über euer Claude-Abo. Es wird nicht im festen Takt geprüft.
- Die Handy-App schaut alle 20 Sekunden nach, solange eine Karte frisch unterwegs ist, und zeigt das Ergebnis von selbst.
- Es gibt **keinen API-Schlüssel** und keine Zusatzkosten pro Karte.
- Ist der Laptop aus, warten die Karten. Die App zeigt dann „Der Laptop schläft gerade“.

Einmal einzurichten sind vier Dinge: die Web-Adresse, die Microsoft-Registrierung für OneDrive, der Laptop und das Handy.

## 1. App ins Internet stellen (GitHub Pages, wie Verträge)

Die Kamera im Handy-Browser braucht eine HTTPS-Adresse. Wie bei Verträge übernimmt das GitHub Pages:

1. Auf github.com das Repository `pokemon-staerke` öffnen → **Settings** → ganz unten „Danger Zone“ → **Change visibility** → **Make public** (wie bei Verträge).
2. Links **Pages** öffnen.
3. Unter „Build and deployment“: Source **Deploy from a branch**, Branch **main**, Ordner **/ (root)**, **Save**.
4. Nach ein bis zwei Minuten ist die App erreichbar unter `https://djoma1609.github.io/pokemon-staerke/`.

Das Repository ist öffentlich (wie Verträge), weil GitHub Pages sonst einen bezahlten Plan braucht. Deshalb gehören nie Schlüssel, Fotos oder Sammlungsdaten hinein (siehe CLAUDE.md).

Hinweis: Alle Seiten unter `djoma1609.github.io` teilen sich den Browser-Speicher. Die Microsoft-Anmeldung dieser App liegt dort mit; sie darf nur den OneDrive-App-Ordner der App lesen und schreiben, nichts sonst.

## 2. Microsoft-App für OneDrive registrieren

1. Im Microsoft Entra Admin Center (entra.microsoft.com) unter **App-Registrierungen** → **Neue Registrierung**.
2. Name: **Pokemon Staerke** (genau so; der Laptop sucht den OneDrive-Ordner unter diesem Namen).
3. Unterstützte Kontotypen: eine Auswahl, die **persönliche Microsoft-Konten** einschließt.
4. Plattform **Single-Page-Anwendung (SPA)** mit der Umleitungs-URI `https://djoma1609.github.io/pokemon-staerke/` (genau die Adresse, die die App im Eltern-Bereich unter „Redirect-URI“ anzeigt).
5. Unter **API-Berechtigungen** die delegierte Microsoft-Graph-Berechtigung **Files.ReadWrite.AppFolder** hinzufügen. Damit darf die App nur in ihren eigenen Ordner, nicht ins restliche OneDrive.
6. Die **Anwendungs-ID (Client-ID)** kopieren. Sie ist kein Geheimnis und darf auch in `config.js`.

Für die Registrierung verlangt Microsoft unter Umständen ein (kostenloses) Azure-Konto. Die Menüs ändern sich gelegentlich; die Begriffe oben sind die entscheidenden.

## 3. Laptop einrichten (einmal)

Voraussetzungen: Windows-Laptop mit OneDrive (gleiches Microsoft-Konto wie auf dem Handy) und Claude Code.

1. **Claude Code** installieren (falls noch nicht da, siehe code.claude.com) und einmal in PowerShell `claude` starten und mit eurem Claude-Konto anmelden. Danach mit `/exit` beenden.
2. Den Ordner `laptop` aus dem Repository auf den Laptop kopieren, zum Beispiel nach `C:\Users\<du>\OneDrive\Claude Struktur\pokemon-karten-app\laptop`.
3. Auf dem Handy einmal mit OneDrive verbinden (Schritt 4) und eine Karte scannen. Dadurch legt OneDrive den App-Ordner an: `OneDrive\Anwendungen\Pokemon Staerke` (auf Englisch `Apps\Pokemon Staerke`).
4. In PowerShell im Ordner `laptop` prüfen:
   ```
   powershell -NoProfile -ExecutionPolicy Bypass -File .\bewerten.ps1 -Test
   ```
   Es sollte den App-Ordner, Claude Code und die wartende Karte anzeigen.
5. Den Wächter einrichten (startet ab jetzt bei jeder Anmeldung am Laptop, ohne Fenster):
   ```
   powershell -NoProfile -ExecutionPolicy Bypass -File .\aufgabe-einrichten.ps1
   ```
   Entfernen geht mit demselben Befehl und `-Entfernen`.

Optional: `einstellungen.beispiel.json` nach `einstellungen.json` kopieren und anpassen:

| Feld | Bedeutung |
|---|---|
| `appName` | Name des OneDrive-App-Ordners (= Name der Microsoft-Registrierung) |
| `appOrdner` | Voller Pfad, falls der Ordner nicht automatisch gefunden wird |
| `claudeBefehl` | Pfad zu Claude Code, falls `claude` nicht gefunden wird |
| `modell` | `sonnet` (Standard, schnell und gut genug), `opus` (gründlicher, langsamer), `haiku` (am schnellsten, erkennt seltene Karten schlechter), leer = Voreinstellung von Claude Code |
| `zuschneiden` | `true` = zusätzlich ein aufrechtes Bild nur der Karte (`…_karte.jpg`) anlegen; das Originalfoto bleibt |
| `maxProTag` | Höchstens so viele Bewertungen pro Tag (schont das Abo-Kontingent) |

Protokoll: `%LOCALAPPDATA%\pokemon-staerke\protokoll.txt`. Das Skript löscht nie etwas: erledigte Aufträge wandern nach `eingang\erledigt\`.

## 4. Handy einrichten

1. `https://djoma1609.github.io/pokemon-staerke/` auf dem Handy öffnen.
2. Unten auf **Eltern** tippen und die Rechenaufgabe lösen.
3. Client-ID eintragen, **Speichern**, dann **Mit OneDrive verbinden** und mit dem Microsoft-Konto anmelden.
4. Zum Startbildschirm hinzufügen (iPhone: Teilen → „Zum Home-Bildschirm“; Android: Menü → „App installieren“).
5. iPhone 7 und ähnlich alte Geräte: iOS auf den neuesten Stand bringen (mindestens iOS 15.4, sonst öffnen sich die Fenster der App nicht).

## Ideen-Helfer

Oben auf der Startseite **nach unten ziehen** (oder auf **Idee** tippen). Euer Kind schreibt oder diktiert eine Idee für die App (rosa Mikrofon im Eingabefeld). Der Laptop antwortet mit Claude Code in kurzen, kindgerechten Sätzen und hilft, die Idee klar zu machen. Ist sie fertig geplant, sagt der Helfer: „Hol jetzt Mama oder Papa“. Die Zusammenfassung steht dann im **Eltern-Bereich** unter „Ideen eures Kindes“ (★ = bereit zum Bauen).

- Claude bekommt dabei keine Werkzeuge: Es kann am Laptop nichts lesen oder ausführen, nur antworten.
- Höchstens `maxIdeenProTag` Antworten pro Tag (Standard 40).
- Diktieren: Auf iPhone und iPad öffnet das rosa Mikrofon die Tastatur, gesprochen wird über das Mikrofon der Tastatur (neben der Leertaste). Die Spracherkennung im Browser ist dort unter iOS 15 unzuverlässig. Auf anderen Handys hört die App selbst zu und fällt sonst auf die Tastatur zurück.
- Fehlt auf der iPhone-Tastatur das Mikrofon: *Einstellungen → Allgemein → Tastatur → Diktierfunktion aktivieren*. Bei Bildschirmzeit zusätzlich *Bildschirmzeit → Beschränkungen → Erlaubte Apps → Siri & Diktierfunktion* erlauben.

## Wo liegen die Daten?

In OneDrive unter **Anwendungen / Pokemon Staerke**:

- `fotos/` – alle Kartenfotos; nach der Bewertung benannt nach Karte und Nummer, z. B. `Glurak_ex_125_197_…_vorne.jpg`
- `eingang/` – Aufträge vom Handy an den Laptop (`erledigt/` = abgearbeitet)
- `ergebnisse/` – Bewertungen vom Laptop an das Handy
- `laptop-status.json` – wann der Laptop zuletzt nachgeschaut hat
- `sammlung.csv` – die Sammlung als Liste, lässt sich direkt in Excel öffnen
- `sammlung.json` – die Sammlung für die App (nicht von Hand ändern; schreibt nur das Handy)

## Woher kommen die Bewertungen?

- **Erkennung, Übersetzung, Zustand:** Claude Code schaut sich die Fotos am Laptop an. Die Zustands-Note ist eine Einschätzung aus dem Foto, kein professionelles Grading.
- **Wert:** Der Laptop sucht den Cardmarket-Preis über die freie Pokémon-TCG-API (api.pokemontcg.io) und die App rechnet ihn je nach Zustand herunter. Findet er nichts (z. B. bei japanischen Karten), zeigt die App eine gekennzeichnete Schätzung von Claude. Die Preise gelten für die englische Ausgabe; deutsche Karten können etwas abweichen.
- Im Kartenblatt lassen sich Name, Set, Nummer und ein eigener Preis jederzeit ändern.

## Wenn etwas hakt

| Die App zeigt … | Was tun |
|---|---|
| „Fast fertig!“ | OneDrive ist nicht verbunden → Eltern-Bereich |
| „Er hat sich noch nicht gemeldet“ | Laptop-Schritte 3–5 prüfen, `bewerten.ps1 -Test` ausführen |
| „Der Laptop schläft gerade“ | Laptop einschalten und anmelden; OneDrive muss laufen |
| „Am Laptop fehlt Claude Code“ / Anmeldung | Am Laptop `claude` starten und neu anmelden |
| „Tageslimit erreicht“ | Morgen geht es weiter, oder `maxProTag` erhöhen |
| Kein Mikrofon auf der iPhone-Tastatur | Diktierfunktion einschalten, bei Bildschirmzeit „Siri & Diktierfunktion“ erlauben (siehe Ideen-Helfer) |
| Rote Meldung „braucht ein Update“ | iOS aktualisieren: Einstellungen → Allgemein → Softwareupdate |
| Karte mit „Hat nicht geklappt“ | Antippen → „Noch mal versuchen“ oder neu fotografieren |

## Rechtliches

Für die private Nutzung in der Familie gedacht. Pokémon ist eine Marke von Nintendo / The Pokémon Company; die App nicht öffentlich bewerben.
