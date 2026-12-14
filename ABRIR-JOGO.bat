@echo off
title Libertarism Baile Funk Simulator (dev)
cd /d "%~dp0"
echo.
echo  Abrindo o JOGO (modo dev). O seu .sub15 de src/config/ ja renderiza aqui.
echo  Feche a janela para encerrar o servidor.
echo.
node weblauncher.js "." 8951
pause
