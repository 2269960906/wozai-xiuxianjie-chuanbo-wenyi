# 两界结局插画：裁 2:1（去底部「AI生成」角标）→ 900x450 JPG → assets/
# 用法：powershell -ExecutionPolicy Bypass -File design/prep-realm-endings.ps1
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$SrcDir = 'D:\agent workplace\vibe_images'
$OutDir = 'D:\agent workplace\wozai-xiuxianjie-chuanbo-wenyi\assets'

$endings = @{
  'ending-heaven-win.jpg'      = 'ending-heaven-win_1798300019778_207f04f7.png'
  'ending-heaven-purge.jpg'    = 'ending-heaven-purge_1798300037671_45d75639.png'
  'ending-underworld-win.jpg'  = 'ending-underworld-win_1798300056760_2465e890.png'
  'ending-underworld-awaken.jpg' = 'ending-underworld-awaken_1798300076110_3a330e79.png'
}

$codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }

foreach ($name in $endings.Keys) {
  $src = Join-Path $SrcDir $endings[$name]
  $dst = Join-Path $OutDir $name
  $img = [System.Drawing.Image]::FromFile($src)
  $bmp = New-Object System.Drawing.Bitmap(900, 450)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $srcRect = New-Object System.Drawing.Rectangle(0, 0, 1792, 896)
  $dstRect = New-Object System.Drawing.Rectangle(0, 0, 900, 450)
  $g.DrawImage($img, $dstRect, $srcRect, [System.Drawing.GraphicsUnit]::Pixel)
  $g.Dispose()
  $img.Dispose()
  $ep = New-Object System.Drawing.Imaging.EncoderParameters(1)
  $ep.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, [long]82)
  $bmp.Save($dst, $codec, $ep)
  $bmp.Dispose()
  $kb = [math]::Round((Get-Item $dst).Length / 1KB)
  Write-Output ("{0} ({1} KB)" -f $name, $kb)
}
