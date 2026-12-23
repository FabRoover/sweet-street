@echo off
setlocal
title Sweet Street
cd /d "%~dp0"
where node.exe >nul 2>&1
if errorlevel 1 (
  echo Sweet Street needs Node.js 22.19 or newer.
  echo See https://nodejs.org/ for the Windows installer.
  pause
  exit /b 1
)
node.exe launch.mjs --open
if errorlevel 1 pause

