#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

PORT="${PAPER_CANE_PORT:-18765}"
DEV_MODE="${1:-}"

# Auto-pick next free port if default port is already occupied
if [ -z "${PAPER_CANE_PORT:-}" ]; then
  while lsof -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1; do
    PORT=$((PORT + 1))
  done
fi

echo "▶ 启动 paper-cane Studio v2..."

# 1. Ensure Python backend virtualenv
if [ ! -x "$ROOT_DIR/backend/.venv/bin/python" ]; then
  echo "  • 初始化 Python 后端环境 (backend/.venv)..."
  if command -v uv >/dev/null 2>&1; then
    uv venv backend/.venv --python 3.12 || uv venv backend/.venv
    uv pip install --python backend/.venv/bin/python -r backend/requirements.txt
  else
    python3 -m venv backend/.venv
    backend/.venv/bin/pip install -r backend/requirements.txt
  fi
fi

# 2. Ensure Frontend dependencies & build
if [ ! -d "$ROOT_DIR/frontend/node_modules" ]; then
  echo "  • 安装前端依赖 (frontend/node_modules)..."
  (cd frontend && npm install)
fi

if [ "$DEV_MODE" = "--dev" ]; then
  if [ ! -f "$ROOT_DIR/frontend/dist-standalone/standalone.js" ]; then
    echo "  • 编译独立导出播放器..."
    (cd frontend && npm run build:standalone)
  fi
  echo "  • 开发模式：后端 http://127.0.0.1:${PORT} · 前端 http://127.0.0.1:5173"
  backend/.venv/bin/uvicorn backend.app.main:app --host 127.0.0.1 --port "$PORT" --reload &
  BACK_PID=$!
  trap 'kill $BACK_PID 2>/dev/null || true' EXIT
  (cd frontend && npm run dev -- --open)
  exit 0
fi

if [ ! -f "$ROOT_DIR/frontend/dist/index.html" ] || [ ! -f "$ROOT_DIR/frontend/dist-standalone/standalone.js" ] || [ "$DEV_MODE" = "--rebuild" ]; then
  echo "  • 构建工作台与独立导出播放器..."
  (cd frontend && npm run build)
fi

echo "  • 启动本地服务：http://127.0.0.1:${PORT}"

# Open browser once server is healthy
(
  for _ in $(seq 1 40); do
    if curl --noproxy 127.0.0.1,localhost -fsS "http://127.0.0.1:${PORT}/api/health" >/dev/null 2>&1; then
      if command -v open >/dev/null 2>&1; then
        open "http://127.0.0.1:${PORT}"
      elif command -v xdg-open >/dev/null 2>&1; then
        xdg-open "http://127.0.0.1:${PORT}"
      fi
      break
    fi
    sleep 0.25
  done
) &

exec backend/.venv/bin/uvicorn backend.app.main:app --host 127.0.0.1 --port "$PORT"
