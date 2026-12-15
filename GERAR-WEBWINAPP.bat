@echo off
title Gerar build webwinapp (dist/ps1)
cd /d "%~dp0"
echo.
echo  Gerando o build webwinapp (dist/ps1) com o seu .sub15...
echo.
node tools\build-dev.js
echo.
echo  Pronto. Abra dist\ps1\ABRIR-PS1.bat (ou webwinapp.exe).
pause
