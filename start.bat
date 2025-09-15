@echo off
REM Sets the title of the Command Prompt window
TITLE HLS Clip Downloader

echo =================================
echo  Starting HLS Clip Downloader...
echo =================================
echo.

REM This is the command that starts your Electron app
npm start

echo.
echo =================================
echo  App has been closed.
echo =================================
echo.

REM This keeps the window open after you close the app so you can see any messages.
pause
