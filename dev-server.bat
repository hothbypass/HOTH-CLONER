@echo off
title HOTH CLONER - Backend Server
color 0B
echo ============================================
echo   HOTH CLONER - Backend (Express + tRPC)
echo ============================================
echo.

cd /d "%~dp0"
node "node_modules\.pnpm\tsx@4.20.6\node_modules\tsx\dist\cli.mjs" watch server/index.ts

pause
