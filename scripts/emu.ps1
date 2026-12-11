# Firebase-Emulatoren mit portabler Java-Laufzeit.
#   -Mode start : Emulatoren für die lokale Entwicklung starten
#   -Mode e2e   : End-to-End-Tests ausführen
param([ValidateSet('start', 'e2e')] [string] $Mode = 'start')
$java = Get-ChildItem "$env:USERPROFILE\.kolossmark-tools" -Directory -Filter 'jdk-*' -ErrorAction SilentlyContinue | Select-Object -First 1
if ($java) { $env:PATH = "$($java.FullName)\bin;$env:PATH" }
Set-Location (Split-Path $PSScriptRoot -Parent)
npm --prefix functions run build
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
if ($Mode -eq 'e2e') {
  firebase emulators:exec --only 'auth,firestore,functions' 'node scripts/e2e.mjs'
} else {
  firebase emulators:start --only 'auth,firestore,functions'
}
exit $LASTEXITCODE
