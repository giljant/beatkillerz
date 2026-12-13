@echo off
rem Serves the site on http://localhost:4800 and opens it. Close this window to stop.
cd /d "%~dp0"
start "" http://localhost:4800
python scripts\serve.py 4800
