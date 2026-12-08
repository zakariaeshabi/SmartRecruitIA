[CmdletBinding()]
param([switch]$NoBuild,[switch]$NoBrowser)
$ErrorActionPreference='Stop'
$root=$PSScriptRoot
. (Join-Path $root 'scripts\SmartRecruit.Common.ps1')
Assert-Tools
Initialize-Environment -Root $root
Start-DockerEngine
& (Join-Path $root 'scripts\Prepare-DockerSecrets.ps1')
$compose=Join-Path $root 'compose.full.yml'
if(-not $NoBuild){
 Push-Location (Join-Path $root 'backend')
 try{Invoke-Checked '.\mvnw.cmd' @('-B','-ntp','verify')}finally{Pop-Location}
 Push-Location (Join-Path $root 'frontend')
 try{$previousApi=$env:VITE_API_URL;$env:VITE_API_URL='';Invoke-Checked npm.cmd @('ci','--no-audit','--no-fund');Invoke-Checked npm.cmd @('run','build')}finally{$env:VITE_API_URL=$previousApi;Pop-Location}
}
$legacy=& docker.exe ps -q --filter 'name=^/smartrecruit-ai-db-1$'
if($legacy){Backup-Database -ContainerId $legacy -Destination (Join-Path $root ('.smartrecruit\backups\'+(Get-Date -Format 'yyyyMMdd-HHmmss')+'-docker'));Invoke-Checked docker.exe @('stop','smartrecruit-ai-db-1')}
Stop-OwnedServices $root
foreach($port in @(8080,5173)){if(Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue){throw "Le port $port est occupé. Arrêtez les configurations Run IntelliJ avant de passer à Docker. La base et ses données sont conservées."}}
Invoke-Checked docker.exe @('compose','--env-file',(Join-Path $root '.smartrecruit\docker\compose.env'),'-f',$compose,'up','-d','--build')
Wait-Http 'http://127.0.0.1:8080/api/health' -Attempts 90
Wait-Http 'http://127.0.0.1:5173/' -Attempts 30
Write-Host 'SmartRecruitIA : http://localhost:5173 - Base : http://localhost:8081'
if(-not $NoBrowser){Start-Process 'http://localhost:5173'}
