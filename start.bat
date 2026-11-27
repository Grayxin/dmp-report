@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo 正在启动 DMP 迭代周会汇报网站（零依赖直接运行）...
start "" http://localhost:3000
node server.js
pause
