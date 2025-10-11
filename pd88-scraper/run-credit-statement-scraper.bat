@echo off
REM Run Credit Statement Scraper
REM This batch file launches the credit statement scraper

echo ==========================================
echo Running Credit Statement Scraper
echo ==========================================
echo.

node src\index.js credit-statement

echo.
echo ==========================================
echo Scraper completed
echo ==========================================
pause
