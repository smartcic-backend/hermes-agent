param([string]$Json)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$cfg = Get-Content $Json -Raw -Encoding UTF8 | ConvertFrom-Json
$w = [Runtime.InteropServices.Marshal]::GetActiveObject('Word.Application')
$d = $null; foreach ($x in $w.Documents) { if ($x.FullName -like '*VANS(UAT20260610)*') { $d = $x } }
if (-not $d) { throw 'document not open' }

# template = 2.2.2 (heading containing "Windows" + "修補事件"), stop if new items already exist
$tpl = $null
foreach ($t in $d.Tables) { $h = $t.Range.Previous(4, 1).Text; if ($h -like ('*Windows*' + [char]0x4FEE + [char]0x88DC + [char]0x4E8B + [char]0x4EF6 + '*')) { $tpl = $t } }
if (-not $tpl) { throw '2.2.2 not found' }
foreach ($t in $d.Tables) { if ($t.Range.Previous(4, 1).Text -like ('*' + $cfg.items[1].func + '*')) { throw 'items already inserted' } }
$hdr = $tpl.Range.Previous(4, 1)
$src = $d.Range($hdr.Start, $tpl.Range.End)
# next level-1 heading after 2.2.2
$h1 = $null
$r = $d.Range($tpl.Range.End, $d.Content.End)
foreach ($p in $r.Paragraphs) { if ($p.OutlineLevel -eq 1 -and $p.Range.Text.Trim()) { $h1 = $p; break } }
if (-not $h1) { throw 'next heading not found' }

$w.ScreenUpdating = $false
try {
  foreach ($it in $cfg.items) {
    $pos = $h1.Range.Start
    $d.Range($pos, $pos).FormattedText = $src.FormattedText
    $t = $null; foreach ($tt in $d.Tables) { if ($tt.Range.Start -ge $pos) { $t = $tt; break } }
    $hp = $t.Range.Previous(4, 1)
    $d.Range($hp.Start, $hp.End - 1).Text = $cfg.module + '-' + $it.func
    $t.Cell(1, 2).Range.Text = $it.func
    $bold = @{}; $lines = foreach ($ln in $it.lines) { if ($ln.StartsWith('*')) { $ln = $ln.Substring(1); $bold[$ln] = $true }; $ln }
    $cell = $t.Cell(2, 2)
    $cell.Range.Text = ($lines -join [string][char]13)
    $cell.Range.Font.Bold = 0
    foreach ($p in $cell.Range.Paragraphs) {
      $txt = $p.Range.Text -replace "[\r\a]", ''
      if ($bold.ContainsKey($txt)) { $i = $txt.IndexOf([char]0xFF1A); if ($i -gt 0) { $d.Range($p.Range.Start, $p.Range.Start + $i).Font.Bold = 1 } }
    }
    $shapes = @()
    foreach ($row in 3, 4) {
      $t.Cell($row, 2).Range.Text = ''
      if ($it.img) {
        $c = $t.Cell($row, 2).Range
        $sh = $d.InlineShapes.AddPicture($it.img, $false, $true, $d.Range($c.Start, $c.Start))
        $sh.LockAspectRatio = 0; $shapes += $sh
      }
    }
    $msg = 'no image'
    if ($it.img) {
      $b = [Drawing.Image]::FromFile($it.img); $ratio = $b.Width / $b.Height; $b.Dispose()
      $h = ($t.Cell(3, 2).Width - 14) / $ratio
      foreach ($s in $shapes) { $s.Height = $h; $s.Width = $h * $ratio }
      $n = 0
      while ($true) {
        $d.Repaginate()
        $p1 = $hp.Information(3); $p2 = $d.Range($t.Range.End - 1, $t.Range.End - 1).Information(3)
        if ($p1 -eq $p2 -or $h -lt 80) { break }
        $h = $h * 0.93; foreach ($s in $shapes) { $s.Height = $h; $s.Width = $h * $ratio }; $n++
      }
      $msg = ('img h={0:N0}pt shrink={1}' -f $h, $n)
    }
    $d.Repaginate()
    Write-Output ('{0} | {1} | page {2}-{3}' -f $it.func, $msg, $hp.Information(3), $d.Range($t.Range.End - 1, $t.Range.End - 1).Information(3))
  }
  $d.TablesOfContents.Item(1).Update()
} finally { $w.ScreenUpdating = $true }
