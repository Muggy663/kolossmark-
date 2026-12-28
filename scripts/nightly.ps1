# Nächtlicher Live-Check für Kolossmark (Windows, ohne Zusatzmodule).
# Führt `node scripts/live-check.mjs` aus, schreibt test-output/nightly-<datum>.log und meldet Fehler per Fenster + Marker-Datei.
# Der Live-Check legt ein Testkonto an und löscht es wieder (echte Spieler bleiben unberührt).
$ErrorActionPreference = 'Continue'
Set-Location (Split-Path $PSScriptRoot -Parent)
New-Item -ItemType Directory -Force test-output | Out-Null
$log = "test-output\nightly-$(Get-Date -Format 'yyyy-MM-dd').log"
"=== $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') Start ===" | Out-File $log -Encoding utf8
cmd /c "node scripts/live-check.mjs >> $log 2>&1"
$code = $LASTEXITCODE
$text = Get-Content $log -Raw -ErrorAction SilentlyContinue
$gut = ($code -eq 0) -and ($text -match 'Live-Test ohne Fehler') -and ($text -match 'Live-Version stimmt mit dem lokalen Build')
"=== $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') Ende, Exit $code, $(if ($gut) { 'OK' } else { 'FEHLER' }) ===" | Out-File $log -Append -Encoding utf8
$marker = 'test-output\NIGHTLY-FEHLER.txt'
if ($gut) {
  Remove-Item $marker -ErrorAction SilentlyContinue
  exit 0
}
$kurz = ($text -split "`n" | Where-Object { $_ -match 'Fehler|Version|fehlerhaft|\berror\b' } | Select-Object -Last 6) -join "`n"
"Nächtlicher Live-Check fehlgeschlagen am $(Get-Date -Format 'yyyy-MM-dd HH:mm').`nLog: $((Resolve-Path $log).Path)`n$kurz" | Out-File $marker -Encoding utf8
try {
  # Windows-eigenes Meldungsfenster (verschwindet nach 60 s von selbst), kein Zusatzmodul nötig
  (New-Object -ComObject WScript.Shell).Popup("Kolossmark: Live-Check fehlgeschlagen.`nDetails: $marker", 60, 'Kolossmark Nachtcheck', 48) | Out-Null
} catch { }
exit 1
