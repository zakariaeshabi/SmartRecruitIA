[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot 'scripts\SmartRecruit.Common.ps1')
Assert-Tools
Initialize-Environment -Root $PSScriptRoot -Configure
& (Join-Path $PSScriptRoot 'scripts\Prepare-DockerSecrets.ps1')
Write-Host 'Configuration enregistree. Lancez Start-SmartRecruitDocker.ps1.'
