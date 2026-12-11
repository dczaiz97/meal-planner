# Assembles src/shell.html + src/style.css + src/*.js into one index.html.
# Usage:  powershell -ExecutionPolicy Bypass -File build.ps1          (build)
#         powershell -ExecutionPolicy Bypass -File build.ps1 -Check   (verify index.html)
param([switch]$Check)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$src = Join-Path $root 'src'
$out = Join-Path $root 'index.html'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$order = @('constants.js','seed.js','util.js','units.js','engine.js','store.js','tests.js',
  'ui-common.js','ui-recipes.js','ui-planner.js','ui-grocery.js','ui-pantry.js','ui-settings.js','boot.js')

function Get-Problems([string]$html) {
  $p = @()
  if ($html.Contains('/*__CSS__*/') -or $html.Contains('/*__JS__*/')) { $p += 'unresolved /*__CSS__*/ or /*__JS__*/ placeholder' }
  $n = ([regex]::Matches($html, '</script>', 'IgnoreCase')).Count
  if ($n -ne 2) { $p += "expected exactly 2 </script> tags, found $n" }
  return $p
}
function Read-Src([string]$f) { return [System.IO.File]::ReadAllText((Join-Path $src $f), $utf8) }

if ($Check) {
  if (-not (Test-Path $out)) { Write-Host 'index.html not found; run build.ps1 first'; exit 1 }
  $p = Get-Problems ([System.IO.File]::ReadAllText($out, $utf8))
  if ($p.Count) { $p | ForEach-Object { Write-Host "FAIL: $_" }; exit 1 }
  Write-Host 'OK: index.html has no unresolved placeholders'
  exit 0
}

$shell = Read-Src 'shell.html'
$css = [regex]::Replace((Read-Src 'style.css'), '</style', '<\/style', 'IgnoreCase')
$included = @(); $skipped = @(); $parts = @()
foreach ($f in $order) {
  if (-not (Test-Path (Join-Path $src $f))) { $skipped += $f; continue }
  $included += $f
  $parts += ('/* ===== ' + $f + ' ===== */' + "`n" + [regex]::Replace((Read-Src $f), '</script', '<\/script', 'IgnoreCase'))
}
$js = $parts -join "`n`n"
# String.Replace is literal (no $-pattern interpretation); replace only the first occurrence.
function Replace-First([string]$s, [string]$needle, [string]$with) {
  $i = $s.IndexOf($needle)
  if ($i -lt 0) { return $s }
  return $s.Substring(0, $i) + $with + $s.Substring($i + $needle.Length)
}
$html = Replace-First $shell '/*__CSS__*/' $css
$html = Replace-First $html '/*__JS__*/' $js
$p = Get-Problems $html
if ($p.Count) { $p | ForEach-Object { Write-Host "FAIL: $_" }; exit 1 }
[System.IO.File]::WriteAllText($out, $html, $utf8)
Write-Host ('Included: style.css, ' + ($included -join ', '))
if ($skipped.Count) { Write-Host ('Skipped (missing): ' + ($skipped -join ', ')) }
Write-Host ('Wrote index.html (' + [math]::Round($utf8.GetByteCount($html) / 1024) + ' KB)')
