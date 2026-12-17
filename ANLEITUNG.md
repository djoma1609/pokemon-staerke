# Die Stärke der Pokémon – Einrichtung

Die App besteht nur aus Dateien (kein Server). Sie braucht drei Dinge: einen Platz im Internet mit HTTPS, einen Claude-Schlüssel und eine Microsoft-App-Registrierung für OneDrive.
Ohne OneDrive funktioniert sie auch: Dann liegen Fotos und Sammlung nur auf dem Handy.

## 1. App ins Internet stellen (Cloudflare Pages)

Die App bekommt eine eigene Web-Adresse und läuft nicht unter `djoma1609.github.io`. Grund: Apps unter einer gemeinsamen Adresse teilen Browser-Speicher und Anmeldungen (siehe claude-hub, `learnings/patterns.md`).

1. Auf dash.cloudflare.com anmelden (kostenloses Konto genügt).
2. **Workers & Pages** → **Erstellen** → Reiter **Pages** → **Mit Git verbinden**.
3. GitHub verbinden und nur das Repository `pokemon-staerke` freigeben.
4. Projektname `pokemon-staerke`, Produktionszweig `main`.
5. Framework: **Keins**, Build-Befehl: leer lassen, Ausgabeverzeichnis: `/`.
6. **Speichern und bereitstellen**.

Die Adresse ist danach `https://pokemon-staerke.pages.dev/` (falls der Name vergeben ist, zeigt Cloudflare die tatsächliche Adresse an). Jeder Push auf `main` veröffentlicht automatisch neu.

## 2. Claude-Schlüssel anlegen

1. In der Anthropic-Konsole (platform.claude.com) ein Konto anlegen und Guthaben aufladen.
2. Einen API-Schlüssel erstellen (beginnt mit `sk-ant-`).
3. Ein monatliches Ausgabenlimit setzen. Der Schlüssel liegt auf dem Handy des Kindes; das Limit begrenzt den Schaden, falls er in falsche Hände gerät.

Jede Bewertung kostet grob geschätzt wenige Cent (Modell: Claude Opus 5.5, einstellbar in `config.js`).

## 3. Microsoft-App für OneDrive registrieren

1. Im Microsoft Entra Admin Center (entra.microsoft.com) unter App-Registrierungen eine neue Registrierung anlegen.
2. Unterstützte Kontotypen: eine Auswahl, die **persönliche Microsoft-Konten** einschließt.
3. Plattform **Single-Page-Anwendung (SPA)** hinzufügen. Als Umleitungs-URI genau die Adresse eintragen, die die App im Eltern-Bereich unter „Redirect-URI" anzeigt.
4. Unter API-Berechtigungen die delegierte Microsoft-Graph-Berechtigung **Files.ReadWrite.AppFolder** hinzufügen. Damit darf die App nur in ihren eigenen Ordner schreiben, nicht in das restliche OneDrive.
5. Die **Anwendungs-ID (Client-ID)** kopieren.

Hinweis: Für die Registrierung verlangt Microsoft unter Umständen ein (kostenloses) Azure-Konto. Die Menüs ändern sich gelegentlich; die Begriffe oben sind die entscheidenden.

Bei einem Geschäfts- oder Schulkonto in `config.js` den Wert `msTenant` auf `"common"` stellen.

## 4. App einrichten

1. Die Adresse auf dem Handy öffnen.
2. Unten auf **Eltern** tippen und die Rechenaufgabe lösen.
3. Claude-Schlüssel und Client-ID eintragen, **Speichern**.
4. **Mit OneDrive verbinden** und mit dem Microsoft-Konto anmelden.
5. Zum Startbildschirm hinzufügen (im Browser-Menü „Zum Home-Bildschirm" bzw. „App installieren"). Dann startet die App wie eine normale App.

## Wo liegen die Daten?

In OneDrive unter **Apps / (Name eurer App-Registrierung)**:

- `fotos/` – alle Kartenfotos, benannt nach Karte und Nummer, z. B. `Glurak_ex_125_197_…_vorne.jpg`
- `sammlung.csv` – die Sammlung als Liste, lässt sich direkt in Excel öffnen
- `sammlung.json` – die Sammlung für die App (nicht von Hand ändern)

Die App speichert zuerst auf dem Handy und gleicht dann mit OneDrive ab. Ohne Internet sichert sie später nach. Auf einem zweiten Gerät erscheint die Sammlung nach dem Verbinden mit OneDrive.

## Woher kommen die Bewertungen?

- **Erkennung, Übersetzung, Zustand:** Claude wertet die Fotos aus. Die Zustands-Note ist eine Einschätzung aus dem Foto, kein professionelles Grading.
- **Wert:** Die App sucht den Cardmarket-Preis über die freie Pokémon-TCG-API (api.pokemontcg.io) und rechnet ihn je nach Zustand herunter. Findet sie nichts (z. B. bei japanischen Karten), zeigt sie eine gekennzeichnete Schätzung von Claude. Die Preise gelten für die englische Ausgabe; deutsche Karten können etwas abweichen.
- Im Kartenblatt lässt sich jederzeit ein eigener Preis eintragen.

## Rechtliches

Für die private Nutzung in der Familie gedacht. Pokémon ist eine Marke von Nintendo / The Pokémon Company; die App nicht öffentlich anbieten.
