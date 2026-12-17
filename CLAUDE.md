# Pokémon-Karten-App – Regeln für Claude

Projekt im claude-hub: `pokemon-karten-app` (Stufe: test). Einstieg: `STAND.md`.

## Harte Regeln
1. **Keine Geheimnisse ins Repo.** Kein Claude-API-Schlüssel, keine Tokens, keine echten Kartenfotos, keine Sammlungsdaten. Der Schlüssel wird nur im Eltern-Bereich der App eingetragen. Die Microsoft-Client-ID ist kein Geheimnis und darf in `config.js`.
2. **Keine Angaben zum Kind** (Name, Alter, Fotos) in Code, Commits oder Dokumenten.
3. **Veröffentlichen entscheidet der Nutzer.** Jeder Push auf `main` geht über Cloudflare Pages sofort live. Vor `git push` fragen.
4. **Eigene Web-Adresse.** Die App nicht unter `djoma1609.github.io` veröffentlichen (geteilter Browser-Speicher mit den Pultbuch-Seiten).
5. **Sammlungsdaten nie überschreiben, wenn sie nicht gelesen werden konnten.** Zusammenführen statt überschreiben.

## Arbeitsweise
- Kinderfreundliche, kurze deutsche Texte in der Oberfläche; große Knöpfe.
- Neue Fremdbibliotheken nur gebündelt in `vendor/` (keine CDNs außer Google Fonts), Version im README nennen.
- Änderungen an `app.js` danach mit `node --check app.js` prüfen und die Seite lokal im Handy-Format ansehen.
- `STAND.md` nach jedem größeren Schritt nachführen (Entscheidungen mit Datum und Grund).
