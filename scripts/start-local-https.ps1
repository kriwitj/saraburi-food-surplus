#requires -Version 5.1
[CmdletBinding()]
param(
    [string]$LanIp,
    [ValidateRange(1024,65535)][int]$HttpsPort = 8443,
    [ValidateRange(1024,65535)][int]$CertificatePort = 8080
)
$ErrorActionPreference = 'Stop'
if ($HttpsPort -eq $CertificatePort -or $HttpsPort -eq 3000 -or $CertificatePort -eq 3000) {
    throw 'HTTPS, certificate download and app ports must be different.'
}
if (-not $LanIp) {
    $candidates = @([System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces() |
        Where-Object { $_.OperationalStatus -eq 'Up' -and $_.GetIPProperties().GatewayAddresses.Count -gt 0 } |
        ForEach-Object { $_.GetIPProperties().UnicastAddresses } |
        Where-Object { $_.Address.AddressFamily -eq 'InterNetwork' -and -not [System.Net.IPAddress]::IsLoopback($_.Address) } |
        ForEach-Object { $_.Address.ToString() } | Select-Object -Unique)
    if ($candidates.Count -ne 1) { throw 'Specify the Wi-Fi IPv4 explicitly: -LanIp 192.168.1.188' }
    $LanIp = $candidates[0]
}
$parsedIp = $null
if (-not [System.Net.IPAddress]::TryParse($LanIp, [ref]$parsedIp) -or $parsedIp.AddressFamily -ne 'InterNetwork' -or [System.Net.IPAddress]::IsLoopback($parsedIp)) {
    throw 'LanIp must be the computer Wi-Fi IPv4, not localhost.'
}

$repoPath = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
Push-Location $repoPath
try {
    New-Item -ItemType Directory -Path '.local-https' -Force | Out-Null
    [System.IO.File]::WriteAllText((Join-Path $repoPath '.env.lan-https'), "LAN_IP=$LanIp`nHTTPS_PORT=$HttpsPort`nCERT_HTTP_PORT=$CertificatePort`n")
    $composeArgs = @('compose', '--env-file', '.env.lan-https', '-f', 'docker-compose.yml', '-f', 'docker-compose.https.yml')
    & docker @composeArgs config --quiet
    if ($LASTEXITCODE -ne 0) { throw 'Compose config failed. Requires Docker Compose 2.24.4+.' }
    & docker @composeArgs up -d
    if ($LASTEXITCODE -ne 0) { throw 'Could not start local HTTPS.' }

    $ready = $false
    for ($attempt = 0; $attempt -lt 40; $attempt++) {
        & docker @composeArgs exec -T https test -f /data/caddy/pki/authorities/local/root.crt 2>$null
        if ($LASTEXITCODE -eq 0) { $ready = $true; break }
        Start-Sleep -Milliseconds 500
    }
    if (-not $ready) { throw 'Caddy did not issue the local CA. Check the https service logs.' }
    & docker @composeArgs cp https:/data/caddy/pki/authorities/local/root.crt .local-https/saraburi-local-ca.crt
    if ($LASTEXITCODE -ne 0) { throw 'Could not export the public CA certificate.' }
    # Only export the public root certificate. Private keys stay in the Docker volume.
    $certificate = [System.Security.Cryptography.X509Certificates.X509Certificate2]::new((Join-Path $repoPath '.local-https/saraburi-local-ca.crt'))
    try {
        [System.IO.File]::WriteAllBytes((Join-Path $repoPath '.local-https/saraburi-local-ca.cer'), $certificate.Export([System.Security.Cryptography.X509Certificates.X509ContentType]::Cert))
        $fingerprint = (Get-FileHash -LiteralPath (Join-Path $repoPath '.local-https/saraburi-local-ca.cer') -Algorithm SHA256).Hash
        [System.IO.File]::WriteAllText((Join-Path $repoPath '.local-https/ca-fingerprint.txt'), "SHA256: $fingerprint`n")
    } finally { $certificate.Dispose() }
    $webReady = $false
    for ($attempt = 0; $attempt -lt 40; $attempt++) {
        & docker @composeArgs exec -T web node -e "fetch('http://127.0.0.1:3000/login').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" 2>$null
        if ($LASTEXITCODE -eq 0) { $webReady = $true; break }
        Start-Sleep -Milliseconds 500
    }
    if (-not $webReady) { throw 'Next.js is not ready yet. Check the web service logs.' }
    Write-Host "`nApp: https://${LanIp}:$HttpsPort"
    Write-Host "Install public CA on the phone: http://${LanIp}:$CertificatePort/saraburi-local-ca.cer"
    Write-Host "CA certificate SHA256: $fingerprint"
    Write-Host 'See docs/local-https.md for iOS/Android trust and firewall instructions.'
} finally { Pop-Location }
