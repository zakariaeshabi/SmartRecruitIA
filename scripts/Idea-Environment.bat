@echo off
rem Settings are read from Windows DPAPI for this launch; no plaintext env file.
for /f "usebackq delims=" %%L in (`powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Export-IdeaEnvironment.ps1"`) do set "%%L"
