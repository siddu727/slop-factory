# Slop Factory

A one-command generator for short vertical videos (TikTok, Reels, Shorts). It takes a JSON spec and handles every step: script, voiceover, AI images, word-timed captions, sound effects and music, then renders a 1080x1920 MP4. It runs on free tools by default.

```
spec.json -> edge-tts voice -> whisper.cpp word alignment -> AI images (Pollinations / fal / OpenAI)
          -> synthesized SFX + music -> Remotion (React) composition -> FFmpeg -> output/<date>/<slug>.mp4 + .srt
```

## Commands
```bash
python pipeline/slop.py doctor                   # check tools and optional API keys
python pipeline/slop.py make specs/<slug>.json   # build one video
python pipeline/slop.py assets --force           # rebuild synthesized SFX/music
```

## Layout
- `pipeline/`: orchestrator (`slop.py`), provider adapters (`providers.py`), procedural audio (`audio_synth.py`)
- `remotion/`: the `SlopVideo` composition (captions, scenes, HUD, stickers, animated characters)
- `specs/`: one JSON spec per video, plus series bibles
- `assets/`: SFX and music

## Setup
Python 3, Node, FFmpeg, a whisper.cpp build in `tools/whisper/` and the `ggml-base.en` model in `models/` (the binary, model and node_modules are not in the repo). Run `cd remotion && npm install`. Paid providers are optional: see `.env.example`.

## Content rules
No fiction presented as real news, no realistic AI images of real people, licensed gameplay footage only, and AI-content disclosure is kept.
