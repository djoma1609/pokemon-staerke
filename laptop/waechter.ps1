<#
  Die Stärke der Pokémon – Wächter auf dem Laptop.

  Läuft ab der Anmeldung unsichtbar im Hintergrund und schaut auf den Ordner eingang/ im OneDrive-App-Ordner.
  Sobald das Handy einen Auftrag ablegt (und OneDrive ihn auf den Laptop geholt hat), startet er sofort
  bewerten.ps1, das Claude Code die Karte bewerten lässt. Es wird also nicht im festen Takt geprüft.

  Sicherheitsnetz: Bleiben Aufträge liegen (z. B. Fotos noch nicht da, Claude macht Pause), versucht er es
  alle paar Minuten erneut, solange etwas offen ist. Ohne offene Aufträge tut er nichts.

  Läuft unter Windows PowerShell 5.1 und PowerShell 7. Eingerichtet wird er mit aufgabe-einrichten.ps1.
#>
param(
  [string]$Einstellungen,       # Pfad zu einstellungen.json (Standard: neben dem Skript)
  [int]$WiederholenMinuten = 5  # so oft wird ein liegengebliebener Auftrag erneut versucht
)

$ErrorActionPreference = 'Stop'
$Utf8 = New-Object System.Text.UTF8Encoding($false)
$skriptOrdner = Split-Path -Parent $MyInvocation.MyCommand.Path
$bewerten = Join-Path $skriptOrdner 'bewerten.ps1'
if (-not $Einstellungen) { $Einstellungen = Join-Path $skriptOrdner 'einstellungen.json' }

$lokal = if ($env:LOCALAPPDATA) { Join-Path $env:LOCALAPPDATA 'pokemon-staerke' } else { Join-Path $HOME '.pokemon-staerke' }
if (-not (Test-Path $lokal)) { New-Item -ItemType Directory -Path $lokal | Out-Null }
$protokoll = Join-Path $lokal 'protokoll.txt'
function Log([string]$text) {
  $zeile = (Get-Date -Format 'yyyy-MM-dd HH:mm:ss') + '  Wächter: ' + $text
  try { [IO.File]::AppendAllText($protokoll, $zeile + [Environment]::NewLine, $Utf8) } catch {}
}

# Nur ein Wächter gleichzeitig
$mutex = New-Object System.Threading.Mutex($false, 'Local\PokemonStaerkeWaechter')
if (-not $mutex.WaitOne(0)) { exit 0 }

function FindeAppOrdner {
  $cfg = [ordered]@{ appName = 'Pokemon Staerke'; appOrdner = '' }
  if (Test-Path -LiteralPath $Einstellungen) {
    try { $e = [IO.File]::ReadAllText($Einstellungen, $Utf8) | ConvertFrom-Json; foreach ($p in $e.PSObject.Properties) { $cfg[$p.Name] = $p.Value } } catch {}
  }
  if ($cfg.appOrdner) { if (Test-Path -LiteralPath $cfg.appOrdner) { return $cfg.appOrdner } else { return $null } }
  foreach ($b in @($env:OneDrive, $env:OneDriveConsumer) | Where-Object { $_ }) {
    foreach ($apps in @('Anwendungen', 'Apps')) {
      $p = Join-Path (Join-Path $b $apps) $cfg.appName
      if (Test-Path -LiteralPath $p) { return $p }
    }
  }
  return $null
}

function Offen([string]$eingang) {
  @(Get-ChildItem -LiteralPath $eingang -Filter '*.json' -File -ErrorAction SilentlyContinue).Count
}

function Namen([string]$eingang) {
  @(Get-ChildItem -LiteralPath $eingang -Filter '*.json' -File -ErrorAction SilentlyContinue | ForEach-Object { $_.Name })
}

function Bewerten([string]$eingang) {
  # eigener Prozess: ein Fehler im Bewertungsskript beendet nie den Wächter.
  # Kommen während des Laufs neue Aufträge an, gleich noch einmal.
  $exe = [Diagnostics.Process]::GetCurrentProcess().MainModule.FileName
  $startArgs = @{ FilePath = $exe; ArgumentList = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$bewerten`""); PassThru = $true; Wait = $true }
  if ($IsWindows -ne $false) { $startArgs.WindowStyle = 'Hidden' }
  for ($runde = 0; $runde -lt 10; $runde++) {
    $vorher = Namen $eingang
    try {
      $p = Start-Process @startArgs
      if ($p.ExitCode -ne 0) { Log "bewerten.ps1 endete mit Code $($p.ExitCode)" }
    } catch { Log "bewerten.ps1 ließ sich nicht starten: $($_.Exception.Message)"; return }
    $neu = @(Namen $eingang | Where-Object { $vorher -notcontains $_ })
    if ($neu.Count -eq 0) { return }
    Log "während des Laufs angekommen: $($neu -join ', ')"
  }
}

Log 'gestartet'
try {
  # Warten, bis OneDrive läuft und der App-Ordner da ist (entsteht beim ersten Scan auf dem Handy)
  $app = $null
  while (-not $app) {
    $app = FindeAppOrdner
    if (-not $app) { Start-Sleep -Seconds 60 }
  }
  $eingang = Join-Path $app 'eingang'
  if (-not (Test-Path -LiteralPath $eingang)) { New-Item -ItemType Directory -Path $eingang | Out-Null }
  Log "wacht über $eingang"

  $w = New-Object System.IO.FileSystemWatcher($eingang, '*.json')
  $w.IncludeSubdirectories = $false
  $w.NotifyFilter = [IO.NotifyFilters]'FileName, LastWrite'

  # Was während der Laptop aus war angekommen ist, gleich zu Beginn bearbeiten
  $letzterLauf = [datetime]::MinValue
  if ((Offen $eingang) -gt 0) { Bewerten $eingang; $letzterLauf = Get-Date }

  while ($true) {
    $r = $w.WaitForChanged([IO.WatcherChangeTypes]'Created, Changed, Renamed', 60000)
    if (-not $r.TimedOut) {
      if ($r.Name -like '*.tmp' -or $r.Name -like 'erledigt*') { continue }
      Start-Sleep -Seconds 4   # OneDrive die Datei fertig schreiben lassen; weitere Aufträge sammeln sich
      Log "neuer Auftrag: $($r.Name)"
      Bewerten $eingang; $letzterLauf = Get-Date
    } elseif ((Offen $eingang) -gt 0 -and ((Get-Date) - $letzterLauf).TotalMinutes -ge $WiederholenMinuten) {
      Bewerten $eingang; $letzterLauf = Get-Date
    }
  }
} catch {
  Log "beendet wegen Fehler: $($_.Exception.Message)"
  exit 1
} finally {
  $mutex.ReleaseMutex()
}
