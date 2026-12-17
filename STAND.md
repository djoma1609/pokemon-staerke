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
4. Repository `djoma1609/pokemon-staerke` mit App, Regeln und Einstellungen (erledigt, 17.12.2026)
5. Umbau auf Laptop-Bewertung mit Claude Code, wie Verträge (erledigt, 17.12.2026)
6. Veröffentlichen über GitHub Pages wie Verträge (entschieden: öffentlich; Umstellen offen)
7. Microsoft-App-Registrierung, Wächter am Laptop einrichten (offen)
8. Erster echter Test mit Karten (offen)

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
| 11.12. | Claude Opus 5.5, Ersatzmodell bei Ablehnung | Standardempfehlung | – (überholt 17.12.) |
| 11.12. | Fantasie-Karten als Deko | Kindgerecht | Echte Pokémon-Bilder (Urheberrecht) |
| 17.12. | ~~Repository privat~~ (überholt) | – | – |
| 17.12. | Repository öffentlich wie Verträge | GitHub Pages ohne Bezahl-Plan; Verlauf vorher geprüft: keine Schlüssel, keine Fotos, keine Angaben zum Kind, nur Noreply-Mailadressen | GitHub Pro |
| 17.12. | ~~Hosting über Cloudflare Pages~~ (überholt, siehe unten) | – | – |
| 17.12. | Bewertung am Laptop mit Claude Code über das Claude-Abo, kein API-Schlüssel | Wunsch des Nutzers; läuft bei Verträge schon so; keine Kosten pro Karte, kein Schlüssel auf dem Kinderhandy | Claude-API im Browser |
| 17.12. | Austausch Handy ↔ Laptop über Dateien im OneDrive-App-Ordner (`eingang/`, `ergebnisse/`, `laptop-status.json`); Wächter am Laptop | Kein Server nötig; Laptop darf aus sein, Karten warten | Eigener Server, Webhook |
| 17.12. | Wächter statt Prüfung alle 5 Minuten: startet bei Anmeldung, reagiert auf neue Dateien in `eingang/`, Handy schaut alle 20 s nach, solange eine Karte frisch ist | Wie bei Verträge; schneller und kein Leerlauf | Geplante Aufgabe alle 5 Minuten (verworfen) |
| 17.12. | Hosting wie Verträge (GitHub Pages unter `djoma1609.github.io`) | Wunsch des Nutzers, ein Weg für alle Apps | Cloudflare Pages; Risiko gemeinsamer Browser-Speicher bekannt und in CLAUDE.md vermerkt |
| 17.12. | Laptop-Skript löscht nie, Tageslimit 40, nie zwei Läufe gleichzeitig | Hub-Regeln, Abo-Kontingent schonen | – |
| 17.12. | Weiterarbeit am Windows-PC im Projektordner, Bearbeiten ohne Nachfrage, Push nur mit Nachfrage | Wunsch des Nutzers; Cloud-Sitzung kann Windows-PCs nicht nutzen | – |

## 4. Aktueller Stand
- Repository: `djoma1609/pokemon-staerke`, Zweig `main`.
- Handy-App: fotografiert, lädt Fotos und Auftrag nach OneDrive, zeigt wartende Karten („Unterwegs …“), holt Ergebnisse ab (jede Minute, solange Karten warten), deckt neue Karten mit „NEU!“ auf, „Noch mal versuchen“ bei Fehlern, Hinweis „Der Laptop schläft gerade“.
- Laptop: `laptop/bewerten.ps1` (Claude Code headless, nur Lese-Werkzeug, Preis über Pokémon-TCG-API, Fotos umbenennen, Status schreiben) `laptop/waechter.ps1` (reagiert sofort auf neue Aufträge, wiederholt Liegengebliebenes alle 5 Minuten) und `laptop/aufgabe-einrichten.ps1` (startet den Wächter bei jeder Anmeldung, ohne Fenster).
- Prototyp-Artefakt (privat): https://claude.ai/artifact/HgXieBXZAbAtLjmzswtLrA, Kopie unter `prototyp/artefakt.html`.
- Getestet mit nachgestellten Diensten: Handy-Ablauf Scannen → Auftrag → Fehler → erneuter Versuch → Ergebnis → Aufdecken (Playwright, iPhone-Format); Laptop-Skript unter PowerShell 7 (Linux) mit nachgestelltem `claude`.
- Nicht getestet: Windows PowerShell 5.1, echtes Claude Code, echte Preis-API, echte Microsoft-Anmeldung, echtes Handy.

## 5. Nächste Schritte
1. Repository auf öffentlich stellen und GitHub Pages einschalten (ANLEITUNG.md, Schritt 1).
2. Microsoft-App-Registrierung „Pokemon Staerke“ mit `https://djoma1609.github.io/pokemon-staerke/` als Umleitungs-URI.
3. Laptop: `bewerten.ps1 -Test`, dann `aufgabe-einrichten.ps1` (richtet den Wächter ein).
4. Drei bis fünf Karten scannen und Erkennung, Note und Preis prüfen.

Offene Fragen: Wie viele Bewertungen verträgt das Abo-Kontingent pro Tag? Content-Security-Policy ergänzen, sobald die echten OneDrive-Download-Adressen bekannt sind.

## 6. Gelerntes
- Claude-Artefakte erreichen keine fremden Dienste; deshalb die eigenständige App.
- Zustand aus Handyfoto ist grob; Rückseitenfoto hilft.
- Marktpreise gelten für die englische Ausgabe.
- OneDrive-Downloads im Browser über den Download-Link aus den Metadaten.
- Eigene Web-Adresse je App mit Zugangsdaten (Hub-Muster) – hier bewusst anders entschieden (wie Verträge).
- Muster „Handy legt Auftrag ab, Laptop arbeitet ihn mit Claude Code ab“: Auftrag erst nach den Fotos hochladen, Ergebnis mit Versuchsnummer, damit alte Ergebnisse nicht gelten.
