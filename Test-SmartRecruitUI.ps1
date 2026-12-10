[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot 'scripts\SmartRecruit.Common.ps1')
$project='smartrecruitqa'+[guid]::NewGuid().ToString('N').Substring(0,10)
$qaRoot=Join-Path $PSScriptRoot ('.smartrecruit\qa\'+$project)
$processes=@()
$qaCompose=Join-Path $qaRoot 'compose.yml'
$savedEnvironment=@{}
$names=@('DB_URL','DB_USER','DB_PASSWORD','JWT_SECRET','UPLOAD_DIR','OPENAI_API_KEY','SMTP_HOST','SMTP_PORT','SMTP_USER','SMTP_PASSWORD','SMTP_FROM','SMTP_AUTH','SMTP_STARTTLS','SMTP_SSL','SMTP_TEST_CONNECTION','JAVA_TOOL_OPTIONS','SERVER_PORT','APP_CORS_ALLOWED_ORIGINS','SMARTRECRUIT_API_URL','PW_BASE_URL','SMARTRECRUIT_MAILPIT_URL','PW_CHANNEL')
foreach($name in $names){$savedEnvironment[$name]=[Environment]::GetEnvironmentVariable($name,'Process')}
try {
    Assert-Tools
    Start-DockerEngine
    foreach($port in @(18081,15173,55432,11025,18025)){if(Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue){throw "Tests UI : port $port occupé. Aucun processus existant ne sera arrêté."}}
    New-Item -ItemType Directory -Path $qaRoot -Force|Out-Null
    Protect-LocalDirectory (Join-Path $PSScriptRoot '.smartrecruit')
    @'
services:
  db:
    image: postgres:16
    environment:
      POSTGRES_DB: smartrecruit
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: ${DB_PASSWORD:?password requis}
    ports: ['127.0.0.1:55432:5432']
  mail:
    image: axllent/mailpit:latest
    ports: ['127.0.0.1:11025:1025', '127.0.0.1:18025:8025']
'@ | Set-Content -LiteralPath $qaCompose -Encoding UTF8
    $env:DB_PASSWORD=[guid]::NewGuid().ToString('N');$env:DB_USER='postgres';$env:DB_URL='jdbc:postgresql://127.0.0.1:55432/smartrecruit'
    $env:JWT_SECRET=New-RandomSecret;$env:UPLOAD_DIR=Join-Path $qaRoot 'uploads';$env:OPENAI_API_KEY=''
    $env:SMTP_HOST='127.0.0.1';$env:SMTP_PORT='11025';$env:SMTP_USER='';$env:SMTP_PASSWORD='';$env:SMTP_FROM='qa@smartrecruit.test';$env:SMTP_AUTH='false';$env:SMTP_STARTTLS='false';$env:SMTP_SSL='false';$env:SMTP_TEST_CONNECTION='true'
    $env:APP_CORS_ALLOWED_ORIGINS='http://127.0.0.1:15173'
    $env:JAVA_TOOL_OPTIONS='-Duser.timezone=Africa/Casablanca';$env:SERVER_PORT='18081';$env:SMARTRECRUIT_API_URL='http://127.0.0.1:18081';$env:PW_BASE_URL='http://127.0.0.1:15173';$env:SMARTRECRUIT_MAILPIT_URL='http://127.0.0.1:18025'
    Invoke-Checked docker.exe @('compose','-p',$project,'-f',$qaCompose,'up','-d')
    $jar=Join-Path $PSScriptRoot 'backend\target\backend-0.0.1-SNAPSHOT.jar'
    if(-not(Test-Path -LiteralPath $jar)){throw 'Compilez le backend avant les tests UI.'}
    $backend=Start-Process -FilePath (Get-Command java.exe).Source -ArgumentList @('-jar',('"'+$jar+'"')) -WorkingDirectory (Join-Path $PSScriptRoot 'backend') -RedirectStandardOutput (Join-Path $qaRoot 'backend.log') -RedirectStandardError (Join-Path $qaRoot 'backend.err.log') -WindowStyle Hidden -PassThru
    $processes+=$backend
    Wait-SmartRecruitApi -Uri 'http://127.0.0.1:18081/api/health' -Process $backend
    $vite=Join-Path $PSScriptRoot 'frontend\node_modules\vite\bin\vite.js'
    # Isolated QA preview may coexist with the normal application preview.
    $frontend=Start-Process -FilePath (Get-Command node.exe).Source -ArgumentList @(('"'+$vite+'"'),'preview','--host','127.0.0.1','--port','15173','--strictPort','--bypass-lock') -WorkingDirectory (Join-Path $PSScriptRoot 'frontend') -RedirectStandardOutput (Join-Path $qaRoot 'frontend.log') -RedirectStandardError (Join-Path $qaRoot 'frontend.err.log') -WindowStyle Hidden -PassThru
    $processes+=$frontend
    Wait-Http 'http://127.0.0.1:15173/' -Attempts 30 -Process $frontend
    Push-Location (Join-Path $PSScriptRoot 'frontend')
    try {
        if(Test-Path -LiteralPath 'C:\Program Files\Google\Chrome\Application\chrome.exe'){$env:PW_CHANNEL='chrome'}
        else{$env:PW_CHANNEL='';Invoke-Checked npm.cmd @('exec','--','playwright','install','chromium')}
        Invoke-Checked npm.cmd @('exec','--','playwright','test')
    } finally {Pop-Location}
    $listing=Invoke-RestMethod -Uri 'http://127.0.0.1:18025/api/v1/messages' -TimeoutSec 10
    $qaEmail=@($listing.messages|ForEach-Object{$_.To}|Where-Object{$_.Address -like 'recruiter-*@smartrecruit.test'}|Select-Object -First 1)[0].Address
    $auth=Invoke-RestMethod -Method Post -Uri 'http://127.0.0.1:18081/api/auth/login' -ContentType 'application/json' -Body (@{email=$qaEmail;password='SmartRecruitQa123!'}|ConvertTo-Json)
    Stop-Process -Id $backend.Id
    $backend.WaitForExit(5000)|Out-Null
    $restarted=Start-Process -FilePath (Get-Command java.exe).Source -ArgumentList @('-jar',('"'+$jar+'"')) -WorkingDirectory (Join-Path $PSScriptRoot 'backend') -RedirectStandardOutput (Join-Path $qaRoot 'backend-restart.log') -RedirectStandardError (Join-Path $qaRoot 'backend-restart.err.log') -WindowStyle Hidden -PassThru
    $processes+=$restarted
    Wait-SmartRecruitApi -Uri 'http://127.0.0.1:18081/api/health'
    $meResponse=Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:18081/api/me' -Headers @{Authorization=('Bearer '+$auth.token)}
    $me=[Text.Encoding]::UTF8.GetString($meResponse.RawContentStream.ToArray())|ConvertFrom-Json
    if($me.fullName -ne 'Recruteur QA modifié' -or $me.phone -ne '+212600000000' -or $me.theme -ne 'dark' -or $me.compactView){throw 'La persistance après redémarrage du backend a échoué.'}
    Write-Host 'Persistance après redémarrage du backend : profil, téléphone, préférences et session JWT vérifiés.'
    Write-Host 'Tests UI réussis avec PostgreSQL et envoi SMTP réel vers Mailpit local. Aucune livraison vers une boîte externe nʼa été testée.' -ForegroundColor Green
} finally {
    foreach($process in $processes){if(-not $process.HasExited){Stop-Process -Id $process.Id -ErrorAction SilentlyContinue}}
    if(Test-Path -LiteralPath $qaCompose){try{Invoke-Checked docker.exe @('compose','-p',$project,'-f',$qaCompose,'down','--volumes','--remove-orphans')}catch{Write-Host 'Arrêt des conteneurs QA à vérifier.'}}
    foreach($name in $names){[Environment]::SetEnvironmentVariable($name,$savedEnvironment[$name],'Process')}
}
