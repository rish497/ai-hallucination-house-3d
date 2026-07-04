@echo off
cd backend
if not exist .env (
  copy .env.example .env
  echo Created backend\.env. Add your YOLO_AUTO_API_KEY before using live AI hallucinations.
)
if not exist .venv (
  python -m venv .venv
)
call .venv\Scripts\activate.bat
call pip install -r requirements.txt
call uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
pause
