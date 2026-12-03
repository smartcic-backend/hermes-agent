param([double]$LS = 15, [double]$MinH = 85, [string]$Scope = '24')
$ErrorActionPreference='Stop'
$w=[Runtime.InteropServices.Marshal]::GetActiveObject('Word.Application')
$d=$null; foreach($x in $w.Documents){ if($x.FullName -like '*VANS(UAT20260610).docx'){$d=$x} }
$h24=$null; foreach($p in $d.Paragraphs){ if($p.OutlineLevel -eq 1 -and $p.Range.Text -like '*Public IP Management*'){$h24=$p} }
$w.ScreenUpdating=$false
try {
foreach($t in $d.Tables){
  if($t.Range.Start -lt $h24.Range.End){ continue }
  $hp=$t.Range.Previous(4,1)
  $c=$t.Cell(2,2).Range
  $c.ParagraphFormat.LineSpacingRule = 4
  $c.ParagraphFormat.LineSpacing = $LS
  $shapes=@($t.Cell(3,2).Range.InlineShapes.Item(1), $t.Cell(4,2).Range.InlineShapes.Item(1))
  $ratio=$shapes[0].Width/$shapes[0].Height
  $h=$shapes[0].Height; $n=0
  while($true){
    $d.Repaginate()
    $p1=$hp.Information(3); $p2=$d.Range($t.Range.End-1,$t.Range.End-1).Information(3)
    if($p1 -eq $p2 -or $h -le $MinH){ break }
    $h=[Math]::Max($MinH, $h*0.95); foreach($s in $shapes){ $s.Height=$h; $s.Width=$h*$ratio }; $n++
  }
  "{0} | img h={1:N0}pt shrink={2} page {3}-{4}" -f ($hp.Text.Trim() -replace '^.*-',''), $h, $n, $p1, $p2
}
$d.TablesOfContents.Item(1).Update()
} finally { $w.ScreenUpdating=$true }
