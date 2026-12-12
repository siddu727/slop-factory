"""Pluggable providers: TTS, images, AI video clips.

FREE (default, no key):
  tts=edge          Microsoft Edge neural voices via edge-tts
  images=pollinations  Pollinations.ai classic endpoint (rate-limited, small watermark we crop)

PAID (only used if the key is set in slop-factory/.env AND selected in the spec/config):
  tts=elevenlabs    ELEVENLABS_API_KEY
  images=openai     OPENAI_API_KEY      (gpt-image-1)
  images=fal        FAL_KEY             (fal-ai/flux/schnell by default)
  images=pollinations + POLLINATIONS_TOKEN  (pollen key: no watermark, higher limits)
  video=fal         FAL_KEY             (image/text-to-video, model configurable)
"""
from __future__ import annotations

import asyncio
import base64
import os
import time
import urllib.parse
from pathlib import Path

import requests

UA = {"User-Agent": "slop-factory/1.0"}


class ProviderError(RuntimeError):
    pass


# ------------------------------------------------------------------ TTS
async def _edge(text: str, voice: str, rate: str, pitch: str, out: Path) -> None:
    import edge_tts

    com = edge_tts.Communicate(text, voice, rate=rate, pitch=pitch)
    await com.save(str(out))


def tts(text: str, out: Path, provider: str, voice: str, rate: str = "+10%", pitch: str = "+0Hz") -> Path:
    out.parent.mkdir(parents=True, exist_ok=True)
    if provider == "edge":
        for attempt in range(4):
            try:
                asyncio.run(_edge(text, voice, rate, pitch, out))
                if out.exists() and out.stat().st_size > 1000:
                    return out
            except Exception as e:  # network hiccups
                err = e
            time.sleep(2 + attempt * 2)
        raise ProviderError(f"edge-tts failed: {err!r}")
    if provider == "elevenlabs":
        key = os.environ.get("ELEVENLABS_API_KEY")
        if not key:
            raise ProviderError("ELEVENLABS_API_KEY not set")
        r = requests.post(
            f"https://api.elevenlabs.io/v1/text-to-speech/{voice}?output_format=mp3_44100_128",
            headers={"xi-api-key": key, "Content-Type": "application/json"},
            json={"text": text, "model_id": os.environ.get("ELEVENLABS_MODEL", "eleven_multilingual_v2")},
            timeout=120,
        )
        if r.status_code != 200:
            raise ProviderError(f"elevenlabs {r.status_code}: {r.text[:200]}")
        out.write_bytes(r.content)
        return out
    raise ProviderError(f"unknown tts provider {provider}")


# ------------------------------------------------------------------ IMAGES
def _pollinations(prompt: str, w: int, h: int, seed: int, out: Path) -> dict:
    token = os.environ.get("POLLINATIONS_TOKEN")
    q = {"width": w, "height": h, "seed": seed, "nologo": "true"}
    if token:
        q["model"] = os.environ.get("POLLINATIONS_MODEL", "flux")
    url = "https://image.pollinations.ai/prompt/" + urllib.parse.quote(prompt[:900]) + "?" + urllib.parse.urlencode(q)
    headers = dict(UA)
    if token:
        headers["Authorization"] = f"Bearer {token}"
    last = ""
    for attempt in range(8):
        try:
            r = requests.get(url, headers=headers, timeout=180)
            if r.status_code == 200 and r.headers.get("content-type", "").startswith("image"):
                out.write_bytes(r.content)
                return {"watermark": not token}
            last = f"{r.status_code} {r.text[:160]}"
        except requests.RequestException as e:
            last = repr(e)
        time.sleep(8 + attempt * 4)
    raise ProviderError(f"pollinations failed: {last}")


def _openai(prompt: str, w: int, h: int, seed: int, out: Path) -> dict:
    key = os.environ.get("OPENAI_API_KEY")
    if not key:
        raise ProviderError("OPENAI_API_KEY not set")
    size = "1024x1536" if h > w else "1536x1024" if w > h else "1024x1024"
    r = requests.post(
        "https://api.openai.com/v1/images/generations",
        headers={"Authorization": f"Bearer {key}"},
        json={"model": os.environ.get("OPENAI_IMAGE_MODEL", "gpt-image-1"), "prompt": prompt, "size": size,
              "quality": os.environ.get("OPENAI_IMAGE_QUALITY", "medium"), "n": 1},
        timeout=300,
    )
    if r.status_code != 200:
        raise ProviderError(f"openai {r.status_code}: {r.text[:200]}")
    out.write_bytes(base64.b64decode(r.json()["data"][0]["b64_json"]))
    return {"watermark": False}


def _fal_run(model: str, payload: dict, timeout: int = 900) -> dict:
    key = os.environ.get("FAL_KEY")
    if not key:
        raise ProviderError("FAL_KEY not set")
    h = {"Authorization": f"Key {key}", "Content-Type": "application/json"}
    r = requests.post(f"https://queue.fal.run/{model}", headers=h, json=payload, timeout=60)
    if r.status_code >= 300:
        raise ProviderError(f"fal submit {r.status_code}: {r.text[:200]}")
    job = r.json()
    t0 = time.time()
    while time.time() - t0 < timeout:
        s = requests.get(job["status_url"], headers=h, timeout=60).json()
        if s.get("status") == "COMPLETED":
            return requests.get(job["response_url"], headers=h, timeout=60).json()
        if s.get("status") in ("FAILED", "ERROR"):
            raise ProviderError(f"fal job failed: {s}")
        time.sleep(4)
    raise ProviderError("fal job timed out")


def _fal_image(prompt: str, w: int, h: int, seed: int, out: Path) -> dict:
    res = _fal_run(os.environ.get("FAL_IMAGE_MODEL", "fal-ai/flux/schnell"),
                   {"prompt": prompt, "image_size": {"width": w, "height": h}, "seed": seed, "num_images": 1})
    url = res["images"][0]["url"]
    out.write_bytes(requests.get(url, timeout=120).content)
    return {"watermark": False}


IMAGE_PROVIDERS = {"pollinations": _pollinations, "openai": _openai, "fal": _fal_image}


def image(prompt: str, out: Path, provider: str, w: int, h: int, seed: int) -> dict:
    out.parent.mkdir(parents=True, exist_ok=True)
    fn = IMAGE_PROVIDERS.get(provider)
    if not fn:
        raise ProviderError(f"unknown image provider {provider}")
    return fn(prompt, w, h, seed, out)


# ------------------------------------------------------------------ VIDEO CLIPS (paid)
def video_clip(prompt: str, out: Path, provider: str, image_path: Path | None = None, duration: int = 5) -> Path:
    if provider != "fal":
        raise ProviderError(f"video provider {provider} not supported (use fal, or generate via an MCP connector and pass the file)")
    payload: dict = {"prompt": prompt, "duration": str(duration), "aspect_ratio": "9:16"}
    model = os.environ.get("FAL_VIDEO_MODEL", "fal-ai/kling-video/v2.1/standard/text-to-video")
    if image_path:
        payload["image_url"] = "data:image/jpeg;base64," + base64.b64encode(image_path.read_bytes()).decode()
        model = os.environ.get("FAL_I2V_MODEL", "fal-ai/kling-video/v2.1/standard/image-to-video")
    res = _fal_run(model, payload)
    out.write_bytes(requests.get(res["video"]["url"], timeout=300).content)
    return out
