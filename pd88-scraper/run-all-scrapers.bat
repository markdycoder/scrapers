@echo off
REM Batch script to run all scrapers
REM This can be used with Windows Task Scheduler

cd /d C:\Chardie\paldo888-scraper
node src/index.js all

REM Optional: Log the result
REM node src/index.js all >> logs\all-scrapers.log 2>&1
