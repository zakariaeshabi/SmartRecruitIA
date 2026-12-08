[CmdletBinding()]
param([string]$ProjectRoot=$PSScriptRoot)
$ErrorActionPreference='Stop'
$Host.UI.RawUI.WindowTitle='SmartRecruit IA — configuration email sécurisée'
$ready=Join-Path $ProjectRoot '.smartrecruit\smtp-configuration.json'
try {
    Write-Host 'SMARTRECRUIT IA — ENVOI DES VRAIS EMAILS' -ForegroundColor Cyan
    Write-Host 'Les mots de passe sont masqués et enregistrés avec la protection de votre compte Windows.'
    Write-Host 'Pour Gmail, utilisez un mot de passe dʼapplication. Ne saisissez pas le mot de passe habituel de votre compte Google.'
    $mode=Read-Host '1 = Gmail, 2 = autre fournisseur SMTP [Entrée = Gmail]'
    $values=@{}
    . (Join-Path $ProjectRoot 'scripts\SmartRecruit.Common.ps1')
    $existing=Import-Clixml -LiteralPath (Join-Path $ProjectRoot '.smartrecruit\settings.secrets.xml')
    $existingEmail=if($existing.ContainsKey('SMTP_USER')){Get-PlainText $existing.SMTP_USER}else{''}
    if($mode -eq '2'){
        $values.SMTP_HOST=Read-Host 'Serveur SMTP'
        $port=Read-Host 'Port SMTP [Entrée = 587]';if(-not $port){$port='587'};$values.SMTP_PORT=$port
        $values.SMTP_USER=Read-Host 'Identifiant SMTP'
        $values.SMTP_FROM=Read-Host 'Adresse email dʼexpédition autorisée'
    }else{
        $email=(Read-Host "Adresse Gmail [Entrée = $existingEmail]").Trim();if(-not $email){$email=$existingEmail}
        $values.SMTP_HOST='smtp.gmail.com';$values.SMTP_PORT='587';$values.SMTP_USER=$email;$values.SMTP_FROM=$email
    }
    if($values.SMTP_FROM -notmatch '^[^\s@]+@[^\s@]+\.[^\s@]+$'){throw 'Adresse email invalide. Relancez la configuration.'}
    if(-not $values.SMTP_HOST -or -not $values.SMTP_USER){throw 'Le serveur et lʼidentifiant SMTP sont nécessaires.'}
    do {
    $password=Read-Host 'Mot de passe dʼapplication / mot de passe SMTP (saisie masquée)' -AsSecureString
    if($password.Length -eq 0){throw 'Aucun mot de passe saisi.'}
    if($mode -ne '2'){
        $pointer=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($password)
        try{$plain=[Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer).Replace(' ','');$password=ConvertTo-SecureString $plain -AsPlainText -Force;$plain=$null}finally{[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)}
    }
    $valid=($mode -eq '2' -or $password.Length -eq 16)
    if(-not $valid){Write-Host 'Gmail exige un code dédié de 16 caractères. Générez-le sur myaccount.google.com/apppasswords puis revenez ici.' -ForegroundColor Yellow}
    } while(-not $valid)
    $configFile=Join-Path $ProjectRoot '.smartrecruit\settings.secrets.xml'
    $config=Import-Clixml -LiteralPath $configFile
    foreach($name in $values.Keys){$config[$name]=ConvertTo-SecureString ([string]$values[$name]) -AsPlainText -Force}
    $config.SMTP_PASSWORD=$password
    $config.SMTP_AUTH=ConvertTo-SecureString 'true' -AsPlainText -Force
    $config.SMTP_SSL=ConvertTo-SecureString $(if($values.SMTP_PORT -eq '465'){'true'}else{'false'}) -AsPlainText -Force
    $config.SMTP_STARTTLS=ConvertTo-SecureString $(if($values.SMTP_PORT -eq '465'){'false'}else{'true'}) -AsPlainText -Force
    $config|Export-Clixml -LiteralPath $configFile
    @{status='configured';date=(Get-Date).ToString('o')}|ConvertTo-Json|Set-Content -LiteralPath $ready -Encoding UTF8
    Write-Host 'Configuration protégée. Démarrage et vérification SMTP en cours…' -ForegroundColor Green
    & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $ProjectRoot 'Start-SmartRecruit.ps1') -NoBuild -NoBrowser
    if($LASTEXITCODE -ne 0){throw 'Le démarrage a échoué. Revenez à Codex pour vérifier le message du serveur Gmail.'}
    @{status='validated';date=(Get-Date).ToString('o')}|ConvertTo-Json|Set-Content -LiteralPath $ready -Encoding UTF8
    Write-Host 'SmartRecruit est lancé : http://localhost:5173. La connexion SMTP est validée.' -ForegroundColor Green
    Read-Host 'Entrée pour fermer'|Out-Null
}catch{
    @{status='failed';message=$_.Exception.Message}|ConvertTo-Json|Set-Content -LiteralPath $ready -Encoding UTF8
    Write-Host $_.Exception.Message -ForegroundColor Red
    Read-Host 'Entrée pour fermer'|Out-Null
    exit 1
}
