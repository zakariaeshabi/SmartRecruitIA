[CmdletBinding()]
param([switch]$NoBuild,[switch]$NoBrowser)
$ErrorActionPreference='Stop'
Write-Host 'Lancement unifie : PostgreSQL dans Docker, application native (comme IntelliJ).'
& (Join-Path $PSScriptRoot 'Start-SmartRecruit.ps1') -NoBuild:$NoBuild -NoBrowser:$NoBrowser
