@echo off
setlocal
cd /d "%~dp0"
node scripts/start.mjs --write %*
if errorlevel 1 pause
