$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
. (Join-Path $PSScriptRoot 'SmartRecruit.Common.ps1')
$file=Join-Path $root '.smartrecruit\settings.secrets.xml'
if(-not(Test-Path -LiteralPath $file)){throw 'Configuration locale absente. Lancez Configure-SmartRecruitEmail.ps1.'}
& (Join-Path $PSScriptRoot 'Prepare-LocalDevelopment.ps1') -Target Backend *> $null
$settings=Import-Clixml -LiteralPath $file
$names=@('DB_URL','DB_USER','DB_PASSWORD','JWT_SECRET','UPLOAD_DIR','OPENAI_API_KEY','OPENAI_MODEL','OPENAI_BASE_URL','SMTP_HOST','SMTP_PORT','SMTP_USER','SMTP_PASSWORD','SMTP_FROM','SMTP_AUTH','SMTP_STARTTLS','SMTP_SSL')
foreach($key in $names){
 if(-not $settings.ContainsKey($key)){continue}
 $value=Get-PlainText $settings[$key]
 if($key -eq 'DB_URL'){ $value=Resolve-SmartRecruitDatabaseUrl -Url $value }
 if($value -match '[\r\n"]'){throw 'Valeur non compatible avec le chargeur IntelliJ. Utilisez le lanceur autonome.'}
 [Console]::WriteLine($key+'='+$value)
}
[Console]::WriteLine('SMTP_TEST_CONNECTION=false')
[Console]::WriteLine('SERVER_PORT=18080')
[Console]::WriteLine('SERVER_ADDRESS=127.0.0.1')
[Console]::WriteLine('JAVA_TOOL_OPTIONS=-Duser.timezone=Africa/Casablanca')
