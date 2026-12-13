@echo off
setlocal
cd /d "%~dp0"
where.exe node >nul 2>nul
if errorlevel 1 goto fallback
node scripts/start.mjs %*
if errorlevel 1 pause
exit /b
:fallback
hugo server --bind 127.0.0.1 --port 1313 --baseURL http://127.0.0.1:1313/ --disableLiveReload --disableFastRender --renderToMemory --openBrowser
if errorlevel 1 pause
