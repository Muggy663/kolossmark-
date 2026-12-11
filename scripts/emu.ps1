# Firebase-Emulatoren mit portabler Java-Laufzeit.
#   -Mode start : Emulatoren für die lokale Entwicklung starten
#   -Mode e2e   : End-to-End-Tests der Cloud Functions und Rules
#   -Mode ui    : UI-Rauchtest im Headless-Browser (startet Vite selbst)
param([ValidateSet('start', 'e2e', 'ui')] [string] $Mode = 'start')
$java = Get-ChildItem "$env:USERPROFILE\.kolossmark-tools" -Directory -Filter 'jdk-*' -ErrorAction SilentlyContinue | Select-Object -First 1
if ($java) { $env:PATH = "$($java.FullName)\bin;$env:PATH" }
Set-Location (Split-Path $PSScriptRoot -Parent)
npm --prefix functions run build
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
$only = 'auth,firestore,functions'
if ($Mode -eq 'e2e') {
  firebase emulators:exec --only $only 'node scripts/e2e.mjs'
} elseif ($Mode -eq 'ui') {
  $vite = Start-Process -FilePath 'node' -ArgumentList 'node_modules/vite/bin/vite.js', '--mode', 'emu', '--port', '5173', '--strictPort' -PassThru -WindowStyle Hidden
  try {
    firebase emulators:exec --only $only 'node scripts/ui-smoke.mjs'
  } finally {
    Stop-Process -Id $vite.Id -Force -ErrorAction SilentlyContinue
  }
} else {
  firebase emulators:start --only $only
}
exit $LASTEXITCODE
