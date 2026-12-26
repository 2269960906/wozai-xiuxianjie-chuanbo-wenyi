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
  Write-Output ("{0} -> {1} ({2} KB)" -f (Split-Path $Source -Leaf), $Out, [math]::Round((Get-Item $Out).Length/1KB))
}

# 徽记：1024 方图裁 900x900（避开右下 AI 角标，y<920）→ 384
Save-Crop -Source (Join-Path $SrcDir 'ink-pathogen-emblem_1798188903052_f4bafbfc.png') `
  -Out (Join-Path $OutDir 'pathogen-emblem.jpg') `
  -SrcX 30 -SrcY 20 -SrcW 900 -SrcH 900 -DstW 384 -DstH 384 -Quality 88

# 结局插画：1536x1024 源图裁 2:1（768 高）→ 900x450，裁切带按各图构图选择
$endings = @(
  @{ out='ending-purge.jpg';    src='ink-ending-purge_1798188918340_3fc87eab.png';    y=0 },
  @{ out='ending-cure.jpg';     src='ink-ending-cure_1798188935468_00f3cff6.png';     y=0 },
  @{ out='ending-collapse.jpg'; src='ink-ending-collapse_1798188951369_2115bcd1.png'; y=128 },
  @{ out='ending-timeout.jpg';  src='ink-ending-timeout_1798188966398_0ed9bba3.png';  y=128 },
  @{ out='ending-hedao.jpg';    src='ink-ending-hedao_1798188984070_c5cf8aea.png';    y=128 }
)
foreach ($e in $endings) {
  Save-Crop -Source (Join-Path $SrcDir $e.src) -Out (Join-Path $OutDir $e.out) `
    -SrcX 0 -SrcY $e.y -SrcW 1536 -SrcH 768 -DstW 900 -DstH 450 -Quality 82
}
