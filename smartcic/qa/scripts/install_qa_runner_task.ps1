# 把 scripts/runner/qa_runner.py（QA 工單的唯一啟動者，契約_統一用Hermes看板.md）排進 Windows 工作排程器：
# 登入後常駐、隱藏視窗、掛了 1 分鐘後重啟。寫法照 install_job_closer_task.ps1。可重複跑（會覆蓋舊的）。
#
#   powershell -ExecutionPolicy Bypass -File scripts/install_qa_runner_task.ps1             安裝並立刻啟動
#   powershell -ExecutionPolicy Bypass -File scripts/install_qa_runner_task.ps1 -Uninstall  移除
#
# 要搭配 .env 的 QA_QUEUE=kanban（不然辦公室、notion_watch 還是直接開 run_job，看板上不會有卡）。
# 多台共用同一個 Notion 時只在一台裝（同一張工單只能有一邊接）。紀錄寫在 state/qa_runner.log。
param([switch]$Uninstall)

$TaskName = 'QA_Runner'
$Root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$VbsDir = Join-Path $env:LOCALAPPDATA 'qa-runner'
$Vbs = Join-Path $VbsDir 'qa_runner.vbs'

if ($Uninstall) {
  try { Stop-ScheduledTask -TaskName $TaskName -ErrorAction Stop } catch {}
  try { Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction Stop } catch {}
  Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -match 'qa_runner\.py' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Confirm:$false }
  Write-Output "已移除 $TaskName（正在跑的 run_job 不受影響，跑完會自己收尾）"
  exit 0
}

$Node = (Get-Command node -ErrorAction Stop).Source
# Hermes 安裝的 venv Python（有 hermes_cli）；HERMES_PYTHON 可指定
$Py = $env:HERMES_PYTHON
if (-not $Py) {
  $Py = Get-ChildItem (Join-Path $env:LOCALAPPDATA 'hermes\installs\*\environments\*\venv\Scripts\python.exe') -ErrorAction SilentlyContinue |
    Sort-Object LastWriteTime -Descending | Select-Object -First 1 -ExpandProperty FullName
}
if (-not $Py) { throw '找不到 Hermes 的 Python（%LOCALAPPDATA%\hermes\installs\...\venv\Scripts\python.exe），請設 HERMES_PYTHON' }
& $Py -I (Join-Path $Root 'scripts\runner\kanban_adapter.py') check
if ($LASTEXITCODE) { throw 'Hermes 看板函式不齊（見上一行 missing），先跑 scripts/runner/test_kanban_adapter.py' }

New-Item -ItemType Directory -Force $VbsDir | Out-Null
New-Item -ItemType Directory -Force (Join-Path $Root 'state') | Out-Null

# QA_NODE：run_job 要用裝 node_modules 的那個 Node（SQLite 原生模組綁版本）；PYTHONIOENCODING：log 寫中文
$cmd = "cmd /c `"set QA_NODE=$Node&& set PYTHONIOENCODING=utf-8&& `"$Py`" -I scripts\runner\qa_runner.py >> state\qa_runner.log 2>&1`""
$vbsText = @"
' 由 PlaywrightAgent/scripts/install_qa_runner_task.ps1 產生，不要手改
Set sh = CreateObject("WScript.Shell")
sh.CurrentDirectory = "$Root"
sh.Run "$($cmd -replace '"', '""')", 0, True
"@
Set-Content -Path $Vbs -Value $vbsText -Encoding Unicode

$action = New-ScheduledTaskAction -Execute 'wscript.exe' -Argument "//B //Nologo `"$Vbs`""
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$trigger.Delay = 'PT30S'
$settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -MultipleInstances IgnoreNew -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Settings $settings -Description 'QA 工單：從 Hermes qa 看板認領工單卡、開固定流程（PlaywrightAgent/scripts/runner/qa_runner.py）' -Force | Out-Null
Start-ScheduledTask -TaskName $TaskName
Write-Output "已安裝並啟動 $TaskName（Python $Py，紀錄 $Root\state\qa_runner.log）"
