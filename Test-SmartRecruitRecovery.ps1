[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot 'scripts\SmartRecruit.Common.ps1')
$settings=Import-Clixml -LiteralPath (Join-Path $PSScriptRoot '.smartrecruit\settings.secrets.xml')
$env:DB_USER=Get-PlainText $settings.DB_USER
$env:DB_PASSWORD=Get-PlainText $settings.DB_PASSWORD
$container=Start-Database $PSScriptRoot
$audit=Join-Path $PSScriptRoot ('.smartrecruit\audit-recovery\'+(Get-Date -Format 'yyyyMMdd-HHmmss'))
New-Item -ItemType Directory -Path $audit -Force|Out-Null
$database='sr_audit_restore_'+[guid]::NewGuid().ToString('N')
$remote='/tmp/'+$database+'.dump'
$plain=Join-Path $audit 'restore-temporary.dump'
$created=$false
function Fingerprints([string]$DatabaseName) {
    $tables=@(& docker.exe exec $container psql -U $env:DB_USER -d $DatabaseName -At -c "SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename")
    if($LASTEXITCODE -ne 0){throw 'Cannot list tables'}
    $result=@()
    foreach($table in $tables){
        if($table -notmatch '^[a-z_][a-z0-9_]*$'){throw 'Unexpected SQL identifier'}
        $sql='SELECT count(*)::text || ''|'' || md5(COALESCE(string_agg(to_jsonb(t)::text, '''' ORDER BY to_jsonb(t)::text), '''')) FROM public."'+$table+'" t'
        $value=@(& docker.exe exec $container psql -U $env:DB_USER -d $DatabaseName -At -c $sql)
        if($LASTEXITCODE -ne 0){throw 'Cannot fingerprint table'}
        $result+=($table+'|'+$value[0])
    }
    return $result
}
try{
    $before=@(Fingerprints 'smartrecruit')
    Backup-Database -ContainerId $container -Destination $audit
    & (Join-Path $PSScriptRoot 'Read-SmartRecruitBackup.ps1') -Backup (Join-Path $audit 'postgresql.dump.dpapi') -Destination $plain
    Invoke-Checked docker.exe @('cp',$plain,($container+':'+$remote))
    Invoke-Checked docker.exe @('exec',$container,'createdb','-U',$env:DB_USER,$database)
    $created=$true
    Invoke-Checked docker.exe @('exec',$container,'pg_restore','-U',$env:DB_USER,'--no-owner','--no-privileges','--exit-on-error','-d',$database,$remote)
    $restored=@(Fingerprints $database)
    $after=@(Fingerprints 'smartrecruit')
    if(($before -join [Environment]::NewLine) -ne ($restored -join [Environment]::NewLine)){throw 'Restored data differ from the source'}
    if(($before -join [Environment]::NewLine) -ne ($after -join [Environment]::NewLine)){throw 'The live database changed during the check; investigate concurrent use'}
    [ordered]@{status='PASS';tables=$before.Count;restoredDataMatch=$true;originalDatabaseUnchanged=$true;encryptedBackupValidated=$true;date=(Get-Date).ToString('o')} |
        ConvertTo-Json | Set-Content -LiteralPath (Join-Path $audit 'result.json') -Encoding UTF8
    Write-Host ('Backup decrypted and restored: '+$before.Count+' table fingerprints match. Original database unchanged.')
}finally{
    if($created -and $database -match '^sr_audit_restore_[a-f0-9]{32}$'){
        Invoke-Checked docker.exe @('exec',$container,'dropdb','-U',$env:DB_USER,$database)
    }
    if($remote -match '^/tmp/sr_audit_restore_[a-f0-9]{32}\.dump$'){
        Invoke-Checked docker.exe @('exec',$container,'rm','-f','--',$remote)
    }
    if(Test-Path -LiteralPath $plain){Remove-Item -LiteralPath $plain}
}
