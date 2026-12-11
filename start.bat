@echo off
title Loki Riichi Mahjong Server
cd /d "%~dp0"

echo Starting server at http://127.0.0.1:8765 ...
echo (Close this black window when you finish playing)

:: 等 1 秒確保 Server 啟動後自動開瀏覽器
start "" cmd /c "timeout /t 1 /nobreak >nul & start http://127.0.0.1:8765/riichi-studio.html?test=1"

:: 啟動 Python 本機伺服器
python -m http.server 8765

pause