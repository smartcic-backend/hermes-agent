# 把工單收尾 scripts/job_closer.mjs 排進 Windows 工作排程器（登入後常駐、隱藏視窗、掛了 1 分鐘後重啟）。
# 照 Hermes_Gateway 的掛法：工作排程器叫 wscript 跑一支 .vbs，.vbs 隱藏啟動 node。可重複跑（會覆蓋舊的）。
#
#   powershell -ExecutionPolicy Bypass -File scripts/install_job_closer_task.ps1             安裝並立刻啟動
#   powershell -ExecutionPolicy Bypass -File scripts/install_job_closer_task.ps1 -Uninstall  移除
#
# 紀錄寫在 state/job_closer.log。
param([switch]$Uninstall, [int]$Interval = 30)

$TaskName = 'QA_JobCloser'
$Root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$VbsDir = Join-Path $env:LOCALAPPDATA 'qa-job-closer'
$Vbs = Join-Path $VbsDir 'job_closer.vbs'

if ($Uninstall) {
  try { Stop-ScheduledTask -TaskName $TaskName -ErrorAction Stop } catch {}
  try { Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction Stop } catch {}
  Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -match 'job_closer\.mjs' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Confirm:$false }
  Write-Output "已移除 $TaskName"
  exit 0
}

$Node = (Get-Command node -ErrorAction Stop).Source
New-Item -ItemType Directory -Force $VbsDir | Out-Null
New-Item -ItemType Directory -Force (Join-Path $Root 'state') | Out-Null

# 用 cmd 轉向把輸出寫進 log；第二個參數 0 = 隱藏視窗，True = 等 node 結束（工作排程器才知道它掛了、會重啟）
$cmd = "cmd /c `"`"$Node`" scripts\job_closer.mjs --interval=$Interval >> state\job_closer.log 2>&1`""
$vbsText = @"
' 由 PlaywrightAgent/scripts/install_job_closer_task.ps1 產生，不要手改
Set sh = CreateObject("WScript.Shell")
sh.CurrentDirectory = "$Root"
sh.Run "$($cmd -replace '"', '""')", 0, True
"@
Set-Content -Path $Vbs -Value $vbsText -Encoding Unicode

$action = New-ScheduledTaskAction -Execute 'wscript.exe' -Argument "//B //Nologo `"$Vbs`""
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$trigger.Delay = 'PT30S'
$settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -MultipleInstances IgnoreNew -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Settings $settings -Description '工單收尾：卡全做完就回寫 Notion 工單（PlaywrightAgent/scripts/job_closer.mjs）' -Force | Out-Null
Start-ScheduledTask -TaskName $TaskName
Write-Output "已安裝並啟動 $TaskName（每 $Interval 秒查一次，紀錄 $Root\state\job_closer.log）"
