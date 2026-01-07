@echo off
REM Quick Migration Script for Betlist
REM Runs the betlist migration (010_create_betlist_records.sql)

echo ========================================
echo Betlist Database Migration
echo ========================================
echo.
echo This will create the betlist_records table
echo with optimized indexes and constraints.
echo.

REM Check if node is available
where node >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo ERROR: Node.js not found. Please install Node.js first.
    pause
    exit /b 1
)

REM Check if migration runner exists
if not exist "run-migration.js" (
    echo ERROR: run-migration.js not found.
    echo Please run this script from the yume-scraper directory.
    pause
    exit /b 1
)

REM Run migration
echo Running migration...
echo.
node run-migration.js

echo.
echo ========================================
echo Migration Complete
echo ========================================
echo.
echo Next steps:
echo 1. Verify table: SELECT * FROM betlist_records LIMIT 1;
echo 2. Check indexes: \di betlist_records*
echo 3. Test scraper: run-betlist-scraper.bat
echo.
pause
