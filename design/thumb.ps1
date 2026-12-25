Add-Type -AssemblyName System.Drawing
$src = "D:\agent workplace\design\board-assets"
$codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
Get-ChildItem "$src\*.png" | ForEach-Object {
  $img = [System.Drawing.Image]::FromFile($_.FullName)
  $scale = 400 / [Math]::Max($img.Width, $img.Height)
  $nw = [Math]::Max(1, [int]($img.Width * $scale))
  $nh = [Math]::Max(1, [int]($img.Height * $scale))
  $bmp = New-Object System.Drawing.Bitmap($nw, $nh)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.DrawImage($img, 0, 0, $nw, $nh)
  $ep = New-Object System.Drawing.Imaging.EncoderParameters(1)
  $ep.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, [long]60)
  $out = Join-Path $src ($_.BaseName + "_thumb.jpg")
  $bmp.Save($out, $codec, $ep)
  $g.Dispose(); $bmp.Dispose(); $img.Dispose()
  Write-Output ("{0} -> {1}x{2}" -f $_.BaseName, $nw, $nh)
}
