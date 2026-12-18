<#
  Richtet auf dem Laptop den Wächter ein: Er startet bei jeder Anmeldung unsichtbar und bewertet neue Karten,
  sobald das Handy sie schickt. Einmal ausführen:
    powershell -NoProfile -ExecutionPolicy Bypass -File aufgabe-einrichten.ps1
  Entfernen:  ... -File aufgabe-einrichten.ps1 -Entfernen
#>
param([switch]$Entfernen)
$ErrorActionPreference = 'Stop'
$name = 'Pokemon-Staerke Waechter'
$alt = 'Pokemon-Staerke bewerten'   # frühere Fassung (alle 5 Minuten)
foreach ($n in @($alt) + $(if ($Entfernen) { @($name) } else { @() })) {
  if (Get-ScheduledTask -TaskName $n -ErrorAction SilentlyContinue) {
    Stop-ScheduledTask -TaskName $n -ErrorAction SilentlyContinue
    Unregister-ScheduledTask -TaskName $n -Confirm:$false
    Write-Host "Aufgabe '$n' entfernt."
  }
}
if ($Entfernen) { exit 0 }

$skript = Join-Path (Split-Path -Parent $MyInvocation.MyCommand.Path) 'waechter.ps1'
$gefunden = (Get-Command claude -ErrorAction SilentlyContinue) -or (Test-Path (Join-Path $HOME '.local\bin\claude.exe')) -or ($env:APPDATA -and (Test-Path (Join-Path $env:APPDATA 'npm\claude.cmd')))
if (-not $gefunden) {
  Write-Warning 'Claude Code wurde nicht gefunden. Bitte installieren und einmal "claude" starten und anmelden.'
}
$ich = [Security.Principal.WindowsIdentity]::GetCurrent().Name
# conhost --headless startet PowerShell ganz ohne Fenster
$aktion = New-ScheduledTaskAction -Execute 'conhost.exe' -Argument ("--headless powershell.exe -NoProfile -ExecutionPolicy Bypass -File `"$skript`"")
$ausloeser = New-ScheduledTaskTrigger -AtLogOn -User $ich
$einst = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -MultipleInstances IgnoreNew `
  -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 5)
$wer = New-ScheduledTaskPrincipal -UserId $ich -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName $name -Action $aktion -Trigger $ausloeser -Settings $einst -Principal $wer -Description 'Bewertet neue Pokémon-Karten aus OneDrive mit Claude Code, sobald das Handy sie schickt.' -Force | Out-Null
Start-ScheduledTask -TaskName $name
Write-Host "Wächter '$name' eingerichtet und gestartet. Er startet ab jetzt bei jeder Anmeldung."
Write-Host "Prüfen:     powershell -File `"$(Join-Path (Split-Path -Parent $skript) 'bewerten.ps1')`" -Test"
Write-Host "Protokoll:  $env:LOCALAPPDATA\pokemon-staerke\protokoll.txt"
