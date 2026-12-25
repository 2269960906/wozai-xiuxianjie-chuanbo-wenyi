Add-Type -AssemblyName System.Drawing
$src = 'D:\agent workplace\wozai-xiuxianjie-chuanbo-wenyi\assets\world-map-src.png'
$out = 'D:\agent workplace\wozai-xiuxianjie-chuanbo-wenyi\assets\world-map.jpg'
$img = [System.Drawing.Image]::FromFile($src)
$W = $img.Width; $H = $img.Height
Write-Output ("orig=" + $W + "x" + $H)
$cropH = [Math]::Round($H * 0.035)
$outW = 1600
$outH = [Math]::Round($outW * ($H - $cropH) / $W)
$bmp = New-Object System.Drawing.Bitmap($outW, $outH)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.DrawImage($img, (New-Object System.Drawing.Rectangle(0, 0, $outW, $outH)), (New-Object System.Drawing.Rectangle(0, 0, $W, ($H - $cropH))), [System.Drawing.GraphicsUnit]::Pixel)
$g.Dispose()
$img.Dispose()
$codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
$ep = New-Object System.Drawing.Imaging.EncoderParameters(1)
$ep.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, [long]80)
$bmp.Save($out, $codec, $ep)
$bmp.Dispose()
Write-Output ("saved=" + $outW + "x" + $outH + " bytes=" + (Get-Item $out).Length)
