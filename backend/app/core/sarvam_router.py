import json
import os
import urllib.request
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

router = APIRouter(prefix="/api/v1/sarvam", tags=["sarvam"])

SARVAM_TRANSLATE_URL = "https://api.sarvam.ai/translate"


class TranslateRequest(BaseModel):
    text: str
    sourceLang: str = "en-IN"
    targetLang: str = "mr-IN"


@router.post("/translate")
def translate_text(req: TranslateRequest):
    api_key = os.getenv("SARVAM_API_KEY", "")
    if not api_key:
        raise HTTPException(status_code=503, detail="SARVAM_API_KEY not configured on server")

    payload = json.dumps({
        "input": req.text,
        "source_language_code": req.sourceLang,
        "target_language_code": req.targetLang,
        "model": "sarvam-translate:v1",
    }).encode("utf-8")

    request = urllib.request.Request(
        SARVAM_TRANSLATE_URL,
        data=payload,
        headers={
            "Content-Type": "application/json",
            "api-subscription-key": api_key,
        },
        method="POST",
    )
    with urllib.request.urlopen(request, timeout=8) as resp:
        data = json.loads(resp.read().decode("utf-8"))

    return {"translatedText": data.get("translated_text", req.text)}
