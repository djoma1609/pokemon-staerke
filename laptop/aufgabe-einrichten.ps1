<#
  Richtet auf dem Laptop eine geplante Aufgabe ein, die alle paar Minuten neue Karten bewertet.
  Läuft nur, solange du angemeldet bist, ohne sichtbares Fenster. Einmal ausführen:
    powershell -NoProfile -ExecutionPolicy Bypass -File aufgabe-einrichten.ps1
  Entfernen:  ... -File aufgabe-einrichten.ps1 -Entfernen
#>
param([int]$Minuten = 5, [switch]$Entfernen)
$ErrorActionPreference = 'Stop'
$name = 'Pokemon-Staerke bewerten'
if ($Entfernen) { Unregister-ScheduledTask -TaskName $name -Confirm:$false; Write-Host "Aufgabe '$name' entfernt."; exit 0 }

$skript = Join-Path (Split-Path -Parent $MyInvocation.MyCommand.Path) 'bewerten.ps1'
if (-not (Get-Command claude -ErrorAction SilentlyContinue)) {
  Write-Warning 'Claude Code wurde nicht gefunden. Bitte installieren und einmal "claude" starten und anmelden.'
}
# conhost --headless startet PowerShell ohne Fenster, das alle paar Minuten aufblitzt
$aktion = New-ScheduledTaskAction -Execute 'conhost.exe' -Argument ("--headless powershell.exe -NoProfile -ExecutionPolicy Bypass -File `"$skript`"")
$ausloeser = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes $Minuten)
$einst = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 30)
$wer = New-ScheduledTaskPrincipal -UserId ([Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName $name -Action $aktion -Trigger $ausloeser -Settings $einst -Principal $wer -Description 'Bewertet neue Pokémon-Karten aus OneDrive mit Claude Code.' -Force | Out-Null
Write-Host "Aufgabe '$name' eingerichtet: alle $Minuten Minuten."
Write-Host "Prüfen:     powershell -File `"$skript`" -Test"
Write-Host "Protokoll:  $env:LOCALAPPDATA\pokemon-staerke\protokoll.txt"
