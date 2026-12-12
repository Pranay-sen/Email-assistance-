@echo off
setlocal
title Start Mail
pushd "%~dp0" || exit /b 1
echo Starting Mail and its public link...
echo.
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-mail.ps1" -Share
set "mailExit=%ERRORLEVEL%"
popd
echo.
if "%mailExit%"=="0" (
    echo Copy the https:// link above to open or share Mail.
) else (
    echo Mail could not start. See the error above.
)
echo.
pause
exit /b %mailExit%
