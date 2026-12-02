# 一輪重測：12-01 起本體在 scripts/run_round.mjs（D8：Node 版，搬到 Linux 伺服器也能跑）。這支只把參數轉過去，舊的呼叫方式照用。
# 用法、每一步做什麼見 run_round.mjs 開頭。例：powershell -File scripts/run_round.ps1 -ExploreTest -Modules assetsmanager -NoDocs -Fresh
param([int]$Workers = 5, [switch]$Explore, [string[]]$Modules, [switch]$ExploreTest, [switch]$SkipOld, [switch]$NoWriteback, [switch]$OnlyExploreTest, [switch]$NoDocs, [switch]$Fresh, [string]$OutDir)
Set-Location (Split-Path $PSScriptRoot -Parent)
# node 輸出 UTF-8：不設的話 PowerShell 5.1 用 Big5 讀，中文會變問號（11-17）
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$a = @("--workers=$Workers")
if ($Modules) { $a += "--modules=$(($Modules -join ','))" }
if ($OutDir) { $a += "--out-dir=$OutDir" }
foreach ($s in @(@('Explore', '--explore'), @('ExploreTest', '--explore-test'), @('SkipOld', '--skip-old'), @('NoWriteback', '--no-writeback'), @('OnlyExploreTest', '--only-explore-test'), @('NoDocs', '--no-docs'), @('Fresh', '--fresh'))) {
  if ((Get-Variable $s[0] -ValueOnly)) { $a += $s[1] }
}
node scripts/run_round.mjs @a
exit $LASTEXITCODE
