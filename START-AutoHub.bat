@echo off
setlocal
title Auto Hub
cd /d "%~dp0"

echo.
echo   Auto Hub - Car Showroom Management System
echo.

if not exist "server.js" goto noproject

where node >nul 2>&1
if errorlevel 1 goto nonode

set "MAJOR="
for /f "tokens=1 delims=v." %%a in ('node -v 2^>nul') do set "MAJOR=%%a"
if not defined MAJOR goto portcheck
if %MAJOR% LSS 22 goto oldnode

:portcheck
netstat -ano | findstr /R /C:":3000 " | findstr /C:"LISTENING" >nul 2>&1
if not errorlevel 1 goto portbusy

start "" /min cmd /c "ping -n 6 127.0.0.1 >nul & rundll32 url.dll,FileProtocolHandler http://localhost:3000"

echo   Auto Hub is starting. Your browser will open by itself.
echo   Keep this window open while you use the site.
echo   To stop Auto Hub: close this window, or press Ctrl+C.
echo.
echo   ------------------------------------------------------------
echo.

node server.js

echo.
echo   ------------------------------------------------------------
echo   Auto Hub has stopped.
echo   If an error message is printed above, take a photo of this
echo   window and send it.
echo.
pause
exit /b 0

:noproject
echo   This file has to sit inside the Auto Hub folder.
echo.
echo   What to do:
echo     1. Extract autohub-source.zip first.
echo     2. Open the folder called autohub.
echo     3. Double-click START-AutoHub.bat inside that folder.
echo.
pause
exit /b 1

:nonode
echo   Node.js is not installed on this computer, and Auto Hub needs it.
echo.
echo   What to do:
echo     1. Open your browser and go to  https://nodejs.org
echo     2. Press the big LTS button and install it.
echo     3. Double-click START-AutoHub.bat again.
echo.
pause
exit /b 1

:oldnode
echo   The Node.js on this computer is too old for Auto Hub.
echo.
echo   What to do:
echo     1. Open your browser and go to  https://nodejs.org
echo     2. Install the LTS version on top of the old one.
echo     3. Double-click START-AutoHub.bat again.
echo.
pause
exit /b 1

:portbusy
echo   Port 3000 is already in use, so Auto Hub cannot start.
echo.
echo   Most likely Auto Hub is already running in another window.
echo   Open your browser and go to  http://localhost:3000
echo.
echo   If that page does not open: close the other black window,
echo   then double-click START-AutoHub.bat again.
echo.
pause
exit /b 1
