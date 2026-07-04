import os
import random
from typing import Optional

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from openai import OpenAI
from pydantic import BaseModel, Field

load_dotenv()

BASE_URL = "https://yolo-auto.com/v1"
MODEL_ID = "qwen3.6-35b-a3b"
API_KEY = os.getenv("YOLO_AUTO_API_KEY")

app = FastAPI(title="AI Hallucination House 3D API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

client: Optional[OpenAI] = None
if API_KEY:
    client = OpenAI(api_key=API_KEY, base_url=BASE_URL, timeout=30)


class HallucinationRequest(BaseModel):
    room: str = Field(default="security office", max_length=80)
    sanity: int = Field(default=70, ge=0, le=100)
    hour: int = Field(default=12, ge=0, le=12)
    trigger: str = Field(default="camera flicker", max_length=120)


class HallucinationResponse(BaseModel):
    title: str
    message: str
    visual: str
    audio: str
    severity: int
    source: str


FALLBACKS = [
    {
        "title": "The Door Breathes",
        "message": "The left door expands like a lung. The handle whispers your name, but backwards.",
        "visual": "door_pulse",
        "audio": "slow_knock",
        "severity": 42,
    },
    {
        "title": "Camera 03 Is Lying",
        "message": "Camera 03 shows you sitting in the office, but your chair is empty when you turn around.",
        "visual": "camera_clone",
        "audio": "static_laugh",
        "severity": 58,
    },
    {
        "title": "The Hallway Forgets Geometry",
        "message": "The corridor stretches, folds, and briefly becomes a mouth filled with exit signs.",
        "visual": "warped_hall",
        "audio": "bending_metal",
        "severity": 71,
    },
    {
        "title": "Inventory of Teeth",
        "message": "A clipboard appears. It lists your teeth as missing equipment, all signed out by 'The Night Shift'.",
        "visual": "paper_swarm",
        "audio": "paper_scrape",
        "severity": 63,
    },
]


def fallback_hallucination() -> HallucinationResponse:
    item = random.choice(FALLBACKS)
    return HallucinationResponse(**item, source="fallback")


@app.get("/health")
def health():
    return {"ok": True, "ai_enabled": client is not None, "model": MODEL_ID}


@app.post("/hallucination", response_model=HallucinationResponse)
def generate_hallucination(payload: HallucinationRequest):
    if not client:
        return fallback_hallucination()

    system = """
You generate short scary-but-funny hallucination events for an original first-person AI horror game.
Return ONLY valid JSON with these keys:
title: short event title
message: 1-2 sentence hallucination description
visual: one of door_pulse, camera_clone, warped_hall, paper_swarm, shadow_flash, red_static, face_wall, text_bleed
audio: one of slow_knock, static_laugh, bending_metal, paper_scrape, whisper, alarm_blip, reversed_voice
severity: integer 15-95
Make it surreal, AI-hallucination themed, creepy, and funny. No gore, no sexual content, no copyrighted characters.
"""
    user = f"Room: {payload.room}\nSanity: {payload.sanity}\nHour: {payload.hour}\nTrigger: {payload.trigger}"
    try:
        response = client.chat.completions.create(
            model=MODEL_ID,
            messages=[{"role": "system", "content": system}, {"role": "user", "content": user}],
            temperature=0.95,
            response_format={"type": "json_object"},
        )
        import json
        raw = response.choices[0].message.content or "{}"
        data = json.loads(raw)
        return HallucinationResponse(
            title=str(data.get("title", "Unnamed Hallucination"))[:80],
            message=str(data.get("message", "The walls briefly render a second version of you."))[:360],
            visual=str(data.get("visual", "shadow_flash")),
            audio=str(data.get("audio", "whisper")),
            severity=max(0, min(100, int(data.get("severity", 55)))),
            source="yolo-auto",
        )
    except Exception:
        return fallback_hallucination()
