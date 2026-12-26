# 人界运行底图：去「AI生成」角标（同行左侧克隆覆盖）+ 压成 assets/world-map.jpg
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$src = 'D:\agent workplace\design\realm-concepts\ink-world-base.png'
$dst = 'D:\agent workplace\wozai-xiuxianjie-chuanbo-wenyi\assets\world-map.jpg'

$img = [System.Drawing.Image]::FromFile($src)
$g = [System.Drawing.Graphics]::FromImage($img)
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::NearestNeighbor

# watermark patch: clone bottom-LEFT corner sea, horizontally mirrored, over the bottom-right corner
# (mirroring keeps the radial vignette gradient direction; same distance from edge keeps tone)
$patch = New-Object System.Drawing.Rectangle 10, 950, 142, 74
$target = New-Object System.Drawing.Rectangle 1650, 950, 142, 74
$state = $g.Save()
$g.TranslateTransform($target.X + $target.Width, 0)
$g.ScaleTransform(-1, 1)
$flipped = New-Object System.Drawing.Rectangle 0, $target.Y, $target.Width, $target.Height
$g.DrawImage($img, $flipped, $patch, [System.Drawing.GraphicsUnit]::Pixel)
$g.Restore($state) | Out-Null
$g.Dispose()

$codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
$ep = New-Object System.Drawing.Imaging.EncoderParameters(1)
$ep.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, [long]72)
$img.Save($dst, $codec, $ep)
$img.Dispose()

$kb = [math]::Round((Get-Item $dst).Length / 1KB)
Write-Output "saved $dst ($kb KB)"
