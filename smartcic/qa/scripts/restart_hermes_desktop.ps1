# 重開 Hermes 桌面版（讓 desktop-plugins 同步新的 qa-map 外掛畫面）。
# 由工作排程器在使用者的互動工作階段執行（scripts/restart_hermes_desktop.ps1 -Schedule），身分跟從開始選單打開一樣；
# 不要從 Claude Code 直接開 Hermes 程式（身分不對，之後 npx／git 存取被拒，見 CLAUDE.md）。
# 只重開桌面視窗（Hermes Agent.exe），不動 gateway（hermes.exe）。
# 11-25 試過加 -Gateway（排程跑 hermes gateway restart 再重開桌面版）→ AppData 版 CLI 起的 gateway 跟桌面版內建版本不同，
# 觸發 Hermes 自動更新、桌面版打不開（service_identity_unverified）。已拿掉：不要從這裡動 gateway。
param([switch]$Schedule)
$ErrorActionPreference = 'Continue'
$AppId = 'NousResearchInc.HermesAgent_sznbd6dv1j3v4!HermesBundled'
$Log = Join-Path $PSScriptRoot '..\state\restart_hermes_desktop.log'

if ($Schedule) {
  # 建一次性工作、互動身分（/IT）、立刻跑；跑完留著下次覆蓋
  $cmd = "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$PSCommandPath`""
  schtasks /Create /TN 'QA_RestartHermesDesktop' /TR $cmd /SC ONCE /ST 00:00 /IT /F | Out-Null
  schtasks /Run /TN 'QA_RestartHermesDesktop' | Out-Null
  Write-Output '已交給工作排程器 QA_RestartHermesDesktop；結果看 state/restart_hermes_desktop.log'
  return
}

function Write-Log($m) { "$(Get-Date -Format 'MM-dd HH:mm:ss') $m" | Out-File -Append -Encoding utf8 $Log }
$procs = Get-Process -Name 'Hermes Agent' -ErrorAction SilentlyContinue
Write-Log "關閉前 Hermes Agent 程序 $($procs.Count) 個"
foreach ($p in $procs) { if ($p.MainWindowHandle -ne 0) { [void]$p.CloseMainWindow() } }
for ($i = 0; $i -lt 30 -and (Get-Process -Name 'Hermes Agent' -ErrorAction SilentlyContinue); $i++) { Start-Sleep -Seconds 1 }
$left = Get-Process -Name 'Hermes Agent' -ErrorAction SilentlyContinue
if ($left) { Write-Log "30 秒還沒關完，強制結束 $($left.Count) 個"; $left | Stop-Process -Force; Start-Sleep -Seconds 2 }
Start-Process "shell:AppsFolder\$AppId"
for ($i = 0; $i -lt 60 -and -not (Get-Process -Name 'Hermes Agent' -ErrorAction SilentlyContinue | Where-Object MainWindowHandle -ne 0); $i++) { Start-Sleep -Seconds 1 }
$up = Get-Process -Name 'Hermes Agent' -ErrorAction SilentlyContinue | Where-Object MainWindowHandle -ne 0
Write-Log ($(if ($up) { "已重開（視窗：$($up[0].MainWindowTitle)）" } else { '60 秒內沒看到視窗' }))
