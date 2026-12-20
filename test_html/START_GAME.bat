@echo off
title Redboy Chapter 1 - Local Game Server (Port 8000)
cd /d "%~dp0"

echo ========================================================
echo    REDBOY - CHAPTER 1  (Mobile Chrome HTTP Server)
echo ========================================================
echo.
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /i "IPv4"') do (
    for /f "tokens=*" %%b in ("%%a") do (
        echo  Mobile Chrome URL ^(Same Wi-Fi^): http://%%b:8000
    )
)
echo  Laptop / Desktop URL           : http://localhost:8000
echo.
echo  Tip: Allow Python on Private Networks if Windows Firewall asks.
echo  Press Ctrl+C to stop the server.
echo ========================================================
echo.

start "" "http://localhost:8000"
python -m http.server 8000 --bind 0.0.0.0
pause
