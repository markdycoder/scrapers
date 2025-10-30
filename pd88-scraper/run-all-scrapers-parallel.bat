@echo off
echo ============================================================
echo PD888 Scraper - Parallel Execution Mode
echo ============================================================
echo.
echo Running all scrapers in parallel (faster execution)...
echo Using single browser with multiple tabs
echo.
node src/index.js all parallel
echo.
echo ============================================================
echo Parallel execution completed!
echo ============================================================
pause
