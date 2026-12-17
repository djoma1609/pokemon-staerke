# Die Stärke der Pokémon

Handy-Web-App zum Fotografieren, Bewerten und Sammeln von Pokémon-Karten. Ein Familienprojekt.

- Das Handy fotografiert nur. Fotos und ein Auftrag landen im OneDrive-App-Ordner.
- Ein Wächter am Laptop bemerkt neue Aufträge sofort und lässt **Claude Code** (eigenes Claude-Abo, kein API-Schlüssel) die Karte erkennen, ins Deutsche übersetzen und den Zustand (1–10) schätzen.
- Der Wert kommt aus Cardmarket-Daten (Pokémon-TCG-API) und wird an den Zustand angepasst; ohne Treffer eine gekennzeichnete Schätzung.
- Die Handy-App holt das Ergebnis aus OneDrive; die Karte erscheint mit „NEU!“ im Album.
- Reine statische Seite ohne Build und ohne Server.

Einrichtung: [ANLEITUNG.md](ANLEITUNG.md) · Projektstand: [STAND.md](STAND.md)

## Dateien

| Datei | Inhalt |
|---|---|
| `index.html`, `styles.css`, `app.js` | Die App |
| `config.js` | Einstellungen (Microsoft-Client-ID) – keine Geheimnisse |
| `laptop/bewerten.ps1` | Bewertung am Laptop mit Claude Code |
| `laptop/waechter.ps1` | Wächter: startet die Bewertung, sobald ein Auftrag ankommt |
| `laptop/aufgabe-einrichten.ps1` | Startet den Wächter bei jeder Anmeldung (Windows-Aufgabe) |
| `laptop/einstellungen.beispiel.json` | Vorlage für `laptop/einstellungen.json` (wird nicht eingecheckt) |
| `sw.js`, `manifest.webmanifest`, `icons/` | Installierbare App (PWA), Offline-Start |
| `vendor/` | Gebündelte Bibliotheken: `@azure/msal-browser` 4.30.0 |
| `prototyp/artefakt.html` | Erster Prototyp als Claude-Artefakt (läuft nur in Claude) |

Lokal testen: im Ordner `python -m http.server 8765` und `http://localhost:8765/` öffnen. Die Kamera braucht auf dem Handy HTTPS.

Private Nutzung. Pokémon ist eine Marke von Nintendo / The Pokémon Company.
