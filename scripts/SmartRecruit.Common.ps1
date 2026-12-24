Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Security

function Invoke-Checked {
    param([string]$Program,[string[]]$Arguments)
    $previousPreference=$ErrorActionPreference
    try { $ErrorActionPreference='Continue'; & $Program @Arguments 2>&1 | ForEach-Object { Write-Host $_ }; $commandExit=$LASTEXITCODE }
    finally { $ErrorActionPreference=$previousPreference }
    if ($commandExit -ne 0) { throw "La commande $([IO.Path]::GetFileName($Program)) a échoué (code $commandExit)." }
}

function Get-PlainText {
    param([Security.SecureString]$Value)
    $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($Value)
    try { [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer) }
}

function New-RandomSecret {
    $bytes = New-Object byte[] 48
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes); [Convert]::ToBase64String($bytes) } finally { $rng.Dispose() }
}

function Protect-LocalDirectory {
    param([string]$Path)
    $identity = [Security.Principal.WindowsIdentity]::GetCurrent().User
    $directory = New-Object IO.DirectoryInfo($Path)
    $acl = $directory.GetAccessControl([Security.AccessControl.AccessControlSections]::Access)
    $acl.SetAccessRuleProtection($true,$false)
    $rule = New-Object Security.AccessControl.FileSystemAccessRule($identity,'FullControl','ContainerInherit,ObjectInherit','None','Allow')
    $acl.AddAccessRule($rule)
    $directory.SetAccessControl($acl)
}

function Resolve-SmartRecruitDatabaseUrl {
    param([string]$Url)
    # Older local DPAPI settings used Windows' standard PostgreSQL port.
    if ($Url -notmatch '^jdbc:postgresql://(localhost|127\.0\.0\.1):(5432|15432)/smartrecruit$') {
        throw 'Base externe detectee. Seule la base Docker locale SmartRecruit est prise en charge.'
    }
    return 'jdbc:postgresql://127.0.0.1:15432/smartrecruit'
}

function Initialize-Environment {
    param([string]$Root,[switch]$Configure,[switch]$Offline)
    if ($env:OS -ne 'Windows_NT') { throw 'Ce lanceur utilise Windows PowerShell et la protection DPAPI de Windows.' }
    $state = Join-Path $Root '.smartrecruit'
    New-Item -ItemType Directory -Path $state -Force | Out-Null
    Protect-LocalDirectory $state
    $configFile = Join-Path $state 'settings.secrets.xml'
    $config = @{}
    if (Test-Path -LiteralPath $configFile) {
        $encrypted = Import-Clixml -LiteralPath $configFile
        foreach ($key in $encrypted.Keys) { $config[$key] = Get-PlainText $encrypted[$key] }
    }
    $allowed = @('DB_URL','DB_USER','DB_PASSWORD','JWT_SECRET','UPLOAD_DIR','OPENAI_API_KEY','OPENAI_MODEL','OPENAI_BASE_URL','SMTP_HOST','SMTP_PORT','SMTP_USER','SMTP_PASSWORD','SMTP_FROM','SMTP_AUTH','SMTP_STARTTLS','SMTP_SSL')
    foreach ($file in @((Join-Path $Root '.env'),(Join-Path $Root 'backend\.env'))) {
        if (Test-Path -LiteralPath $file) {
            foreach ($line in Get-Content -LiteralPath $file) {
                if ($line -match '^\s*([A-Z_]+)\s*=\s*(.*)\s*$' -and $allowed -contains $Matches[1]) {
                    $key=$Matches[1]; $value=$Matches[2].Trim()
                    if (($value.StartsWith('"') -and $value.EndsWith('"')) -or ($value.StartsWith("'") -and $value.EndsWith("'"))) { $value=$value.Substring(1,$value.Length-2) }
                    if (-not $config.ContainsKey($key) -and $value) { $config[$key]=$value }
                }
            }
        }
    }
    $properties = Join-Path $Root 'backend\src\main\resources\application.properties'
    $map = @{'spring.datasource.password'='DB_PASSWORD';'spring.datasource.username'='DB_USER';'spring.datasource.url'='DB_URL';'app.openai.api-key'='OPENAI_API_KEY';'app.openai.model'='OPENAI_MODEL';'app.openai.base-url'='OPENAI_BASE_URL'}
    if (Test-Path -LiteralPath $properties) {
        foreach ($line in Get-Content -LiteralPath $properties) {
            if ($line -match '^\s*([^#!][^=]+)=(.*)$' -and $map.ContainsKey($Matches[1].Trim())) {
                $key=$map[$Matches[1].Trim()];$value=$Matches[2].Trim()
                if ($value -match '^\$\{[A-Z_]+:(.*)\}$') { $value=$Matches[1] }
                elseif ($value -match '^\$\{') { $value='' }
                if (-not $config.ContainsKey($key) -and $value) { $config[$key]=$value }
            }
        }
    }
    foreach ($key in $allowed) { $value=[Environment]::GetEnvironmentVariable($key,'Process'); if ($value) { $config[$key]=$value } }
    $defaults=@{DB_URL='jdbc:postgresql://127.0.0.1:15432/smartrecruit';DB_USER='postgres';UPLOAD_DIR=(Join-Path $Root 'backend\uploads');OPENAI_MODEL='gemini-3.5-flash';OPENAI_BASE_URL='https://generativelanguage.googleapis.com/v1beta/openai'}
    foreach ($key in $defaults.Keys) { if (-not $config.ContainsKey($key)) { $config[$key]=$defaults[$key] } }
    if (-not $config.ContainsKey('JWT_SECRET')) { $config['JWT_SECRET']=New-RandomSecret }
    if (-not $config.ContainsKey('DB_PASSWORD')) { $config['DB_PASSWORD']=Get-PlainText (Read-Host 'Mot de passe PostgreSQL (existant si une base est déjà présente)' -AsSecureString) }
    if (-not $Offline) {
        if ($Configure -or -not $config.ContainsKey('OPENAI_API_KEY') -or -not $config['OPENAI_API_KEY']) { $config['OPENAI_API_KEY']=Get-PlainText (Read-Host 'Clé API du fournisseur Gemini actuellement intégré' -AsSecureString) }
        if ($Configure) {
            $model=Read-Host "Modèle IA [Entrée = $($config['OPENAI_MODEL'])]";if($model){$config['OPENAI_MODEL']=$model}
        }
        foreach ($key in @('SMTP_HOST','SMTP_PORT','SMTP_USER','SMTP_FROM')) {
            if ($Configure -or -not $config.ContainsKey($key)) {
                $old=if($config.ContainsKey($key)){$config[$key]}else{''}
                $v=Read-Host "$key (Entrée conserve la valeur existante : $old)"
                if($v){$config[$key]=$v}elseif(-not $old){throw "$key est indispensable pour envoyer les codes réels."}
            }
        }
        if ($Configure -or -not $config.ContainsKey('SMTP_PASSWORD')) { $config['SMTP_PASSWORD']=Get-PlainText (Read-Host 'Mot de passe SMTP / mot de passe dʼapplication' -AsSecureString) }
        if (-not $config.ContainsKey('SMTP_AUTH')) { $config['SMTP_AUTH']='true' }
        if (-not $config.ContainsKey('SMTP_SSL')) { $config['SMTP_SSL']=if($config['SMTP_PORT'] -eq '465'){'true'}else{'false'} }
        if (-not $config.ContainsKey('SMTP_STARTTLS')) { $config['SMTP_STARTTLS']=if($config['SMTP_PORT'] -eq '465'){'false'}else{'true'} }
        if ($config['SMTP_FROM'] -notmatch '^[^\s@]+@[^\s@]+\.[^\s@]+$') {throw 'SMTP_FROM doit être une adresse email valide.'}
        $smtpPort=0;if(-not [int]::TryParse($config['SMTP_PORT'],[ref]$smtpPort) -or $smtpPort -lt 1 -or $smtpPort -gt 65535){throw 'Port SMTP invalide.'}
    }
    if (-not $config['DB_PASSWORD']) { throw 'Le mot de passe PostgreSQL est vide.' }
    $config['DB_URL']=Resolve-SmartRecruitDatabaseUrl -Url $config['DB_URL']
    try { if ([Convert]::FromBase64String($config['JWT_SECRET']).Length -lt 32) { throw 'court' } } catch { throw 'JWT_SECRET doit contenir au moins 32 octets encodés en Base64.' }
    $secure=@{}
    foreach($key in $config.Keys){$secure[$key]=if([string]$config[$key]){ConvertTo-SecureString -String ([string]$config[$key]) -AsPlainText -Force}else{New-Object Security.SecureString};[Environment]::SetEnvironmentVariable($key,[string]$config[$key],'Process')}
    $secure | Export-Clixml -LiteralPath $configFile
    $env:SMTP_TEST_CONNECTION='false'
    $env:JAVA_TOOL_OPTIONS='-Duser.timezone=Africa/Casablanca'
    Write-Host 'Configuration chargée. Les secrets sont protégés par votre compte Windows et exclus de Git.'
}

function Assert-Tools {
    foreach($tool in @('node.exe','npm.cmd','docker.exe')) { if(-not (Get-Command $tool -ErrorAction SilentlyContinue)){throw "$tool est introuvable. Installez Node.js 22.12+ et Docker Desktop, puis relancez ce même script."} }
    $nodeVersion=& node.exe -p 'process.versions.node'
    if([version]$nodeVersion -lt [version]'22.12.0'){throw 'Node.js 22.12 ou plus récent est nécessaire pour la version Vite existante.'}
    $java=Get-Command java.exe -ErrorAction SilentlyContinue
    if(-not $java -and $env:JAVA_HOME -and (Test-Path -LiteralPath (Join-Path $env:JAVA_HOME 'bin\java.exe'))){$env:Path="$env:JAVA_HOME\bin;$env:Path";$java=Get-Command java.exe}
    if(-not $java){
        $candidates=@()
        foreach($dir in @((Join-Path $env:USERPROFILE '.jdks'),'C:\Program Files\Java','C:\Program Files\Eclipse Adoptium')){if(Test-Path -LiteralPath $dir){$candidates+=Get-ChildItem -LiteralPath $dir -Directory | Where-Object {Test-Path -LiteralPath (Join-Path $_.FullName 'bin\javac.exe')}}}
        $jdk=$candidates | Sort-Object @{Expression={if($_.Name -match '17') {0}else{1}}},Name | Select-Object -First 1
        if(-not $jdk){throw 'Un JDK Java 17 ou plus récent est requis (pas seulement un JRE).'}
        $env:JAVA_HOME=$jdk.FullName;$env:Path="$env:JAVA_HOME\bin;$env:Path"
    }
    if(-not (Get-Command javac.exe -ErrorAction SilentlyContinue)){throw 'javac est introuvable : configurez JAVA_HOME vers un JDK Java 17+.'}
}

function Test-NativeCommand {
    param([string]$Program,[string[]]$Arguments)
    $previousPreference=$ErrorActionPreference
    try{$ErrorActionPreference='Continue';& $Program @Arguments 2>&1|Out-Null;return $LASTEXITCODE -eq 0}finally{$ErrorActionPreference=$previousPreference}
}
function Start-DockerEngine {
    if(-not (Test-NativeCommand docker.exe @('info','--format','{{.ServerVersion}}'))){
        $dockerDesktop=Join-Path $env:LOCALAPPDATA 'Programs\DockerDesktop\Docker Desktop.exe'
        if(-not (Test-Path -LiteralPath $dockerDesktop)){$dockerDesktop='C:\Program Files\Docker\Docker\Docker Desktop.exe'}
        if(-not(Test-Path -LiteralPath $dockerDesktop)){throw 'Ouvrez Docker Desktop, puis relancez ce script.'}
        Start-Process -FilePath $dockerDesktop -WindowStyle Hidden | Out-Null
        $ready=$false
        for($attempt=0;$attempt -lt 60;$attempt++){if(Test-NativeCommand docker.exe @('info','--format','{{.ServerVersion}}')){$ready=$true;break};if($attempt%10 -eq 0){Write-Host 'Attente du moteur Docker…'};Start-Sleep -Seconds 3}
        if(-not $ready){throw 'Docker ne répond pas. Vérifiez son état dans Docker Desktop.'}
    }
}

function Start-Database {
    param([string]$Root)
    $ids=@(& docker.exe ps -aq --filter 'name=^/smartrecruitia-db$')
    if($LASTEXITCODE -ne 0){throw 'Docker ne repond pas.'}
    $compose=Join-Path $Root 'docker-compose.yml'
    $envFile=Join-Path $Root '.smartrecruit\docker\compose.env'
    if($ids.Count){
        $id=[string]$ids[0]
        $container=(@(& docker.exe inspect $id | ConvertFrom-Json))[0]
        if($container.Config.Labels.'com.docker.compose.project' -ne 'smartrecruitia' -or $container.Config.Image -notlike 'postgres:*'){
            throw 'Le nom smartrecruitia-db appartient a un autre conteneur. Aucun changement effectue.'
        }
        $bindings=@($container.HostConfig.PortBindings.'5432/tcp')
        if($bindings.Count -ne 1 -or $bindings[0].HostIp -ne '127.0.0.1' -or $bindings[0].HostPort -ne '15432'){
            # Recreate only our DB service and only with the same existing data volume.
            $mount=@($container.Mounts | Where-Object { $_.Destination -eq '/var/lib/postgresql/data' -and $_.Type -eq 'volume' })
            if($mount.Count -ne 1 -or $container.Config.Image -ne 'postgres:16' -or $container.Config.Labels.'com.docker.compose.service' -ne 'db'){
                throw 'Stockage ou version PostgreSQL inattendu. Conteneur conserve.'
            }
            $oldVolume=$env:SMARTRECRUIT_DB_VOLUME
            try {
                $env:SMARTRECRUIT_DB_VOLUME=$mount[0].Name
                & (Join-Path $Root 'scripts\Prepare-DockerSecrets.ps1')
                Invoke-Checked docker.exe @('compose','--env-file',$envFile,'-f',$compose,'up','-d','--no-deps','db')
                $id=[string](& docker.exe inspect --format '{{.Id}}' smartrecruitia-db)
                if($LASTEXITCODE -ne 0 -or -not $id){throw 'Recreation de PostgreSQL incomplete.'}
            } finally { $env:SMARTRECRUIT_DB_VOLUME=$oldVolume }
        }elseif(-not $container.State.Running){Invoke-Checked docker.exe @('start',$id)}
    }else{
        & (Join-Path $Root 'scripts\Prepare-DockerSecrets.ps1')
        Invoke-Checked docker.exe @('compose','--env-file',$envFile,'-f',$compose,'up','-d','--no-recreate','db')
        $ids=@(& docker.exe ps -aq --filter 'name=^/smartrecruitia-db$')
        if(-not $ids.Count){throw 'Conteneur PostgreSQL introuvable.'}
        $id=[string]$ids[0]
    }
    for($attempt=0;$attempt -lt 30;$attempt++){
        if(Test-NativeCommand docker.exe @('exec',$id,'pg_isready','-U',$env:DB_USER,'-d','smartrecruit')){return $id}
        Start-Sleep -Seconds 2
    }
    throw 'PostgreSQL ne repond pas. Donnees conservees, aucune migration lancee.'
}

# Only restart a listener belonging to this checkout and the expected service.
function Clear-SmartRecruitPort {
    param([string]$Root,[int]$Port,[ValidateSet('Backend','Frontend')][string]$Kind)
    $listeners=@(Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue)
    foreach($owner in @($listeners | ForEach-Object {$_.OwningProcess} | Sort-Object -Unique)){
        $details=Get-CimInstance Win32_Process -Filter "ProcessId=$owner"
        $command=[string]$details.CommandLine
        $normalized=$command.Replace('/','\')
        $sameRoot=$normalized.IndexOf($Root.Replace('/','\'),[StringComparison]::OrdinalIgnoreCase) -ge 0
        $sameKind=if($Kind -eq 'Backend'){$command -match 'com\.smartrecruit\.BackendApplication|backend-0\.0\.1-SNAPSHOT\.jar'}else{$command -match '[\\/]vite[\\/]bin[\\/]vite\.js'}
        if(-not($sameRoot -and $sameKind)){
            throw "Port $Port occupe par un autre programme (PID $owner). Programme conserve, demarrage SmartRecruit annule."
        }
        Stop-Process -Id $owner -ErrorAction Stop
        Write-Host "Ancien service SmartRecruit $Kind arrete (PID $owner)."
    }
    for($attempt=0;$attempt -lt 30;$attempt++){
        if(-not(Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue)){return}
        Start-Sleep -Milliseconds 200
    }
    throw "Le port $Port ne se libere pas."
}

function Wait-SmartRecruitApi {
    param([string]$Uri='http://127.0.0.1:18080/api/health',[int]$Attempts=60,[Diagnostics.Process]$Process)
    for($attempt=0;$attempt -lt $Attempts;$attempt++){
        if($Process -and $Process.HasExited){throw 'Le backend SmartRecruit a quitte. Consultez .smartrecruit\logs.'}
        try{
            $health=Invoke-RestMethod -Uri $Uri -TimeoutSec 3
            if($health.status -eq 'UP' -and $health.service -eq 'smartrecruit-api'){return}
        }catch{}
        if($attempt%10 -eq 0){Write-Host "Attente de l'API SmartRecruit : $Uri"}
        Start-Sleep -Seconds 2
    }
    throw "API SmartRecruit indisponible ou mauvaise application sur $Uri."
}

function Backup-Database {
    param([string]$ContainerId,[string]$Destination)
    New-Item -ItemType Directory -Path $Destination -Force | Out-Null
    $remote='/tmp/smartrecruit-'+[guid]::NewGuid().ToString('N')+'.dump'
    Invoke-Checked docker.exe @('exec',$ContainerId,'pg_dump','-U',$env:DB_USER,'-d','smartrecruit','-Fc','-f',$remote)
    if(-not(Test-NativeCommand docker.exe @('exec',$ContainerId,'pg_restore','--list',$remote))){throw 'La structure de la sauvegarde PostgreSQL ne peut pas être validée. Arrêt avant migration.'}
    $local=Join-Path $Destination 'postgresql.dump'
    Invoke-Checked docker.exe @('cp',($ContainerId+':'+$remote),$local)
    if((Get-Item -LiteralPath $local).Length -lt 1){throw 'Sauvegarde PostgreSQL vide. Arrêt avant migration.'}
    $bytes=[IO.File]::ReadAllBytes($local)
    $protected=[Security.Cryptography.ProtectedData]::Protect($bytes,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)
    [IO.File]::WriteAllBytes(($local+'.dpapi'),$protected)
    $decoded=[Security.Cryptography.ProtectedData]::Unprotect($protected,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)
    $sha=[Security.Cryptography.SHA256]::Create()
    try{if([Convert]::ToBase64String($sha.ComputeHash($bytes)) -ne [Convert]::ToBase64String($sha.ComputeHash($decoded))){throw 'Sauvegarde PostgreSQL chiffrée non valide.'}}finally{$sha.Dispose()}
    Remove-Item -LiteralPath $local
    Write-Host "Sauvegarde PostgreSQL chiffrée et validée : $local.dpapi"
}

function Test-AiConnection {
    $uri=[uri]$env:OPENAI_BASE_URL
    if($uri.Scheme -ne 'https'){throw 'OPENAI_BASE_URL doit utiliser HTTPS.'}
    for($attempt=0;$attempt -lt 3;$attempt++){
        if(-not $env:OPENAI_API_KEY){throw 'Clé IA absente. Utilisez -Configure pour la saisir de façon masquée.'}
        try {
            $body=@{model=$env:OPENAI_MODEL;messages=@(@{role='user';content='Réponds uniquement OK.'})}|ConvertTo-Json -Depth 5
            $response=Invoke-RestMethod -Method Post -Uri ($env:OPENAI_BASE_URL.TrimEnd('/')+'/chat/completions') -Headers @{Authorization=('Bearer '+$env:OPENAI_API_KEY)} -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($body)) -TimeoutSec 65
            if(-not $response.choices -or -not $response.choices[0].message.content){throw 'Réponse IA sans contenu.'}
            Write-Host 'Fournisseur IA : requête réelle réussie.';return
        } catch {
            $status=0;$responseProperty=$_.Exception.PSObject.Properties['Response'];if($responseProperty -and $responseProperty.Value){$status=[int]$responseProperty.Value.StatusCode}
            if($status -eq 401 -or $status -eq 403){
                if($attempt -ge 2){throw 'Clé IA refusée après trois essais.'}
                Write-Host 'Le fournisseur refuse cette clé. Sa valeur ne sera pas affichée.'
                $env:OPENAI_API_KEY=Get-PlainText (Read-Host 'Nouvelle clé API' -AsSecureString)
                $configFile=Join-Path $script:SmartRecruitRoot '.smartrecruit\settings.secrets.xml'
                $secure=Import-Clixml -LiteralPath $configFile;$secure['OPENAI_API_KEY']=ConvertTo-SecureString $env:OPENAI_API_KEY -AsPlainText -Force;$secure|Export-Clixml -LiteralPath $configFile
            }elseif($status -eq 429){throw 'Quota du fournisseur IA dépassé. Vérifiez le quota puis relancez ce script.'}
            else{throw "Connexion IA impossible (HTTP $status). Vérifiez le réseau, le modèle et OPENAI_BASE_URL. Aucun secret nʼa été affiché."}
        }
    }
}

function Stop-OwnedServices {
    param([string]$Root)
    $stateFile=Join-Path $Root '.smartrecruit\services.json'
    if(-not(Test-Path -LiteralPath $stateFile)){return}
    $services=Get-Content -LiteralPath $stateFile -Raw | ConvertFrom-Json
    foreach($service in $services){
        $process=Get-Process -Id $service.pid -ErrorAction SilentlyContinue
        if($process -and $process.StartTime.ToUniversalTime().ToString('o') -eq $service.started){
            $details=Get-CimInstance Win32_Process -Filter "ProcessId=$($service.pid)"
            if($details.CommandLine -and $details.CommandLine.Contains($Root)){Stop-Process -Id $service.pid -ErrorAction Stop;Write-Host "Service SmartRecruit arrêté : $($service.name)"}
        }
    }
}

function Wait-Http {
    param([string]$Uri,[int]$Attempts=60,[Diagnostics.Process]$Process)
    for($attempt=0;$attempt -lt $Attempts;$attempt++){
        if($Process -and $Process.HasExited){throw "Le service a quitté le processus (code $($Process.ExitCode)). Consultez .smartrecruit\logs pour le détail."}
        try{$response=Invoke-WebRequest -UseBasicParsing -Uri $Uri -TimeoutSec 3;if($response.StatusCode -eq 200){return}}catch{}
        if($attempt%10 -eq 0){Write-Host "Attente du service $Uri…"}
        Start-Sleep -Seconds 2
    }
    throw "Le service $Uri ne répond pas. Consultez les journaux dans .smartrecruit\logs."
}
function Stop-SmartRecruitDockerApps {
    param([string]$Root)
    foreach($name in @('smartrecruitia-web','smartrecruitia-api','smartrecruitia-database')){
        $ids=@(& docker.exe ps -q --filter ('name=^/'+$name+'$'))
        if($ids.Count){
            $container=(@(& docker.exe inspect ([string]$ids[0]) | ConvertFrom-Json))[0]
            if($container.Config.Labels.'com.docker.compose.project' -eq 'smartrecruitia'){
                Invoke-Checked docker.exe @('stop',[string]$ids[0])
            }
        }
    }
}
