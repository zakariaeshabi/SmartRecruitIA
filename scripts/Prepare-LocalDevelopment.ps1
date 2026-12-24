[CmdletBinding()]
param([ValidateSet('Backend','Frontend','All')][string]$Target='All')
$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
. (Join-Path $PSScriptRoot 'SmartRecruit.Common.ps1')
$file=Join-Path $root '.smartrecruit\settings.secrets.xml'
if(-not(Test-Path -LiteralPath $file)){throw 'Lancez Configure-SmartRecruit.ps1 avant le mode developpement.'}
$settings=Import-Clixml -LiteralPath $file
foreach($key in @('DB_USER','DB_PASSWORD')){[Environment]::SetEnvironmentVariable($key,(Get-PlainText $settings[$key]),'Process')}
$mutex=New-Object Threading.Mutex($false,'Local\SmartRecruitIA.Development')
$locked=$false
try{
    try{$locked=$mutex.WaitOne(240000)}catch [Threading.AbandonedMutexException]{$locked=$true}
    if(-not $locked){throw 'Une autre preparation SmartRecruit est en cours.'}
    Start-DockerEngine
    $container=Start-Database $root
    Stop-SmartRecruitDockerApps $root
    if($Target -in @('Backend','All')){Clear-SmartRecruitPort -Root $root -Port 18080 -Kind Backend}
    if($Target -in @('Frontend','All')){Clear-SmartRecruitPort -Root $root -Port 5173 -Kind Frontend}
    Write-Host "SmartRecruit $Target pret : API 18080, interface 5173, PostgreSQL 15432."
}finally{
    if($locked){$mutex.ReleaseMutex()}
    $mutex.Dispose()
}
