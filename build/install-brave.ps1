# Installs the Brave browser from Brave's own download server unless it is already on this PC.
# Used by the MY SMART TV installer and by the app (Settings -> Network -> Brave browser).
# Exit code 0 = Brave is present, 1 = it could not be installed. Existing browsers are never removed or changed.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

function Find-Brave {
    $roots = @($env:ProgramW6432, $env:ProgramFiles, ${env:ProgramFiles(x86)}, $env:LOCALAPPDATA)
    foreach ($root in $roots) {
        if (-not $root) { continue }
        $exe = Join-Path $root 'BraveSoftware\Brave-Browser\Application\brave.exe'
        if (Test-Path -LiteralPath $exe) { return $exe }
    }
}

if (Find-Brave) { Write-Output 'Brave is already installed.'; exit 0 }

$dir = Join-Path $env:TEMP ('mstv-brave-' + [guid]::NewGuid().ToString('N'))
try {
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    New-Item -ItemType Directory -Path $dir | Out-Null
    $setup = Join-Path $dir 'BraveBrowserSetup.exe'
    Write-Output 'Downloading the Brave browser...'
    Invoke-WebRequest -UseBasicParsing -Uri 'https://referrals.brave.com/latest/BraveBrowserSetup.exe' -OutFile $setup -TimeoutSec 300

    $sig = Get-AuthenticodeSignature -LiteralPath $setup
    if ($sig.Status -ne 'Valid' -or $sig.SignerCertificate.Subject -notmatch 'O="Brave Software, Inc\."') {
        throw 'The Brave download failed its signature check, so it was not run.'
    }

    Write-Output 'Installing the Brave browser (this can take a few minutes)...'
    Start-Process -FilePath $setup -ArgumentList '/silent', '/install' | Out-Null
    for ($i = 0; $i -lt 150; $i++) {
        if (Find-Brave) { Write-Output 'Brave was installed.'; exit 0 }
        Start-Sleep -Seconds 2
    }
    throw 'Brave did not finish installing in time.'
}
catch {
    Write-Output "Brave could not be installed: $($_.Exception.Message)"
    exit 1
}
finally {
    Remove-Item -LiteralPath $dir -Recurse -Force -ErrorAction SilentlyContinue
}
