# PowerShell script to create Windows Task Scheduler entry
# Run this as Administrator: powershell -ExecutionPolicy Bypass -File install-task-scheduler.ps1

$TaskName = "YumeAgentWinlossScraper"
$ScriptPath = Join-Path $PSScriptRoot "scheduler.js"
$NodePath = (Get-Command node).Source
$WorkingDir = $PSScriptRoot

Write-Host "Creating Windows Task Scheduler entry..." -ForegroundColor Green
Write-Host "Task Name: $TaskName" -ForegroundColor Cyan
Write-Host "Script: $ScriptPath" -ForegroundColor Cyan
Write-Host "Working Directory: $WorkingDir" -ForegroundColor Cyan

# Check if task already exists
$ExistingTask = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue

if ($ExistingTask) {
    Write-Host "Task already exists. Removing old task..." -ForegroundColor Yellow
    Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
}

# Create action to run Node.js script
$Action = New-ScheduledTaskAction -Execute $NodePath `
    -Argument "scheduler.js" `
    -WorkingDirectory $WorkingDir

# Create trigger to run at system startup
$Trigger = New-ScheduledTaskTrigger -AtStartup

# Create settings
$Settings = New-ScheduledTaskSettingsSet `
    -AllowStartIfOnBatteries `
    -DontStopIfGoingOnBatteries `
    -StartWhenAvailable `
    -RestartCount 3 `
    -RestartInterval (New-TimeSpan -Minutes 1)

# Register the task
Register-ScheduledTask -TaskName $TaskName `
    -Action $Action `
    -Trigger $Trigger `
    -Settings $Settings `
    -Description "Runs Yume Agent Winloss scraper every 10 minutes" `
    -User $env:USERNAME `
    -RunLevel Highest

Write-Host "`n✅ Task created successfully!" -ForegroundColor Green
Write-Host "`nThe scraper will now run:" -ForegroundColor Yellow
Write-Host "  - Automatically at system startup" -ForegroundColor White
Write-Host "  - Every 10 minutes (managed by the scheduler.js script)" -ForegroundColor White
Write-Host "`nTo manage the task:" -ForegroundColor Yellow
Write-Host "  - Open Task Scheduler (taskschd.msc)" -ForegroundColor White
Write-Host "  - Look for '$TaskName' in Task Scheduler Library" -ForegroundColor White
Write-Host "`nTo start the task now:" -ForegroundColor Yellow
Write-Host "  Start-ScheduledTask -TaskName '$TaskName'" -ForegroundColor Cyan
Write-Host "`nTo remove the task:" -ForegroundColor Yellow
Write-Host "  Unregister-ScheduledTask -TaskName '$TaskName' -Confirm:`$false" -ForegroundColor Cyan
