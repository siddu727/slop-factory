#!/usr/bin/env python3
"""Slop Factory: spec.json -> finished 1080x1920 H.264/AAC MP4.

  python pipeline/slop.py doctor
  python pipeline/slop.py make specs/my-video.json [more specs...]
  python pipeline/slop.py fetch-bg <url> --category minecraft [--section 60-300]
  python pipeline/slop.py assets [--force]

Pipeline: TTS (edge-tts) -> word timing (whisper.cpp, aligned to script) -> AI images
-> background (gameplay clip or procedural) -> music + SFX -> props -> Remotion render
-> FFmpeg loudness/faststart -> output/<date>/<slug>.mp4 (+ .srt, caption .txt, previews)
"""
from __future__ import annotations

import argparse
import datetime as dt
import difflib
import glob
import hashlib
import json
import os
import random
import re
import shutil
import subprocess
import sys
import time
import wave
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "pipeline"))
import audio_synth  # noqa: E402
import providers  # noqa: E402

CFG = json.loads((ROOT / "pipeline" / "config.json").read_text(encoding="utf-8"))
FPS = 30


def log(msg: str) -> None:
    print(f"[slop {time.strftime('%H:%M:%S')}] {msg}", flush=True)


def load_env() -> None:
    env = ROOT / ".env"
    if env.exists():
        for line in env.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1)
                if v.strip():
                    os.environ.setdefault(k.strip(), v.strip().strip('"'))


def find_bin(name: str) -> str:
    cfg = CFG.get(name)
    if cfg and cfg != "auto":
        p = Path(cfg)
        p = p if p.is_absolute() else ROOT / p
        if p.exists():
            return str(p)
    w = shutil.which(name)
    if w:
        return w
    pk = os.path.expandvars(r"%LOCALAPPDATA%\Microsoft\WinGet\Packages")
    for pat in (rf"{pk}\Gyan.FFmpeg*\*\bin\{name}.exe", rf"{pk}\*\{name}.exe", rf"{pk}\*\*\bin\{name}.exe"):
        hits = glob.glob(pat)
        if hits:
            return hits[0]
    raise SystemExit(f"cannot find {name}; run `python pipeline/slop.py doctor`")


def run(cmd: list, **kw) -> subprocess.CompletedProcess:
    r = subprocess.run([str(c) for c in cmd], capture_output=True, text=True, encoding="utf-8", errors="replace", **kw)
    if r.returncode != 0:
        raise RuntimeError(f"command failed ({r.returncode}): {' '.join(map(str, cmd))[:300]}\n{r.stderr[-2500:]}\n{r.stdout[-1500:]}")
    return r


def ffmpeg(*args) -> None:
    run([find_bin("ffmpeg"), "-y", "-hide_banner", "-loglevel", "error", *args])


def probe(path: Path) -> dict:
    r = run([find_bin("ffprobe"), "-v", "error", "-show_format", "-show_streams", "-of", "json", path])
    return json.loads(r.stdout)


def duration(path: Path) -> float:
    return float(probe(path)["format"]["duration"])


def slugify(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")[:60] or "video"


def norm(s: str) -> str:
    return re.sub(r"[^a-z0-9]", "", s.lower())


# ------------------------------------------------------------------ STEP 1: voiceover
def read_wav(p: Path):
    import numpy as np

    with wave.open(str(p)) as w:
        x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype("float32") / 32768
        return x, w.getframerate()


def step_voice(spec: dict, proj: Path) -> tuple[Path, list[tuple[float, float]], float]:
    import numpy as np

    vdir = proj / "audio"
    vdir.mkdir(parents=True, exist_ok=True)
    provider = spec.get("ttsProvider", CFG["tts_provider"])
    voice = spec.get("voice", CFG["default_voice"])
    rate = spec.get("rate", CFG["default_rate"])
    pitch = spec.get("pitch", "+0Hz")
    gap = float(spec.get("gap", 0.1))
    sr = 48000
    pieces, times, t = [], [], 0.06
    pieces.append(np.zeros(int(sr * 0.06), dtype="float32"))
    for i, seg in enumerate(spec["segments"]):
        mp3 = vdir / f"seg_{i:02d}.mp3"
        wav = vdir / f"seg_{i:02d}.wav"
        if not mp3.exists():
            providers.tts(seg["text"], mp3, provider, seg.get("voice", voice), seg.get("rate", rate), pitch)
        # trim leading/trailing silence so cuts stay tight
        ffmpeg("-i", mp3, "-af", "silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse",
               "-ar", sr, "-ac", 1, wav)
        x, _ = read_wav(wav)
        pieces.append(x)
        d = len(x) / sr
        times.append((t, t + d))
        t += d
        g = float(seg.get("pauseAfter", gap))
        pieces.append(np.zeros(int(sr * g), dtype="float32"))
        t += g
    tail = 0.7
    pieces.append(np.zeros(int(sr * tail), dtype="float32"))
    full = np.concatenate(pieces)
    out = vdir / "narration.wav"
    with wave.open(str(out), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes((np.clip(full, -1, 1) * 32767).astype("int16").tobytes())
    total = len(full) / sr
    log(f"voiceover: {len(times)} segments, {total:.1f}s ({provider}:{voice} {rate})")
    return out, times, total


# ------------------------------------------------------------------ STEP 2: word timing
def whisper_words(narr: Path, proj: Path) -> list[tuple[str, float, float]]:
    wav16 = proj / "audio" / "narration16k.wav"
    ffmpeg("-i", narr, "-ar", 16000, "-ac", 1, wav16)
    base = proj / "audio" / "whisper"
    cli = find_bin("whisper_cli")
    model = ROOT / CFG["whisper_model"]
    args = [cli, "-m", model, "-f", wav16, "-ml", 1, "-sow", "-oj", "-of", base, "-np", "-t", os.cpu_count() or 4]
    try:
        run(args + ["-dtw", CFG.get("whisper_dtw", "base.en")])
    except RuntimeError:
        run(args)
    data = json.loads(Path(str(base) + ".json").read_text(encoding="utf-8", errors="replace"))
    out = []
    for item in data.get("transcription", []):
        txt = item.get("text", "").strip()
        if norm(txt):
            out.append((norm(txt), item["offsets"]["from"] / 1000, item["offsets"]["to"] / 1000))
    return out


def step_words(spec: dict, proj: Path, narr: Path, times: list) -> tuple[list[dict], str]:
    toks = []  # (display, norm, seg)
    for i, seg in enumerate(spec["segments"]):
        for tok in seg["text"].split():
            toks.append([tok, norm(tok), i, None, None])
    source = "whisper"
    try:
        ww = whisper_words(narr, proj)
    except Exception as e:
        log(f"whisper failed ({str(e)[:120]}), using proportional timing")
        ww, source = [], "proportional"
    if ww:
        sm = difflib.SequenceMatcher(None, [t[1] for t in toks], [w[0] for w in ww], autojunk=False)
        for tag, i1, i2, j1, j2 in sm.get_opcodes():
            if tag == "equal" or (tag == "replace" and i2 - i1 == j2 - j1):
                for k in range(i2 - i1):
                    s, e = ww[j1 + k][1], ww[j1 + k][2]
                    a, b = times[toks[i1 + k][2]]
                    if a - 0.35 <= s <= b + 0.35:
                        toks[i1 + k][3], toks[i1 + k][4] = max(s, a), min(max(e, s + 0.05), b + 0.1)
        matched = sum(1 for t in toks if t[3] is not None)
        log(f"whisper aligned {matched}/{len(toks)} words")
    # interpolate gaps per segment
    for si, (a, b) in enumerate(times):
        idx = [k for k, t in enumerate(toks) if t[2] == si]
        k = 0
        while k < len(idx):
            if toks[idx[k]][3] is not None:
                k += 1
                continue
            j = k
            while j < len(idx) and toks[idx[j]][3] is None:
                j += 1
            left = toks[idx[k - 1]][4] if k > 0 else a
            right = toks[idx[j]][3] if j < len(idx) else b
            if right <= left:
                right = left + 0.15 * (j - k)
            weights = [len(toks[idx[m]][0]) + 2 for m in range(k, j)]
            tot = sum(weights)
            cur = left
            for m, wgt in zip(range(k, j), weights):
                d = (right - left) * wgt / tot
                toks[idx[m]][3], toks[idx[m]][4] = cur, cur + d
                cur += d
            k = j
    # enforce monotonic times
    words = []
    for i, t in enumerate(toks):
        s = t[3] if not words else max(t[3], words[-1]["start"] + 0.04)
        words.append({"text": t[0], "start": round(s, 3), "end": round(max(t[4], s + 0.08), 3), "seg": t[2]})
    for i in range(len(words) - 1):
        words[i]["end"] = round(min(words[i]["end"], words[i + 1]["start"]) if words[i + 1]["seg"] == words[i]["seg"] else words[i]["end"], 3)
    # emphasis
    for w in words:
        seg = spec["segments"][w["seg"]]
        emph = {norm(e) for e in seg.get("emphasis", [])} | {norm(e) for e in spec.get("emphasis", [])}
        raw = re.sub(r"[^\w]", "", w["text"])
        w["hl"] = bool(norm(w["text"]) in emph or re.search(r"\d", raw) or (len(raw) > 1 and raw.isupper()))
    return words, source


# ------------------------------------------------------------------ STEP 3: visuals
def postprocess_image(src: Path, dst: Path, w: int, h: int, watermark: bool) -> None:
    from PIL import Image, ImageEnhance, ImageFilter

    im = Image.open(src).convert("RGB")
    if watermark:  # pollinations free-tier badge sits in the bottom-right strip
        im = im.crop((0, 0, im.width, int(im.height * 0.93)))
    scale = max(w / im.width, h / im.height)
    im = im.resize((max(w, round(im.width * scale)), max(h, round(im.height * scale))), Image.LANCZOS)
    left, top = (im.width - w) // 2, (im.height - h) // 2
    im = im.crop((left, top, left + w, top + h))
    im = ImageEnhance.Color(im).enhance(1.15)
    im = ImageEnhance.Contrast(im).enhance(1.06)
    im = im.filter(ImageFilter.UnsharpMask(radius=2, percent=70, threshold=2))
    im.save(dst, quality=93)


def fallback_card(dst: Path, w: int, h: int, text: str, seed: int) -> None:
    from PIL import Image, ImageDraw

    rnd = random.Random(seed)
    c1 = tuple(rnd.randint(40, 255) for _ in range(3))
    c2 = tuple(rnd.randint(0, 120) for _ in range(3))
    im = Image.new("RGB", (w, h))
    d = ImageDraw.Draw(im)
    for y in range(h):
        f = y / h
        d.line([(0, y), (w, y)], fill=tuple(int(c1[i] * (1 - f) + c2[i] * f) for i in range(3)))
    im.save(dst, quality=90)


def step_images(spec: dict, proj: Path, layout: str) -> tuple[list[str | None], list[str]]:
    if layout in ("bgOnly", "anim"):
        return [None] * len(spec["segments"]), []
    w, h = (1080, 960) if layout == "split" else (1080, 1920)
    provider = spec.get("imageProvider", CFG["image_provider"])
    style = spec.get("imageStyle", "")
    idir = proj / "images"
    idir.mkdir(exist_ok=True)
    out, warnings = [], []
    for i, seg in enumerate(spec["segments"]):
        if seg.get("video"):
            src = Path(seg["video"])
            dst = idir / f"clip_{i:02d}.mp4"
            if src.exists():
                ffmpeg("-i", src, "-an", "-vf", f"scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h},fps={FPS}", "-c:v", "libx264", "-crf", 18, dst)
                out.append(f"images/{dst.name}")
                continue
        prompt = seg.get("image")
        if not prompt:
            out.append(None)
            continue
        full = f"{prompt}, {style}".strip(", ")
        seed = int(hashlib.md5(full.encode()).hexdigest()[:6], 16)
        raw = idir / f"raw_{i:02d}.img"
        dst = idir / f"scene_{i:02d}.jpg"
        if seg.get("videoPrompt") and spec.get("videoProvider"):
            try:
                clip = idir / f"gen_{i:02d}.mp4"
                providers.video_clip(seg["videoPrompt"], clip, spec["videoProvider"])
                dst_v = idir / f"clip_{i:02d}.mp4"
                ffmpeg("-i", clip, "-an", "-vf", f"scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h},fps={FPS}", "-c:v", "libx264", "-crf", 18, dst_v)
                out.append(f"images/{dst_v.name}")
                continue
            except Exception as e:
                warnings.append(f"scene {i}: video gen failed ({e}); using image")
        if not dst.exists():
            try:
                meta = providers.image(full, raw, provider, w, int(h / 0.93), seed)
                postprocess_image(raw, dst, w, h, meta.get("watermark", False))
                log(f"image {i + 1}/{len(spec['segments'])} ok ({provider})")
            except Exception as e:
                warnings.append(f"scene {i}: image generation failed ({e}); used gradient fallback")
                log(warnings[-1])
                fallback_card(dst, w, h, prompt, seed)
        out.append(f"images/{dst.name}")
    return out, warnings


BG_FALLBACK = {"minecraft": "parkour", "parkour": "parkour", "subway": "hyperspace", "gameplay": "parkour",
               "satisfying": "satisfying", "scary": "spooky", "misc": "liquid"}


def step_background(spec: dict, proj: Path, total: float, layout: str) -> tuple[dict, list[str]]:
    bg = spec.get("background", {"type": "procedural", "style": "parkour"})
    if layout == "full" and not bg:
        return {"type": "procedural", "style": "liquid"}, []
    if bg.get("type") != "video":
        return {"type": "procedural", "style": bg.get("style", "parkour")}, []
    w, h = (1080, 960) if layout == "split" else (1080, 1920)
    files = [Path(bg["file"])] if bg.get("file") else sorted((ROOT / "assets" / "backgrounds" / bg.get("category", "gameplay")).glob("*.mp4"))
    files = [f for f in files if f.exists()]
    if not files:
        style = BG_FALLBACK.get(bg.get("category", ""), "parkour")
        msg = f"no background clips in assets/backgrounds/{bg.get('category')} -> procedural '{style}' (add clips with fetch-bg)"
        log(msg)
        return {"type": "procedural", "style": style}, [msg]
    src = random.Random(spec.get("slug", "")).choice(files)
    src_d = duration(src)
    start = random.Random(spec.get("title", "")).uniform(0, max(0, src_d - total - 1)) if src_d > total + 2 else 0
    dst = proj / "bg.mp4"
    ffmpeg("-stream_loop", -1, "-ss", f"{start:.2f}", "-i", src, "-t", f"{total:.2f}", "-an",
           "-vf", f"scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h},fps={FPS}", "-c:v", "libx264", "-crf", 18, "-preset", "veryfast", dst)
    log(f"background: {src.name} @ {start:.0f}s")
    return {"type": "video", "src": "bg.mp4"}, []


def step_music(spec: dict, proj: Path, total: float) -> dict | None:
    mood = spec.get("music", "hype")
    if not mood or mood == "none":
        return None
    user = sorted(p for ext in ("mp3", "wav", "m4a") for p in (ROOT / "assets" / "music" / mood).glob(f"*.{ext}"))
    src = random.Random(spec.get("slug", "")).choice(user) if user else ROOT / "assets" / "music" / "_generated" / f"{mood}.wav"
    if not src.exists():
        audio_synth.build_bank(ROOT / "assets")
        src = ROOT / "assets" / "music" / "_generated" / f"{mood}.wav"
    if not src.exists():
        src = ROOT / "assets" / "music" / "_generated" / "hype.wav"
    dst = proj / "audio" / "music.wav"
    ffmpeg("-stream_loop", -1, "-i", src, "-t", f"{total:.2f}", "-af", f"afade=t=in:d=0.3,afade=t=out:st={max(0, total - 1.5):.2f}:d=1.5", "-ar", 48000, dst)
    return {"src": "audio/music.wav", "volume": float(spec.get("musicVolume", 0.13))}


# ------------------------------------------------------------------ STEP 4: edit decisions
MOTIONS = ["zoomIn", "panLeft", "zoomOut", "panRight", "rotateZoom", "shakeZoom"]
TRANSITIONS = ["punch", "whip", "flash", "glitch", "whip", "punch"]


def step_edit(spec: dict, proj: Path, words: list, times: list, images: list, layout: str):
    rnd = random.Random(spec.get("slug", "x"))
    sfx_dir = proj / "sfx"
    sfx_dir.mkdir(exist_ok=True)
    used = set()

    def S(name: str, at: float, vol: float):
        src = ROOT / "assets" / "sfx" / f"{name}.wav"
        if not src.exists():
            audio_synth.build_bank(ROOT / "assets")
        if not src.exists():
            log(f"unknown sfx '{name}', skipping")
            return
        if name not in used:
            shutil.copy(src, sfx_dir / src.name)
            used.add(name)
        sfx.append({"src": f"sfx/{name}.wav", "at": round(max(0, at), 3), "volume": vol})

    scenes, sfx, stickers, punches = [], [], [], []
    vis_top = layout == "split"
    spots = [(76, 22), (24, 24), (78, 36), (22, 38)] if vis_top else [(76, 22), (24, 26), (78, 82), (22, 84)]
    if spec.get("hookBoom", True):
        S("boom", 0.0, 0.5)
        punches.append({"at": 0.05, "strength": 0.1, "shake": True})
    for i, seg in enumerate(spec["segments"]):
        a, b = times[i]
        end = times[i + 1][0] if i + 1 < len(times) else b + 0.7
        start = 0.0 if i == 0 else a
        scenes.append({
            "start": round(start, 3), "end": round(end, 3), "image": images[i] if images[i] and not images[i].endswith(".mp4") else None,
            "video": images[i] if images[i] and images[i].endswith(".mp4") else None,
            "motion": seg.get("motion") or MOTIONS[(i + rnd.randint(0, 5)) % len(MOTIONS)],
            "transition": seg.get("transition") or ("punch" if i == 0 else rnd.choice(TRANSITIONS)),
            "hud": seg.get("hud"),
            "anim": seg.get("anim"),
        })
        cues = seg.get("sfx")
        cues = [cues] if isinstance(cues, str) else (cues or [])
        if i > 0 and not cues and layout != "bgOnly":
            S("whoosh", a - 0.12, 0.4)
        for c in cues:
            S(c, a - audio_synth.RISER_LEN if c == "riser" else a, 0.55 if c != "boom" else 0.5)
            if c in ("boom", "bass_drop"):
                punches.append({"at": a, "strength": 0.12, "shake": True})
        seg_words = [w for w in words if w["seg"] == i]
        hl = [w for w in seg_words if w["hl"]]
        if seg.get("sticker"):
            at = hl[0]["start"] if hl else a + 0.2
            x, y = spots[i % len(spots)]
            stickers.append({"at": round(at, 3), "dur": round(min(1.5, max(0.6, b - at)), 3), "text": seg["sticker"], "kind": "emoji", "x": x, "y": y, "rot": rnd.uniform(-14, 14)})
        if seg.get("meme"):
            stickers.append({"at": round(a + 0.1, 3), "dur": round(min(1.6, max(0.7, b - a)), 3), "text": seg["meme"], "kind": "meme", "x": 50, "y": 15 if vis_top else 20, "rot": rnd.uniform(-6, 6)})
            S("bass_drop" if seg.get("memeSfx") == "boom" else "pop", a + 0.1, 0.45)
    last_pop = -9
    for w in words:
        if w["hl"] and w["start"] - last_pop > 0.45:
            S("pop", w["start"], 0.3)
            punches.append({"at": w["start"], "strength": 0.05})
            last_pop = w["start"]
    if spec.get("outroSfx", "ding"):
        S(spec.get("outroSfx", "ding"), times[-1][1] - 0.05, 0.45)
    return scenes, sfx, stickers, punches


# ------------------------------------------------------------------ STEP 5: render + export
def render(proj: Path, props_path: Path, out: Path) -> None:
    rdir = ROOT / CFG["remotion_dir"]
    cli = rdir / "node_modules" / "@remotion" / "cli" / "remotion-cli.js"
    cmd = ["node", cli, "render", "src/index.ts", "SlopVideo", out, f"--props={props_path}", f"--public-dir={proj}",
           "--codec=h264", "--crf=12", "--pixel-format=yuv420p", "--audio-codec=aac", "--audio-bitrate=320k",
           "--x264-preset=medium", "--log=warn"]
    if CFG.get("concurrency"):
        cmd.append(f"--concurrency={CFG['concurrency']}")
    t0 = time.time()
    p = subprocess.Popen([str(c) for c in cmd], cwd=rdir, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding="utf-8", errors="replace")
    tail = []
    for line in p.stdout:
        tail = (tail + [line.rstrip()])[-40:]
    if p.wait() != 0:
        raise RuntimeError("remotion render failed:\n" + "\n".join(tail))
    log(f"remotion render done in {time.time() - t0:.0f}s")


def srt_time(s: float) -> str:
    ms = int(round(s * 1000))
    return f"{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}"


def write_srt(words: list, path: Path) -> None:
    lines, chunk, n = [], [], 1
    for i, w in enumerate(words):
        chunk.append(w)
        if len(chunk) >= 6 or re.search(r"[.!?]$", w["text"]) or i == len(words) - 1:
            lines += [str(n), f"{srt_time(chunk[0]['start'])} --> {srt_time(chunk[-1]['end'])}", " ".join(c["text"] for c in chunk), ""]
            chunk, n = [], n + 1
    path.write_text("\n".join(lines), encoding="utf-8")


def finalize(render_mp4: Path, final: Path) -> dict:
    final.parent.mkdir(parents=True, exist_ok=True)
    # re-encode video: Remotion's JPEG frames come out full-range (yuvj420p); platforms expect limited-range yuv420p bt709
    ffmpeg("-i", render_mp4, "-map", "0:v:0", "-map", "0:a:0", "-vf", "scale=out_range=tv:out_color_matrix=bt709,format=yuv420p",
           "-c:v", "libx264", "-profile:v", "high", "-preset", "medium", "-crf", CFG.get("crf", 17), "-r", FPS,
           "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv",
           "-af", "loudnorm=I=-14:TP=-1.5:LRA=11",
           "-c:a", "aac", "-b:a", "192k", "-ar", 48000, "-movflags", "+faststart", final)
    info = probe(final)
    v = next(s for s in info["streams"] if s["codec_type"] == "video")
    a = next(s for s in info["streams"] if s["codec_type"] == "audio")
    return {"file": str(final), "resolution": f"{v['width']}x{v['height']}", "video": f"{v['codec_name']} {v.get('profile')} {v.get('pix_fmt')}",
            "fps": v.get("r_frame_rate"), "audio": f"{a['codec_name']} {a.get('sample_rate')}Hz", "duration": round(float(info["format"]["duration"]), 2),
            "size_mb": round(int(info["format"]["size"]) / 1e6, 1)}


def make(spec_path: Path) -> dict:
    spec = json.loads(spec_path.read_text(encoding="utf-8"))
    spec.setdefault("slug", slugify(spec.get("title", spec_path.stem)))
    layout = spec.get("layout", "split")
    stamp = dt.datetime.now().strftime("%Y%m%d-%H%M%S")
    proj = ROOT / CFG["projects_dir"] / f"{stamp}-{spec['slug']}"
    if spec.get("resume"):
        prev = sorted((ROOT / CFG["projects_dir"]).glob(f"*-{spec['slug']}"))
        proj = prev[-1] if prev else proj
    proj.mkdir(parents=True, exist_ok=True)
    shutil.copy(spec_path, proj / "spec.json")
    log(f"project {proj.name} | layout={layout}")
    warnings: list[str] = []

    narr, times, total = step_voice(spec, proj)
    words, timing_src = step_words(spec, proj, narr, times)
    images, w1 = step_images(spec, proj, layout)
    bg, w2 = step_background(spec, proj, total, layout)
    music = step_music(spec, proj, total)
    scenes, sfx, stickers, punches = step_edit(spec, proj, words, times, images, layout)
    warnings += w1 + w2

    hook = spec.get("hookCard")
    if hook:
        hook = dict(hook)
        hook.setdefault("until", round(times[0][1] + 0.1, 2))
    theme = {"font": "Anton", "highlight": "#FFE600", "accent": "#FF2D55", "captionColor": "#FFFFFF"} | spec.get("theme", {})
    props = {
        "durationSec": round(total, 3), "layout": layout, "background": bg, "narration": "audio/narration.wav",
        "narrationVolume": 1.0, "music": music, "sfx": sfx, "words": [{k: w[k] for k in ("text", "start", "end", "hl")} for w in words],
        "scenes": scenes, "stickers": stickers, "punches": punches, "hookCard": hook, "theme": theme,
        "captionWordsPerPage": int(spec.get("wordsPerCaption", 3)), "captionStyle": spec.get("captionStyle", "pop"),
        "progressBar": bool(spec.get("progressBar", True)),
        "hud": spec.get("hud"),
    }
    props_path = proj / "props.json"
    props_path.write_text(json.dumps(props, indent=1), encoding="utf-8")

    rendered = proj / "render.mp4"
    render(proj, props_path, rendered)
    final = ROOT / CFG["output_dir"] / dt.date.today().isoformat() / f"{spec['slug']}.mp4"
    report = finalize(rendered, final)
    write_srt(words, final.with_suffix(".srt"))
    cap = [spec.get("title", ""), "", spec.get("caption", ""), "", " ".join(spec.get("hashtags", []))]
    if spec.get("aiDisclosure", True):
        cap += ["", "[Upload note] Turn on the platform's 'AI-generated content' label (TikTok / Instagram / YouTube require it for realistic AI visuals)."]
    final.with_suffix(".txt").write_text("\n".join(cap).strip() + "\n", encoding="utf-8")
    prev_dir = proj / "previews"
    prev_dir.mkdir(exist_ok=True)
    for k, f in enumerate((0.04, 0.3, 0.6, 0.9)):
        ffmpeg("-ss", f"{report['duration'] * f:.2f}", "-i", final, "-frames:v", 1, "-q:v", 3, prev_dir / f"preview_{k}.jpg")
    report |= {"project": str(proj), "timing": timing_src, "warnings": warnings, "words": len(words), "scenes": len(scenes)}
    (proj / "report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    log(f"DONE -> {final}")
    return report


# ------------------------------------------------------------------ utilities
def fetch_bg(url: str, category: str, section: str | None) -> None:
    dest = ROOT / "assets" / "backgrounds" / category
    dest.mkdir(parents=True, exist_ok=True)
    tmp = ROOT / "projects" / "_downloads"
    tmp.mkdir(parents=True, exist_ok=True)
    cmd = [find_bin("yt-dlp"), "-f", "bv*[height<=1080][ext=mp4]/bv*[height<=1080]/b", "--no-playlist",
           "--ffmpeg-location", str(Path(find_bin("ffmpeg")).parent), "-o", str(tmp / "%(id)s.%(ext)s"), "--print", "after_move:filepath"]
    try:
        cmd += ["--js-runtimes", f"deno:{find_bin('deno')}"]
    except SystemExit:
        pass
    if section:
        a, b = section.split("-")
        cmd += ["--download-sections", f"*{a}-{b}"]
    r = run(cmd + [url])
    src = Path(r.stdout.strip().splitlines()[-1])
    out = dest / f"{src.stem}.mp4"
    ffmpeg("-i", src, "-an", "-vf", "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30", "-c:v", "libx264", "-crf", 20, "-preset", "veryfast", out)
    src.unlink(missing_ok=True)
    print(f"saved {out}  ({duration(out):.0f}s). Only use footage you own or that is licensed for reuse.")


def doctor() -> int:
    ok = True
    checks = []
    for name in ("ffmpeg", "ffprobe", "yt-dlp", "whisper_cli"):
        try:
            checks.append((name, find_bin(name)))
        except SystemExit:
            checks.append((name, "MISSING")); ok = False
    model = ROOT / CFG["whisper_model"]
    checks.append(("whisper model", str(model) if model.exists() else "MISSING"))
    rem = ROOT / CFG["remotion_dir"] / "node_modules" / "remotion"
    checks.append(("remotion", "ok" if rem.exists() else "MISSING (cd remotion && npm i)"))
    try:
        import edge_tts  # noqa: F401
        checks.append(("edge-tts", "ok"))
    except ImportError:
        checks.append(("edge-tts", "MISSING (pip install edge-tts)")); ok = False
    for k in ("ELEVENLABS_API_KEY", "OPENAI_API_KEY", "FAL_KEY", "POLLINATIONS_TOKEN"):
        checks.append((k, "set" if os.environ.get(k) else "not set (optional, paid)"))
    for k, v in checks:
        print(f"  {k:<20} {v}")
    return 0 if ok else 1


def main() -> None:
    load_env()
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    m = sub.add_parser("make"); m.add_argument("specs", nargs="+")
    f = sub.add_parser("fetch-bg"); f.add_argument("url"); f.add_argument("--category", default="gameplay"); f.add_argument("--section", help="seconds, e.g. 60-300")
    a = sub.add_parser("assets"); a.add_argument("--force", action="store_true")
    sub.add_parser("doctor")
    args = ap.parse_args()
    if args.cmd == "doctor":
        raise SystemExit(doctor())
    if args.cmd == "assets":
        audio_synth.build_bank(ROOT / "assets", force=args.force); print("assets ok"); return
    if args.cmd == "fetch-bg":
        fetch_bg(args.url, args.category, args.section); return
    results = []
    for s in args.specs:
        try:
            results.append(make(Path(s)))
        except Exception as e:
            log(f"FAILED {s}: {e}")
            results.append({"spec": s, "error": str(e)[:2000]})
    print(json.dumps(results, indent=2))
    if any("error" in r for r in results):
        raise SystemExit(1)


if __name__ == "__main__":
    main()
