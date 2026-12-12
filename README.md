<div align="center">

# paper-cane

**Turn computer science research papers into 3Blue1Brown-grade interactive animated explainers & 1080p videos.**

[![Live Demo](https://img.shields.io/badge/Live_Demo-zzephyrxx.github.io%2Fpaper--cane-1F4BF4?style=flat-square)](https://zzephyrxx.github.io/paper-cane/)
[![Status](https://img.shields.io/badge/Status-Active_Development_(Alpha)-F59E0B?style=flat-square)](#roadmap)
[![License: MIT](https://img.shields.io/badge/License-MIT-10B981?style=flat-square)](LICENSE)
[![CI](https://github.com/zzephyrxx/paper-cane/actions/workflows/ci.yml/badge.svg)](https://github.com/zzephyrxx/paper-cane/actions/workflows/ci.yml)
[![React + FastAPI](https://img.shields.io/badge/Stack-React_19_+_FastAPI_+_GSAP%2FD3%2FKaTeX-111827?style=flat-square)](#architecture)

**English** · [简体中文](README_ZH.md) · [Interactive Live Demo ↗](https://zzephyrxx.github.io/paper-cane/) · [Changelog](CHANGELOG.md)

</div>

> **Active Development Notice**: `paper-cane` is currently in active alpha development (`v0.2.0-alpha`). Scene primitives, AI director prompts, and studio UX are evolving rapidly. Feedback, issues, and PRs are warmly welcomed!

---

## Why paper-cane?

Reading dense CS papers shouldn't mean skimming flat walls of text or generic bullet-point slides. **paper-cane** is a local editorial workbench that lets you **drop a PDF or paste an arXiv link** and generate a rich, pure-function-of-time animated explainer tailored to that specific paper:

- **Code-First CS Visualization Engine (No Cookie-Cutter Slide Templates)**: Instead of forcing every paper into static bullet cards, AI directors author bespoke per-paper `custom-code` scientific scenes powered by bundled **GSAP 3**, **D3 v7**, **KaTeX**, **Rough.js**, and a HiDPI **Canvas 2D CS SDK** (vector fields, deterministic particle flows, waveforms, 3D isometric tensors, heatmaps, and geometric projections).
- **Zero-Clip Paper Figure Theater & Visual Focus Editor**: Auto-extracts high-DPI figures from your PDF (plus an interactive PDF page box-cropper up to 500 DPI), glides smoothly across sub-regions with mathematically centered Pan & Zoom + SVG cutout spotlight masks, and lets you drag focus boxes right in the sidebar.
- **Dual-Mode AI Director with Real CLI Model Discovery**:
  - **Local Coding Agent CLIs** (no extra API key needed): Supports **Antigravity CLI (`agy`)** with live model list discovery (`agy models`), **Claude Code (`claude`)**, and **OpenAI Codex (`codex`)**, with optional workspace read access (`--add-dir`) so the agent inspects full paper text, tables, and cropped figures directly.
  - **Direct LLM APIs**: OpenAI, Anthropic, Google Gemini, or any OpenAI-compatible endpoint (DeepSeek, local Ollama, proxies).
- **Adjustable Length & Vivid Narration Personas**: Choose between **Concise (~1.5m)**, **Standard Deep-Dive (~3.5m)**, and **Masterclass (~6m)** depths, paired with **3Blue1Brown Intuitive**, **Popular Science**, or **Top-Venue Oral** personas.
- **Bilingual TTS + Subtle Procedural SFX**: Built-in free **Edge TTS** (Chinese & English neural voices) and OpenAI-compatible TTS with incremental hash caching and exact duration sync, plus deterministic procedural UI motion SFX (toggleable).
- **Offline HTML & Fast 1080p MP4 Export**: Every frame is a pure function of time `t`. Export a self-contained single-file HTML (with `O` overview grid, `L` laser pointer, and `D` draw annotations) or a 1080p H.264 MP4 rendered via lossless Chrome CDP (`optimizeForSpeed`) + FFmpeg audio muxing.

---

## Visual Showcase

| Geometric Q·K Projection + Live KaTeX & Softmax | Multi-Head Particle Flow & 3D Isometric Tensors |
| :---: | :---: |
| ![Q·K Geometric Projection](docs/media/scene-qk-geo.png) | ![Multi-Head Particles](docs/media/scene-particles.png) |
| **Open-Canvas KaTeX Equation Stage** | **Editorial Light Upload Workbench** |
| ![KaTeX Equation Stage](docs/media/scene-katex.png) | ![Studio Upload Composer](docs/media/studio-home.png) |

> Try the zero-backend interactive demo right in your browser: **[https://zzephyrxx.github.io/paper-cane/](https://zzephyrxx.github.io/paper-cane/)**

---

## Quick Start

### Prerequisites
- **Python 3.10+** ([`uv`](https://docs.astral.sh/uv/) strongly recommended for instant isolated `.venv` setup)
- **Node.js 20+**
- **Google Chrome / Chromium** & **FFmpeg** (required for 1080p MP4 export)
- Either a local Coding Agent CLI (`agy`, `claude`, or `codex`) **or** an LLM API key

### One-Command Launch

```bash
git clone https://github.com/zzephyrxx/paper-cane.git
cd paper-cane
./start.sh
```

`start.sh` automatically sets up `backend/.venv`, builds the frontend & standalone export player, starts FastAPI on `http://127.0.0.1:18765` (auto-incrementing if the port is busy, or override via `PAPER_CANE_PORT=9000 ./start.sh`), and opens your browser.

For hot-reload development mode (Vite on `:5173` + Uvicorn `--reload`):

```bash
./start.sh --dev
```

---

## Architecture

```text
paper-cane/
├── start.sh                     # One-command local launcher (uv venv + Vite build + Uvicorn)
├── index.html                   # GitHub Pages showcase & live interactive demo landing page
├── demo/transformer.html        # Pre-built offline standalone interactive demo
├── backend/                     # Python FastAPI local studio server
│   ├── requirements.txt
│   ├── demo_assets/             # Starter Transformer figures (with citations)
│   └── app/
│       ├── main.py              # REST API, SSE pipeline stream, SPA static hosting
│       ├── config.py            # Local settings, live CLI model discovery (`agy models`)
│       ├── storage.py           # Local project store (papers/projects/, gitignored)
│       └── services/
│           ├── paper.py         # PyMuPDF PDF/arXiv ingestion, page rendering & high-DPI cropping
│           ├── ai_director.py   # Dual-mode Code-First AI Director (CLI + API) & single-scene remix
│           ├── tts.py           # Incremental Edge TTS / OpenAI TTS synthesis & timing alignment
│           ├── sfx.py           # Deterministic procedural NumPy UI motion SFX synthesizer
│           └── exporter.py      # Standalone HTML bundler + Chrome CDP & FFmpeg 1080p MP4 exporter
├── frontend/                    # React 19 + TypeScript + Vite + Tailwind CSS v4
│   └── src/
│       ├── engine/              # Pure-time declarative + bespoke code animation engine
│       │   ├── csKit.ts         # Bundled GSAP 3 + D3 v7 + KaTeX + Rough.js + Canvas 2D CS SDK
│       │   ├── motion.ts        # Deterministic spring/expo easing, transitions & seeded micro-shake
│       │   ├── themes.ts        # 4 borderless themes (Obsidian, Distill, Quantum, Monograph)
│       │   └── scenes/          # CustomCodeScene, CsVisualScenes, EditorialScenes, TechnicalScenes
│       ├── components/          # LibraryView, WorkbenchView, FocusRegionEditor, PdfCropperModal, SettingsModal
│       └── standalone/          # Zero-backend offline HTML player (with O/L/D presentation tools)
└── scripts/                     # Standalone CLI utilities (fetch_paper.py, crop.py, voice.py)
```

---

## Keyboard Shortcuts

| Key | Action |
| --- | --- |
| `Space` | Play / Pause |
| `←` / `→` | Seek −5s / +5s |
| `1` / `2` / `4` | Playback speed 1× / 2× / 4× |
| `M` | Mute / Unmute |
| `O` | Slide Overview Grid *(Standalone HTML)* |
| `L` | Laser Pointer *(Standalone HTML)* |
| `D` / `C` | Draw Annotation / Clear *(Standalone HTML)* |

---

## Roadmap

- [x] Local Editorial Light web studio with PDF upload & arXiv ingestion
- [x] Code-First `custom-code` scientific visualization sandbox (`GSAP` + `D3` + `KaTeX` + `Rough.js` + `Canvas 2D`)
- [x] Zero-clip paper figure Pan & Zoom camera rig + interactive PDF cropper + visual focus-box editor
- [x] Dual-mode AI director (`Antigravity agy` / `Claude` / `Codex` CLI + Direct APIs) with live model selector
- [x] Adjustable length presets (1.5m / 3.5m / 6m) & narration personas
- [x] Standalone HTML + fast lossless Chrome CDP & FFmpeg 1080p MP4 export with procedural SFX
- [ ] Multi-pass visual self-critique loop (headless screenshot check & auto-repair of generated `custom-code` scenes)
- [ ] Optional WebGL / Three.js 3D visual helper module in `kit`
- [ ] Multi-paper comparison mode & batch queue generation
- [ ] Export to editable presentation formats & speaker-notes PDF

---

## Contributing & License

Contributions are welcome! Please see [CONTRIBUTING.md](CONTRIBUTING.md) before opening a PR.

- Code is licensed under the **MIT License** ([LICENSE](LICENSE)).
- Originally derived from [VividPaper](https://github.com/ManagerZhang10/vividpaper) (MIT); upstream attribution is preserved in [NOTICE](NOTICE).
- Sample paper figures included for demonstration belong to their original authors and carry explicit on-screen citations.
