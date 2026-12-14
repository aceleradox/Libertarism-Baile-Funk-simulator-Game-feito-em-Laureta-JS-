@echo off
title Laureta Dev Engine - Editor de Mapas
cd /d "%~dp0"
echo.
echo  Abrindo o EDITOR DE MAPAS (Laureta Dev Engine)...
echo  Feche a janela para encerrar o servidor.
echo.
set LBF_START=/editor/
node weblauncher.js "." 8950
echo.
echo  Servidor encerrado.
pause
