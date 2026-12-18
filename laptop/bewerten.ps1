<#
  Die Stärke der Pokémon – Bewertung auf dem Laptop.

  Das Handy legt Fotos in fotos/ und einen Auftrag in eingang/<id>.json ab (OneDrive-App-Ordner).
  Dieses Skript liest neue Aufträge, lässt Claude Code (mit dem eigenen Claude-Abo, ohne API-Schlüssel)
  die Karte erkennen und bewerten, sucht den Marktpreis
  und schreibt das Ergebnis nach ergebnisse/<id>.json. Die Sammlung (sammlung.json) schreibt nur das Handy.
  Gestartet wird es vom Wächter (waechter.ps1), sobald ein Auftrag ankommt; man kann es auch von Hand starten.

  Regeln: nichts löschen (erledigte Aufträge wandern nach eingang/erledigt/), Protokoll führen,
  Tageslimit gegen ein ausgeschöpftes Abo-Kontingent, nie zwei Läufe gleichzeitig.
  Voraussetzung: Claude Code ist auf dem Laptop installiert und mit dem Claude-Konto angemeldet.

  Läuft unter Windows PowerShell 5.1 und PowerShell 7.
  Aufruf:  powershell -NoProfile -ExecutionPolicy Bypass -File bewerten.ps1 [-Test]
#>
param(
  [switch]$Test,          # nur prüfen: Ordner, Claude Code, Aufträge anzeigen – nichts an Claude senden
  [string]$Einstellungen  # Pfad zu einstellungen.json (Standard: neben dem Skript)
)

$ErrorActionPreference = 'Stop'
$Version = '1.1'
try { [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12 } catch {}
$Utf8 = New-Object System.Text.UTF8Encoding($false)

# ---------- Einstellungen ----------
$skriptOrdner = Split-Path -Parent $MyInvocation.MyCommand.Path
if (-not $Einstellungen) { $Einstellungen = Join-Path $skriptOrdner 'einstellungen.json' }
$cfg = [ordered]@{ appName = 'Pokemon Staerke'; appOrdner = ''; claudeBefehl = 'claude'; modell = 'sonnet'; zuschneiden = $true; maxProTag = 40; maxIdeenProTag = 40 }
if (Test-Path -LiteralPath $Einstellungen) {
  $eigene = [IO.File]::ReadAllText($Einstellungen, $Utf8) | ConvertFrom-Json
  foreach ($p in $eigene.PSObject.Properties) { $cfg[$p.Name] = $p.Value }
}
$lokal = if ($env:LOCALAPPDATA) { Join-Path $env:LOCALAPPDATA 'pokemon-staerke' } else { Join-Path $HOME '.pokemon-staerke' }
if (-not (Test-Path $lokal)) { New-Item -ItemType Directory -Path $lokal | Out-Null }
$protokoll = Join-Path $lokal 'protokoll.txt'

function Log([string]$text) {
  $zeile = (Get-Date -Format 'yyyy-MM-dd HH:mm:ss') + '  ' + $text
  if ((Test-Path $protokoll) -and (Get-Item $protokoll).Length -gt 1MB) { Move-Item $protokoll ($protokoll + '.alt') -Force }
  [IO.File]::AppendAllText($protokoll, $zeile + [Environment]::NewLine, $Utf8)
  if ($Test) { Write-Host $zeile }
}
function LiesJson([string]$pfad) { [IO.File]::ReadAllText($pfad, $Utf8) | ConvertFrom-Json }
function SchreibJson([string]$pfad, $wert) {
  # erst in eine Hilfsdatei, dann umbenennen: OneDrive sieht nie eine halbe Datei
  $tmp = $pfad + '.tmp'
  [IO.File]::WriteAllText($tmp, ($wert | ConvertTo-Json -Depth 20), $Utf8)
  Move-Item -LiteralPath $tmp -Destination $pfad -Force
}

# ---------- App-Ordner finden ----------
function FindeAppOrdner {
  if ($cfg.appOrdner) { return $cfg.appOrdner }
  $basen = @($env:OneDrive, $env:OneDriveConsumer) | Where-Object { $_ }
  foreach ($b in $basen) {
    foreach ($apps in @('Anwendungen', 'Apps')) {
      $p = Join-Path (Join-Path $b $apps) $cfg.appName
      if (Test-Path -LiteralPath $p) { return $p }
    }
  }
  return $null
}
$app = FindeAppOrdner
if (-not $app -or -not (Test-Path -LiteralPath $app)) {
  Log "App-Ordner nicht gefunden (appName '$($cfg.appName)'). Erst auf dem Handy mit OneDrive verbinden und eine Karte scannen, oder appOrdner in einstellungen.json eintragen."
  exit 1
}
$eingang = Join-Path $app 'eingang'; $erledigt = Join-Path $eingang 'erledigt'
$fotos = Join-Path $app 'fotos'; $ergebnisse = Join-Path $app 'ergebnisse'
foreach ($o in @($eingang, $erledigt, $fotos, $ergebnisse)) { if (-not (Test-Path -LiteralPath $o)) { New-Item -ItemType Directory -Path $o | Out-Null } }

# ---------- nie zwei Läufe gleichzeitig ----------
$mutex = New-Object System.Threading.Mutex($false, 'Local\PokemonStaerkeBewerten')
if (-not $mutex.WaitOne(0)) { Log 'Ein anderer Lauf ist noch aktiv – beendet.'; exit 0 }

# ---------- Claude Code finden ----------
function FindeClaude {
  $c = Get-Command $cfg.claudeBefehl -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($c) { return $c.Source }
  foreach ($p in @((Join-Path $HOME '.local\bin\claude.exe'), (Join-Path $env:APPDATA 'npm\claude.cmd'))) { if ($p -and (Test-Path -LiteralPath $p)) { return $p } }
  return $null
}

# ---------- Status für das Handy ----------
$statusDatei = Join-Path $app 'laptop-status.json'
function SchreibStatus([string]$zustand, [string]$hinweis, [int]$heute) {
  SchreibJson $statusDatei ([ordered]@{ version = $Version; zuletzt = (Get-Date).ToUniversalTime().ToString('o'); zustand = $zustand; hinweis = $hinweis; heuteBewertet = $heute; maxProTag = [int]$cfg.maxProTag })
}

# ---------- Tageszähler ----------
$zaehlerDatei = Join-Path $lokal 'zaehler.json'
$heuteTag = Get-Date -Format 'yyyy-MM-dd'
$zaehler = @{ tag = $heuteTag; anzahl = 0; ideen = 0 }
if (Test-Path $zaehlerDatei) { try { $z = LiesJson $zaehlerDatei; if ($z.tag -eq $heuteTag) { $zaehler.anzahl = [int]$z.anzahl; $zaehler.ideen = [int]$z.ideen } } catch {} }

# ---------- Claude ----------
$LEVEL = @('niedrig', 'mittel', 'hoch')
$PROMPT = @'
Du bist Experte für Pokémon-Sammelkarten (alle Sprachen). Bild 1 zeigt die Vorderseite einer Karte, Bild 2 (falls vorhanden) die Rückseite.
Aufgaben:
1. Erkenne die Karte genau. name = Name wie aufgedruckt, name_de = deutscher Kartenname, name_en = englischer Kartenname. set = Set wie es zur Kartensprache gehört, set_en = englischer Name des Sets. nummer = Kartennummer wie aufgedruckt (z. B. 045/198). seltenheit und variante (Normal, Holo, Reverse Holo, Full Art usw.) auf Deutsch. sprache = Sprache der Karte auf Deutsch. Unbekanntes: leerer Text oder 0.
2. uebersetzung: Übersetze Fähigkeiten, Attacken und Kartentext knapp ins Deutsche, eine Zeile pro Attacke. Ist die Karte schon deutsch, fasse den Text kurz zusammen.
3. zustand: Bewerte streng und ehrlich nur, was sichtbar ist: zentrierung, ecken, kanten, oberflaeche jeweils 1 (sehr schlecht) bis 10 (perfekt), dazu die Gesamtnote note von 1 bis 10. Ohne Rückseitenfoto und bei unscharfen oder spiegelnden Fotos sei vorsichtig und setze foto_ok auf false.
4. wert: Üblicher Marktpreis in Euro für ein ungegradetes Exemplar in Near Mint (europäischer Markt, Cardmarket-Niveau) als Spanne von/bis. Wenn du Karte oder Preis nicht sicher kennst, wähle eine breite Spanne und sicherheit "niedrig". Erfinde keine Genauigkeit.
Schreibe zustand.hinweis und wert.begruendung in ein bis zwei kurzen deutschen Sätzen, die ein Grundschulkind versteht.
Ist auf dem Bild keine Pokémon-Karte, setze ist_karte auf false und fülle den Rest mit leeren Werten.
Antworte nur mit einem einzigen JSON-Objekt, ohne weiteren Text und ohne Codeblock, mit genau diesen Feldern: ist_karte, name, name_de, name_en, sprache, set, set_en, nummer, jahr, seltenheit, variante, kartenart, typ, kp, uebersetzung, zustand{note, zentrierung, ecken, kanten, oberflaeche, hinweis, foto_ok}, wert{von, bis, sicherheit, begruendung}, erkennung_sicherheit (niedrig, mittel oder hoch), karte_im_bild{links, oben, rechts, unten}, drehung.
karte_im_bild: Wo liegt die Karte auf Bild 1? Ränder der Karte in Prozent der Bildbreite (links, rechts) und Bildhöhe (oben, unten), jeweils 0 bis 100, gemessen von der linken bzw. oberen Bildkante. drehung: Um wie viel Grad muss Bild 1 im Uhrzeigersinn gedreht werden, damit die Karte aufrecht steht (0, 90, 180 oder 270)?
'@

function Http([string]$methode, [string]$url, $kopf, [byte[]]$body) {
  # gibt @{ status; text } zurück, auch bei Fehlern; Antwort immer als UTF-8 lesen
  $p = @{ Uri = $url; Method = $methode; Headers = $kopf; UseBasicParsing = $true; TimeoutSec = 300 }
  if ($body) { $p.Body = $body; $p.ContentType = 'application/json' }
  try {
    $r = Invoke-WebRequest @p
    $ms = New-Object IO.MemoryStream; $r.RawContentStream.Position = 0; $r.RawContentStream.CopyTo($ms)
    return @{ status = [int]$r.StatusCode; text = $Utf8.GetString($ms.ToArray()) }
  } catch {
    $resp = $_.Exception.Response
    if (-not $resp) { throw }
    $text = ''
    if ($_.ErrorDetails -and $_.ErrorDetails.Message) { $text = $_.ErrorDetails.Message }
    else { try { $sr = New-Object IO.StreamReader($resp.GetResponseStream(), $Utf8); $text = $sr.ReadToEnd() } catch {} }
    return @{ status = [int]$resp.StatusCode; text = $text }
  }
}
function FrageClaude([string]$claude, [string[]]$bilder) {
  # Claude Code im Druckmodus: liest die Fotos mit dem Read-Werkzeug (nur lesen, keine anderen Werkzeuge)
  $liste = ($bilder | ForEach-Object { '- ' + $_ }) -join "`n"
  $zusatz = if ($bilder.Count -gt 1) { '' } else { "`nEs gibt nur ein Foto der Vorderseite." }
  $auftrag = "Lies zuerst diese Fotos mit dem Read-Werkzeug:`n$liste`n`n" + $PROMPT + $zusatz
  $argumente = @('-p', '--output-format', 'json', '--allowedTools', 'Read', '--max-turns', '6')
  if ($cfg.modell) { $argumente += @('--model', [string]$cfg.modell) }
  $altIn = $OutputEncoding; $altOut = [Console]::OutputEncoding
  $OutputEncoding = $Utf8; [Console]::OutputEncoding = $Utf8
  try {
    Push-Location (Split-Path -Parent $bilder[0])
    $ausgabe = ($auftrag | & $claude @argumente 2>&1 | Out-String)
    $code = $LASTEXITCODE
  } finally { Pop-Location; $OutputEncoding = $altIn; [Console]::OutputEncoding = $altOut }
  $a = $ausgabe.IndexOf('{'); $e = $ausgabe.LastIndexOf('}')
  if ($a -lt 0 -or $e -le $a) { throw [Exception]::new("Claude Code antwortet nicht wie erwartet (Code $code): " + $ausgabe.Substring(0, [Math]::Min(300, $ausgabe.Length))) }
  $antwort = $ausgabe.Substring($a, $e - $a + 1) | ConvertFrom-Json
  $text = [string]$antwort.result
  if ($antwort.is_error -or $code -ne 0) {
    if ($text -match 'limit|usage|rate') { throw [Exception]::new('SPAETER: Das Claude-Kontingent ist gerade ausgeschöpft') }
    if ($text -match 'log ?in|auth|credential') { throw [Exception]::new('ANMELDUNG: Claude Code ist auf dem Laptop nicht angemeldet') }
    throw [Exception]::new("Claude Code meldet einen Fehler: " + $text.Substring(0, [Math]::Min(300, $text.Length)))
  }
  try { return $text | ConvertFrom-Json } catch {}
  $a = $text.IndexOf('{'); $e = $text.LastIndexOf('}')
  if ($a -lt 0 -or $e -le $a) { throw [Exception]::new('Antwort von Claude war kein JSON') }
  return $text.Substring($a, $e - $a + 1) | ConvertFrom-Json
}

# ---------- Ideen-Helfer für das Kind ----------
$IDEE_PROMPT = @'
Du bist der freundliche Ideen-Helfer in der Kinder-App „Die Stärke der Pokémon“. In der App fotografiert ein Kind seine Pokémon-Karten; der Laptop bewertet Zustand und Sammelwert, und die Karten landen in einem Album.
Ein Grundschulkind schreibt dir Ideen, wie die App besser oder lustiger werden könnte. Hilf ihm, die Idee Schritt für Schritt klar zu machen.
Regeln:
- Antworte auf Deutsch, kurz (höchstens vier kurze Sätze), freundlich und ermutigend, mit einfachen Wörtern. Duze das Kind.
- Stelle pro Antwort höchstens zwei kleine Fragen, zum Beispiel: Wo in der App soll das sein? Wie soll es aussehen? Was passiert, wenn man darauf tippt? Für wen ist das?
- Frage nie nach Namen, Adresse, Schule, Alter, Passwörtern oder Fotos von Menschen. Erzählt das Kind so etwas, geh nicht darauf ein.
- Geht es um etwas Unpassendes, Gefährliches oder hat das Kind Sorgen, antworte freundlich, dass es das am besten mit Mama oder Papa bespricht.
- Du kannst die App nicht selbst ändern. Du hilfst nur beim Planen.
- Wenn klar ist, was gebaut werden soll, wo es in der App ist und wie es aussieht, setze fertig auf true. Lobe das Kind, erkläre in einem einfachen Satz, was man dafür bauen würde (zum Beispiel: „Wir bauen einen neuen Knopf, der beim Antippen Konfetti regnen lässt.“), und sag ihm, dass es jetzt Mama oder Papa holen soll, damit ihr die Idee zusammen baut.
- Sonst ist fertig false.
Antworte nur mit einem einzigen JSON-Objekt, ohne weiteren Text und ohne Codeblock, mit genau diesen Feldern:
antwort (deine Antwort an das Kind), fertig (true oder false), titel (Name der Idee in höchstens fünf Wörtern), zusammenfassung (für die Eltern: zwei bis fünf Sätze, was genau gebaut werden soll, wo in der App und wie es aussehen soll).
Bisheriges Gespräch (Kind = das Kind, Helfer = du):
'@

function FrageIdee([string]$claude, $verlauf) {
  # Nur reden, keine Werkzeuge: Claude darf hier weder Dateien lesen noch etwas ausführen
  $zeilen = @($verlauf | Select-Object -Last 20 | ForEach-Object {
    $wer = if ($_.von -eq 'kind') { 'Kind' } else { 'Helfer' }
    $wer + ': ' + (Txt $_.text 1000)
  }) -join "`n"
  $auftrag = $IDEE_PROMPT + "`n" + $zeilen
  $argumente = @('-p', '--output-format', 'json', '--max-turns', '2', '--disallowedTools', 'Bash,Read,Edit,Write,MultiEdit,Glob,Grep,WebFetch,WebSearch,Task,NotebookEdit,TodoWrite')
  if ($cfg.modell) { $argumente += @('--model', [string]$cfg.modell) }
  $leer = Join-Path $lokal 'ideen-arbeitsordner'
  if (-not (Test-Path $leer)) { New-Item -ItemType Directory -Path $leer | Out-Null }
  $altIn = $OutputEncoding; $altOut = [Console]::OutputEncoding
  $OutputEncoding = $Utf8; [Console]::OutputEncoding = $Utf8
  try {
    Push-Location $leer
    $ausgabe = ($auftrag | & $claude @argumente 2>&1 | Out-String)
    $code = $LASTEXITCODE
  } finally { Pop-Location; $OutputEncoding = $altIn; [Console]::OutputEncoding = $altOut }
  $a = $ausgabe.IndexOf('{'); $e = $ausgabe.LastIndexOf('}')
  if ($a -lt 0 -or $e -le $a) { throw [Exception]::new("Claude Code antwortet nicht wie erwartet (Code $code)") }
  $antwort = $ausgabe.Substring($a, $e - $a + 1) | ConvertFrom-Json
  $text = [string]$antwort.result
  if ($antwort.is_error -or $code -ne 0) {
    if ($text -match 'limit|usage|rate') { throw [Exception]::new('SPAETER: Das Claude-Kontingent ist gerade ausgeschöpft') }
    if ($text -match 'log ?in|auth|credential') { throw [Exception]::new('ANMELDUNG: Claude Code ist auf dem Laptop nicht angemeldet') }
    throw [Exception]::new('Claude Code meldet einen Fehler')
  }
  $j = $null
  try { $j = $text | ConvertFrom-Json } catch {
    $a = $text.IndexOf('{'); $e = $text.LastIndexOf('}')
    if ($a -ge 0 -and $e -gt $a) { try { $j = $text.Substring($a, $e - $a + 1) | ConvertFrom-Json } catch {} }
  }
  if (-not $j) { return [ordered]@{ antwort = (Txt $text 800); fertig = $false; titel = ''; zusammenfassung = '' } }
  return [ordered]@{ antwort = (Txt $j.antwort 800); fertig = ($j.fertig -eq $true); titel = (Txt $j.titel 60); zusammenfassung = (Txt $j.zusammenfassung 1200) }
}

# ---------- Antwort prüfen (wie im Handy-Code) ----------
function Txt($v, [int]$max = 120) { if ($null -eq $v) { return '' }; $s = ([string]$v).Trim(); if ($s.Length -gt $max) { $s = $s.Substring(0, $max) }; return $s }
function Zahl($v, [double]$lo, [double]$hi, [double]$d) { $n = 0.0; if ([double]::TryParse([string]$v, [Globalization.NumberStyles]::Float, [Globalization.CultureInfo]::InvariantCulture, [ref]$n)) { return [Math]::Min($hi, [Math]::Max($lo, $n)) }; return $d }
function Stufe($v) { if ($LEVEL -contains $v) { return [string]$v }; return 'niedrig' }
function Normalisiere($r) {
  $z = $r.zustand; $w = $r.wert
  $von = Zahl $w.von 0 1e6 0; $bis = Zahl $w.bis 0 1e6 $von
  if ($bis -lt $von) { $t = $von; $von = $bis; $bis = $t }
  $g = { param($k) [int][Math]::Round((Zahl $z.$k 1 10 5)) }
  $jahr = Zahl $r.jahr 0 2100 0
  [ordered]@{
    name = Txt $r.name; nameDe = $(if (Txt $r.name_de) { Txt $r.name_de } else { Txt $r.name }); nameEn = $(if (Txt $r.name_en) { Txt $r.name_en } else { Txt $r.name })
    sprache = Txt $r.sprache 40; set = Txt $r.set; setEn = $(if (Txt $r.set_en) { Txt $r.set_en } else { Txt $r.set }); nummer = Txt $r.nummer 30
    jahr = $(if ($jahr -ge 1996) { [int]$jahr } else { 0 })
    seltenheit = Txt $r.seltenheit 60; variante = Txt $r.variante 60; kartenart = Txt $r.kartenart 40; typ = Txt $r.typ 40
    kp = [int][Math]::Round((Zahl $r.kp 0 999 0)); uebersetzung = Txt $r.uebersetzung 1500
    zustand = [ordered]@{ note = (& $g 'note'); zentrierung = (& $g 'zentrierung'); ecken = (& $g 'ecken'); kanten = (& $g 'kanten'); oberflaeche = (& $g 'oberflaeche'); hinweis = Txt $z.hinweis 400; fotoOk = ($z.foto_ok -ne $false) }
    wert = [ordered]@{ von = $von; bis = $bis; sicherheit = Stufe $w.sicherheit; begruendung = Txt $w.begruendung 400 }
    erkennung = Stufe $r.erkennung_sicherheit
  }
}

# ---------- Marktpreis (Cardmarket-Daten über die Pokémon-TCG-API) ----------
function SuchePreis($c) {
  try {
    if ($c.sprache -match 'japan|korea|chines|thai|indones') { return $null }
    $name = ($c.nameEn -replace '["\\]', '').Trim(); if (-not $name) { return $null }
    $teile = $c.nummer.Split('/'); $roh = $teile[0].Trim(); $gesamt = $null
    if ($teile.Count -gt 1 -and $teile[1].Trim() -match '^\d+$') { $gesamt = [int]$teile[1].Trim() }
    $nr = if ($roh -match '^\d+$') { [string][int]$roh } else { $roh -replace '[^A-Za-z0-9]', '' }
    $q = "name:`"$name`"" + $(if ($nr) { " number:$nr" } else { '' })
    $r = Http 'GET' ('https://api.pokemontcg.io/v2/cards?pageSize=30&select=id,name,number,set,cardmarket&q=' + [Uri]::EscapeDataString($q)) @{} $null
    if ($r.status -ne 200) { Log "Preis-API antwortet mit $($r.status)"; return $null }
    $liste = @(($r.text | ConvertFrom-Json).data | Where-Object { $_.cardmarket -and $_.cardmarket.prices })
    if ($liste.Count -eq 0) { return $null }
    $setName = $c.setEn.ToLower()
    $punkte = {
      param($d) $sn = ([string]$d.set.name).ToLower(); $p = 0
      if ($gesamt -and $d.set.printedTotal -eq $gesamt) { $p += 2 }
      if ($setName -and $sn -eq $setName) { $p += 3 } elseif ($setName -and $sn -and ($sn.Contains($setName) -or $setName.Contains($sn))) { $p += 1 }
      $p
    }
    $sortiert = @($liste | Sort-Object -Property @{ Expression = { & $punkte $_ }; Descending = $true })
    $best = $sortiert[0]; $bp = & $punkte $best
    if (($liste.Count -gt 1 -and $bp -eq 0) -or (-not $nr -and $bp -lt 3)) { return $null }
    $pr = $best.cardmarket.prices
    $keys = if ($c.variante -match 'reverse') { @('reverseHoloTrend', 'reverseHoloAvg30', 'reverseHoloSell') } else { @('trendPrice', 'avg30', 'averageSellPrice') }
    $werte = @($keys | ForEach-Object { [double]$pr.$_ } | Where-Object { $_ -gt 0 })
    if ($werte.Count -eq 0) { return $null }
    $url = [string]$best.cardmarket.url; if (-not $url.StartsWith('https://')) { $url = '' }
    return [ordered]@{ von = ($werte | Measure-Object -Minimum).Minimum; bis = ($werte | Measure-Object -Maximum).Maximum; stand = Txt $best.cardmarket.updatedAt 20; url = $url; set = Txt $best.set.name }
  } catch { Log "Preissuche fehlgeschlagen: $($_.Exception.Message)"; return $null }
}

function SichererName([string]$s) {
  if (-not $s) { return 'Karte' }
  $n = $s.Normalize([Text.NormalizationForm]::FormKD) -replace '[^A-Za-z0-9]+', '_'
  $n = $n.Trim('_'); if ($n.Length -gt 40) { $n = $n.Substring(0, 40) }
  if (-not $n) { return 'Karte' }; return $n
}

# ---------- Karte zuschneiden (System.Drawing, nur Windows) ----------
function Zuschneiden([string]$quelle, [string]$ziel, $box, $drehung) {
  try {
    if (-not $box) { return $false }
    $l = Zahl $box.links 0 100 -1; $o = Zahl $box.oben 0 100 -1; $r = Zahl $box.rechts 0 100 -1; $u = Zahl $box.unten 0 100 -1
    if ($l -lt 0 -or $o -lt 0 -or $r -le $l -or $u -le $o) { return $false }
    if (($r - $l) -lt 20 -or ($u - $o) -lt 20) { return $false }        # unplausibel klein
    if (($r - $l) -gt 97 -and ($u - $o) -gt 97) { return $false }       # Karte füllt das Bild schon
    Add-Type -AssemblyName System.Drawing
    $bild = [Drawing.Image]::FromFile($quelle)
    try {
      $rand = 2   # etwas Luft, falls die Schätzung knapp ist
      $x = [int][Math]::Max(0, ($l - $rand) / 100 * $bild.Width); $y = [int][Math]::Max(0, ($o - $rand) / 100 * $bild.Height)
      $x2 = [int][Math]::Min($bild.Width, ($r + $rand) / 100 * $bild.Width); $y2 = [int][Math]::Min($bild.Height, ($u + $rand) / 100 * $bild.Height)
      $neu = New-Object Drawing.Bitmap(($x2 - $x), ($y2 - $y))
      try {
        $g = [Drawing.Graphics]::FromImage($neu)
        $g.InterpolationMode = [Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $g.DrawImage($bild, (New-Object Drawing.Rectangle(0, 0, $neu.Width, $neu.Height)), (New-Object Drawing.Rectangle($x, $y, $neu.Width, $neu.Height)), [Drawing.GraphicsUnit]::Pixel)
        $g.Dispose()
        switch ([int](Zahl $drehung 0 270 0)) {
          90 { $neu.RotateFlip([Drawing.RotateFlipType]::Rotate90FlipNone) }
          180 { $neu.RotateFlip([Drawing.RotateFlipType]::Rotate180FlipNone) }
          270 { $neu.RotateFlip([Drawing.RotateFlipType]::Rotate270FlipNone) }
        }
        $jpg = [Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
        $par = New-Object Drawing.Imaging.EncoderParameters(1)
        $par.Param[0] = New-Object Drawing.Imaging.EncoderParameter([Drawing.Imaging.Encoder]::Quality, [long]90)
        $neu.Save($ziel, $jpg, $par)
      } finally { $neu.Dispose() }
    } finally { $bild.Dispose() }
    return $true
  } catch { Log "Zuschneiden nicht möglich: $($_.Exception.Message)"; return $false }
}

# ---------- Hauptlauf ----------
$auftraege = @(Get-ChildItem -LiteralPath $eingang -Filter '*.json' -File | Where-Object { $_.Name -notlike '*.tmp' } | Sort-Object LastWriteTime)
$claude = FindeClaude
if ($Test) {
  Write-Host "App-Ordner:  $app"
  Write-Host "Claude Code: $(if ($claude) { $claude } else { 'NICHT GEFUNDEN – Claude Code installieren und anmelden' })"
  Write-Host "Aufträge:    $($auftraege.Count) offen"
  Write-Host "Heute:       $($zaehler.anzahl) von $($cfg.maxProTag) bewertet"
  Write-Host "Protokoll:   $protokoll"
  $mutex.ReleaseMutex(); exit 0
}
if (-not $claude) { Log 'Claude Code nicht gefunden.'; SchreibStatus 'fehler' 'Am Laptop fehlt Claude Code.' $zaehler.anzahl; $mutex.ReleaseMutex(); exit 1 }

$hinweis = ''
if ($auftraege.Count -gt 0) { SchreibStatus 'arbeitet' '' $zaehler.anzahl }
$pause = $false
foreach ($datei in $auftraege) {
  if ($pause) { break }
  try { $auftrag = LiesJson $datei.FullName } catch { Log "Auftrag unlesbar, später erneut: $($datei.Name)"; continue }
  $id = Txt $auftrag.id 40
  if ($id -notmatch '^[A-Za-z0-9]+$' -or $datei.BaseName -ne $id) { Log "Auftrag mit ungültiger ID übersprungen: $($datei.Name)"; continue }
  $versuch = [int](Zahl $auftrag.versuch 1 999 1)

  if ($auftrag.typ -eq 'idee') {
    # Ideen des Kindes: nur ein Gespräch, keine Fotos
    if ($zaehler.ideen -ge [int]$cfg.maxIdeenProTag) { $hinweis = 'Für heute sind genug Ideen besprochen – morgen geht es weiter.'; continue }
    try {
      $uhr = [Diagnostics.Stopwatch]::StartNew()
      $idee = FrageIdee $claude @($auftrag.verlauf)
      $zaehler.ideen++; SchreibJson $zaehlerDatei $zaehler
      $ergebnis = [ordered]@{ id = $id; versuch = $versuch; status = 'fertig'; idee = $idee; bewertet = (Get-Date).ToUniversalTime().ToString('o') }
      Log ("Idee beantwortet: $id  " + $(if ($idee.fertig) { 'fertig: ' + $idee.titel } else { 'Gespräch läuft' }) + "  ($([int]$uhr.Elapsed.TotalSeconds) s)")
    } catch {
      $m = $_.Exception.Message; Log "Fehler bei Idee ${id}: $m"
      if ($m.StartsWith('ANMELDUNG') -or $m.StartsWith('SPAETER')) { $hinweis = $(if ($m.StartsWith('ANMELDUNG')) { 'Am Laptop muss sich jemand bei Claude anmelden.' } else { 'Claude macht gerade Pause, bald geht es weiter.' }); $pause = $true; continue }
      $ergebnis = [ordered]@{ id = $id; versuch = $versuch; status = 'fehler'; fehler = 'Das hat nicht geklappt. Schick deine Nachricht gleich noch einmal.'; bewertet = (Get-Date).ToUniversalTime().ToString('o') }
    }
    SchreibJson (Join-Path $ergebnisse ($id + '.json')) $ergebnis
    Move-Item -LiteralPath $datei.FullName -Destination (Join-Path $erledigt ($id + '_v' + $versuch + '.json')) -Force
    continue
  }

  if ($zaehler.anzahl -ge [int]$cfg.maxProTag) { $hinweis = 'Tageslimit erreicht – morgen geht es weiter.'; continue }
  $vorne = Join-Path $app ([string]$auftrag.dateiV); $hinten = if ($auftrag.dateiH) { Join-Path $app ([string]$auftrag.dateiH) } else { $null }
  foreach ($p in @($vorne, $hinten)) { if ($p -and -not ([IO.Path]::GetFullPath($p)).StartsWith([IO.Path]::GetFullPath($fotos))) { $vorne = $null } }
  if (-not $vorne -or -not (Test-Path -LiteralPath $vorne) -or ($hinten -and -not (Test-Path -LiteralPath $hinten))) {
    $alter = (Get-Date) - $datei.LastWriteTime
    if ($alter.TotalHours -lt 24) { Log "Fotos für $id noch nicht angekommen – nächster Lauf."; continue }
    $ergebnis = [ordered]@{ id = $id; versuch = $versuch; status = 'fehler'; fehler = 'Das Foto ist nicht angekommen. Bitte noch einmal scannen.'; bewertet = (Get-Date).ToUniversalTime().ToString('o') }
  } else {
    $bilder = @($vorne); if ($hinten) { $bilder += $hinten }
    try {
      $uhr = [Diagnostics.Stopwatch]::StartNew()
      $roh = FrageClaude $claude $bilder
      $dauerClaude = [int]$uhr.Elapsed.TotalSeconds
      $zaehler.anzahl++; SchreibJson $zaehlerDatei $zaehler
      if ($roh.ist_karte -eq $false) {
        $ergebnis = [ordered]@{ id = $id; versuch = $versuch; status = 'fehler'; fehler = 'Auf dem Foto wurde keine Pokémon-Karte erkannt.'; bewertet = (Get-Date).ToUniversalTime().ToString('o') }
      } else {
        $karte = Normalisiere $roh
        $uhr.Restart(); $markt = SuchePreis $karte; if ($markt) { $karte.markt = $markt }; $dauerPreis = [int]$uhr.Elapsed.TotalSeconds
        # Fotos lesbar umbenennen: Name_Nummer_ID_vorne.jpg
        $stamm = 'fotos/' + (SichererName $karte.nameDe) + '_' + (SichererName ($karte.nummer -replace '/', '-')) + '_' + $id
        $karte.dateiV = [string]$auftrag.dateiV; if ($auftrag.dateiH) { $karte.dateiH = [string]$auftrag.dateiH }
        try {
          $neuV = $stamm + '_vorne.jpg'; Move-Item -LiteralPath $vorne -Destination (Join-Path $app $neuV); $karte.dateiV = $neuV
          if ($hinten) { $neuH = $stamm + '_hinten.jpg'; Move-Item -LiteralPath $hinten -Destination (Join-Path $app $neuH); $karte.dateiH = $neuH }
        } catch { Log "Umbenennen nicht möglich, Namen bleiben: $($_.Exception.Message)" }
        # Zusätzlich ein zugeschnittenes, aufrechtes Bild nur der Karte; das Original bleibt unverändert
        if ($cfg.zuschneiden) {
          $ziel = $stamm + '_karte.jpg'
          if (Zuschneiden (Join-Path $app $karte.dateiV) (Join-Path $app $ziel) $roh.karte_im_bild $roh.drehung) { $karte.dateiK = $ziel }
        }
        $ergebnis = [ordered]@{ id = $id; versuch = $versuch; status = 'fertig'; karte = $karte; bewertet = (Get-Date).ToUniversalTime().ToString('o') }
        Log ("Bewertet: $id  " + $karte.nameDe + ' ' + $karte.nummer + '  Zustand ' + $karte.zustand.note + $(if ($markt) { '  Markt ' + $markt.von + '-' + $markt.bis + ' EUR' } else { '  Schätzung' }) + "  (Claude $dauerClaude s, Preis $dauerPreis s, Modell $(if ($cfg.modell) { $cfg.modell } else { 'Standard' }))")
      }
    } catch {
      $m = $_.Exception.Message
      Log "Fehler bei ${id}: $m"
      if ($m.StartsWith('ANMELDUNG') -or $m.StartsWith('SPAETER')) { $hinweis = $(if ($m.StartsWith('ANMELDUNG')) { 'Am Laptop muss sich jemand bei Claude anmelden.' } else { 'Claude macht gerade Pause, bald geht es weiter.' }); $pause = $true; continue }
      $kind = if ($m.StartsWith('ABGELEHNT')) { 'Dieses Foto konnte nicht bewertet werden. Versuch ein anderes Foto.' } else { 'Das hat nicht geklappt. Versuch es noch einmal.' }
      $ergebnis = [ordered]@{ id = $id; versuch = $versuch; status = 'fehler'; fehler = $kind; bewertet = (Get-Date).ToUniversalTime().ToString('o') }
    }
  }
  SchreibJson (Join-Path $ergebnisse ($id + '.json')) $ergebnis
  Move-Item -LiteralPath $datei.FullName -Destination (Join-Path $erledigt ($id + '_v' + $versuch + '.json')) -Force
}

$offen = @(Get-ChildItem -LiteralPath $eingang -Filter '*.json' -File).Count
SchreibStatus $(if ($hinweis) { 'hinweis' } else { 'ok' }) $hinweis $zaehler.anzahl
if ($auftraege.Count -gt 0) { Log "Lauf beendet: $($auftraege.Count) Aufträge gesehen, $offen offen." }
$mutex.ReleaseMutex()
