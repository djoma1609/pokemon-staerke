# Die Stärke der Pokémon

Handy-Web-App zum Fotografieren, Bewerten und Sammeln von Pokémon-Karten. Ein Familienprojekt.

- Claude erkennt die Karte, übersetzt den Text ins Deutsche und schätzt den Zustand (1–10).
- Der Wert kommt aus Cardmarket-Daten (Pokémon-TCG-API) und wird an den Zustand angepasst; ohne Treffer eine gekennzeichnete Schätzung.
- Fotos und Sammlung liegen in OneDrive (App-Ordner), zuerst lokal auf dem Gerät.
- Reine statische Seite ohne Build und ohne Server.

Einrichtung: [ANLEITUNG.md](ANLEITUNG.md) · Projektstand: [STAND.md](STAND.md)

## Dateien

| Datei | Inhalt |
|---|---|
| `index.html`, `styles.css`, `app.js` | Die App |
| `config.js` | Einstellungen (Microsoft-Client-ID, Modell) – keine Geheimnisse |
| `sw.js`, `manifest.webmanifest`, `icons/` | Installierbare App (PWA), Offline-Start |
| `vendor/` | Gebündelte Bibliotheken: `@azure/msal-browser` 4.30.0, `@anthropic-ai/sdk` 1.20.0 |
| `prototyp/artefakt.html` | Erster Prototyp als Claude-Artefakt (läuft nur in Claude) |

Lokal testen: im Ordner `python -m http.server 8765` und `http://localhost:8765/` öffnen. Die Kamera braucht auf dem Handy HTTPS.

Private Nutzung. Pokémon ist eine Marke von Nintendo / The Pokémon Company.
