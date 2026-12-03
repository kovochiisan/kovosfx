@echo off
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0Install-KOVOSFX.ps1"
if errorlevel 1 echo Installation did not complete. Review the message above.
pause
