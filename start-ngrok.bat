@echo off
title HOTH CLONER - Ngrok (Webhook Publico)
color 0C
echo ============================================
echo   HOTH CLONER - Ngrok Tunnel
echo ============================================
echo.
echo Expondo porta 3000 para o Mercado Pago...
echo.
echo Apos iniciar, copie a URL HTTPS e cole no .env:
echo   MP_WEBHOOK_URL=https://XXXXX.ngrok-free.app/api/mp/webhook
echo.
echo ============================================
echo.

cd /d "%~dp0"

REM Tenta encontrar ngrok em locais comuns
if exist "%~dp0ngrok.exe" (
  "%~dp0ngrok.exe" http 3000
) else if exist "%USERPROFILE%\Downloads\ngrok.exe" (
  "%USERPROFILE%\Downloads\ngrok.exe" http 3000
) else if exist "C:\ngrok\ngrok.exe" (
  "C:\ngrok\ngrok.exe" http 3000
) else (
  echo [ERRO] ngrok.exe nao encontrado!
  echo Baixe em: https://ngrok.com/download
  echo Coloque o ngrok.exe nesta pasta ou em Downloads.
)

pause
