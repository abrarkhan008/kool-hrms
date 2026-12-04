@echo off
title KOOL HRMS - Office Auto-Backup Server
cd /d "%~dp0"
echo Starting KOOL HRMS Office System...
echo Daily files will be auto-saved inside: %~dp0daily-data\
if not exist "dist\index.html" (
  echo Building app for first time...
  call npm run build
)
start "" http://localhost:4173
node server/office-server.mjs
pause
