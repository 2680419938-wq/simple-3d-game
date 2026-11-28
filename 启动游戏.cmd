@echo off
title Simple 3D Game
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 goto nonode
node "web-preview\tools\launch.mjs"
if errorlevel 1 goto failed
exit /b 0

:nonode
echo [launcher] Node.js not found. Install Node 18+ from https://nodejs.org and run again.
pause
exit /b 1

:failed
echo.
echo [launcher] Failed. See messages above.
pause
exit /b 1
