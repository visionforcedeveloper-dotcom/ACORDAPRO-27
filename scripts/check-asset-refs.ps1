$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot | Split-Path
$pattern = "'[^']*assets/[^']*'"
$files = Get-ChildItem -Recurse (Join-Path $root 'src'), (Join-Path $root 'app') -Include *.ts, *.tsx -File
$missing = @()
foreach ($f in $files) {
  $text = [System.IO.File]::ReadAllText($f.FullName)
  foreach ($m in [regex]::Matches($text, $pattern)) {
    $rel = $m.Value.Trim("'")
    if ($rel -match '[^\x20-\x7F\u00C0-\u00FF]') { continue }
    $dir = Split-Path $f.FullName
    $target = Join-Path $dir ($rel -replace '/', '\')
    if (-not (Test-Path -LiteralPath $target -ErrorAction SilentlyContinue)) {
      $missing += "$($f.FullName) -> $rel"
    }
  }
}
if ($missing.Count -eq 0) { 'OK: nenhum asset referenciado esta faltando' }
else { $missing | Sort-Object -Unique }
