Add-Type -AssemblyName PresentationCore, WindowsBase, PresentationFramework

$outputDir = "c:\Users\glenn\Downloads\gas-finder\public"
if (!(Test-Path $outputDir)) {
    New-Item -ItemType Directory -Path $outputDir -Force | Out-Null
}

$paths = @(
    "M3 22 L15 22",
    "M4 9 L14 9",
    "M14 22V4a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v18",
    "M14 13h2a2 2 0 0 1 2 2v2a2 2 0 0 0 2 2a2 2 0 0 0 2-2V9.83a2 2 0 0 0-.59-1.42L18 5"
)

function Render-FaviconPng {
    param(
        [int]$Size,
        [string]$FilePath,
        [float]$CornerRatio = 0.22
    )

    $rtb = New-Object System.Windows.Media.Imaging.RenderTargetBitmap($Size, $Size, 96, 96, [System.Windows.Media.PixelFormats]::Pbgra32)
    $dv = New-Object System.Windows.Media.DrawingVisual
    $dc = $dv.RenderOpen()

    # Dark navy background #0B1220 matching KargaPH theme
    $bgColor = [System.Windows.Media.Color]::FromRgb(11, 18, 32)
    $bgBrush = New-Object System.Windows.Media.SolidColorBrush($bgColor)
    $radius = $Size * $CornerRatio
    $dc.DrawRoundedRectangle($bgBrush, $null, (New-Object System.Windows.Rect(0, 0, $Size, $Size)), $radius, $radius)

    # Scale factor: at Size=32, scale is 1.0; stroke is 2.2
    $scale = $Size * 0.03125
    $tx = ($Size / 2.0) - (12.5 * $scale)
    $ty = ($Size / 2.0) - (12.0 * $scale)

    $transformGroup = New-Object System.Windows.Media.TransformGroup
    $transformGroup.Children.Add((New-Object System.Windows.Media.ScaleTransform($scale, $scale)))
    $transformGroup.Children.Add((New-Object System.Windows.Media.TranslateTransform($tx, $ty)))

    # Yellow brand stroke #FD9911
    $strokeColor = [System.Windows.Media.Color]::FromRgb(253, 153, 17)
    $strokeBrush = New-Object System.Windows.Media.SolidColorBrush($strokeColor)
    $penStroke = [Math]::Max(1.5, 2.2 * $scale)
    $pen = New-Object System.Windows.Media.Pen($strokeBrush, $penStroke)
    $pen.StartLineCap = [System.Windows.Media.PenLineCap]::Round
    $pen.EndLineCap = [System.Windows.Media.PenLineCap]::Round
    $pen.LineJoin = [System.Windows.Media.PenLineJoin]::Round

    $dc.PushTransform($transformGroup)
    foreach ($p in $paths) {
        $geom = [System.Windows.Media.Geometry]::Parse($p)
        $dc.DrawGeometry($null, $pen, $geom)
    }
    $dc.Pop()

    $dc.Close()
    $rtb.Render($dv)

    $encoder = New-Object System.Windows.Media.Imaging.PngBitmapEncoder
    $encoder.Frames.Add([System.Windows.Media.Imaging.BitmapFrame]::Create($rtb))

    $fs = [System.IO.File]::Create($FilePath)
    $encoder.Save($fs)
    $fs.Close()
    Write-Host "Created: $FilePath ($Size x $Size)"
}

# Generate PNGs
$png16Path = Join-Path $outputDir "favicon-16x16.png"
$png32Path = Join-Path $outputDir "favicon-32x32.png"
$png180Path = Join-Path $outputDir "apple-touch-icon.png"
$png192Path = Join-Path $outputDir "android-chrome-192x192.png"
$png512Path = Join-Path $outputDir "android-chrome-512x512.png"

Render-FaviconPng -Size 16 -FilePath $png16Path -CornerRatio 0.22
Render-FaviconPng -Size 32 -FilePath $png32Path -CornerRatio 0.22
Render-FaviconPng -Size 180 -FilePath $png180Path -CornerRatio 0.18
Render-FaviconPng -Size 192 -FilePath $png192Path -CornerRatio 0.18
Render-FaviconPng -Size 512 -FilePath $png512Path -CornerRatio 0.18

# Generate Multi-Resolution favicon.ico (16x16 + 32x32 PNGs inside ICO format)
$png16Bytes = [System.IO.File]::ReadAllBytes($png16Path)
$png32Bytes = [System.IO.File]::ReadAllBytes($png32Path)

$icoPath = Join-Path $outputDir "favicon.ico"
$ms = New-Object System.IO.MemoryStream
$bw = New-Object System.IO.BinaryWriter($ms)

# ICONDIR header
$bw.Write([uint16]0) # Reserved, must be 0
$bw.Write([uint16]1) # 1 = Icon
$bw.Write([uint16]2) # 2 images (16x16 and 32x32)

$headerSize = 6
$dirEntrySize = 16
$offset1 = $headerSize + ($dirEntrySize * 2)
$offset2 = $offset1 + $png16Bytes.Length

# Entry 1: 16x16
$bw.Write([byte]16) # Width
$bw.Write([byte]16) # Height
$bw.Write([byte]0)  # Colors
$bw.Write([byte]0)  # Reserved
$bw.Write([uint16]1) # Color planes
$bw.Write([uint16]32) # Bits per pixel
$bw.Write([uint32]$png16Bytes.Length) # Image size
$bw.Write([uint32]$offset1) # Offset

# Entry 2: 32x32
$bw.Write([byte]32) # Width
$bw.Write([byte]32) # Height
$bw.Write([byte]0)  # Colors
$bw.Write([byte]0)  # Reserved
$bw.Write([uint16]1) # Color planes
$bw.Write([uint16]32) # Bits per pixel
$bw.Write([uint32]$png32Bytes.Length) # Image size
$bw.Write([uint32]$offset2) # Offset

# Write PNG byte payloads
$bw.Write($png16Bytes)
$bw.Write($png32Bytes)

$bw.Flush()
[System.IO.File]::WriteAllBytes($icoPath, $ms.ToArray())
$bw.Close()
$ms.Close()
Write-Host "Created: $icoPath (Multi-res 16x16 + 32x32)"
