@echo off
chcp 65001 >nul
echo ============================================
echo   问金pvm 一键启动（本地调试）
echo ============================================
echo.

start "问金pvm-后端" cmd /k "cd /d %~dp0backend && npm run start:dev"
timeout /t 3 >nul
start "问金pvm-前端" cmd /k "cd /d %~dp0frontend && npm run dev"

echo.
echo 已启动两个窗口：
echo   后端  http://localhost:3000
echo   前端  http://localhost:3001  （用浏览器打开这个）
echo.
echo 账号 admin / 密码 admin123
echo 关闭对应窗口即可停止服务。
echo.
pause
