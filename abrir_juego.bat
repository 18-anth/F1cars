@echo off
setlocal

rem Sirve el juego por HTTP local para que los módulos JavaScript no sean
rem bloqueados por la política CORS del navegador al abrirlo como file://.
pushd "%~dp0"
start "F1 Racing Server" /b "C:\Users\henry\AppData\Local\Python\pythoncore-3.14-64\python.exe" -m http.server 8000 --bind 127.0.0.1
timeout /t 1 /nobreak >nul
start "" "http://127.0.0.1:8000/index.html"
popd

endlocal
