# Builds dist\RunTheBlock.zip, the small file you give to players. Needs nothing installed: the
# C# compiler comes with Windows.   powershell -ExecutionPolicy Bypass -File launcher\build.ps1
$ErrorActionPreference = 'Stop'; Add-Type -AssemblyName System.Drawing
$here = $PSScriptRoot; $root = Split-Path $here; $dist = Join-Path $root 'dist'; $out = Join-Path $dist 'Run the Block'
New-Item -ItemType Directory -Force $out | Out-Null

function New-Picture([int]$n) { # a city hexagon, half red and half green
  $b = New-Object Drawing.Bitmap $n, $n; $g = [Drawing.Graphics]::FromImage($b); $g.SmoothingMode = 'AntiAlias'; $c = $n / 2
  $hex = { param($r) 0..5 | ForEach-Object { $a = $_ * [Math]::PI / 3; New-Object Drawing.PointF ([float]($c + [Math]::Sin($a) * $r)), ([float]($c - [Math]::Cos($a) * $r)) } }
  $path = New-Object Drawing.Drawing2D.GraphicsPath; $path.AddPolygon([Drawing.PointF[]](& $hex ($n * 0.49))); $g.FillPath((New-Object Drawing.SolidBrush ([Drawing.Color]::FromArgb(11, 14, 21))), $path)
  $in = New-Object Drawing.Drawing2D.GraphicsPath; $in.AddPolygon([Drawing.PointF[]](& $hex ($n * 0.4))); $g.SetClip($in)
  $g.FillRectangle((New-Object Drawing.SolidBrush ([Drawing.Color]::FromArgb(232, 64, 47))), 0, 0, [float]$c, $n); $g.FillRectangle((New-Object Drawing.SolidBrush ([Drawing.Color]::FromArgb(47, 198, 106))), [float]$c, 0, [float]$c, $n)
  $g.FillRectangle((New-Object Drawing.SolidBrush ([Drawing.Color]::FromArgb(11, 14, 21))), [float]($c - $n * 0.035), 0, [float]($n * 0.07), $n); $g.Dispose(); $b
}
$pngs = foreach ($n in 16, 32, 48, 256) { $m = New-Object IO.MemoryStream; $p = New-Picture $n; $p.Save($m, [Drawing.Imaging.ImageFormat]::Png); if ($n -eq 256) { $p.Save((Join-Path $root 'desktop\icon.png'), [Drawing.Imaging.ImageFormat]::Png) }; , @($n, $m.ToArray()) }
$ico = Join-Path $dist 'icon.ico'; $w = New-Object IO.BinaryWriter ([IO.File]::Create($ico)); $w.Write([uint16]0); $w.Write([uint16]1); $w.Write([uint16]$pngs.Count); $at = 6 + 16 * $pngs.Count
foreach ($p in $pngs) { $s = [byte]($p[0] % 256); $w.Write($s); $w.Write($s); $w.Write([uint16]0); $w.Write([uint16]1); $w.Write([uint16]32); $w.Write([uint32]$p[1].Length); $w.Write([uint32]$at); $at += $p[1].Length }
foreach ($p in $pngs) { $w.Write([byte[]]$p[1]) }; $w.Close()

$net = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319'; $exe = Join-Path $out 'Run the Block Launcher.exe'
& "$net\csc.exe" /nologo /nowarn:649 /target:winexe /optimize+ "/out:$exe" "/win32icon:$ico" /r:System.Web.Extensions.dll /r:System.IO.Compression.dll /r:System.IO.Compression.FileSystem.dll (Join-Path $here 'Launcher.cs')
if ($LASTEXITCODE) { throw 'The launcher did not compile.' }
Copy-Item (Join-Path $here 'README.txt') (Join-Path $out 'README.txt') -Force
$zip = Join-Path $dist 'RunTheBlock.zip'; Compress-Archive -Path $out -DestinationPath $zip -Force
"{0}: {1:n0} KB" -f $zip, ((Get-Item $zip).Length / 1KB)
