from __future__ import annotations

import asyncio
import json
from pathlib import Path

from fastapi import BackgroundTasks, FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles

from .config import (
    FRONTEND_DIST_DIR,
    detect_environment,
    ensure_dirs,
    list_cli_models,
    load_settings,
    save_settings,
)
from .models import (
    AppSettings,
    AspectRatioId,
    CreateFromArxivRequest,
    CropFigureRequest,
    FilmSettings,
    LanguageId,
    LengthPresetId,
    NarrationStyleId,
    ProjectRecord,
    RegenerateSceneRequest,
    TestAiRequest,
    ThemeId,
    TtsProviderId,
    UpdateFilmSettingsRequest,
    UpdateSceneRequest,
)
from .services.ai_director import (
    generate_film_from_paper,
    regenerate_single_scene,
    test_ai_connection,
)
from .services.exporter import build_standalone_html, export_mp4_video
from .services.paper import (
    crop_custom_figure,
    fetch_arxiv_metadata,
    ingest_pdf_bytes,
    load_paper_context,
    parse_arxiv_id,
)
from .services.tts import synthesize_beats_for_scenes
from .storage import (
    delete_project,
    estimate_film_duration,
    event_bus,
    list_projects,
    load_figures_manifest,
    load_film,
    load_project_record,
    new_project_id,
    now_iso,
    project_dir,
    save_film,
    save_project_record,
)

app = FastAPI(title="paper-cane Studio API", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def _on_startup() -> None:
    ensure_dirs()
    list_projects()


def _emit(project_id: str, stage: str, progress: int, message: str, status: str = "processing", error: str | None = None) -> None:
    rec = load_project_record(project_id)
    if rec:
        rec.stage = stage
        rec.progress = progress
        rec.status = status  # type: ignore[assignment]
        rec.error = error
        save_project_record(rec)
    event_bus.publish(
        project_id,
        {"stage": stage, "progress": progress, "message": message, "status": status, "error": error},
    )


async def _run_generation_pipeline(
    project_id: str,
    pdf_bytes: bytes | None,
    arxiv_id: str | None,
    initial_meta: dict,
    film_settings: FilmSettings,
    custom_instructions: str | None = None,
) -> None:
    app_settings = load_settings()
    try:
        meta = dict(initial_meta)
        if arxiv_id and pdf_bytes is None:
            _emit(project_id, "fetching", 12, f"正在从 arXiv 拉取论文 {arxiv_id} 元信息与 PDF…")
            meta = await asyncio.to_thread(fetch_arxiv_metadata, arxiv_id)
            from .services.paper import _http_get

            pdf_bytes = await asyncio.to_thread(_http_get, meta["pdf_url"])

        assert pdf_bytes is not None
        _emit(project_id, "parsing", 28, "正在解析论文全文、渲染页面并智能提取原图…")
        meta, figures = await asyncio.to_thread(ingest_pdf_bytes, project_id, pdf_bytes, meta)

        rec = load_project_record(project_id)
        if rec:
            rec.title = meta.get("title") or rec.title
            rec.shortTitle = (meta.get("title") or rec.shortTitle)[:32]
            rec.authors = list(meta.get("authors") or [])[:8]
            rec.venue = meta.get("venue")
            rec.year = meta.get("year")
            rec.pageCount = int(meta.get("pages") or 0)
            rec.coverFigure = figures[0].filename if figures else None
            save_project_record(rec)

        _emit(
            project_id,
            "directing",
            52,
            f"已提取 {rec.pageCount if rec else 0} 页正文与 {len(figures)} 张原图，AI 导演正在编排分镜与动效…",
        )
        context = await asyncio.to_thread(load_paper_context, project_id)
        film = await generate_film_from_paper(
            project_id=project_id,
            context=context,
            film_settings=film_settings,
            app_settings=app_settings,
            custom_instructions=custom_instructions,
        )
        save_film(project_id, film)

        if film_settings.ttsProvider != "mute":
            _emit(project_id, "voicing", 78, "分镜已就绪，正在合成同步旁白配音并校准每幕时长…")

            def _voice_cb(done: int, total: int, snippet: str) -> None:
                pct = 78 + int(18 * (done / max(total, 1)))
                _emit(project_id, "voicing", pct, f"合成配音 ({done}/{total})：{snippet}")

            film = await synthesize_beats_for_scenes(
                project_id=project_id,
                film=film,
                app_settings=app_settings,
                on_progress=_voice_cb,
            )
            save_film(project_id, film)

        _emit(project_id, "ready", 100, "动画制作完成！可以直接播放或微调。", status="ready")
    except Exception as exc:
        _emit(project_id, "error", 100, f"生成中断：{exc}", status="error", error=str(exc))


# ---------- Environment & Settings ----------


@app.get("/api/health")
def health() -> dict:
    return {"ok": True, "service": "paper-cane-studio", "version": "2.0.0"}


@app.get("/api/environment")
def get_environment() -> dict:
    return detect_environment()


@app.get("/api/cli/models")
async def get_cli_models(tool: str = "agy", refresh: bool = False) -> dict:
    models = await asyncio.to_thread(list_cli_models, tool, refresh)
    return {"tool": tool, "models": models}


@app.get("/api/settings", response_model=AppSettings)
def get_settings() -> AppSettings:
    return load_settings()


@app.put("/api/settings", response_model=AppSettings)
def update_settings(payload: AppSettings) -> AppSettings:
    return save_settings(payload)


@app.post("/api/settings/test-ai")
async def api_test_ai(payload: TestAiRequest) -> dict:
    cfg = payload.settings or load_settings()
    try:
        return await test_ai_connection(cfg)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


# ---------- Projects CRUD & Creation ----------


@app.get("/api/projects", response_model=list[ProjectRecord])
def api_list_projects() -> list[ProjectRecord]:
    return list_projects()


@app.post("/api/projects/upload", response_model=ProjectRecord)
async def api_upload_pdf(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    theme: ThemeId = Form("cinema-obsidian"),
    aspectRatio: AspectRatioId = Form("16:9"),
    language: LanguageId = Form("zh"),
    lengthPreset: LengthPresetId = Form("standard"),
    narrationStyle: NarrationStyleId = Form("3b1b"),
    ttsProvider: TtsProviderId = Form("edge"),
    sfxEnabled: bool = Form(True),
    voice: str = Form(""),
    customInstructions: str = Form(""),
) -> ProjectRecord:
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="请上传 .pdf 格式的论文文件")
    pdf_bytes = await file.read()
    if len(pdf_bytes) < 1000:
        raise HTTPException(status_code=400, detail="上传的 PDF 文件为空或已损坏")

    stem = Path(file.filename).stem
    pid = new_project_id(stem)
    app_settings = load_settings()
    chosen_voice = voice or (app_settings.edgeVoiceZh if language == "zh" else app_settings.edgeVoiceEn)
    film_settings = FilmSettings(
        theme=theme,
        aspectRatio=aspectRatio,
        language=language,
        lengthPreset=lengthPreset,
        narrationStyle=narrationStyle,
        ttsProvider=ttsProvider,
        voice=chosen_voice,
        voiceRate=app_settings.voiceRate,
        sfxEnabled=sfxEnabled,
    )
    rec = ProjectRecord(
        id=pid,
        title=stem,
        shortTitle=stem[:28],
        status="processing",
        stage="queued",
        progress=5,
        createdAt=now_iso(),
        updatedAt=now_iso(),
        theme=theme,
        aspectRatio=aspectRatio,
        language=language,
        lengthPreset=lengthPreset,
        narrationStyle=narrationStyle,
    )
    save_project_record(rec)
    background_tasks.add_task(
        _run_generation_pipeline,
        pid,
        pdf_bytes,
        None,
        {"title": stem},
        film_settings,
        customInstructions or None,
    )
    return rec


@app.post("/api/projects/arxiv", response_model=ProjectRecord)
async def api_create_from_arxiv(
    payload: CreateFromArxivRequest,
    background_tasks: BackgroundTasks,
) -> ProjectRecord:
    arxiv_id = parse_arxiv_id(payload.arxivInput)
    if not arxiv_id:
        raise HTTPException(status_code=400, detail="无法识别的 arXiv ID 或链接，例如 1706.03762 或 https://arxiv.org/abs/1706.03762")

    pid = new_project_id(f"arxiv-{arxiv_id.replace('.', '-')}")
    app_settings = load_settings()
    chosen_voice = payload.voice or (
        app_settings.edgeVoiceZh if payload.language == "zh" else app_settings.edgeVoiceEn
    )
    film_settings = FilmSettings(
        theme=payload.theme,
        aspectRatio=payload.aspectRatio,
        language=payload.language,
        lengthPreset=payload.lengthPreset,
        narrationStyle=payload.narrationStyle,
        ttsProvider=payload.ttsProvider,
        voice=chosen_voice,
        voiceRate=app_settings.voiceRate,
        sfxEnabled=payload.sfxEnabled,
    )
    rec = ProjectRecord(
        id=pid,
        title=f"arXiv:{arxiv_id}",
        shortTitle=f"arXiv:{arxiv_id}",
        arxivId=arxiv_id,
        status="processing",
        stage="queued",
        progress=5,
        createdAt=now_iso(),
        updatedAt=now_iso(),
        theme=payload.theme,
        aspectRatio=payload.aspectRatio,
        language=payload.language,
        lengthPreset=payload.lengthPreset,
        narrationStyle=payload.narrationStyle,
    )
    save_project_record(rec)
    background_tasks.add_task(
        _run_generation_pipeline,
        pid,
        None,
        arxiv_id,
        {"arxiv_id": arxiv_id, "title": f"arXiv:{arxiv_id}"},
        film_settings,
        payload.customInstructions,
    )
    return rec


@app.get("/api/projects/{project_id}")
def api_get_project(project_id: str) -> dict:
    rec = load_project_record(project_id)
    if not rec:
        raise HTTPException(status_code=404, detail="找不到该项目")
    film = load_film(project_id)
    figures = load_figures_manifest(project_id)
    has_pdf = (project_dir(project_id) / "source" / "paper.pdf").exists()
    pages_dir = project_dir(project_id) / "source" / "pages"
    page_count = len(list(pages_dir.glob("p*.png"))) if pages_dir.exists() else rec.pageCount
    return {
        "project": rec.model_dump(),
        "film": film.model_dump() if film else None,
        "figures": [f.model_dump() for f in figures],
        "hasPdf": has_pdf,
        "renderedPages": page_count,
        "events": event_bus.history(project_id),
    }


@app.delete("/api/projects/{project_id}")
def api_delete_project(project_id: str) -> dict:
    if not delete_project(project_id):
        raise HTTPException(status_code=404, detail="项目不存在")
    return {"ok": True}


@app.get("/api/projects/{project_id}/events")
async def api_project_events(project_id: str) -> StreamingResponse:
    async def stream():
        q = event_bus.subscribe(project_id)
        try:
            for past in event_bus.history(project_id):
                yield f"data: {json.dumps(past, ensure_ascii=False)}\n\n"
            while True:
                try:
                    ev = await asyncio.wait_for(q.get(), timeout=15.0)
                    yield f"data: {json.dumps(ev, ensure_ascii=False)}\n\n"
                except asyncio.TimeoutError:
                    yield ": keep-alive\n\n"
        finally:
            event_bus.unsubscribe(project_id, q)

    return StreamingResponse(stream(), media_type="text/event-stream")


# ---------- Lightweight Editing: Settings, Scenes, AI Remix, Voice, Figure Cropper ----------


@app.patch("/api/projects/{project_id}/settings")
async def api_update_film_settings(project_id: str, payload: UpdateFilmSettingsRequest) -> dict:
    film = load_film(project_id)
    if not film:
        raise HTTPException(status_code=404, detail="项目暂无动画数据")

    if payload.theme is not None:
        film.settings.theme = payload.theme
    if payload.aspectRatio is not None:
        film.settings.aspectRatio = payload.aspectRatio
    if payload.language is not None:
        film.settings.language = payload.language
    if payload.lengthPreset is not None:
        film.settings.lengthPreset = payload.lengthPreset
    if payload.narrationStyle is not None:
        film.settings.narrationStyle = payload.narrationStyle
    if payload.ttsProvider is not None:
        film.settings.ttsProvider = payload.ttsProvider
    if payload.voice is not None:
        film.settings.voice = payload.voice
    if payload.voiceRate is not None:
        film.settings.voiceRate = payload.voiceRate
    if payload.sfxEnabled is not None:
        film.settings.sfxEnabled = payload.sfxEnabled

    if payload.resynthesizeVoice:
        app_settings = load_settings()
        film = await synthesize_beats_for_scenes(project_id, film, app_settings)

    film = save_film(project_id, film)
    return {"film": film.model_dump(), "project": load_project_record(project_id).model_dump()}


@app.put("/api/projects/{project_id}/film")
def api_replace_film(project_id: str, payload: dict) -> dict:
    from .models import FilmSpec

    film = FilmSpec.model_validate(payload)
    film.id = project_id
    saved = save_film(project_id, film)
    return {"film": saved.model_dump(), "project": load_project_record(project_id).model_dump()}


@app.patch("/api/projects/{project_id}/scenes/{scene_id}")
async def api_update_scene(project_id: str, scene_id: str, payload: UpdateSceneRequest) -> dict:
    film = load_film(project_id)
    if not film:
        raise HTTPException(status_code=404, detail="项目暂无动画数据")
    target = next((s for s in film.scenes if s.id == scene_id), None)
    if not target:
        raise HTTPException(status_code=404, detail="找不到该分幕")

    if payload.chapter is not None:
        target.chapter = payload.chapter
    if payload.title is not None:
        target.title = payload.title
    if payload.subtitle is not None:
        target.subtitle = payload.subtitle
    if payload.type is not None and target.type != "outro-credits":
        target.type = payload.type
    if payload.transition is not None:
        target.transition = payload.transition
    if payload.beats is not None:
        target.beats = payload.beats
    if payload.data is not None:
        target.data = payload.data

    if payload.resynthesizeVoice:
        app_settings = load_settings()
        film = await synthesize_beats_for_scenes(project_id, film, app_settings, target_scene_ids={scene_id})

    saved = save_film(project_id, film)
    return {"film": saved.model_dump(), "project": load_project_record(project_id).model_dump()}


@app.post("/api/projects/{project_id}/scenes/{scene_id}/regenerate")
async def api_regenerate_scene(project_id: str, scene_id: str, payload: RegenerateSceneRequest) -> dict:
    film = load_film(project_id)
    if not film:
        raise HTTPException(status_code=404, detail="项目暂无动画数据")
    app_settings = load_settings()
    context = await asyncio.to_thread(load_paper_context, project_id)
    try:
        updated_scene = await regenerate_single_scene(
            film=film,
            scene_id=scene_id,
            instruction=payload.instruction,
            context=context,
            app_settings=app_settings,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    film.scenes = [updated_scene if s.id == scene_id else s for s in film.scenes]
    if payload.resynthesizeVoice:
        film = await synthesize_beats_for_scenes(project_id, film, app_settings, target_scene_ids={scene_id})

    saved = save_film(project_id, film)
    return {"scene": updated_scene.model_dump(), "film": saved.model_dump()}


@app.post("/api/projects/{project_id}/voice/synthesize")
async def api_synthesize_all_voice(project_id: str) -> dict:
    film = load_film(project_id)
    if not film:
        raise HTTPException(status_code=404, detail="项目暂无动画数据")
    app_settings = load_settings()
    film = await synthesize_beats_for_scenes(project_id, film, app_settings)
    saved = save_film(project_id, film)
    return {"film": saved.model_dump(), "project": load_project_record(project_id).model_dump()}


@app.post("/api/projects/{project_id}/figures/crop")
async def api_crop_figure(project_id: str, payload: CropFigureRequest) -> dict:
    try:
        asset = await asyncio.to_thread(
            crop_custom_figure,
            project_id,
            payload.page,
            payload.box,
            payload.label,
            payload.source,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    return {"figure": asset.model_dump(), "figures": [f.model_dump() for f in load_figures_manifest(project_id)]}


# ---------- Media Assets & Exports ----------


@app.get("/api/projects/{project_id}/figures/{filename}")
def api_get_figure(project_id: str, filename: str) -> FileResponse:
    path = project_dir(project_id) / "figures" / Path(filename).name
    if not path.exists():
        raise HTTPException(status_code=404, detail="图片不存在")
    return FileResponse(path)


@app.get("/api/projects/{project_id}/pages/{page_num}")
def api_get_page(project_id: str, page_num: int) -> FileResponse:
    path = project_dir(project_id) / "source" / "pages" / f"p{page_num:02d}.png"
    if not path.exists():
        raise HTTPException(status_code=404, detail="页面预览不存在")
    return FileResponse(path)


@app.get("/api/projects/{project_id}/voice/{filename}")
def api_get_voice(project_id: str, filename: str) -> FileResponse:
    path = project_dir(project_id) / "voice" / Path(filename).name
    if not path.exists():
        raise HTTPException(status_code=404, detail="音频不存在")
    return FileResponse(path, media_type="audio/mpeg")


@app.post("/api/projects/{project_id}/export/html")
async def api_export_html(project_id: str) -> FileResponse:
    try:
        out_path = await asyncio.to_thread(build_standalone_html, project_id)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    return FileResponse(
        out_path,
        media_type="text/html; charset=utf-8",
        filename=out_path.name,
    )


@app.post("/api/projects/{project_id}/export/mp4")
async def api_export_mp4(project_id: str) -> FileResponse:
    try:
        out_path = await export_mp4_video(project_id, fps=30)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    return FileResponse(
        out_path,
        media_type="video/mp4",
        filename=out_path.name,
    )


# ---------- Static Frontend SPA Serving (Production / One-command Launch) ----------


if FRONTEND_DIST_DIR.exists():
    assets_dir = FRONTEND_DIST_DIR / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str):
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="API endpoint not found")
        candidate = FRONTEND_DIST_DIR / full_path
        if full_path and candidate.is_file():
            return FileResponse(candidate)
        return FileResponse(FRONTEND_DIST_DIR / "index.html")
