@echo off
REM Batch script to run the member scraper
REM This can be used with Windows Task Scheduler

cd /d C:\Chardie\paldo888-scraper
node src/index.js member

REM Optional: Log the result
REM node src/index.js member >> logs\member-scraper.log 2>&1
