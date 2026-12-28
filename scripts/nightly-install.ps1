# Legt die geplante Aufgabe „Kolossmark-Nachtcheck“ an: täglich 04:30 Uhr, läuft als aktueller Benutzer, nur wenn er angemeldet ist.
# Aufruf (einmalig):  powershell -NoProfile -ExecutionPolicy Bypass -File scripts\nightly-install.ps1
# Entfernen:          powershell -NoProfile -ExecutionPolicy Bypass -File scripts\nightly-install.ps1 -Remove
param([switch] $Remove)
$name = 'Kolossmark-Nachtcheck'
if ($Remove) { Unregister-ScheduledTask -TaskName $name -Confirm:$false -ErrorAction SilentlyContinue; "Aufgabe $name entfernt."; exit 0 }
$root = Split-Path $PSScriptRoot -Parent
$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$PSScriptRoot\nightly.ps1`"" -WorkingDirectory $root
$trigger = New-ScheduledTaskTrigger -Daily -At 4:30am
# Verpasste Läufe (PC war aus) nachholen, sobald der PC wieder an ist; höchstens 30 Minuten Laufzeit
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Minutes 30) -AllowStartIfOnBatteries
Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Settings $settings -Description 'Täglicher Live-Check von kolossmark.de (scripts/live-check.mjs)' -Force | Out-Null
"Aufgabe $name angelegt (täglich 04:30). Test: Start-ScheduledTask -TaskName $name"
