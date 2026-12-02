param([string]$Img)
$ErrorActionPreference = 'Stop'
$w = [Runtime.InteropServices.Marshal]::GetActiveObject('Word.Application')
$d = $null; foreach ($x in $w.Documents) { if ($x.FullName -like '*VANS(UAT20260610)*') { $d = $x } }
$key = [string]([char]0x5075 + [char]0x6E2C + [char]0x4E8B + [char]0x4EF6)   # 偵測事件
$t = $null; foreach ($tt in $d.Tables) { if ($tt.Range.Previous(4, 1).Text -like "*$key*") { $t = $tt } }
if (-not $t) { throw 'table not found' }
$hp = $t.Range.Previous(4, 1)
$ratio = 3402 / 1546
$shapes = @()
foreach ($row in 3, 4) {
  $t.Cell($row, 2).Range.Text = ''
  $c = $t.Cell($row, 2).Range
  $sh = $d.InlineShapes.AddPicture($Img, $false, $true, $d.Range($c.Start, $c.Start)); $sh.LockAspectRatio = 0; $shapes += $sh
}
$h = ($t.Cell(3, 2).Width - 14) / $ratio
foreach ($s in $shapes) { $s.Height = $h; $s.Width = $h * $ratio }
$n = 0
while ($true) {
  $d.Repaginate()
  $p1 = $hp.Information(3); $p2 = $d.Range($t.Range.End - 1, $t.Range.End - 1).Information(3)
  if ($p1 -eq $p2 -or $h -lt 80) { break }
  $h = $h * 0.93; foreach ($s in $shapes) { $s.Height = $h; $s.Width = $h * $ratio }; $n++
}
$d.TablesOfContents.Item(1).Update()
'img {0:N0}x{1:N0}pt shrink={2} page {3}-{4}' -f ($h * $ratio), $h, $n, $p1, $p2
