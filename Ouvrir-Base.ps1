[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot 'scripts\SmartRecruit.Common.ps1')
$settings=Import-Clixml -LiteralPath (Join-Path $PSScriptRoot '.smartrecruit\settings.secrets.xml')
$env:DB_USER=Get-PlainText $settings.DB_USER
Start-DockerEngine
$id=Start-Database $PSScriptRoot
Write-Host 'Base : PostgreSQL - 127.0.0.1:15432 - smartrecruit'
Write-Host 'Console SQL : \dt (tables), \q (quitter).'
& docker.exe exec -it $id psql -U $env:DB_USER -d smartrecruit
