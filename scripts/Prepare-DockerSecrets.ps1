$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
. (Join-Path $PSScriptRoot 'SmartRecruit.Common.ps1')
$settingsFile=Join-Path $root '.smartrecruit\settings.secrets.xml'
if(-not(Test-Path -LiteralPath $settingsFile)){throw 'Configurez les secrets avec Start-SmartRecruit.ps1 -Configure -NoBuild avant le lancement Docker.'}
$settings=Import-Clixml -LiteralPath $settingsFile
$dir=Join-Path $root '.smartrecruit\docker'
New-Item -ItemType Directory -Path $dir -Force | Out-Null
Protect-LocalDirectory $dir
$lines=New-Object 'System.Collections.Generic.List[string]'
foreach($key in @('DB_PASSWORD','JWT_SECRET','OPENAI_API_KEY','OPENAI_MODEL','OPENAI_BASE_URL','SMTP_HOST','SMTP_PORT','SMTP_USER','SMTP_PASSWORD','SMTP_FROM','SMTP_AUTH','SMTP_STARTTLS','SMTP_SSL')){
 if($settings.ContainsKey($key)){
  $value=(Get-PlainText $settings[$key]).Replace('\','\\').Replace([string][char]13,'\r').Replace([string][char]10,'\n')
  $lines.Add($key+'='+$value)
 }
}
[IO.File]::WriteAllLines((Join-Path $dir 'smartrecruit.properties'),$lines,[Text.UTF8Encoding]::new($false))
[IO.File]::WriteAllText((Join-Path $dir 'db-password'),(Get-PlainText $settings.DB_PASSWORD),[Text.UTF8Encoding]::new($false))
Write-Host 'Secrets Docker locaux préparés, protégés et exclus de Git.'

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
