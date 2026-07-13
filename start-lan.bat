@echo off
setlocal

cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js non trovato. Installa Node.js LTS e riapri questo file.
  pause
  exit /b 1
)

where npm >nul 2>nul
if errorlevel 1 (
  echo npm non trovato. Reinstalla Node.js selezionando Add to PATH.
  pause
  exit /b 1
)

if not exist node_modules (
  echo Installazione dipendenze npm...
  call npm install
  if errorlevel 1 (
    echo Installazione dipendenze fallita.
    pause
    exit /b 1
  )
)

echo.
echo Avvio Pattern Grammar Engine in rete locale...
echo.
echo Apri da questo PC:
echo   http://127.0.0.1:4173
echo.
echo IP rilevati su questo PC:
for /f "tokens=2 delims=:" %%A in ('ipconfig ^| findstr /c:"IPv4"') do (
  for /f "tokens=* delims= " %%B in ("%%A") do echo   http://%%B:4173
)
echo.
echo Se Windows Firewall chiede autorizzazione, consentire l'accesso sulla rete locale.
echo Se la porta 4173 e' occupata, chiudi l'altro server o imposta PORT prima di avviare.
echo.

call npm run web:lan

if errorlevel 1 (
  echo.
  echo Il server non e' partito correttamente.
  echo Controlla se la porta 4173 e' gia' occupata o se Node ha stampato un errore qui sopra.
  echo.
)

pause
