@echo off
title HOTH CLONER - Iniciando todos os servicos
color 0E
echo ============================================
echo   HOTH CLONER - Iniciando TUDO
echo ============================================
echo.
echo [1/3] Iniciando Backend...
start "HOTH - Backend" cmd /c "%~dp0dev-server.bat"
timeout /t 3 /nobreak >nul

echo [2/3] Iniciando Bot Discord...
start "HOTH - Bot" cmd /c "%~dp0dev-bot.bat"
timeout /t 2 /nobreak >nul

echo [3/3] Iniciando Frontend...
start "HOTH - Frontend" cmd /c "%~dp0dev-client.bat"

echo.
echo ============================================
echo   TUDO LIGADO!
echo ============================================
echo.
echo   Backend:  http://localhost:3000
echo   Frontend: http://localhost:5173
echo   Bot:      HOTH APP (Discord)
echo.
echo   Feche esta janela quando quiser parar.
echo ============================================
pause
