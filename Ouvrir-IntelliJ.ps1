[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
$root=$PSScriptRoot
. (Join-Path $root 'scripts\SmartRecruit.Common.ps1')
Assert-Tools
Initialize-Environment -Root $root
Start-DockerEngine
$container=Start-Database $root

Stop-SmartRecruitDockerApps $root
Stop-OwnedServices $root
$idea='C:\Program Files\JetBrains\IntelliJ IDEA 2026.2.3\bin\idea64.exe'
if(-not(Test-Path -LiteralPath $idea)){throw 'IntelliJ IDEA est introuvable.'}
Start-Process -FilePath $idea -ArgumentList ('"'+$root+'"') -WorkingDirectory $root -WindowStyle Normal
Write-Host 'Projet ouvert dans IntelliJ. Sélectionnez 00 - SmartRecruit complet puis Run.'
