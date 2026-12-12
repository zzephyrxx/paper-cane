import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Eraser, Grid2X2, PenTool, Pointer, RotateCcw, X } from "lucide-react";
import "../index.css";
import { MorphPlayPauseIcon, MorphSoundIcon } from "../components/MorphIcons";
import { StageCanvas } from "../engine/StageCanvas";
import { compileTimeline, formatTimecode } from "../engine/timeline";
import { resolveTheme, STAGE_THEMES, THEME_ORDER } from "../engine/themes";
import { usePlayerEngine } from "../engine/usePlayerEngine";
import type { FilmSpec, ThemeId } from "../engine/types";

declare global {
  interface Window {
    __PAPER_CANE_BUNDLE__?: {
      film: FilmSpec;
      figures: Record<string, string>;
      audio: Record<string, string>;
    };
    __PAPER_CANE_READY__?: boolean;
    __PAPER_CANE_TOTAL_SEC__?: number;
    __PAPER_CANE_AUDIO_TRACKS__?: { startSec: number; endSec: number; audioFile: string }[];
    __PAPER_CANE_SFX_EVENTS__?: { id: string; t: number; kind: string; gain: number }[];
    __PAPER_CANE_SEEK__?: (t: number) => void;
  }
}

interface Stroke {
  points: [number, number][];
}

const StandaloneApp: React.FC = () => {
  const bundle = window.__PAPER_CANE_BUNDLE__;
  const isRenderMode = new URLSearchParams(window.location.search).get("render") === "1";

  const [themeOverride, setThemeOverride] = useState<ThemeId | null>(null);
  const [sfxOverride, setSfxOverride] = useState<boolean | null>(null);
  const [renderTime, setRenderTime] = useState(0);
  const [uiLang, setUiLang] = useState<"zh" | "en">(() => {
    const q = new URLSearchParams(window.location.search).get("lang");
    if (q === "en" || q === "zh") return q;
    return bundle?.film?.settings?.language === "en" ? "en" : "zh";
  });

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.data && e.data.type === "paper-cane-lang" && (e.data.lang === "en" || e.data.lang === "zh")) {
        setUiLang(e.data.lang);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  const isEn = uiLang === "en";

  // Lanshu-inspired live presentation tools: Overview (O), Laser (L), Draw (D)
  const [overviewOpen, setOverviewOpen] = useState(false);
  const [toolMode, setToolMode] = useState<"none" | "laser" | "draw">("none");
  const [laserPos, setLaserPos] = useState<{ x: number; y: number } | null>(null);
  const [strokesByScene, setStrokesByScene] = useState<Record<string, Stroke[]>>({});
  const drawingRef = useRef(false);
  const stageWrapRef = useRef<HTMLDivElement | null>(null);

  const film = useMemo<FilmSpec | null>(() => {
    if (!bundle?.film) return null;
    const baseTheme = resolveTheme(themeOverride || bundle.film.settings.theme).id;
    const baseSfx = sfxOverride !== null ? sfxOverride : (bundle.film.settings.sfxEnabled ?? true);
    return {
      ...bundle.film,
      settings: { ...bundle.film.settings, theme: baseTheme, sfxEnabled: baseSfx },
    };
  }, [bundle, themeOverride, sfxOverride]);

  const renderTimeline = useMemo(() => (film ? compileTimeline(film) : null), [film]);

  useEffect(() => {
    if (!isRenderMode || !renderTimeline) return;
    window.__PAPER_CANE_TOTAL_SEC__ = renderTimeline.totalSec;
    window.__PAPER_CANE_AUDIO_TRACKS__ = renderTimeline.audioTracks.map((a) => ({
      startSec: a.startSec,
      endSec: a.endSec,
      audioFile: a.audioFile,
    }));
    window.__PAPER_CANE_SFX_EVENTS__ = renderTimeline.sfxEvents;
    window.__PAPER_CANE_SEEK__ = (t: number) => setRenderTime(t);
    window.__PAPER_CANE_READY__ = true;
  }, [isRenderMode, renderTimeline]);

  const resolveFigureUrl = useCallback(
    (figureId: string) => bundle?.figures?.[figureId] || null,
    [bundle]
  );

  const resolveAudioUrl = useCallback(
    (audioFile: string) => bundle?.audio?.[audioFile] || null,
    [bundle]
  );

  const player = usePlayerEngine({
    film: isRenderMode ? null : film,
    resolveAudioUrl,
    enableKeyboard: !isRenderMode && !overviewOpen,
  });

  const activeSceneIdx = player.frame?.sceneIndex ?? 0;
  const activeSceneId = film?.scenes[activeSceneIdx]?.id || "s0";

  // Presentation tool hotkeys: O (overview), L (laser), D (draw), C (clear), Esc
  useEffect(() => {
    if (isRenderMode) return;
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === "o") {
        e.preventDefault();
        setOverviewOpen((v) => !v);
      } else if (k === "l") {
        e.preventDefault();
        setToolMode((m) => (m === "laser" ? "none" : "laser"));
      } else if (k === "d") {
        e.preventDefault();
        setToolMode((m) => (m === "draw" ? "none" : "draw"));
      } else if (k === "c") {
        setStrokesByScene((prev) => ({ ...prev, [activeSceneId]: [] }));
      } else if (e.key === "Escape") {
        setOverviewOpen(false);
        setToolMode("none");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isRenderMode, activeSceneId]);

  if (!film || !renderTimeline) {
    return (
      <div className="min-h-screen flex items-center justify-center text-neutral-500">
        未找到嵌入的论文动画数据。
      </div>
    );
  }

  if (isRenderMode) {
    return (
      <div style={{ margin: 0, padding: 0, overflow: "hidden" }}>
        <StageCanvas
          film={film}
          timeline={renderTimeline}
          currentTime={renderTime}
          resolveFigureUrl={resolveFigureUrl}
          exactFit
        />
      </div>
    );
  }

  const hasAudio = renderTimeline.audioTracks.length > 0;
  const currentStrokes = strokesByScene[activeSceneId] || [];

  const relStageCoords = (e: React.MouseEvent): [number, number] => {
    const r = stageWrapRef.current?.getBoundingClientRect();
    if (!r) return [0, 0];
    return [((e.clientX - r.left) / r.width) * 1000, ((e.clientY - r.top) / r.height) * 1000];
  };

  return (
    <div className="min-h-screen bg-[#F7F7F5] text-[#141413] flex flex-col">
      {/* Top Bar with 4 Academic Templates + Presentation Tools */}
      <header className="h-14 border-b border-[#E6E6E1] bg-white/95 backdrop-blur px-5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-2.5 h-2.5 rounded-sm bg-[#1F4BF4] shrink-0" />
          <span className="font-semibold text-sm tracking-tight shrink-0">
            {film.meta.brand || "paper-cane"}
          </span>
          <span className="text-[#D4D4CD]">/</span>
          <span className="text-sm font-medium text-[#575752] truncate">{film.meta.title}</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* 4 Academic Templates */}
          <div className="hidden md:flex items-center gap-1 bg-[#F7F7F5] border border-[#E6E6E1] p-0.5 rounded-xl">
            {THEME_ORDER.map((tid) => {
              const active = film.settings.theme === tid;
              return (
                <button
                  key={tid}
                  onClick={() => setThemeOverride(tid)}
                  className={`btn-tactile px-2.5 py-1 rounded-lg text-xs font-medium ${
                    active ? "bg-white text-[#141413] shadow-2xs" : "text-[#575752]"
                  }`}
                >
                  {STAGE_THEMES[tid].shortName}
                </button>
              );
            })}
          </div>

          {/* Lanshu-style Presentation Tools */}
          <div className="flex items-center gap-1 bg-[#F7F7F5] border border-[#E6E6E1] p-0.5 rounded-xl">
            <button
              type="button"
              onClick={() => setOverviewOpen(true)}
              title={isEn ? "Overview Grid (O)" : "缩略图总览 (O)"}
              className="btn-tactile px-2 py-1 rounded-lg text-xs font-medium text-[#575752] hover:text-[#141413] inline-flex items-center gap-1"
            >
              <Grid2X2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isEn ? "Grid" : "总览"}</span>
            </button>
            <button
              type="button"
              onClick={() => setToolMode((m) => (m === "laser" ? "none" : "laser"))}
              title={isEn ? "Laser Pointer (L)" : "激光笔 (L)"}
              className={`btn-tactile px-2 py-1 rounded-lg text-xs font-medium inline-flex items-center gap-1 ${
                toolMode === "laser"
                  ? "bg-rose-600 text-white"
                  : "text-[#575752] hover:text-[#141413]"
              }`}
            >
              <Pointer className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isEn ? "Laser" : "激光笔"}</span>
            </button>
            <button
              type="button"
              onClick={() => setToolMode((m) => (m === "draw" ? "none" : "draw"))}
              title={isEn ? "Draw Annotation (D), C to Clear" : "画笔批注 (D)，C 清空"}
              className={`btn-tactile px-2 py-1 rounded-lg text-xs font-medium inline-flex items-center gap-1 ${
                toolMode === "draw"
                  ? "bg-[#1F4BF4] text-white"
                  : "text-[#575752] hover:text-[#141413]"
              }`}
            >
              <PenTool className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isEn ? "Draw" : "批注"}</span>
            </button>
            {currentStrokes.length > 0 && (
              <button
                type="button"
                onClick={() => setStrokesByScene((prev) => ({ ...prev, [activeSceneId]: [] }))}
                title={isEn ? "Clear Annotations (C)" : "清空本页批注 (C)"}
                className="btn-tactile px-2 py-1 rounded-lg text-xs text-rose-600 hover:bg-rose-50 inline-flex items-center gap-1"
              >
                <Eraser className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 max-w-[1440px] w-full mx-auto px-6 py-5 grid grid-cols-1 lg:grid-cols-[1fr_276px] gap-6 items-start">
        <div className="flex flex-col gap-4">
          <div
            ref={stageWrapRef}
            onMouseMove={(e) => {
              if (toolMode === "laser") {
                const r = e.currentTarget.getBoundingClientRect();
                setLaserPos({ x: e.clientX - r.left, y: e.clientY - r.top });
              } else if (toolMode === "draw" && drawingRef.current) {
                const pt = relStageCoords(e);
                setStrokesByScene((prev) => {
                  const arr = [...(prev[activeSceneId] || [])];
                  if (arr.length > 0) {
                    const last = arr[arr.length - 1];
                    arr[arr.length - 1] = { points: [...last.points, pt] };
                  }
                  return { ...prev, [activeSceneId]: arr };
                });
              }
            }}
            onMouseLeave={() => {
              setLaserPos(null);
              drawingRef.current = false;
            }}
            onMouseDown={(e) => {
              if (toolMode !== "draw") return;
              e.preventDefault();
              drawingRef.current = true;
              const pt = relStageCoords(e);
              setStrokesByScene((prev) => ({
                ...prev,
                [activeSceneId]: [...(prev[activeSceneId] || []), { points: [pt] }],
              }));
            }}
            onMouseUp={() => {
              drawingRef.current = false;
            }}
            className={`w-full h-[65vh] min-h-[420px] bg-[#EFEFEC] rounded-2xl p-4 flex items-center justify-center relative overflow-hidden ${
              toolMode === "draw" ? "cursor-crosshair" : toolMode === "laser" ? "cursor-none" : ""
            }`}
          >
            <StageCanvas
              film={film}
              timeline={renderTimeline}
              currentTime={player.currentTime}
              resolveFigureUrl={resolveFigureUrl}
              onClickStage={toolMode === "none" ? player.togglePlay : undefined}
            />

            {/* Annotation Strokes Layer */}
            {currentStrokes.length > 0 && (
              <svg
                viewBox="0 0 1000 1000"
                preserveAspectRatio="none"
                className="absolute inset-0 w-full h-full pointer-events-none z-20"
              >
                {currentStrokes.map((st, idx) => (
                  <polyline
                    key={idx}
                    fill="none"
                    stroke="#E3221B"
                    strokeWidth="4.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity="0.88"
                    points={st.points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ")}
                  />
                ))}
              </svg>
            )}

            {/* Laser Pointer Dot */}
            {toolMode === "laser" && laserPos && (
              <div
                className="pointer-events-none absolute z-30 w-4 h-4 -ml-2 -mt-2 rounded-full bg-rose-600"
                style={{
                  left: laserPos.x,
                  top: laserPos.y,
                  boxShadow: "0 0 0 5px rgba(225,29,72,0.28), 0 0 18px rgba(225,29,72,0.75)",
                }}
              />
            )}
          </div>

          {/* Playback Control Bar */}
          <div className="bg-white border border-[#E6E6E1] rounded-2xl px-4 py-3 flex items-center gap-3 shadow-xs">
            <button
              onClick={player.togglePlay}
              className="btn-tactile w-10 h-10 rounded-xl bg-[#1F4BF4] text-white flex items-center justify-center hover:bg-[#163DD6]"
              aria-label={player.isPlaying ? "暂停" : "播放"}
            >
              <MorphPlayPauseIcon playing={player.isPlaying} className="w-4 h-4" />
            </button>

            <button
              onClick={() => player.seek(0)}
              className="btn-tactile w-9 h-9 rounded-xl border border-[#E6E6E1] text-[#575752] flex items-center justify-center hover:bg-[#F7F7F5]"
              aria-label="重播"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            <div
              className="relative flex-1 h-8 flex items-center cursor-pointer"
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                player.seek(ratio * player.totalSec);
              }}
            >
              <div className="w-full h-1.5 bg-[#EFEFEC] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#1F4BF4] rounded-full"
                  style={{ width: `${(player.currentTime / Math.max(player.totalSec, 0.1)) * 100}%` }}
                />
              </div>
              {renderTimeline.scenes.slice(1).map((sc) => (
                <div
                  key={sc.scene.id}
                  className="absolute top-1/2 -translate-y-1/2 w-0.5 h-3 bg-[#C8C8C0] pointer-events-none"
                  style={{ left: `${(sc.startSec / player.totalSec) * 100}%` }}
                />
              ))}
            </div>

            <span className="font-mono-num text-xs font-medium text-[#575752] min-w-[82px] text-right">
              {formatTimecode(player.currentTime)} / {formatTimecode(player.totalSec)}
            </span>

            <div className="flex items-center gap-1 bg-[#F7F7F5] p-1 rounded-xl">
              {[1, 1.5, 2, 4].map((sp) => (
                <button
                  key={sp}
                  onClick={() => player.setSpeed(sp)}
                  className={`btn-tactile px-2 py-1 rounded-lg text-xs font-medium tabular-nums ${
                    player.speed === sp ? "bg-white text-[#141413] shadow-xs" : "text-[#8B8B84]"
                  }`}
                >
                  {sp}×
                </button>
              ))}
            </div>

            <button
              onClick={() => player.setMuted(!player.muted)}
              title={
                player.muted
                  ? isEn
                    ? "Unmute Audio (M)"
                    : "已静音，点击开启声音 (M)"
                  : isEn
                    ? "Mute Audio (M)"
                    : "声音已开启，点击静音 (M)"
              }
              aria-label={player.muted ? (isEn ? "Unmute" : "开启声音") : isEn ? "Mute" : "静音"}
              className={`btn-tactile w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
                player.muted
                  ? "border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100"
                  : "border-[#1F4BF4]/35 bg-[#EEF2FF] text-[#1F4BF4] hover:bg-[#E0E7FF]"
              }`}
            >
              <MorphSoundIcon muted={player.muted} className="w-4 h-4" />
            </button>

            <button
              onClick={() => setSfxOverride(!(film.settings.sfxEnabled ?? true))}
              title={
                (film.settings.sfxEnabled ?? true)
                  ? isEn
                    ? "Motion SFX On (click to mute SFX)"
                    : "动作音效已开启（点击关闭）"
                  : isEn
                    ? "Motion SFX Off (click to enable)"
                    : "动作音效已关闭（点击开启）"
              }
              className={`btn-tactile h-9 px-2.5 rounded-xl border text-[11px] font-mono-num font-semibold tracking-tight flex items-center justify-center shrink-0 ${
                (film.settings.sfxEnabled ?? true) && !player.muted
                  ? "border-[#E6E6E1] bg-[#F7F7F5] text-[#141413]"
                  : "border-[#E6E6E1] text-[#A1A19A] line-through"
              }`}
            >
              SFX
            </button>
          </div>
        </div>

        {/* Chapters Rail */}
        <aside className="bg-white border border-[#E6E6E1] rounded-2xl p-3 flex flex-col gap-1">
          <div className="px-2 py-1.5 text-xs font-semibold text-[#8B8B84] flex items-center justify-between">
            <span>{isEn ? "Chapters" : "章节目录"}</span>
            {hasAudio && (
              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-md bg-[#EEF2FF] text-[#1F4BF4]">
                {isEn ? "Voice" : "有配音"}
              </span>
            )}
          </div>
          {renderTimeline.scenes.map((cs, idx) => {
            const active = idx === activeSceneIdx;
            return (
              <button
                key={cs.scene.id}
                onClick={() => player.jumpToScene(idx, true)}
                className={`btn-tactile w-full text-left px-3 py-2.5 rounded-xl flex items-start gap-2.5 ${
                  active ? "bg-[#EEF2FF] text-[#1F4BF4]" : "hover:bg-[#F7F7F5] text-[#141413]"
                }`}
              >
                <span className="font-mono-num text-xs font-semibold mt-0.5 opacity-70">
                  {String(idx + 1).padStart(2, "0")}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium truncate">{cs.scene.chapter}</div>
                  <div className="text-xs text-[#8B8B84] truncate">{cs.scene.title}</div>
                </div>
                <span className="font-mono-num text-[11px] text-[#8B8B84] mt-0.5">
                  {formatTimecode(cs.durationSec)}
                </span>
              </button>
            );
          })}
        </aside>
      </div>

      {/* Overview Grid Modal (O) */}
      {overviewOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-6"
          onClick={() => setOverviewOpen(false)}
        >
          <div
            className="bg-white border border-[#E6E6E1] rounded-3xl w-full max-w-6xl max-h-[86vh] flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-[#E6E6E1] flex items-center justify-between">
              <span className="text-sm font-semibold">
                {isEn ? "Scene Overview (click any scene to jump)" : "全片缩略图总览（点击任意幕跳转）"}
              </span>
              <button
                onClick={() => setOverviewOpen(false)}
                className="w-8 h-8 rounded-lg hover:bg-[#F2F2EF] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {renderTimeline.scenes.map((cs, idx) => (
                <button
                  key={cs.scene.id}
                  onClick={() => {
                    player.jumpToScene(idx, false);
                    setOverviewOpen(false);
                  }}
                  className={`text-left rounded-2xl border p-2.5 bg-[#FAF9F6] hover:border-[#1F4BF4] ${
                    idx === activeSceneIdx ? "border-[#1F4BF4] ring-2 ring-[#1F4BF4]/20" : "border-[#E6E6E1]"
                  }`}
                >
                  <div className="aspect-video w-full overflow-hidden rounded-xl mb-2 pointer-events-none">
                    <StageCanvas
                      film={film}
                      timeline={renderTimeline}
                      currentTime={cs.startSec + Math.min(1.5, cs.durationSec * 0.4)}
                      resolveFigureUrl={resolveFigureUrl}
                    />
                  </div>
                  <div className="flex items-center justify-between px-1">
                    <span className="text-xs font-semibold text-[#141413] truncate">
                      {String(idx + 1).padStart(2, "0")} · {cs.scene.chapter}
                    </span>
                    <span className="font-mono-num text-[11px] text-[#8B8B84]">
                      {formatTimecode(cs.durationSec)}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Mandatory paper-cane footer attribution */}
      <footer className="border-t border-[#E6E6E1] py-4 px-6 text-center text-xs text-[#8B8B84]">
        <span>
          {isEn
            ? "Space Play/Pause · ←/→ ±5s · 1/2/4 Speed · O Grid · L Laser · D Draw · M Mute"
            : "空格 播放/暂停 · ←/→ 跳 5 秒 · 1/2/4 倍速 · O 总览 · L 激光笔 · D 批注 · M 静音"}
        </span>
        <span className="mx-3">·</span>
        <a
          href="https://github.com/zzephyrxx/paper-cane"
          target="_blank"
          rel="noopener noreferrer"
          className="text-[#575752] hover:text-[#1F4BF4] font-medium"
        >
          paper-cane · ★ github.com/zzephyrxx/paper-cane
        </a>
      </footer>
    </div>
  );
};

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <StandaloneApp />
  </React.StrictMode>
);
