# Stand Pokémon-Karten-App

Letzte Aktualisierung: 17.12.2026

## 1. Ursprungsidee
- Eine Web-App, „die unsere Pokemonkarten bewertet": Karte fotografieren, Bewertung erzeugen.
- Name: „Die Stärke der Pokémon" (vorläufig).
- Karten in der App dokumentieren und auffindbar machen; Fotos in OneDrive.
- Vater und Kind gemeinsam; das Kind bedient die App allein.
- Bewertet werden Sammlerwert und Zustand. Karten in verschiedenen Sprachen, die App übersetzt.
- OneDrive zunächst über das Konto des Vaters.
- Läuft auf dem Handy, kindgerecht gestaltet.

## 2. Vorgehen
1. Beratung (erledigt, 11.12.2026)
2. Prototyp als Claude-Artefakt (erledigt, 11.12.2026)
3. Eigenständige Handy-App mit OneDrive und Marktpreisen (gebaut, 11.12.2026)
4. Repository `djoma1609/pokemon-staerke` (privat) mit App, Regeln und Einstellungen (erledigt, 17.12.2026)
5. Veröffentlichen über Cloudflare Pages (offen)
6. Microsoft-App-Registrierung und Claude-Schlüssel (offen)
7. Erster echter Test mit Karten (offen)

## 3. Entscheidungen
| Datum | Entscheidung | Grund | Verworfen |
|---|---|---|---|
| 11.12. | Bewertung = Sammlerwert + Zustand | Wunsch des Nutzers | Kampfstärke-Score |
| 11.12. | Zustand Note 1–10 mit Teilnoten | Aus Foto nur grob beurteilbar | Anspruch auf Grading |
| 11.12. | Wert = Marktpreis × Zustandsfaktor, eigener Preis überschreibt | Nachvollziehbar | – |
| 11.12. | Statische Web-App ohne Server | Einfach zu hosten | Serverteil (später möglich) |
| 11.12. | OneDrive nur App-Ordner (Files.ReadWrite.AppFolder) | Kein Zugriff aufs restliche OneDrive | Vollzugriff |
| 11.12. | Sammlung als Dateien in OneDrive, erst lokal speichern | Keine Datenbank nötig | Eigene Datenbank |
| 11.12. | Preise: Cardmarket-Daten über Pokémon-TCG-API | Echte Preise | Nur KI-Schätzung |
| 11.12. | Claude Opus 5.5, Ersatzmodell bei Ablehnung | Standardempfehlung | – |
| 11.12. | Fantasie-Karten als Deko | Kindgerecht | Echte Pokémon-Bilder (Urheberrecht) |
| 17.12. | Repository privat | Kein öffentlicher Verlauf, keine Mail-Prüfung nötig | Öffentlich |
| 17.12. | Hosting über Cloudflare Pages mit eigener Adresse | Apps unter gemeinsamer Adresse teilen Speicher und Anmeldungen (Hub-Muster) | GitHub Pages unter `djoma1609.github.io` |
| 17.12. | Weiterarbeit am Windows-PC im Projektordner, Bearbeiten ohne Nachfrage, Push nur mit Nachfrage | Wunsch des Nutzers; Cloud-Sitzung kann Windows-PCs nicht nutzen | – |

## 4. Aktueller Stand
- Repository: `djoma1609/pokemon-staerke`, Zweig `main` – enthält die komplette App.
- Prototyp-Artefakt (privat): https://claude.ai/artifact/HgXieBXZAbAtLjmzswtLrA, Kopie unter `prototyp/artefakt.html`.
- Getestet (mit nachgestellten Antworten): Scannen, Ergebnis, Album, Suche, OneDrive-Abgleich über zwei Geräte, Löschen.
- Nicht getestet: echter Claude-Aufruf, echte Preis-API, echte Microsoft-Anmeldung, echtes Handy.

## 5. Nächste Schritte
1. Cloudflare Pages mit dem Repository verbinden (ANLEITUNG.md, Schritt 1) und die Adresse notieren.
2. Microsoft-App-Registrierung mit dieser Adresse als Umleitungs-URI; Client-ID in `config.js` eintragen.
3. Claude-Schlüssel mit Ausgabenlimit anlegen und im Eltern-Bereich eintragen.
4. Drei bis fünf Karten scannen und Erkennung, Note und Preis prüfen.

Offene Fragen: Reicht der Schlüssel auf dem Gerät oder Serverteil nachrüsten? Tatsächliche Kosten pro Bewertung? Content-Security-Policy ergänzen, sobald die echten OneDrive-Download-Adressen bekannt sind.

## 6. Gelerntes
- Claude-Artefakte erreichen keine fremden Dienste; deshalb die eigenständige App.
- Zustand aus Handyfoto ist grob; Rückseitenfoto hilft.
- Marktpreise gelten für die englische Ausgabe.
- OneDrive-Downloads im Browser über den Download-Link aus den Metadaten.
- Eigene Web-Adresse je App mit Zugangsdaten (Hub-Muster).
