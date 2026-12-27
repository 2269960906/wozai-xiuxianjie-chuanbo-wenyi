@echo off
cd /d "%~dp0.."
set "BASH=C:\Program Files\Git\bin\bash.exe"
if not exist "%BASH%" set "BASH=bash"
"%BASH%" "%~dp0sync-gh-pages.sh"
if errorlevel 1 (
  echo.
  echo 同步失败，请查看上面的输出。
) else (
  echo.
  echo 同步完成。
)
pause
