[CmdletBinding()]
param([switch]$Configure,[switch]$NoBuild,[switch]$Offline,[switch]$NoBrowser,[switch]$CheckIntegrations)
$ErrorActionPreference='Stop'
$script:SmartRecruitRoot=$PSScriptRoot
. (Join-Path $PSScriptRoot 'scripts\SmartRecruit.Common.ps1')
$report=[ordered]@{date=(Get-Date).ToString('o');frontend='Non exécuté';backend='Non exécuté';database='Non exécuté';ai='Non vérifié';smtp='Non vérifié';status='En cours'}
try {
    Assert-Tools
    Initialize-Environment -Root $PSScriptRoot -Configure:$Configure -Offline:$Offline
    Start-DockerEngine
    $container=Start-Database $PSScriptRoot
    $report.database='PostgreSQL 16 démarré'
    $backup=Join-Path $PSScriptRoot ('.smartrecruit\backups\'+(Get-Date -Format 'yyyyMMdd-HHmmss-fff'))
    Backup-Database -ContainerId $container -Destination $backup
    if($CheckIntegrations -and -not $Offline){Test-AiConnection;$report.ai='Requete reelle reussie'}else{$report.ai='Configure, verification a la demande';$report.smtp='Configure, verification lors de l envoi OTP'}
    if(-not $NoBuild){
        Push-Location (Join-Path $PSScriptRoot 'frontend')
        try{Invoke-Checked npm.cmd @('ci','--no-audit','--no-fund');Invoke-Checked npm.cmd @('run','lint');Invoke-Checked npm.cmd @('run','test:startup');Invoke-Checked npm.cmd @('run','build');$report.frontend='Compilation et lint réussis'}finally{Pop-Location}
        Push-Location (Join-Path $PSScriptRoot 'backend')
        try{Invoke-Checked '.\mvnw.cmd' @('-B','-ntp','clean','verify');$report.backend='Tests PostgreSQL isolés et compilation réussis'}finally{Pop-Location}
    }
    Stop-SmartRecruitDockerApps $PSScriptRoot
    Stop-OwnedServices $PSScriptRoot
    Clear-SmartRecruitPort -Root $PSScriptRoot -Port 18080 -Kind Backend
    Clear-SmartRecruitPort -Root $PSScriptRoot -Port 5173 -Kind Frontend
    $env:SERVER_PORT='18080'
    $env:SERVER_ADDRESS='127.0.0.1'
    $env:SMARTRECRUIT_API_URL='http://127.0.0.1:18080'
    $logs=Join-Path $PSScriptRoot '.smartrecruit\logs';New-Item -ItemType Directory -Path $logs -Force|Out-Null
    $jar=Join-Path $PSScriptRoot 'backend\target\backend-0.0.1-SNAPSHOT.jar'
    if(-not(Test-Path -LiteralPath $jar)){throw 'Le fichier JAR manque. Relancez sans -NoBuild.'}
    $services=@()
    $backend=Start-Process -FilePath (Get-Command java.exe).Source -ArgumentList @('-jar',('"'+$jar+'"')) -WorkingDirectory (Join-Path $PSScriptRoot 'backend') -RedirectStandardOutput (Join-Path $logs 'backend.out.log') -RedirectStandardError (Join-Path $logs 'backend.err.log') -WindowStyle Hidden -PassThru
    $services+=@{name='backend';pid=$backend.Id;started=$backend.StartTime.ToUniversalTime().ToString('o')}

    ConvertTo-Json -InputObject @($services) -Depth 5 | Set-Content -LiteralPath (Join-Path $PSScriptRoot '.smartrecruit\services.json') -Encoding UTF8
    Wait-SmartRecruitApi -Process $backend
    $vite=Join-Path $PSScriptRoot 'frontend\node_modules\vite\bin\vite.js'
    $frontend=Start-Process -FilePath (Get-Command node.exe).Source -ArgumentList @(('"'+$vite+'"'),'preview','--host','127.0.0.1','--port','5173','--strictPort') -WorkingDirectory (Join-Path $PSScriptRoot 'frontend') -RedirectStandardOutput (Join-Path $logs 'frontend.out.log') -RedirectStandardError (Join-Path $logs 'frontend.err.log') -WindowStyle Hidden -PassThru
    $services+=@{name='frontend';pid=$frontend.Id;started=$frontend.StartTime.ToUniversalTime().ToString('o')}
    ConvertTo-Json -InputObject @($services) -Depth 5 | Set-Content -LiteralPath (Join-Path $PSScriptRoot '.smartrecruit\services.json') -Encoding UTF8
    Wait-Http 'http://127.0.0.1:5173/' -Attempts 30 -Process $frontend
    $report.status='Services démarrés';$report|ConvertTo-Json -Depth 5|Set-Content -LiteralPath (Join-Path $PSScriptRoot '.smartrecruit\rapport-demarrage.json') -Encoding UTF8
    Write-Host 'SmartRecruit AI : http://localhost:5173 — Backend : http://localhost:18080' -ForegroundColor Green
    Write-Host 'Les notifications métier sont conservées dans PostgreSQL. Les emails OTP nécessitent un serveur SMTP configuré.'
    Write-Host "Sauvegarde et journaux : $(Join-Path $PSScriptRoot '.smartrecruit')"
    if(-not $NoBrowser){Start-Process 'http://localhost:5173'}
} catch {
    $report.status='Échec : '+$_.Exception.Message
    if(Test-Path -LiteralPath (Join-Path $PSScriptRoot '.smartrecruit')){$report|ConvertTo-Json -Depth 5|Set-Content -LiteralPath (Join-Path $PSScriptRoot '.smartrecruit\rapport-demarrage.json') -Encoding UTF8}
    Write-Host $_.Exception.Message -ForegroundColor Red
    exit 1
}
