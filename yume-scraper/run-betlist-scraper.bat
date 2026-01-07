@echo off
REM Betlist Scraper - Manual Execution
REM Usage:
REM   run-betlist-scraper.bat                                    (Auto mode - smart time window)
REM   run-betlist-scraper.bat "2026-01-07 14:00:00" "2026-01-07 15:10:00"  (Manual date range)

echo ========================================
echo Betlist Scraper
echo ========================================
echo.

node betlist.js %*

echo.
echo ========================================
echo Script completed
echo ========================================
pause
