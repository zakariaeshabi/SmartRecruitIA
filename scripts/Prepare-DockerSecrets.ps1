$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
. (Join-Path $PSScriptRoot 'SmartRecruit.Common.ps1')
$settingsFile=Join-Path $root '.smartrecruit\settings.secrets.xml'
if(-not(Test-Path -LiteralPath $settingsFile)){throw 'Configurez les secrets avec Start-SmartRecruit.ps1 -Configure -NoBuild avant le lancement Docker.'}
$settings=Import-Clixml -LiteralPath $settingsFile
$dir=Join-Path $root '.smartrecruit\docker'
New-Item -ItemType Directory -Path $dir -Force | Out-Null
Protect-LocalDirectory $dir
[IO.File]::WriteAllText((Join-Path $dir 'db-password'),(Get-PlainText $settings.DB_PASSWORD),[Text.UTF8Encoding]::new($false))
Write-Host 'PostgreSQL Docker prepare. Aucun secret IA ou SMTP transmis a Docker.'

if(-not $env:SMARTRECRUIT_DB_VOLUME){
 & docker.exe volume inspect smartrecruit-ai_pgdata *> $null
 if($LASTEXITCODE -eq 0){$env:SMARTRECRUIT_DB_VOLUME='smartrecruit-ai_pgdata'}else{$env:SMARTRECRUIT_DB_VOLUME='smartrecruitia_pgdata'}
}
if($env:SMARTRECRUIT_DB_VOLUME -notmatch '^[a-zA-Z0-9][a-zA-Z0-9_.-]+$'){throw 'Nom de volume invalide.'}
& docker.exe volume inspect $env:SMARTRECRUIT_DB_VOLUME *> $null
if($LASTEXITCODE -ne 0){Invoke-Checked docker.exe @('volume','create',$env:SMARTRECRUIT_DB_VOLUME)}
$dbUser=Get-PlainText $settings.DB_USER
if($dbUser -notmatch '^[a-zA-Z0-9_]+$'){throw 'Utilisateur PostgreSQL invalide.'}
[IO.File]::WriteAllLines((Join-Path $dir 'compose.env'),@(('SMARTRECRUIT_DB_VOLUME='+$env:SMARTRECRUIT_DB_VOLUME),('DB_USER='+$dbUser)),[Text.UTF8Encoding]::new($false))
