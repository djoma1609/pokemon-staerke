# Pokémon-Karten-App – Regeln für Claude

Projekt im claude-hub: `pokemon-karten-app` (Stufe: test). Einstieg: `STAND.md`.

## Harte Regeln
1. **Keine Geheimnisse ins Repo.** Keine Schlüssel, keine Tokens, keine echten Kartenfotos, keine Sammlungsdaten, keine `laptop/einstellungen.json`. Einen Claude-API-Schlüssel gibt es nicht: bewertet wird am Laptop mit Claude Code über das Claude-Abo. Die Microsoft-Client-ID ist kein Geheimnis und darf in `config.js`.
2. **Keine Angaben zum Kind** (Name, Alter, Fotos) in Code, Commits oder Dokumenten.
3. **Veröffentlichen entscheidet der Nutzer.** Sobald GitHub Pages eingeschaltet ist, geht jeder Push auf `main` sofort live. Vor `git push` fragen.
4. **Veröffentlichung wie bei Verträge** (Entscheidung des Nutzers, 17.12.2026). Bekanntes Risiko einer gemeinsamen Adresse `djoma1609.github.io`: Apps dort teilen Browser-Speicher, auch die Microsoft-Anmeldung dieser App (Zugriff nur auf den OneDrive-App-Ordner). Deshalb keine weiteren Zugangsdaten im Browser speichern; Änderungen am Hosting nur mit dem Nutzer.
5. **Sammlungsdaten nie überschreiben, wenn sie nicht gelesen werden konnten.** Zusammenführen statt überschreiben.

## Arbeitsweise
- Kinderfreundliche, kurze deutsche Texte in der Oberfläche; große Knöpfe.
- Neue Fremdbibliotheken nur gebündelt in `vendor/` (keine CDNs außer Google Fonts), Version im README nennen.
- Änderungen an `app.js` danach mit `node --check app.js` prüfen und die Seite lokal im Handy-Format ansehen.
- Laptop-Skripte müssen unter Windows PowerShell 5.1 laufen: `.ps1` als UTF-8 **mit** BOM speichern (sonst liest 5.1 Umlaute falsch), geschriebene JSON-Dateien UTF-8 ohne BOM, kein `??`, kein `-AsHashtable`. Sie löschen nie etwas.
- Format zwischen Handy und Laptop: `eingang/<id>.json` → `ergebnisse/<id>.json` (Felder wie in `fromLaptop()` in `app.js` und `Normalisiere` in `bewerten.ps1`). Beide Seiten gemeinsam ändern.
- `STAND.md` nach jedem größeren Schritt nachführen (Entscheidungen mit Datum und Grund).
