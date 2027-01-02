@echo off
setlocal
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0SmartRecruit-Azure.ps1" -Action Start
if errorlevel 1 (
    echo Verifiez la session Azure et le statut de la VM.
    pause
    exit /b 1
)
start "" "https://smartrecruitia-emsi-zs.belgiumcentral.cloudapp.azure.com/login"
