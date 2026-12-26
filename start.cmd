@echo off
setlocal
cd /d "%~dp0"
if exist ".tools\node\node.exe" set "PATH=%~dp0.tools\node;%PATH%"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js ab Version 24 fehlt. Download: https://nodejs.org
  pause
  exit /b 1
)

if not exist "node_modules" call npm.cmd ci
if errorlevel 1 (
  echo Die Installation ist fehlgeschlagen.
  pause
  exit /b 1
)

node scripts\start.mjs
if errorlevel 1 pause
