[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot 'scripts\SmartRecruit.Common.ps1')
$settings=Import-Clixml -LiteralPath (Join-Path $PSScriptRoot '.smartrecruit\settings.secrets.xml')
$user=Get-PlainText $settings.DB_USER
Set-Clipboard -Value (Get-PlainText $settings.DB_PASSWORD)
$url='http://localhost:8081/?pgsql=db&username='+[Uri]::EscapeDataString($user)+'&db=smartrecruit'
Start-Process $url
Write-Host 'Base SmartRecruit : PostgreSQL, serveur db, base smartrecruit.'
Write-Host ('Utilisateur : '+$user)
Write-Host 'Mot de passe copie dans le presse-papier. Collez-le dans Adminer pour vous connecter.'
