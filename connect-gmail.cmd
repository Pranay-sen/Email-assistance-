@echo off
cd /d "%~dp0backend"
powershell -NoProfile -Command "$p=Read-Host 'Paste the Google App Password for your sender Gmail and press Enter' -AsSecureString; $v=[Net.NetworkCredential]::new('', $p).Password; $v | node --env-file=.env gmail.js"
pause
