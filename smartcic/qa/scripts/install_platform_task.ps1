# 把平台服務（../PlaywrightAgent-platform/platform/server.mjs，127.0.0.1:5180）排進 Windows 工作排程器：登入後常駐、隱藏視窗、掛了 1 分鐘後重啟。
# 為什麼：Hermes「自動化測試」頁的 ④ 各模組缺陷、輪次結果讀這個服務；沒開就一直「讀取中…」（11-17 使用者遇到，同意設常駐）。
# 照 install_notion_watch_task.ps1 的掛法。可重複跑（會覆蓋舊的）。
#
#   powershell -ExecutionPolicy Bypass -File scripts/install_platform_task.ps1             安裝並立刻啟動
#   powershell -ExecutionPolicy Bypass -File scripts/install_platform_task.ps1 -Uninstall  移除
#
# 紀錄寫在 state/platform_server.log。
param([switch]$Uninstall)

$TaskName = 'QA_PlatformServer'
$Root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$Platform = (Resolve-Path (Join-Path $Root '..\PlaywrightAgent-platform')).Path
$VbsDir = Join-Path $env:LOCALAPPDATA 'qa-platform-server'
$Vbs = Join-Path $VbsDir 'platform_server.vbs'

if ($Uninstall) {
  try { Stop-ScheduledTask -TaskName $TaskName -ErrorAction Stop } catch {}
  try { Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction Stop } catch {}
  Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -match 'platform[\\/]server\.mjs' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Confirm:$false }
  Write-Output "已移除 $TaskName"
  exit 0
}

$Node = (Get-Command node -ErrorAction Stop).Source
New-Item -ItemType Directory -Force $VbsDir | Out-Null
New-Item -ItemType Directory -Force (Join-Path $Root 'state') | Out-Null

$Log = Join-Path $Root 'state\platform_server.log'
$cmd = "cmd /c `"`"$Node`" platform\server.mjs >> `"$Log`" 2>&1`""
$vbsText = @"
' 由 PlaywrightAgent/scripts/install_platform_task.ps1 產生，不要手改
Set sh = CreateObject("WScript.Shell")
sh.CurrentDirectory = "$Platform"
sh.Run "$($cmd -replace '"', '""')", 0, True
"@
Set-Content -Path $Vbs -Value $vbsText -Encoding Unicode

$action = New-ScheduledTaskAction -Execute 'wscript.exe' -Argument "//B //Nologo `"$Vbs`""
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$trigger.Delay = 'PT30S'
$settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -MultipleInstances IgnoreNew -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Settings $settings -Description '平台服務 127.0.0.1:5180（Hermes 自動化測試頁的缺陷／輪次資料來源）' -Force | Out-Null
Start-ScheduledTask -TaskName $TaskName
Write-Output "已安裝並啟動 $TaskName（紀錄 $Log）"
