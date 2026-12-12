# Contributing to paper-cane

Thank you for your interest in **paper-cane**! The project is currently in **active alpha development**, and bug reports, new CS visualization primitives, themes, CLI adapters, and documentation improvements are very welcome.

## Development Setup

### Prerequisites
- **Python 3.12+** (recommended: [`uv`](https://docs.astral.sh/uv/))
- **Node.js 20+** and **npm**
- Optional for MP4 export: **Google Chrome / Chromium** and **FFmpeg**

### Quick Start (Dev Mode)

```bash
git clone https://github.com/zzephyrxx/paper-cane.git
cd paper-cane

# Backend environment
python3 -m venv backend/.venv
backend/.venv/bin/pip install -r backend/requirements.txt

# Frontend dependencies
cd frontend && npm ci && cd ..

# Start backend + frontend hot-reload dev server
./start.sh --dev
```

For production-style local runs (FastAPI serving the built frontend bundle on `http://127.0.0.1:18765`):

```bash
cd frontend && npm run build && cd ..
./start.sh
```

## Core Architecture Rules

Before opening a PR, please keep these invariants from [AGENTS.md](AGENTS.md) in mind:

1. **Animations must be pure functions of time `t`**:
   - Never drive visual state from `Date.now()`, `performance.now()`, unseeded `Math.random()`, `setInterval`, or unbounded `requestAnimationFrame` loops.
   - Deterministic pure-time rendering guarantees accurate scrubbing, playback speeds, standalone HTML playback, and headless Chrome MP4 frame capture.
2. **Preserve open-source attribution**:
   - Keep the ending credit (`paper-cane` / `zzephyrxx/paper-cane`), player footer link, and `<meta name="generator">` intact.
   - Keep upstream VividPaper attribution strictly in `LICENSE` and `NOTICE`.
3. **Do not commit local user papers or build caches**:
   - `papers/`, `backend/.venv/`, `frontend/node_modules/`, `frontend/dist/`, and `frontend/dist-standalone/` must remain untracked.
4. **Factual fidelity in demos**:
   - Paper numbers and figures in sample projects must come from the source paper, with explicit citations on original figures and clear labels on illustrative values.

## Verification Checklist

Run these checks before submitting a pull request:

```bash
# 1. Frontend TypeScript + production & standalone bundle build
cd frontend && npm run build

# 2. Backend syntax & import check
cd .. && backend/.venv/bin/python -m compileall backend/app
PYTHONPATH=. backend/.venv/bin/python -c "from backend.app.main import app; print('FastAPI app loaded:', app.title)"
```

## Submitting Changes

1. Fork the repository and create a feature branch from `main` (e.g. `feat/transformer-rope-viz` or `fix/pdf-crop-dpi`).
2. Keep commits focused and follow [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`, `refactor:`, `chore:`).
3. Open a Pull Request describing the motivation, screenshots/GIFs for UI or animation changes, and how you tested it.
