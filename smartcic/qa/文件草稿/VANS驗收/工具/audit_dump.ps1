param([string]$Out)
$ErrorActionPreference = 'Stop'
$w = [Runtime.InteropServices.Marshal]::GetActiveObject('Word.Application')
$d = $null; foreach ($x in $w.Documents) { if ($x.FullName -like '*VANS(UAT20260610)*') { $d = $x } }
$d.Repaginate()
$clean = { param($s) ($s -replace "[\r\a]", "`n").Trim() }
$res = [ordered]@{ file = $d.FullName; pages = $d.ComputeStatistics(2); items = @(); toc = @(); summary = @(); stats = @() }

foreach ($t in $d.Tables) {
  $lab = ''; try { $lab = $t.Cell(1, 1).Range.Text } catch {}
  if (-not ($lab -like '*:*' -and $t.Rows.Count -eq 6)) { continue }
  $hp = $t.Range.Previous(4, 1)
  $it = [ordered]@{
    heading = (& $clean $hp.Text); headingNum = $hp.ListFormat.ListString; pageBreakBefore = $hp.Format.PageBreakBefore
    labels = @(); func = (& $clean $t.Cell(1, 2).Range.Text)
    pageStart = $hp.Information(3); pageEnd = $d.Range($t.Range.End - 1, $t.Range.End - 1).Information(3)
    paras = @(); images = @()
  }
  for ($r = 1; $r -le 6; $r++) { $it.labels += (& $clean $t.Cell($r, 1).Range.Text) }
  foreach ($p in $t.Cell(2, 2).Range.Paragraphs) {
    $f = $p.Format
    $boldPrefix = ''
    $txt = (& $clean $p.Range.Text)
    $i = $txt.IndexOf([char]0xFF1A)
    if ($i -gt 0) { $boldPrefix = $d.Range($p.Range.Start, $p.Range.Start + $i).Font.Bold }
    $it.paras += [ordered]@{ text = $txt; size = $p.Range.Font.Size; font = $p.Range.Font.Name; rule = $f.LineSpacingRule; ls = $f.LineSpacing; before = $f.SpaceBefore; after = $f.SpaceAfter; boldPrefix = $boldPrefix }
  }
  foreach ($row in 3, 4) {
    foreach ($s in $t.Cell($row, 2).Range.InlineShapes) {
      $it.images += [ordered]@{ row = $row; w = [math]::Round($s.Width, 1); h = [math]::Round($s.Height, 1); sw = [math]::Round($s.ScaleWidth, 1); sh = [math]::Round($s.ScaleHeight, 1) }
    }
    $fl = 0; foreach ($sp in $d.Shapes) { $a = $sp.Anchor; $cr = $t.Cell($row, 2).Range; if ($a.Start -ge $cr.Start -and $a.Start -lt $cr.End) { $fl++ } }
    if ($fl) { $it.images += [ordered]@{ row = $row; floating = $fl } }
  }
  $it.ok = (& $clean $t.Cell(5, 3).Range.Text)
  $it.note = (& $clean $t.Cell(6, 2).Range.Text)
  $res.items += $it
}
foreach ($p in $d.TablesOfContents.Item(1).Range.Paragraphs) { $res.toc += (& $clean $p.Range.Text) }
$res.summary = (& $clean ($d.Tables.Item(2).Range.Text -replace "\a", '|'))
$res.stats = (& $clean ($d.Tables.Item(3).Range.Text -replace "\a", '|'))
$res | ConvertTo-Json -Depth 6 | Out-File $Out -Encoding utf8
"items=" + $res.items.Count
