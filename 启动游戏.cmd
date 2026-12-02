@echo off
title Simple 3D Game
cd /d "%~dp0"
if not exist "web-preview\tools\launch.mjs" goto notextracted
where node >nul 2>nul
if errorlevel 1 goto nonode
node "web-preview\tools\launch.mjs"
if errorlevel 1 goto failed
exit /b 0

:notextracted
echo.
echo [launcher] web-preview\tools\launch.mjs not found.
echo            You are probably running this file from inside the .zip preview window.
echo            Right-click the .zip -^> "Extract All...", then open the extracted
echo            folder and run this file again.
pause
exit /b 1

:nonode
echo [launcher] Node.js not found. Install Node 18+ from https://nodejs.org and run again.
pause
exit /b 1

:failed
echo.
echo [launcher] Failed. See messages above.
pause
exit /b 1
