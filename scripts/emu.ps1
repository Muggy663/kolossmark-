# Firebase-Emulatoren mit portabler Java-Laufzeit.
#   -Mode start : Emulatoren für die lokale Entwicklung starten
#   -Mode e2e   : End-to-End-Tests der Cloud Functions und Rules
#   -Mode ui    : UI-Rauchtest im Headless-Browser (startet Vite selbst)
#   -Mode design: Design-Check mit Screenshots auf PC- und Handy-Größen
param([ValidateSet('start', 'e2e', 'ui', 'design')] [string] $Mode = 'start')
$java = Get-ChildItem "$env:USERPROFILE\.kolossmark-tools" -Directory -Filter 'jdk-*' -ErrorAction SilentlyContinue | Select-Object -First 1
if ($java) { $env:PATH = "$($java.FullName)\bin;$env:PATH" }
Set-Location (Split-Path $PSScriptRoot -Parent)
npm --prefix functions run build
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
$only = 'auth,firestore,functions'
if ($Mode -eq 'e2e') {
  firebase emulators:exec --only $only 'node scripts/e2e.mjs'
} elseif ($Mode -eq 'ui' -or $Mode -eq 'design') {
  # Ausgabe von Vite in eine Datei: Ohne Leser im versteckten Fenster ist Vite in langen Läufen abgestürzt (v0.98), und Fehler waren nicht nachlesbar
  New-Item -ItemType Directory -Force test-output | Out-Null
  $vite = Start-Process -FilePath 'node' -ArgumentList 'node_modules/vite/bin/vite.js', '--mode', 'emu', '--port', '5173', '--strictPort' -PassThru -WindowStyle Hidden -RedirectStandardOutput "test-output\vite-$Mode.log" -RedirectStandardError "test-output\vite-$Mode.err.log"
  try {
    $script = if ($Mode -eq 'design') { 'node scripts/design-check.mjs' } else { 'node scripts/ui-smoke.mjs' }
    firebase emulators:exec --only $only $script
  } finally {
    Stop-Process -Id $vite.Id -Force -ErrorAction SilentlyContinue
  }
} else {
  firebase emulators:start --only $only
}
exit $LASTEXITCODE
