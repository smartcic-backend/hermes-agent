param([string]$Json, [string]$ImgDir, [switch]$Reset)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$cfg = Get-Content $Json -Raw -Encoding UTF8 | ConvertFrom-Json

$w = [Runtime.InteropServices.Marshal]::GetActiveObject('Word.Application')
$d = $null
foreach ($x in $w.Documents) { if ($x.FullName -eq $cfg.src) { $d = $x } }
if (-not $d) { throw 'target document is not open in Word' }

# locate 2.4 heading (last level-1 heading containing Public IP) and template (2.3.7 heading + table)
$h24 = $null
foreach ($p in $d.Paragraphs) { if ($p.OutlineLevel -eq 1 -and $p.Range.Text -like '*Public IP Management*') { $h24 = $p } }
if (-not $h24) { throw '2.4 heading not found' }
if ($Reset -and $h24.Range.End -lt $d.Content.End) { $d.Range($h24.Range.End, $d.Content.End).Delete() | Out-Null }
$after = ''
if ($h24.Range.End -lt $d.Content.End) { $after = $d.Range($h24.Range.End, $d.Content.End).Text -replace '[\s\r\a\f]', '' }
if ($after.Length -gt 0) { throw "2.4 already has content: $($after.Substring(0, [Math]::Min(40,$after.Length)))" }
$tpl = $null
foreach ($t in $d.Tables) { if ($t.Range.End -lt $h24.Range.Start) { $tpl = $t } }
$hdr = $tpl.Range.Previous(4, 1)
if ($hdr.Paragraphs.Item(1).OutlineLevel -ne 3) { throw 'template heading not level 3' }
$src = $d.Range($hdr.Start, $tpl.Range.End)

$w.ScreenUpdating = $false
try {
  if ($d.Paragraphs.Last.Range.Text.Trim().Length -gt 0) {
    $d.Content.InsertParagraphAfter(); $d.Paragraphs.Last.Style = -1
  }
  $k = 0
  foreach ($it in $cfg.items) {
    $k++
    $pos = $d.Content.End - 1
    $d.Range($pos, $pos).FormattedText = $src.FormattedText
    $t = $null
    foreach ($tt in $d.Tables) { if ($tt.Range.Start -ge $pos) { $t = $tt; break } }

    $hp = $t.Range.Previous(4, 1)
    $d.Range($hp.Start, $hp.End - 1).Text = $cfg.module + '-' + $it.func
    $hp.Paragraphs.Item(1).Format.PageBreakBefore = [int]($k -gt 1) * -1

    $t.Cell(1, 2).Range.Text = $it.func
    $lines = New-Object System.Collections.ArrayList
    $bold = @{}
    [void]$lines.Add($it.intro)
    foreach ($sec in $it.sections) { foreach ($ln in $sec) {
      if ($ln.StartsWith('*')) { $ln = $ln.Substring(1); $bold[$ln] = $true }
      [void]$lines.Add($ln) } }
    $cell = $t.Cell(2, 2)
    $cell.Range.Text = ($lines -join [string][char]13)
    $cell.Range.Font.Bold = 0
    foreach ($p in $cell.Range.Paragraphs) {
      $txt = $p.Range.Text -replace "[\r\a]", ''
      if ($bold.ContainsKey($txt)) {
        $idx = $txt.IndexOf([char]0xFF1A)
        if ($idx -gt 0) { $d.Range($p.Range.Start, $p.Range.Start + $idx).Font.Bold = 1 }
      }
    }
    $t.Cell(3, 1).Range.Text = $cfg.expectLabel

    # one red-boxed screenshot per cell (same image in expected/actual), aspect ratio from pixel size
    $file = Join-Path $ImgDir ('{0:D2}_1.png' -f $k)
    $b = [Drawing.Image]::FromFile($file); $ratio = $b.Width / $b.Height; $b.Dispose()
    $hgt = ($t.Cell(3, 2).Width - 14) / $ratio
    $shapes = @()
    foreach ($row in 3, 4) {
      for ($s = $d.Shapes.Count; $s -ge 1; $s--) {
        $a = $d.Shapes.Item($s).Anchor; $cr = $t.Cell($row, 2).Range
        if ($a.Start -ge $cr.Start -and $a.Start -lt $cr.End) { $d.Shapes.Item($s).Delete() }
      }
      $t.Cell($row, 2).Range.Text = ''
      $c = $t.Cell($row, 2).Range
      $sh = $d.InlineShapes.AddPicture($file, $false, $true, $d.Range($c.Start, $c.Start))
      $sh.LockAspectRatio = 0
      $shapes += $sh
    }
    $setSize = { param($h) foreach ($sh in $shapes) { $sh.Height = $h; $sh.Width = $h * $ratio } }
    & $setSize $hgt
    $tries = 0
    while ($true) {
      $d.Repaginate()
      $p1 = $hp.Information(3); $p2 = $d.Range($t.Range.End - 1, $t.Range.End - 1).Information(3)
      if ($p1 -eq $p2 -or $hgt -lt 70) { break }
      $hgt = $hgt * 0.93; & $setSize $hgt; $tries++
    }
    Write-Output ("{0:D2} {1}: img h={2:N0}pt page {3}-{4} shrink={5}" -f $k, $it.func, $hgt, $p1, $p2, $tries)
  }
  if ($d.TablesOfContents.Count -gt 0) { $d.TablesOfContents.Item(1).Update() }
} finally { $w.ScreenUpdating = $true }
