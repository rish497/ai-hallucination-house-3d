# AI Hallucination House 3D

An absurd first-person AI horror survival game made for a vibe-code jam.

You are trapped on a night shift inside a haunted security building. The building is connected to an AI that keeps generating wrong answers as physical hallucination bots. They stalk you through the rooms, attack you, and glitch the cameras. Your job is simple: survive, fight back, defeat 5 generated bots, then extract from the security office.

## How To Play

1. Start the game and click **Start Shift**.
2. Click the game screen so the mouse locks into first-person mode.
3. Walk around the building and survive the generated AI hallucination bots.
4. Shoot active bots to damage them.
5. Watch each bot health bar. When the bar reaches 0, the bot destabilizes and dies.
6. The house automatically generates the next AI hallucination bot.
7. After defeating 5 bots, return to the security office and extract.

## Controls

| Action | Key |
| --- | --- |
| Move | `WASD` or arrow keys |
| Look around | Mouse |
| Toggle security cameras | `E` |
| Shoot gun | `F` or `Space` |
| Generate / collect evidence | `C` |
| Extract after defeating 5 bots | `X` |
| Release mouse | `Esc` |

## Goal

Defeat `5` AI hallucination generated bots.

Each bot has:

- A generated name and trait
- A visible health bar
- Hit feedback when you attack it
- Bullet tracers and gunshot feedback when you shoot
- Floating damage numbers
- Proximity attacks if it gets too close

Once a bot reaches `0` health, it disappears and the next generated bot appears automatically.

## Requirements

- Windows, macOS, or Linux
- Node.js 18+
- Python 3.10+
- Optional: a `YOLO_AUTO_API_KEY` for live AI-generated hallucination events

The game still runs without an API key because it has local fallback hallucinations.

## Quick Start On Windows

Open two terminals in the project folder.

Terminal 1:

```powershell
.\start-backend.bat
```

Terminal 2:

```powershell
.\start-frontend.bat
```

Then open:

```text
http://127.0.0.1:5173
```

## Manual Setup

### Backend

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Backend URL:

```text
http://127.0.0.1:8000
```

### Frontend

Open another terminal:

```powershell
cd frontend
npm install
npm run dev
```

Frontend URL:

```text
http://127.0.0.1:5173
```

## Optional AI API Setup

The backend can call YOLO-Auto for live hallucination text.

Create or edit:

```text
backend/.env
```

Add:

```env
YOLO_AUTO_API_KEY=your_key_here
```

Restart the backend after changing `.env`.

## Build For Submission

```powershell
cd frontend
npm run build
```

The production build is created in:

```text
frontend/dist
```

## Project Structure

```text
backend/          FastAPI backend for hallucination events
frontend/         React + Vite + Three.js game
start-backend.bat Windows helper to run the backend
start-frontend.bat Windows helper to run the frontend
```

## Jam Description

**AI Hallucination House 3D** is a broken, funny, first-person horror game where AI hallucinations become generated bots. It mixes security-camera panic, glitchy UI, procedural 3D hallucination creatures, health bars, damage feedback, and chaotic fake-confidence horror.
