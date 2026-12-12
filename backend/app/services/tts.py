from __future__ import annotations

import asyncio
import hashlib
import json
import re
from pathlib import Path

import httpx

from ..models import AppSettings, BeatSpec, FilmSpec, SceneSpec
from ..storage import project_dir


def estimate_speech_seconds(text: str) -> float:
    cjk = len(re.findall(r"[\u3400-\u9fff]", text))
    words = len(re.findall(r"[A-Za-z0-9._-]+", text))
    return round(max(2.6, 0.65 + 0.19 * cjk + 0.34 * words), 2)


def mp3_duration_seconds(data: bytes) -> float:
    """Measure exact MP3 duration by walking MPEG frame headers (no external binary required)."""
    br_table = {
        1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
        2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
    }
    sr_table = {
        3: [44100, 48000, 32000],
        2: [22050, 24000, 16000],
        0: [11025, 12000, 8000],
    }
    i, sec = 0, 0.0
    if data[:3] == b"ID3" and len(data) >= 10:
        i = 10 + (
            ((data[6] & 127) << 21)
            | ((data[7] & 127) << 14)
            | ((data[8] & 127) << 7)
            | (data[9] & 127)
        )
    while i + 4 <= len(data):
        if data[i] != 0xFF or (data[i + 1] & 0xE0) != 0xE0:
            i += 1
            continue
        ver = (data[i + 1] >> 3) & 3
        layer = (data[i + 1] >> 1) & 3
        bri = data[i + 2] >> 4
        sri = (data[i + 2] >> 2) & 3
        pad = (data[i + 2] >> 1) & 1
        if ver == 1 or layer != 1 or bri in (0, 15) or sri == 3:
            i += 1
            continue
        sr = sr_table[ver][sri]
        br = br_table[1 if ver == 3 else 2][bri] * 1000
        samples = 1152 if ver == 3 else 576
        sec += samples / sr
        frame_len = (144 if ver == 3 else 72) * br // sr + pad
        if frame_len <= 0:
            break
        i += frame_len
    return round(sec, 3)


def _clean_for_tts(text: str) -> str:
    s = text.strip()
    # Clean markdown / decorative bullets
    s = re.sub(r"[*_`#]", "", s)
    s = re.sub(r"\s+", " ", s)
    return s


async def _synthesize_edge(text: str, voice: str, rate: str) -> tuple[bytes, float]:
    import edge_tts

    audio = bytearray()
    speech_end = 0.0
    comm = edge_tts.Communicate(text, voice, rate=rate)
    async for chunk in comm.stream():
        if chunk["type"] == "audio":
            audio.extend(chunk["data"])
        elif chunk["type"] in ("SentenceBoundary", "WordBoundary"):
            speech_end = max(speech_end, (chunk["offset"] + chunk["duration"]) / 1e7)
    if not audio:
        raise RuntimeError("Edge TTS 未返回音频数据")
    raw = bytes(audio)
    dur = mp3_duration_seconds(raw)
    if dur <= 0.2 and speech_end > 0.2:
        dur = round(speech_end, 3)
    return raw, dur


async def _synthesize_openai(text: str, app_settings: AppSettings) -> tuple[bytes, float]:
    base = (app_settings.openaiTtsBaseUrl or app_settings.apiBaseUrl).rstrip("/")
    key = app_settings.openaiTtsApiKey or app_settings.apiKey
    if not key:
        raise RuntimeError("未配置 OpenAI 兼容 TTS API Key")
    async with httpx.AsyncClient(timeout=60) as client:
        resp = await client.post(
            f"{base}/audio/speech",
            headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
            json={
                "model": app_settings.openaiTtsModel or "tts-1",
                "voice": app_settings.openaiTtsVoice or "alloy",
                "input": text,
                "response_format": "mp3",
            },
        )
        resp.raise_for_status()
        raw = resp.content
    return raw, mp3_duration_seconds(raw)


async def synthesize_beats_for_scenes(
    project_id: str,
    film: FilmSpec,
    app_settings: AppSettings,
    target_scene_ids: set[str] | None = None,
    on_progress=None,
) -> FilmSpec:
    """Synthesize voice clips for all beats (or selected scenes), reusing cached clips by content hash."""
    provider = film.settings.ttsProvider
    voice_dir = project_dir(project_id) / "voice"
    voice_dir.mkdir(parents=True, exist_ok=True)
    manifest_path = voice_dir / "voice.json"
    cache: dict[str, dict] = {}
    if manifest_path.exists():
        try:
            cache = json.loads(manifest_path.read_text(encoding="utf-8"))
        except Exception:
            cache = {}

    if provider == "mute":
        for scene in film.scenes:
            if target_scene_ids and scene.id not in target_scene_ids:
                continue
            for beat in scene.beats:
                beat.audioFile = None
                beat.audioDuration = None
                beat.duration = estimate_speech_seconds(beat.say or beat.caption)
        return film

    voice = film.settings.voice or (
        app_settings.edgeVoiceZh if film.settings.language == "zh" else app_settings.edgeVoiceEn
    )
    rate = film.settings.voiceRate or app_settings.voiceRate or "+12%"
    engine_key = (
        f"edge:{voice}:{rate}"
        if provider == "edge"
        else f"openai:{app_settings.openaiTtsModel}:{app_settings.openaiTtsVoice}"
    )

    tasks: list[tuple[SceneSpec, BeatSpec, str, str]] = []
    for scene in film.scenes:
        if scene.type == "outro-credits":
            continue
        if target_scene_ids and scene.id not in target_scene_ids:
            continue
        for beat in scene.beats:
            spoken = _clean_for_tts(beat.say or beat.caption)
            if not spoken:
                continue
            h = hashlib.sha1(f"{engine_key}|{spoken}".encode("utf-8")).hexdigest()[:14]
            fname = f"{h}.mp3"
            tasks.append((scene, beat, spoken, fname))

    total = len(tasks)
    done_count = 0
    sem = asyncio.Semaphore(4)

    async def process_one(scene: SceneSpec, beat: BeatSpec, spoken: str, fname: str) -> None:
        nonlocal done_count
        fpath = voice_dir / fname
        if fname in cache and fpath.exists() and cache[fname].get("dur", 0) >= 0.4:
            dur = float(cache[fname]["dur"])
            beat.audioFile = fname
            beat.audioDuration = dur
            beat.duration = round(max(2.0, dur), 2)
            done_count += 1
            if on_progress:
                on_progress(done_count, total, spoken[:28])
            return

        async with sem:
            last_err: Exception | None = None
            for attempt in range(3):
                try:
                    if provider == "edge":
                        raw, dur = await _synthesize_edge(spoken, voice, rate)
                    else:
                        raw, dur = await _synthesize_openai(spoken, app_settings)
                    if dur < 0.3:
                        raise RuntimeError("生成的音频过短")
                    fpath.write_bytes(raw)
                    cache[fname] = {"file": fname, "dur": dur, "text": spoken, "engine": engine_key}
                    beat.audioFile = fname
                    beat.audioDuration = dur
                    beat.duration = round(max(2.0, dur), 2)
                    last_err = None
                    break
                except Exception as e:
                    last_err = e
                    await asyncio.sleep(1.5 * (attempt + 1))

            if last_err is not None:
                # Graceful fallback: keep beat readable without breaking entire pipeline
                beat.audioFile = None
                beat.audioDuration = None
                beat.duration = estimate_speech_seconds(spoken)

        done_count += 1
        if on_progress:
            on_progress(done_count, total, spoken[:28])

    if tasks:
        await asyncio.gather(*(process_one(sc, bt, sp, fn) for sc, bt, sp, fn in tasks))

    manifest_path.write_text(json.dumps(cache, ensure_ascii=False, indent=2), encoding="utf-8")
    return film
