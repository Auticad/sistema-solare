@echo off
rem Avvia Sistema solare: installa le dipendenze se ne manca una, compila e apre l'app nel browser.
cd /d "%~dp0"
if not exist node_modules\astronomy-engine (
  echo Installazione delle dipendenze...
  call npm install
  if errorlevel 1 goto errore
)
call npm run build
if errorlevel 1 goto errore
start "" http://localhost:4176
echo App avviata su http://localhost:4176 - chiudi questa finestra per fermarla.
call npm run preview
goto fine
:errore
echo Qualcosa non ha funzionato: leggi il messaggio qui sopra.
pause
:fine
