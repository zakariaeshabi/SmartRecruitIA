[CmdletBinding()]
param([switch]$Check)
$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot 'scripts\SmartRecruit.Common.ps1')
$settings=Import-Clixml -LiteralPath (Join-Path $PSScriptRoot '.smartrecruit\settings.secrets.xml')
$env:DB_USER=Get-PlainText $settings.DB_USER
Start-DockerEngine
$id=Start-Database $PSScriptRoot
Write-Host 'Base : PostgreSQL - 127.0.0.1:15432 - smartrecruit'
if ($Check) {
    & docker.exe exec $id psql -X -v ON_ERROR_STOP=1 -U $env:DB_USER -d smartrecruit -c 'SELECT current_database(), count(*) AS migrations FROM smartrecruit_schema_history WHERE success;'
    if ($LASTEXITCODE) { throw 'La verification SQL a echoue.' }
    return
}
Write-Host 'Console SQL : \dt (tables), \q (quitter).'
& docker.exe exec -it $id psql -U $env:DB_USER -d smartrecruit
