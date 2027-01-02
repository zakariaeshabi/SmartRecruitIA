@echo off
setlocal
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Ouvrir-Base.ps1" %*
if errorlevel 1 (
    echo Verifiez Docker Desktop et la configuration de SmartRecruit IA.
    pause
    exit /b 1
)
