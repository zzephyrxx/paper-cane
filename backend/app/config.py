from __future__ import annotations

import json
import os
import shutil
import subprocess
import time
from pathlib import Path

from .models import AppSettings

REPO_ROOT = Path(__file__).resolve().parents[2]
PAPERS_DIR = REPO_ROOT / "papers"
PROJECTS_DIR = PAPERS_DIR / "projects"
SETTINGS_FILE = PAPERS_DIR / "_settings.json"
DEMO_ASSETS_DIR = REPO_ROOT / "backend" / "demo_assets"
FRONTEND_DIST_DIR = REPO_ROOT / "frontend" / "dist"
STANDALONE_DIST_DIR = REPO_ROOT / "frontend" / "dist-standalone"

EDGE_VOICES = [
    {"id": "zh-CN-YunxiNeural", "name": "云希 · 沉稳男声（中文）", "lang": "zh"},
    {"id": "zh-CN-XiaoxiaoNeural", "name": "晓晓 · 自然女声（中文）", "lang": "zh"},
    {"id": "zh-CN-YunjianNeural", "name": "云健 · 播客解说（中文）", "lang": "zh"},
    {"id": "zh-CN-XiaoyiNeural", "name": "晓伊 · 清晰女声（中文）", "lang": "zh"},
    {"id": "zh-CN-YunyangNeural", "name": "云扬 · 新闻播音（中文）", "lang": "zh"},
    {"id": "en-US-AndrewNeural", "name": "Andrew · Warm Editorial (EN)", "lang": "en"},
    {"id": "en-US-AriaNeural", "name": "Aria · Crisp Narrator (EN)", "lang": "en"},
    {"id": "en-GB-RyanNeural", "name": "Ryan · Academic British (EN)", "lang": "en"},
]


def ensure_dirs() -> None:
    PROJECTS_DIR.mkdir(parents=True, exist_ok=True)


def detect_chrome() -> str | None:
    env_chrome = os.environ.get("CHROME")
    if env_chrome and Path(env_chrome).exists():
        return env_chrome
    candidates = [
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        "/Applications/Chromium.app/Contents/MacOS/Chromium",
        shutil.which("google-chrome"),
        shutil.which("chromium"),
        shutil.which("chromium-browser"),
    ]
    for c in candidates:
        if c and Path(c).exists():
            return str(c)
    return None


def detect_cli_binary(name: str) -> str | None:
    found = shutil.which(name)
    if found:
        return found
    extra = [
        Path.home() / ".local" / "bin" / name,
        Path("/opt/homebrew/bin") / name,
        Path("/usr/local/bin") / name,
    ]
    for p in extra:
        if p.exists() and os.access(p, os.X_OK):
            return str(p)
    return None


_CLI_MODELS_CACHE: dict[str, tuple[float, list[dict[str, str]]]] = {}

CURATED_CLI_MODELS: dict[str, list[dict[str, str]]] = {
    "agy": [
        {"id": "gemini-4-neon-high", "name": "Gemini 4 Neon (High)"},
        {"id": "gemini-4-neon-xhigh", "name": "Gemini 4 Neon (XHigh)"},
        {"id": "claude-opus-5-5-high", "name": "Claude Opus 5.5 (High)"},
        {"id": "claude-sonnet-5-5-high", "name": "Claude Sonnet 5.5 (High)"},
        {"id": "gemini-4-carbon-high", "name": "Gemini 4 Carbon (High)"},
    ],
    "claude": [
        {"id": "opus", "name": "Claude Opus (最新旗舰)"},
        {"id": "sonnet", "name": "Claude Sonnet (均衡高速)"},
        {"id": "haiku", "name": "Claude Haiku (极速)"},
        {"id": "claude-opus-4-6", "name": "claude-opus-4-6"},
        {"id": "claude-sonnet-4-6", "name": "claude-sonnet-4-6"},
    ],
    "codex": [
        {"id": "gpt-5.4", "name": "GPT-5.4 (旗舰)"},
        {"id": "gpt-5-codex", "name": "GPT-5 Codex"},
        {"id": "o3", "name": "o3 (深度推理)"},
        {"id": "o4-mini", "name": "o4-mini (快速推理)"},
        {"id": "gpt-4.1", "name": "GPT-4.1"},
    ],
}


def list_cli_models(tool: str, force_refresh: bool = False) -> list[dict[str, str]]:
    now = time.time()
    cached = _CLI_MODELS_CACHE.get(tool)
    if cached and not force_refresh and (now - cached[0]) < 300:
        return cached[1]

    if tool == "agy":
        binary = detect_cli_binary("agy")
        if binary:
            try:
                res = subprocess.run(
                    [binary, "models"],
                    capture_output=True,
                    text=True,
                    timeout=10,
                )
                parsed: list[dict[str, str]] = []
                for line in res.stdout.splitlines():
                    line = line.strip()
                    if not line or line.lower().startswith("fetching"):
                        continue
                    if "\t" in line:
                        mid, label = line.split("\t", 1)
                        parsed.append({"id": mid.strip(), "name": label.strip()})
                    else:
                        parts = line.split(None, 1)
                        if parts:
                            parsed.append({"id": parts[0], "name": parts[1] if len(parts) > 1 else parts[0]})
                if parsed:
                    _CLI_MODELS_CACHE[tool] = (now, parsed)
                    return parsed
            except Exception:
                pass

    models = list(CURATED_CLI_MODELS.get(tool, []))
    _CLI_MODELS_CACHE[tool] = (now, models)
    return models


def detect_environment() -> dict:
    agy_path = detect_cli_binary("agy")
    claude_path = detect_cli_binary("claude")
    codex_path = detect_cli_binary("codex")
    ffmpeg_path = shutil.which("ffmpeg")
    chrome_path = detect_chrome()
    return {
        "cli": {
            "agy": {"available": bool(agy_path), "path": agy_path},
            "claude": {"available": bool(claude_path), "path": claude_path},
            "codex": {"available": bool(codex_path), "path": codex_path},
        },
        "ffmpeg": {"available": bool(ffmpeg_path), "path": ffmpeg_path},
        "chrome": {"available": bool(chrome_path), "path": chrome_path},
        "voices": EDGE_VOICES,
    }


def load_settings() -> AppSettings:
    ensure_dirs()
    if SETTINGS_FILE.exists():
        try:
            raw = json.loads(SETTINGS_FILE.read_text(encoding="utf-8"))
            return AppSettings.model_validate(raw)
        except Exception:
            pass
    env = detect_environment()
    settings = AppSettings()
    if env["cli"]["agy"]["available"]:
        settings.aiMode = "cli"
        settings.cliTool = "agy"
    elif env["cli"]["claude"]["available"]:
        settings.aiMode = "cli"
        settings.cliTool = "claude"
    elif env["cli"]["codex"]["available"]:
        settings.aiMode = "cli"
        settings.cliTool = "codex"
    else:
        settings.aiMode = "api"
    save_settings(settings)
    return settings


def save_settings(settings: AppSettings) -> AppSettings:
    ensure_dirs()
    SETTINGS_FILE.write_text(
        settings.model_dump_json(indent=2),
        encoding="utf-8",
    )
    return settings
