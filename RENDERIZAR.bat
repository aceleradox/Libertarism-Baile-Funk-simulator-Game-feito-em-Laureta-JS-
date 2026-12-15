@echo off
title Renderizar o .sub15 no jogo
cd /d "%~dp0"
echo.
echo  Renderizando o seu projeto .sub15 no jogo...
echo  (coloque "meu-jogo.sub15" ou "projeto.json" nesta pasta primeiro)
echo.
set LBF_NO_PS1=1
node tools\build-dev.js
echo.
echo  Abrindo o JOGO... (feche a janela para encerrar)
node weblauncher.js "." 8951
echo.
pause
