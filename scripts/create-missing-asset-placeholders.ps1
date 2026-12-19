$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot | Split-Path

# ── Payload silencioso (WAV PCM 8-bit mono 8kHz, 200ms) ──────────────────────
$samples = 1600
$ms = New-Object System.IO.MemoryStream
$bw = New-Object System.IO.BinaryWriter($ms)
$dataLen = $samples
$riffLen = 36 + $dataLen
$bw.Write([System.Text.Encoding]::ASCII.GetBytes('RIFF')); $bw.Write([int32]$riffLen)
$bw.Write([System.Text.Encoding]::ASCII.GetBytes('WAVE'))
$bw.Write([System.Text.Encoding]::ASCII.GetBytes('fmt '));  $bw.Write([int32]16)
$bw.Write([int16]1); $bw.Write([int16]1)          # PCM, mono
$bw.Write([int32]8000); $bw.Write([int32]8000)    # sample rate, byte rate
$bw.Write([int16]1);   $bw.Write([int16]8)        # block align, bits
$bw.Write([System.Text.Encoding]::ASCII.GetBytes('data')); $bw.Write([int32]$dataLen)
$silence = New-Object byte[] $samples
for ($i = 0; $i -lt $samples; $i++) { $silence[$i] = 128 }
$bw.Write($silence)
$bw.Flush()
$wavBytes = $ms.ToArray()

# ── Payload de imagem (usa um PNG real do projeto) ────────────────────────────
$pngSource = Join-Path $root 'assets\icon.png'
if (-not (Test-Path -LiteralPath $pngSource)) { throw 'assets/icon.png nao encontrado' }
$pngBytes = [System.IO.File]::ReadAllBytes($pngSource)

function Write-Placeholder([string]$target, [byte[]]$bytes) {
  $dir = Split-Path -Parent $target
  if ($dir -and -not (Test-Path -LiteralPath $dir)) {
    New-Item -ItemType Directory -Path $dir -Force | Out-Null
  }
  [System.IO.File]::WriteAllBytes($target, $bytes)
}

$pattern = "'[^']*assets/[^']*'"
$scanRoots = @((Join-Path $root 'src'), (Join-Path $root 'app'))
$files = Get-ChildItem -Recurse $scanRoots -Include *.ts, *.tsx -File
$created = New-Object System.Collections.Generic.List[string]

foreach ($f in $files) {
  $text = [System.IO.File]::ReadAllText($f.FullName)
  foreach ($m in [regex]::Matches($text, $pattern)) {
    $rel = $m.Value.Trim("'")
    if ($rel -match '[^\x20-\x7F\u00C0-\u00FF]') { continue }
    $dir = Split-Path $f.FullName
    $target = Join-Path $dir ($rel -replace '/', '\')
    if (Test-Path -LiteralPath $target -ErrorAction SilentlyContinue) { continue }

    $ext = [System.IO.Path]::GetExtension($target).ToLower()
    if ($ext -eq '.png' -or $ext -eq '.jpg' -or $ext -eq '.jpeg') {
      Write-Placeholder $target $pngBytes
    } else {
      Write-Placeholder $target $wavBytes
    }
    $created.Add($rel)
  }
}

"criados: $($created.Count)"
$created | Sort-Object -Unique
