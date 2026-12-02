# 把 Notion 觸發 scripts/notion_watch.mjs 排進 Windows 工作排程器（登入後常駐、隱藏視窗、掛了 1 分鐘後重啟）。11-13 使用者同意（D38 第 4 步），每 60 秒查一次（使用者 11-13 定）。
# 照 install_job_closer_task.ps1 的掛法：工作排程器叫 wscript 跑一支 .vbs，.vbs 隱藏啟動 node。可重複跑（會覆蓋舊的）。
# 叫醒指令用 .env 的 AI_WAKE_CMD（node scripts/wake_chief.mjs）：重測類工單走固定流程、其他照舊叫總管。
#
#   powershell -ExecutionPolicy Bypass -File scripts/install_notion_watch_task.ps1             安裝並立刻啟動
#   powershell -ExecutionPolicy Bypass -File scripts/install_notion_watch_task.ps1 -Uninstall  移除
#
# 紀錄寫在 state/notion_watch.log。
param([switch]$Uninstall, [int]$Interval = 60)

$TaskName = 'QA_NotionWatch'
$Root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$VbsDir = Join-Path $env:LOCALAPPDATA 'qa-notion-watch'
$Vbs = Join-Path $VbsDir 'notion_watch.vbs'

if ($Uninstall) {
  try { Stop-ScheduledTask -TaskName $TaskName -ErrorAction Stop } catch {}
  try { Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction Stop } catch {}
  Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -match 'notion_watch\.mjs' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Confirm:$false }
  Write-Output "已移除 $TaskName"
  exit 0
}

$Node = (Get-Command node -ErrorAction Stop).Source
New-Item -ItemType Directory -Force $VbsDir | Out-Null
New-Item -ItemType Directory -Force (Join-Path $Root 'state') | Out-Null

# 用 cmd 轉向把輸出寫進 log；第二個參數 0 = 隱藏視窗，True = 等 node 結束（工作排程器才知道它掛了、會重啟）
$cmd = "cmd /c `"`"$Node`" scripts\notion_watch.mjs --interval=$Interval --wake >> state\notion_watch.log 2>&1`""
$vbsText = @"
' 由 PlaywrightAgent/scripts/install_notion_watch_task.ps1 產生，不要手改
Set sh = CreateObject("WScript.Shell")
sh.CurrentDirectory = "$Root"
sh.Run "$($cmd -replace '"', '""')", 0, True
"@
Set-Content -Path $Vbs -Value $vbsText -Encoding Unicode

$action = New-ScheduledTaskAction -Execute 'wscript.exe' -Argument "//B //Nologo `"$Vbs`""
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$trigger.Delay = 'PT30S'
$settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -MultipleInstances IgnoreNew -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Settings $settings -Description 'Notion 觸發：工單待接單、缺陷改已修、問題卡已回答 → wake_chief（PlaywrightAgent/scripts/notion_watch.mjs）' -Force | Out-Null
Start-ScheduledTask -TaskName $TaskName
Write-Output "已安裝並啟動 $TaskName（每 $Interval 秒查一次 Notion，紀錄 $Root\state\notion_watch.log）"
