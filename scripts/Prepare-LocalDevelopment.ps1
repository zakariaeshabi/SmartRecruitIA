$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
. (Join-Path $PSScriptRoot 'SmartRecruit.Common.ps1')
$file=Join-Path $root '.smartrecruit\settings.secrets.xml'
if(-not(Test-Path -LiteralPath $file)){throw 'Lancez Configure-SmartRecruit.ps1 avant le mode développement.'}
$settings=Import-Clixml -LiteralPath $file
foreach($key in @('DB_USER','DB_PASSWORD')){[Environment]::SetEnvironmentVariable($key,(Get-PlainText $settings[$key]),'Process')}
$mutex=New-Object Threading.Mutex($false,'Local\SmartRecruitIA.Development')
$locked=$false
try{
    try{$locked=$mutex.WaitOne(60000)}catch [Threading.AbandonedMutexException]{$locked=$true}
    if(-not $locked){throw 'Une autre préparation SmartRecruit est en cours.'}
    Start-DockerEngine
    $container=Start-Database $root
    foreach($name in @('smartrecruitia-web','smartrecruitia-api')){
        $ids=@(& docker.exe ps -q --filter ('name=^/'+$name+'$'))
        if($ids.Count){Invoke-Checked docker.exe @('stop',[string]$ids[0])}
    }
    Write-Host 'Mode IntelliJ : ports Docker applicatifs libérés, base PostgreSQL conservée.'
}finally{
    if($locked){$mutex.ReleaseMutex()}
    $mutex.Dispose()
}
