from __future__ import annotations

import asyncio
import base64
import json
import mimetypes
import re
import socket
import subprocess
import tempfile
from pathlib import Path

import httpx
import websockets

from ..config import STANDALONE_DIST_DIR, detect_chrome
from ..storage import load_figures_manifest, load_film, project_dir
from .sfx import render_sfx_wav

ASPECT_DIMENSIONS: dict[str, tuple[int, int]] = {
    "16:9": (1920, 1080),
    "3:4": (1080, 1440),
    "9:16": (1080, 1920),
}


def _safe_slug(name: str) -> str:
    slug = re.sub(r"[^a-zA-Z0-9\u4e00-\u9fff_-]+", "-", name).strip("-")
    return (slug[:48] or "paper-cane-film")


def _file_to_data_uri(path: Path) -> str:
    mime, _ = mimetypes.guess_type(str(path))
    mime = mime or "application/octet-stream"
    b64 = base64.b64encode(path.read_bytes()).decode("ascii")
    return f"data:{mime};base64,{b64}"


def _load_standalone_assets() -> tuple[str, str]:
    js_path = STANDALONE_DIST_DIR / "standalone.js"
    css_path = STANDALONE_DIST_DIR / "standalone.css"
    if not js_path.exists():
        raise FileNotFoundError(
            "未找到独立播放器构建产物 frontend/dist-standalone/standalone.js，请先运行前端构建（npm run build）。"
        )
    js = js_path.read_text(encoding="utf-8")
    css = css_path.read_text(encoding="utf-8") if css_path.exists() else ""
    # Escape closing script tags inside embedded JS safely
    js = js.replace("</script>", "<\\/script>")
    return css, js


def build_standalone_html(project_id: str) -> Path:
    film = load_film(project_id)
    if film is None:
        raise FileNotFoundError("项目尚未生成动画脚本")

    pdir = project_dir(project_id)
    figures_manifest = load_figures_manifest(project_id)
    figures_map: dict[str, str] = {}
    for fig in figures_manifest:
        fpath = pdir / "figures" / fig.filename
        if fpath.exists():
            figures_map[fig.id] = _file_to_data_uri(fpath)

    audio_map: dict[str, str] = {}
    voice_dir = pdir / "voice"
    for scene in film.scenes:
        for beat in scene.beats:
            if beat.audioFile:
                apath = voice_dir / beat.audioFile
                if apath.exists():
                    audio_map[beat.audioFile] = _file_to_data_uri(apath)

    css, js = _load_standalone_assets()
    bundle = {
        "film": film.model_dump(),
        "figures": figures_map,
        "audio": audio_map,
    }
    bundle_json = json.dumps(bundle, ensure_ascii=False).replace("</script>", "<\\/script>")
    title_escaped = (film.meta.title or "paper-cane").replace("<", "&lt;").replace(">", "&gt;")

    html_doc = f"""<!doctype html>
<html lang="{film.settings.language}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title_escaped} · paper-cane</title>
<meta name="generator" content="paper-cane · https://github.com/zzephyrxx/paper-cane">
<style>{css}</style>
</head>
<body>
<div id="root"></div>
<script>window.__PAPER_CANE_BUNDLE__ = {bundle_json};</script>
<script>{js}</script>
</body>
</html>
"""
    export_dir = pdir / "exports"
    export_dir.mkdir(parents=True, exist_ok=True)
    out_path = export_dir / f"{_safe_slug(film.meta.shortTitle or project_id)}.html"
    out_path.write_text(html_doc, encoding="utf-8")
    return out_path


def _free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


async def _cdp_call(ws, msg_id: int, method: str, params: dict | None = None) -> dict:
    await ws.send(json.dumps({"id": msg_id, "method": method, "params": params or {}}))
    while True:
        raw = await ws.recv()
        data = json.loads(raw)
        if data.get("id") == msg_id:
            if "error" in data:
                raise RuntimeError(f"Chrome CDP 错误 ({method}): {data['error']}")
            return data.get("result", {})


async def export_mp4_video(project_id: str, fps: int = 30, on_progress=None) -> Path:
    chrome_bin = detect_chrome()
    if not chrome_bin:
        raise RuntimeError("未检测到本机 Chrome/Chromium，无法渲染导出 MP4。")

    film = load_film(project_id)
    if film is None:
        raise FileNotFoundError("项目尚未生成动画脚本")

    html_path = build_standalone_html(project_id)
    width, height = ASPECT_DIMENSIONS.get(film.settings.aspectRatio, (1920, 1080))
    pdir = project_dir(project_id)
    export_dir = pdir / "exports"
    export_dir.mkdir(parents=True, exist_ok=True)
    slug = _safe_slug(film.meta.shortTitle or project_id)
    final_mp4 = export_dir / f"{slug}.mp4"

    port = _free_port()
    with tempfile.TemporaryDirectory(prefix="paper-cane-mp4-") as tmp_dir:
        tmp = Path(tmp_dir)
        raw_video = tmp / "video_silent.mp4"
        user_data_dir = tmp / "chrome-profile"

        chrome_proc = subprocess.Popen(
            [
                chrome_bin,
                "--headless=new",
                "--disable-gpu",
                "--no-sandbox",
                "--disable-dev-shm-usage",
                "--hide-scrollbars",
                "--allow-file-access-from-files",
                f"--remote-debugging-port={port}",
                f"--user-data-dir={user_data_dir}",
                f"--window-size={width},{height}",
                "about:blank",
            ],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )

        try:
            # Wait for DevTools HTTP endpoint
            ws_url = None
            async with httpx.AsyncClient(trust_env=False) as client:
                for _ in range(50):
                    try:
                        r = await client.get(f"http://127.0.0.1:{port}/json/list", timeout=1.0)
                        pages = r.json()
                        page = next((p for p in pages if p.get("type") == "page"), None)
                        if page and page.get("webSocketDebuggerUrl"):
                            ws_url = page["webSocketDebuggerUrl"]
                            break
                    except Exception:
                        pass
                    await asyncio.sleep(0.15)
            if not ws_url:
                raise RuntimeError("无头 Chrome 启动超时，请重试。")

            async with websockets.connect(ws_url, max_size=64 * 1024 * 1024, proxy=None) as ws:
                mid = 1

                async def call(method: str, params: dict | None = None) -> dict:
                    nonlocal mid
                    mid += 1
                    return await _cdp_call(ws, mid, method, params)

                await call("Page.enable")
                await call("Runtime.enable")
                await call(
                    "Emulation.setDeviceMetricsOverride",
                    {
                        "width": width,
                        "height": height,
                        "deviceScaleFactor": 1,
                        "mobile": False,
                    },
                )

                target_url = html_path.as_uri() + "?render=1"
                await call("Page.navigate", {"url": target_url})

                # Wait until standalone renderer mounts and registers seek API
                ready = False
                for _ in range(80):
                    res = await call(
                        "Runtime.evaluate",
                        {"expression": "Boolean(window.__PAPER_CANE_READY__)", "returnByValue": True},
                    )
                    if res.get("result", {}).get("value") is True:
                        ready = True
                        break
                    await asyncio.sleep(0.15)
                if not ready:
                    raise RuntimeError("渲染页面加载超时")

                meta_eval = await call(
                    "Runtime.evaluate",
                    {
                        "expression": "JSON.stringify({ totalSec: window.__PAPER_CANE_TOTAL_SEC__ || 10, audioTracks: window.__PAPER_CANE_AUDIO_TRACKS__ || [], sfxEvents: window.__PAPER_CANE_SFX_EVENTS__ || [] })",
                        "returnByValue": True,
                    },
                )
                render_meta = json.loads(meta_eval["result"]["value"])
                total_sec = max(1.0, float(render_meta["totalSec"]))
                audio_tracks = render_meta["audioTracks"]
                sfx_events = render_meta.get("sfxEvents") or []
                total_frames = max(1, int(round(total_sec * fps)))

                ffmpeg_cmd = [
                    "ffmpeg",
                    "-y",
                    "-f",
                    "image2pipe",
                    "-vcodec",
                    "png",
                    "-r",
                    str(fps),
                    "-i",
                    "pipe:0",
                    "-c:v",
                    "libx264",
                    "-pix_fmt",
                    "yuv420p",
                    "-preset",
                    "medium",
                    "-crf",
                    "18",
                    "-movflags",
                    "+faststart",
                    str(raw_video),
                ]
                ff_proc = subprocess.Popen(
                    ffmpeg_cmd,
                    stdin=subprocess.PIPE,
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.PIPE,
                )

                assert ff_proc.stdin is not None
                for frame_idx in range(total_frames):
                    t = frame_idx / fps
                    await call(
                        "Runtime.evaluate",
                        {
                            "expression": f"new Promise(r => {{ window.__PAPER_CANE_SEEK__({t:.4f}); requestAnimationFrame(() => requestAnimationFrame(r)); }})",
                            "awaitPromise": True,
                        },
                    )
                    shot = await call(
                        "Page.captureScreenshot",
                        {"format": "png", "fromSurface": True, "optimizeForSpeed": True},
                    )
                    png_bytes = base64.b64decode(shot["data"])
                    ff_proc.stdin.write(png_bytes)
                    if on_progress and (frame_idx % 10 == 0 or frame_idx == total_frames - 1):
                        on_progress(frame_idx + 1, total_frames)

                ff_proc.stdin.close()
                ff_stderr = ff_proc.stderr.read().decode("utf-8", errors="ignore") if ff_proc.stderr else ""
                if ff_proc.wait() != 0:
                    raise RuntimeError(f"FFmpeg 视频编码失败：{ff_stderr[-600:]}")
        finally:
            chrome_proc.terminate()
            try:
                chrome_proc.wait(timeout=5)
            except Exception:
                chrome_proc.kill()

        # Mux voice audio tracks + optional procedural SFX track
        voice_dir = pdir / "voice"
        valid_tracks = [
            tr for tr in audio_tracks if tr.get("audioFile") and (voice_dir / tr["audioFile"]).exists()
        ]
        sfx_wav: Path | None = None
        if film.settings.sfxEnabled and sfx_events:
            sfx_wav = render_sfx_wav(sfx_events, total_sec, tmp / "sfx.wav")

        if valid_tracks or sfx_wav:
            mux_cmd = ["ffmpeg", "-y", "-i", str(raw_video)]
            filter_parts = []
            mix_labels = []
            in_idx = 1
            for tr in valid_tracks:
                mux_cmd.extend(["-i", str(voice_dir / tr["audioFile"])])
                delay_ms = max(0, int(round(float(tr["startSec"]) * 1000)))
                lbl = f"a{in_idx}"
                filter_parts.append(f"[{in_idx}:a]adelay={delay_ms}|{delay_ms},volume=1.0[{lbl}]")
                mix_labels.append(f"[{lbl}]")
                in_idx += 1
            if sfx_wav and sfx_wav.exists():
                mux_cmd.extend(["-i", str(sfx_wav)])
                lbl = f"a{in_idx}"
                filter_parts.append(f"[{in_idx}:a]volume=0.65[{lbl}]")
                mix_labels.append(f"[{lbl}]")
                in_idx += 1
            filter_parts.append(
                f"{''.join(mix_labels)}amix=inputs={len(mix_labels)}:duration=longest:normalize=0[aout]"
            )
            mux_cmd.extend(
                [
                    "-filter_complex",
                    ";".join(filter_parts),
                    "-map",
                    "0:v",
                    "-map",
                    "[aout]",
                    "-c:v",
                    "copy",
                    "-c:a",
                    "aac",
                    "-b:a",
                    "192k",
                    "-shortest",
                    "-movflags",
                    "+faststart",
                    str(final_mp4),
                ]
            )
            res = subprocess.run(mux_cmd, capture_output=True, text=True)
            if res.returncode != 0:
                raise RuntimeError(f"FFmpeg 音画合成失败：{res.stderr[-600:]}")
        else:
            final_mp4.write_bytes(raw_video.read_bytes())

    return final_mp4
