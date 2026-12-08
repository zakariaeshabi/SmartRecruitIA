[CmdletBinding()]
param([Parameter(Mandatory=$true)][string]$Backup,[Parameter(Mandatory=$true)][string]$Destination)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Security
if(Test-Path -LiteralPath $Destination){throw 'La destination existe déjà. Choisissez un nouveau fichier pour conserver les données existantes.'}
$bytes=[Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes([IO.Path]::GetFullPath($Backup)),$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)
[IO.File]::WriteAllBytes([IO.Path]::GetFullPath($Destination),$bytes)
Write-Host 'Sauvegarde déchiffrée. Aucun fichier du projet ni aucune ligne PostgreSQL nʼa été remplacé.'
