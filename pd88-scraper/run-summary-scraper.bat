@echo off
REM Batch script to run the summary scraper
REM This can be used with Windows Task Scheduler

cd /d C:\Chardie\paldo888-scraper
node src/index.js summary

REM Optional: Log the result
REM node src/index.js summary >> logs\summary-scraper.log 2>&1
