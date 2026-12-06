@echo off
cd /d "%~dp0"
python -m pip install -q -r requirements.txt
set DB_PATH=%~dp0demo.db
set DEV_LOGIN=1
start "" http://localhost:5000/auth/dev?name=admin
python app.py
pause
