# Windows PowerShell 5.1 and PowerShell 7. No resource creation or deletion.
[CmdletBinding()]
param([ValidateSet('Status', 'Start', 'Stop')][string]$Action = 'Status')
$ErrorActionPreference = 'Stop'
$homeDir = Join-Path $env:LOCALAPPDATA 'SmartRecruit-Lab'
$python = Join-Path $homeDir 'bin\azure-cli\python.exe'
$config = Get-Content -LiteralPath (Join-Path $homeDir 'azure-zs\belgium.tfvars.json') -Raw | ConvertFrom-Json
$sid = [guid]::Parse($config.subscription).ToString()
$rg = 'rg-smartrecruitia-emsi-zs'
$vm = 'sr-k3s'
$site = 'https://smartrecruitia-emsi-zs.belgiumcentral.cloudapp.azure.com'
function Invoke-StudentAzure {
    if (Test-Path -LiteralPath $python) {
        & $python -IBc "import urllib3.util.connection as c;c.HAS_IPV6=False;import runpy;runpy.run_module('azure.cli',run_name='__main__')" @args --subscription $sid --only-show-errors
    } else {
        & az @args --subscription $sid --only-show-errors
    }
    if ($LASTEXITCODE) { throw 'Azure CLI error. If your session expired, run az login and retry.' }
}
$vmInfo = Invoke-StudentAzure vm show -g $rg -n $vm --query '{app:tags.application,region:location,size:hardwareProfile.vmSize}' -o json | ConvertFrom-Json
if ($vmInfo.app -ne 'SmartRecruitIA' -or $vmInfo.region -ne 'belgiumcentral' -or $vmInfo.size -ne 'Standard_B2as_v2') {
    throw 'Unexpected Azure target. No action taken.'
}
if ($Action -eq 'Stop') {
    Invoke-StudentAzure vm deallocate -g $rg -n $vm -o none
}
if ($Action -eq 'Start') {
    $policies = Invoke-StudentAzure rest --method get --uri ("https://management.azure.com/subscriptions/" + $sid + "?api-version=2022-12-01") --query subscriptionPolicies -o json | ConvertFrom-Json
    if ($policies.spendingLimit -ne 'On' -or $policies.quotaId -notlike 'AzureForStudents*') {
        throw 'Student spending limit not confirmed. Start cancelled.'
    }
    $current = Invoke-StudentAzure vm get-instance-view -g $rg -n $vm --query "instanceView.statuses[?starts_with(code,'PowerState/')].code" -o tsv
    if ($current -in @('PowerState/stopped','PowerState/deallocated')) {
        Write-Host 'Demarrage de SmartRecruitIA. Arret programme a 04 h UTC.'
        Invoke-StudentAzure vm start -g $rg -n $vm -o none
    }
}
$state = Invoke-StudentAzure vm get-instance-view -g $rg -n $vm --query "instanceView.statuses[?starts_with(code,'PowerState/')].code" -o tsv
Write-Host "$vm  $state"
if ($state -eq 'PowerState/running') {
    $deadline = (Get-Date).AddMinutes(8)
    do {
        try {
            $health = Invoke-RestMethod -Uri "$site/api/health" -TimeoutSec 10
            if ($health.status -eq 'UP' -and $health.service -eq 'smartrecruit-api') {
                $login = Invoke-WebRequest -UseBasicParsing -Uri "$site/login" -TimeoutSec 10
                if ($login.StatusCode -eq 200 -and $login.Content -match 'SmartRecruit') {
                    Write-Host "API UP | Frontend OK | $site/login"
                    return
                }
            }
        } catch { Write-Verbose 'En attente de HTTPS et de Kubernetes' }
        if ($Action -ne 'Start') {break}
        Start-Sleep -Seconds 10
    } while ((Get-Date) -lt $deadline)
    throw 'VM active. Le service HTTPS ne repond pas encore. Verifier Kubernetes.'
}
if ($Action -eq 'Start') {throw 'La VM ne fonctionne pas encore.'}
