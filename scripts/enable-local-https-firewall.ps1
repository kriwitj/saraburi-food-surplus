#requires -Version 7.0
#requires -RunAsAdministrator
[CmdletBinding()]
param(
    [string]$LanIp = '192.168.1.188',
    [string]$InterfaceAlias = 'Wi-Fi',
    [ValidateRange(1024,65535)][int]$HttpsPort = 8443,
    [ValidateRange(1024,65535)][int]$CertificatePort = 8080
)
$ErrorActionPreference = 'Stop'
$ruleName = 'SFS-Local-HTTPS-WiFi'
$parsedIp = $null
if (-not [System.Net.IPAddress]::TryParse($LanIp, [ref]$parsedIp) -or $parsedIp.AddressFamily -ne 'InterNetwork') { throw 'Specify the Wi-Fi IPv4.' }
if (-not (Get-NetIPAddress -InterfaceAlias $InterfaceAlias -AddressFamily IPv4 | Where-Object IPAddress -eq $LanIp)) { throw 'The IP does not belong to this interface.' }
if (Get-NetFirewallRule -Name $ruleName -ErrorAction SilentlyContinue) { Remove-NetFirewallRule -Name $ruleName }
# Keep the existing network category; allow only these ports on this interface/subnet.
New-NetFirewallRule -Name $ruleName -DisplayName 'Saraburi local HTTPS and CA download (Wi-Fi subnet only)' -Direction Inbound -Action Allow -Protocol TCP -LocalPort $HttpsPort,$CertificatePort -LocalAddress $LanIp -InterfaceAlias $InterfaceAlias -RemoteAddress LocalSubnet -Profile Any | Select-Object Name,Enabled,Direction,Action
