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
6. Veröffentlicht über GitHub Pages wie Verträge: https://djoma1609.github.io/pokemon-staerke/ (erledigt, 18.12.2026)
7. Microsoft-App-Registrierung „Pokemon Staerke“ (erledigt, 18.12.2026, Client-ID in `config.js`); Wächter am Laptop einrichten (offen)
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
| 18.12. | Modell Sonnet statt Opus als Voreinstellung (in `einstellungen.json` umstellbar) | Bewertung dauerte zu lange; Sonnet erkennt Karten zuverlässig | Opus fest |
| 18.12. | Laptop schneidet die Karte zusätzlich aus (`…_karte.jpg`, Lage und Drehung schätzt Claude), Original bleibt | Karte füllt Bild und Album; nichts überschreiben | Zuschneiden auf dem Handy |
| 18.12. | Zustand im Kartenblatt selbst einstellbar (1–10), Claudes Note bleibt gemerkt | Note bestimmt den Wert stark; Foto-Einschätzung ist grob | – |
| 18.12. | „Karte löschen“ in einem eingeklappten Bereich ganz unten, zweiter Tipp nötig | Nicht versehentlich neben „Schließen“ tippen | – |
| 18.12. | Knopf „Bewerten“ statt „Ab zum Laptop!“ | Wunsch des Nutzers | – |
| 18.12. | Ideen-Helfer: oben nach unten wischen (wie Verträge) oder Knopf „Idee“; Kind schreibt oder diktiert (Mikrofon im Feld, Spracherkennung des Browsers); Laptop antwortet mit Claude Code ohne Werkzeuge in leerem Ordner; ist die Idee fertig, soll das Kind Mama oder Papa holen; Zusammenfassung im Eltern-Bereich | Kind soll eigene Ideen entwickeln, umsetzen bleibt bei den Eltern | Kind ändert Code selbst |
| 18.12. | Altersangabe aus dem Bewertungsauftrag entfernt („Grundschulkind“) | Regel 2: keine Angaben zum Kind; Repository ist öffentlich (ältere Versionen enthalten sie noch) | Verlauf umschreiben |
| 18.12. | iPhone (iOS 15, iPhone 7): Diktieren über das Mikrofon der Tastatur statt Spracherkennung des Browsers; Safari-Aussehen der Felder abgeschaltet; Hinweis bei iOS unter 15.4 (kein `<dialog>`) | Spracherkennung bricht unter iOS 15 oft stumm ab; Felder sahen auf dem iPhone seltsam aus | Spracherkennung auf iOS behalten |
| 18.12. | Rosa Mikrofon-Knopf im Ideen-Helfer entfernt, Diktieren nur über die Tastatur; Fokus-Rahmen nur noch bei Tastatur/Maus; Knöpfe bei Anzahl und Zustand mit festen Breiten | Wunsch des Nutzers, Diktieren über die Tastatur klappt auf dem iPhone; auf dem iPhone erschien nach jedem Tippen ein Kasten um den Knopf, die Plus/Minus-Knöpfe waren gegeneinander verschoben | Mikrofon-Knopf als Abkürzung zur Tastatur behalten |
| 17.12. | Laptop-Skript löscht nie, Tageslimit 40, nie zwei Läufe gleichzeitig | Hub-Regeln, Abo-Kontingent schonen | – |
| 17.12. | Weiterarbeit am Windows-PC im Projektordner, Bearbeiten ohne Nachfrage, Push nur mit Nachfrage | Wunsch des Nutzers; Cloud-Sitzung kann Windows-PCs nicht nutzen | – |

## 4. Aktueller Stand
- Repository: `djoma1609/pokemon-staerke`, Zweig `main`.
- Handy-App: fotografiert, lädt Fotos und Auftrag nach OneDrive, zeigt wartende Karten („Unterwegs …“), holt Ergebnisse ab (jede Minute, solange Karten warten), deckt neue Karten mit „NEU!“ auf, „Noch mal versuchen“ bei Fehlern, Hinweis „Der Laptop schläft gerade“.
- Laptop: `laptop/bewerten.ps1` (Claude Code headless, nur Lese-Werkzeug, Preis über Pokémon-TCG-API, Fotos umbenennen, Status schreiben) `laptop/waechter.ps1` (reagiert sofort auf neue Aufträge, wiederholt Liegengebliebenes alle 5 Minuten) und `laptop/aufgabe-einrichten.ps1` (startet den Wächter bei jeder Anmeldung, ohne Fenster).
- Prototyp-Artefakt (privat): https://claude.ai/artifact/HgXieBXZAbAtLjmzswtLrA, Kopie unter `prototyp/artefakt.html`.
- Getestet mit nachgestellten Diensten: Handy-Ablauf Scannen → Auftrag → Fehler → erneuter Versuch → Ergebnis → Aufdecken (Playwright, iPhone-Format); Laptop-Skript unter PowerShell 7 (Linux) mit nachgestelltem `claude`.
- Echt getestet (18.12.): Microsoft-Anmeldung, Handy, Wächter und Bewertung mit Claude Code unter Windows PowerShell 5.1 – funktioniert, aber langsam.
- Nicht getestet: Zuschneiden unter Windows, Modell Sonnet, echte Preis-API.

## 5. Nächste Schritte
- Übergänge (kurze Bewegungen) eingebaut, online seit 01.01.2027. Am iPhone noch ansehen.
1. Handy: App öffnen, Eltern-Bereich → Mit OneDrive verbinden, eine Karte scannen (legt den App-Ordner an).
2. Laptop: `bewerten.ps1 -Test`, dann `aufgabe-einrichten.ps1` (richtet den Wächter ein).
3. Drei bis fünf Karten scannen und Erkennung, Note und Preis prüfen.

Offene Fragen: Wie viele Bewertungen verträgt das Abo-Kontingent pro Tag? Content-Security-Policy ergänzen, sobald die echten OneDrive-Download-Adressen bekannt sind.

## 6. Gelerntes
- Claude-Artefakte erreichen keine fremden Dienste; deshalb die eigenständige App.
- Zustand aus Handyfoto ist grob; Rückseitenfoto hilft.
- Marktpreise gelten für die englische Ausgabe.
- OneDrive-Downloads im Browser über den Download-Link aus den Metadaten.
- Eigene Web-Adresse je App mit Zugangsdaten (Hub-Muster) – hier bewusst anders entschieden (wie Verträge).
- Muster „Handy legt Auftrag ab, Laptop arbeitet ihn mit Claude Code ab“: Auftrag erst nach den Fotos hochladen, Ergebnis mit Versuchsnummer, damit alte Ergebnisse nicht gelten.

## 7. Backlog
### Marktrecherche (18.12.2026, Web-Suche; Herstellerangaben nicht geprüft)
- Es gibt viele Scanner-Apps mit Preis und Sammlung (z. B. Collectr, TCGplayer, Dex mit Cardmarket-Vergleich, Pokefolio, PokeScope, Pokellector) und KI-Zustandsnoten aus dem Foto (z. B. Gradeon, Binder AI, CardGrade, GemGrader; oft im Abo). Alle nennen die Note selbst nur eine Schätzung; unabhängige Genauigkeitstests wurden nicht gefunden.
- Für Kinder gebaut ist praktisch nichts: keine kindgerechte Oberfläche, kein Eltern-Bereich, oft In-App-Käufe und Konto.
- Abheben: wirklich kindgerecht (ohne Werbung, Käufe, Konto), Daten im eigenen OneDrive, Ideen-Helfer (Kind gestaltet die App mit), Deutsch und Übersetzung beliebiger Kartensprachen, ehrliche und korrigierbare Zustandsnote.
- Falls je App Store: Pokémon ist eine geschützte Marke (eigener Name nötig), strenge Datenschutz-Nachweise für Kinder-Apps, Server statt Laptop. Als Familienprojekt kein Thema.

### Ideen für später
- Lernen beim Sammeln: „Warum ist diese Karte wertvoll?“, kleine Quizfragen zu den Karten.
- Sammelziele: „Noch 3 Karten bis zum vollständigen Set“, Wunschliste.
- Tauschen mit Freunden: doppelte Karten anzeigen und tauschen (kein Kaufen und Verkaufen).
- Taschengeld-Bezug im Eltern-Bereich: Wert der Sammlung, welche Karten man lieber behält.
