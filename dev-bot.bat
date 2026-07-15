@echo off
title HOTH CLONER - Bot Discord
color 0A
echo ============================================
echo   HOTH CLONER - Bot Discord
echo ============================================
echo.

cd /d "%~dp0bot"
node "node_modules\.pnpm\tsx@4.23.0\node_modules\tsx\dist\cli.mjs" watch src/index.ts

pause
