param(
  [string]$SrcDir = 'D:\agent workplace\vibe_images',
  [string]$OutDir = 'D:\agent workplace\wozai-xiuxianjie-chuanbo-wenyi\assets'
)

Add-Type -AssemblyName System.Drawing

function Save-Crop {
  param(
    [string]$Source,
    [string]$Out,
    [int]$SrcX, [int]$SrcY, [int]$SrcW, [int]$SrcH,
    [int]$DstW, [int]$DstH,
    [long]$Quality
  )
  $img = [System.Drawing.Image]::FromFile($Source)
  $bmp = New-Object System.Drawing.Bitmap($DstW, $DstH)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $srcRect = New-Object System.Drawing.Rectangle($SrcX, $SrcY, $SrcW, $SrcH)
  $dstRect = New-Object System.Drawing.Rectangle(0, 0, $DstW, $DstH)
  $g.DrawImage($img, $dstRect, $srcRect, [System.Drawing.GraphicsUnit]::Pixel)
  $g.Dispose()
  $img.Dispose()

  $codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
  $encParams = New-Object System.Drawing.Imaging.EncoderParameters(1)
  $encParams.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, $Quality)
  $bmp.Save($Out, $codec, $encParams)
  $bmp.Dispose()
  Write-Output ("{0} -> {1}" -f (Split-Path $Source -Leaf), $Out)
}

# 徽记：裁掉右下角生成标记与留白，保留圆形印面；输出 384px 圆章用图
Save-Crop -Source (Join-Path $SrcDir 'pathogen-emblem_1798175501095_ddc00866.png') `
  -Out (Join-Path $OutDir 'pathogen-emblem.jpg') `
  -SrcX 42 -SrcY 37 -SrcW 920 -SrcH 920 -DstW 384 -DstH 384 -Quality 88

# 结局插画：统一裁为 2:1（去掉底部生成标记），输出 900x450 横幅
$endings = @{
  'ending-purge.jpg'    = 'ending-purge_1798175519895_21220b07.png'
  'ending-cure.jpg'     = 'ending-cure_1798175540384_108a7923.png'
  'ending-collapse.jpg' = 'ending-collapse_1798175557385_a9664fc3.png'
  'ending-timeout.jpg'  = 'ending-timeout_1798175575871_3bdcc890.png'
  'ending-hedao.jpg'    = 'ending-hedao_1798178775578_d5a0fb67.png'
}
foreach ($name in $endings.Keys) {
  Save-Crop -Source (Join-Path $SrcDir $endings[$name]) `
    -Out (Join-Path $OutDir $name) `
    -SrcX 0 -SrcY 0 -SrcW 1792 -SrcH 896 -DstW 900 -DstH 450 -Quality 82
}
