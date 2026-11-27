# Eksportuje wskazane arkusze pliku .xlsx do JSON (wartości z cache Excela, bez formuł).
# Użycie: .\xlsx-to-json.ps1 -Path plik.xlsx -Sheets "Arkusz1","Lista Pracowników" -OutFile out.json
param(
  [Parameter(Mandatory)][string]$Path,
  [string[]]$Sheets,
  [Parameter(Mandatory)][string]$OutFile
)
Add-Type -AssemblyName System.IO.Compression.FileSystem
$tmp = [IO.Path]::GetTempFileName()
$src = [IO.File]::Open($Path, 'Open', 'Read', 'ReadWrite'); $dst = [IO.File]::Create($tmp); $src.CopyTo($dst); $dst.Close(); $src.Close()
$zip = [System.IO.Compression.ZipFile]::OpenRead($tmp)
function Read-Entry($name) {
  $e = $zip.Entries | Where-Object { $_.FullName -eq $name }
  if (-not $e) { return $null }
  $sr = New-Object System.IO.StreamReader($e.Open(), [Text.Encoding]::UTF8)
  $t = $sr.ReadToEnd(); $sr.Close(); return [xml]$t
}
function Get-Text($node) {
  if ($node -eq $null) { return $null }
  if ($node -is [string]) { return $node }
  return $node.'#text'
}
$ss = New-Object System.Collections.Generic.List[string]
$sst = Read-Entry 'xl/sharedStrings.xml'
if ($sst) {
  foreach ($si in $sst.sst.si) {
    if ($si.t -ne $null) { $ss.Add((Get-Text $si.t)) }
    else { $ss.Add((($si.r | ForEach-Object { Get-Text $_.t }) -join '')) }
  }
}
$wb = Read-Entry 'xl/workbook.xml'
$rels = Read-Entry 'xl/_rels/workbook.xml.rels'
$result = [ordered]@{}
foreach ($s in $wb.workbook.sheets.sheet) {
  if ($Sheets -and ($Sheets -notcontains $s.name)) { continue }
  $rid = $s.GetAttribute('id', 'http://schemas.openxmlformats.org/officeDocument/2006/relationships')
  $target = (($rels.Relationships.Relationship | Where-Object { $_.Id -eq $rid }).Target) -replace '^/xl/', ''
  $sx = Read-Entry ('xl/' + $target)
  $rows = New-Object System.Collections.Generic.List[object]
  foreach ($r in @($sx.worksheet.sheetData.row)) {
    $cells = [ordered]@{}
    foreach ($c in @($r.c)) {
      if (-not $c) { continue }
      $v = $c.v
      if ($c.t -eq 's' -and $v -ne $null) { $v = $ss[[int]$v] }
      elseif ($c.t -eq 'inlineStr') { $v = Get-Text $c.is.t }
      if ($v -ne $null -and "$v".Trim() -ne '') { $cells[($c.r -replace '\d', '')] = "$v" }
    }
    if ($cells.Count) { $rows.Add([ordered]@{ row = [int]$r.r; cells = $cells }) }
  }
  $result[$s.name] = $rows
}
$zip.Dispose(); Remove-Item $tmp
[IO.File]::WriteAllText($OutFile, ($result | ConvertTo-Json -Depth 6 -Compress), (New-Object Text.UTF8Encoding($false)))
