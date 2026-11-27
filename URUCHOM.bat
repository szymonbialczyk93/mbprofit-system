@echo off
rem Uruchamia system MBPROFIT lokalnie (do testów). Zatrzymanie: Ctrl+C w tym oknie, potem T (tak).
chcp 65001 >nul
title MBPROFIT - serwer testowy
cd /d "%~dp0system"
if not exist node_modules (
  echo Pierwsze uruchomienie: instalacja bibliotek...
  call npm install
)
echo.
echo  Panel biura:  http://localhost:3000
echo  Kierowca:     http://localhost:3000/kierowca
echo  Zatrzymanie:  Ctrl+C w tym oknie (nie zamykaj okna krzyzykiem - baza zamyka sie wtedy poprawnie)
echo.
start "" cmd /c "timeout /t 10 >nul && start http://localhost:3000"
call npm run dev
