# Slop Factory

Automated AI short-form video generator: topic -> script -> voice -> AI visuals -> captions -> SFX/music -> Remotion render -> 1080x1920 H.264/AAC MP4.

**For any "make N videos about X" request, follow the `slop-video` skill** (it chains slop-ideas, slop-script, and the pipeline). Do the whole thing; don't hand steps back to the user.

```
python pipeline/slop.py make specs/<slug>.json [...]   # full pipeline (run in background, ~2-4 min/video)
python pipeline/slop.py doctor                          # tool + API key check
python pipeline/slop.py fetch-bg <url> --category minecraft --section 60-600
python pipeline/slop.py assets --force                  # rebuild synthesized SFX/music
```

## Layout
- `specs/` one JSON spec per video (schema in the slop-video skill; example: `specs/cats-control-the-world.json`)
- `pipeline/` slop.py (orchestrator), providers.py (TTS/images/video APIs), audio_synth.py (SFX + music), config.json
- `remotion/` SlopVideo composition (React). `npx tsc -p .` after edits
- `assets/` sfx, music (`<mood>/` user tracks override `_generated/`), backgrounds/<category>/ (licensed gameplay only)
- `projects/<stamp>-<slug>/` working files per video (audio, images, props.json, previews, report.json)
- `output/<date>/` finished `<slug>.mp4` + `.srt` + `.txt`
- `ideas/` content idea batches
- `tools/whisper/` whisper.cpp v1.9.5 CPU build, `models/` ggml-base.en
- `vendor/` cloned instagram-agent-skill and hyperframes repos (reference)
- `.env` optional paid keys (see `.env.example`)

## Free stack (default)
edge-tts voices, Pollinations images (rate-limited, watermark cropped), whisper.cpp, synthesized SFX/music, procedural backgrounds, Remotion, FFmpeg.

## Rules
Never present fiction as real news. No realistic AI images of real people. Only licensed/owned gameplay footage. Keep the AI-content disclosure note. Ask before spending paid API or MCP credits.
