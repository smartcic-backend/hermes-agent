param([string]$Json, [switch]$DryRun)
# 2026-10-29 rewrite of 2.2.3-2.2.5 / 2.4.x in the open Word doc: field-level text, separate expected/actual images,
# every item starts on a new page (cross-page allowed), remove blank-page column break, align summary table names.
# ASCII only (PowerShell 5.1 reads BOM-less .ps1 as ANSI); all Chinese lives in the UTF-8 JSON.
$ErrorActionPreference = 'Stop'
$cfg = Get-Content $Json -Raw -Encoding UTF8 | ConvertFrom-Json
$w = [Runtime.InteropServices.Marshal]::GetActiveObject('Word.Application')
$d = $null; foreach ($x in $w.Documents) { if ($x.FullName -like '*VANS(UAT20260610)*') { $d = $x } }
if (-not $d) { throw 'document not open' }
$clean = { param($s) ($s -replace "[\r\a]", '').Trim() }

# table lookup by the heading paragraph right before it
$tables = @{}
foreach ($t in $d.Tables) { try { $tables[(& $clean $t.Range.Previous(4, 1).Text)] = $t } catch {} }
foreach ($it in $cfg.items) { if (-not $tables.ContainsKey($it.heading)) { throw "table not found: $($it.heading)" } }

# paragraph format reference = 2.2.1 content cell (first item of section 2.2)
$ref = $null
foreach ($k in $tables.Keys) { if ($k -like '*Windows*' -and $tables[$k].Cell(1, 2).Range.Text -notlike ('*' + [char]0x4E8B + [char]0x4EF6 + '*')) { $ref = $tables[$k] } }
$rf = $ref.Cell(2, 2).Range.Paragraphs.Item(2).Format
$fmt = @{ rule = $rf.LineSpacingRule; ls = $rf.LineSpacing; before = $rf.SpaceBefore; after = $rf.SpaceAfter }
"ref format: rule=$($fmt.rule) ls=$($fmt.ls) before=$($fmt.before) after=$($fmt.after)"
if ($DryRun) { 'dry run ok'; return }

function Clear-Cell($t, $row) {
  $cr = $t.Cell($row, 2).Range
  for ($s = $d.Shapes.Count; $s -ge 1; $s--) { $a = $d.Shapes.Item($s).Anchor; if ($a.Start -ge $cr.Start -and $a.Start -lt $cr.End) { $d.Shapes.Item($s).Delete() } }
  $t.Cell($row, 2).Range.Text = ''
}
function Put-Rows($t, $row, $rows, $cap) {
  Clear-Cell $t $row
  $cellW = $t.Cell($row, 2).Width - 14
  if ($rows.Count -gt 1) { $t.Cell($row, 2).Range.Text = ([string][char]13) * ($rows.Count - 1) }
  $sizes = @()
  for ($r = 0; $r -lt $rows.Count; $r++) {
    $imgs = @($rows[$r])
    $sum = 0.0; foreach ($im in $imgs) { $sum += $im.w / $im.h }
    $h = [Math]::Min([double]$cap, [double](($cellW - 6 * ($imgs.Count - 1)) / $sum))
    foreach ($im in $imgs) { if ($im.maxh) { $h = [Math]::Min($h, [double]$im.maxh) } }
    $para = $t.Cell($row, 2).Range.Paragraphs.Item($r + 1)
    $para.Alignment = 1
    for ($j = $imgs.Count - 1; $j -ge 0; $j--) {
      $para = $t.Cell($row, 2).Range.Paragraphs.Item($r + 1)
      if ($j -lt $imgs.Count - 1) { $para.Range.InsertBefore(' ') }
      $para = $t.Cell($row, 2).Range.Paragraphs.Item($r + 1)
      $sh = $d.InlineShapes.AddPicture($imgs[$j].path, $false, $true, $d.Range($para.Range.Start, $para.Range.Start))
      $sh.LockAspectRatio = 0
      $sh.Height = [single]$h; $sh.Width = [single]($h * $imgs[$j].w / $imgs[$j].h)
      $sizes += ('{0:N0}x{1:N0}' -f $sh.Width, $h)
    }
  }
  return ($sizes -join ',')
}

$w.ScreenUpdating = $false
try {
  # 1. blank page: paragraph that only holds a column break (char 14)
  $nb = 0
  foreach ($p in $d.Paragraphs) { if (($p.Range.Text -replace "\r", '') -eq [string][char]14) { $p.Range.Delete() | Out-Null; $nb++ } }
  "removed column-break paragraphs: $nb"

  foreach ($it in $cfg.items) {
    $t = $tables[$it.heading]
    $hp = $t.Range.Previous(4, 1)
    # new page per item, except right after a level-1 heading (it would strand the section title)
    $prev = $hp.Paragraphs.Item(1).Previous(1)
    while ($prev -and (& $clean $prev.Range.Text) -eq '') { $prev = $prev.Previous(1) }
    $hp.Paragraphs.Item(1).Format.PageBreakBefore = [int](-not ($prev -and $prev.OutlineLevel -eq 1)) * -1

    $t.Cell(1, 2).Range.Text = $it.func
    $bold = @{}
    $lines = foreach ($ln in $it.lines) { if ($ln.StartsWith('*')) { $ln = $ln.Substring(1); $bold[$ln] = $true }; $ln }
    $cell = $t.Cell(2, 2)
    $cell.Range.Text = ($lines -join [string][char]13)
    $cell.Range.Font.Bold = 0
    $cell.Range.ParagraphFormat = $rf.Duplicate
    foreach ($p in $cell.Range.Paragraphs) {
      $txt = $p.Range.Text -replace "[\r\a]", ''
      if ($bold.ContainsKey($txt)) { $i = $txt.IndexOf([char]0xFF1A); if ($i -gt 0) { $d.Range($p.Range.Start, $p.Range.Start + $i).Font.Bold = 1 } }
    }
    # an oversized picture can autofit-stretch the table; restore the template widths (label 85 / content 397, OK row 234+163)
    Clear-Cell $t 3; Clear-Cell $t 4
    foreach ($c in $t.Range.Cells) { $c.Width = $ref.Cell($c.RowIndex, $c.ColumnIndex).Width }
    $e = Put-Rows $t 3 @(, @($it.exp)) 230
    $a = Put-Rows $t 4 $it.act 300
    $d.Repaginate()
    '{0} | exp {1} | act {2} | page {3}-{4}' -f $it.func, $e, $a, $hp.Information(3), $d.Range($t.Range.End - 1, $t.Range.End - 1).Information(3)
  }

  # 3. summary table: 2.x.y names = test function names
  $names = @{}
  foreach ($it in $cfg.items) { $names[(& $clean $tables[$it.heading].Range.Previous(4, 1).ListFormat.ListString).TrimEnd('.')] = $it.func }
  $sum = $null; foreach ($t in $d.Tables) { if ($t.Range.Text -like '*2.4.14*' -and $t.Range.Information(3) -lt 9) { $sum = $t } }
  $c = $sum.Range.Cells.Item(1); $fixed = 0
  while ($c) {
    $k = & $clean $c.Range.Text
    if ($names.ContainsKey($k)) { $n = $c.Next; if ((& $clean $n.Range.Text) -ne $names[$k]) { $n.Range.Text = $names[$k]; $fixed++ } }
    $c = $c.Next
  }
  "summary names changed: $fixed"
  $d.TablesOfContents.Item(1).Update()
  $d.Repaginate()
  "pages: " + $d.ComputeStatistics(2)
} finally { $w.ScreenUpdating = $true }
