import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  Crop,
  Download,
  FileCode2,
  Film,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  Minimize2,
  Play,
  RotateCcw,
  Save,
  Settings,
  Sparkles,
  Terminal,
  Trash2,
  Type,
  Volume2,
  Wand2,
} from "lucide-react";
import { StageCanvas } from "../engine/StageCanvas";
import { ASPECT_PRESETS, resolveTheme, STAGE_THEMES, THEME_ORDER } from "../engine/themes";
import { formatTimecode } from "../engine/timeline";
import { usePlayerEngine } from "../engine/usePlayerEngine";
import type {
  AspectRatioId,
  BeatSpec,
  EnvironmentInfo,
  FigureAsset,
  FilmSpec,
  PipelineEvent,
  ProjectDetailResponse,
  SceneSpec,
  SceneTypeId,
  ThemeId,
  TransitionId,
} from "../engine/types";
import { api } from "../lib/api";
import { FocusRegionEditor, FocusRegionItem } from "./FocusRegionEditor";
import { MorphPlayPauseIcon, MorphSoundIcon } from "./MorphIcons";
import { PdfCropperModal } from "./PdfCropperModal";

interface WorkbenchViewProps {
  projectId: string;
  env: EnvironmentInfo | null;
  onBack: () => void;
  onOpenSettings: () => void;
  onNotify: (msg: string, tone?: "info" | "error") => void;
  onProjectUpdated: () => void;
}

const SCENE_TYPE_LABELS: Record<SceneTypeId, string> = {
  "custom-code": "定制代码科学动画（Canvas/D3/GSAP/KaTeX）",
  "title-hero": "影院开篇封面",
  "mechanism-duel": "动态机制对决",
  "problem-contrast": "动态机制对决",
  "attention-matrix": "注意力矩阵 + 弧线",
  "tensor-pipeline": "3D 张量维度演变",
  "figure-spotlight": "全幅原图运镜",
  "architecture-flow": "动态神经网络信号流",
  "step-timeline": "渐进方法论时间线",
  "metric-chart": "实验曲线 / 对比柱图",
  "equation-walkthrough": "3B1B KaTeX 公式台",
  "insight-quote": "核心洞见金句",
  "key-takeaways": "开放专栏总结",
  "outro-credits": "片尾署名",
};

const TRANSITION_LABELS: Record<TransitionId, string> = {
  mask: "遮罩揭幕",
  wipe: "平滑擦除",
  "cross-blur": "景深虚化",
  "zoom-fade": "镜头推进",
};

const QUICK_REMIX_PROMPTS = [
  "用 custom-code 写一段专属 Canvas+KaTeX 几何动画：直观演示本论文核心算法的数据流动与数学变换",
  "用 custom-code 结合 D3 与粒子流，实时模拟特征分布演变过程，不要套任何卡片模板",
  "用 custom-code 绘制声学/信号波束或空间几何拓扑动画，配合实时动态波形",
  "改成平滑动画实验对比曲线图（chartType: curve），突出本文方法与基线差距",
];

const PIPELINE_STEPS = [
  { key: "fetching", label: "获取论文", sub: "arXiv / 本地 PDF" },
  { key: "parsing", label: "解析与抽图", sub: "全文与高清原图" },
  { key: "directing", label: "AI 导演编排", sub: "分镜、运镜与动效" },
  { key: "voicing", label: "旁白语音合成", sub: "字幕时长精准对齐" },
];

export const WorkbenchView: React.FC<WorkbenchViewProps> = ({
  projectId,
  env,
  onBack,
  onOpenSettings,
  onNotify,
  onProjectUpdated,
}) => {
  const [detail, setDetail] = useState<ProjectDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [events, setEvents] = useState<PipelineEvent[]>([]);
  const [inspectorTab, setInspectorTab] = useState<"script" | "remix" | "figures">("script");
  const [theaterMode, setTheaterMode] = useState(false);

  // Scene draft editing state
  const [draftTitle, setDraftTitle] = useState("");
  const [draftChapter, setDraftChapter] = useState("");
  const [draftSubtitle, setDraftSubtitle] = useState("");
  const [draftType, setDraftType] = useState<SceneTypeId>("key-takeaways");
  const [draftTransition, setDraftTransition] = useState<TransitionId | "">("");
  const [draftBeats, setDraftBeats] = useState<BeatSpec[]>([]);
  const [savingScene, setSavingScene] = useState(false);
  const [selectedFocusIdx, setSelectedFocusIdx] = useState(0);

  // AI single-scene remix & live custom code editor
  const [remixPrompt, setRemixPrompt] = useState("");
  const [remixing, setRemixing] = useState(false);
  const [draftCode, setDraftCode] = useState("");
  const [savingCode, setSavingCode] = useState(false);

  // Export & Voice actions
  const [exportingFormat, setExportingFormat] = useState<"html" | "mp4" | null>(null);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [synthesizingVoice, setSynthesizingVoice] = useState(false);
  const [cropperOpen, setCropperOpen] = useState(false);

  const loadDetail = useCallback(async () => {
    try {
      const data = await api.getProject(projectId);
      setDetail(data);
      setEvents(data.events || []);
    } catch (e: any) {
      onNotify(e?.message || "加载项目失败", "error");
    } finally {
      setLoading(false);
    }
  }, [projectId, onNotify]);

  useEffect(() => {
    setLoading(true);
    loadDetail();
  }, [loadDetail]);

  useEffect(() => {
    if (!detail || detail.project.status !== "processing") return;
    const unsub = api.subscribeEvents(projectId, (ev) => {
      setEvents((prev) => [...prev.slice(-30), ev]);
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              project: {
                ...prev.project,
                stage: ev.stage,
                progress: ev.progress,
                status: ev.status as any,
                error: ev.error ?? prev.project.error,
              },
            }
          : prev
      );
      if (ev.status === "ready" || ev.status === "error") {
        loadDetail();
        onProjectUpdated();
      }
    });
    return unsub;
  }, [detail?.project.status, projectId, loadDetail, onProjectUpdated]);

  const film = detail?.film || null;
  const figures = detail?.figures || [];

  const figureMap = useMemo(() => {
    const m = new Map<string, FigureAsset>();
    figures.forEach((f) => m.set(f.id, f));
    return m;
  }, [figures]);

  const resolveFigureUrl = useCallback(
    (figureId: string) => {
      const fig = figureMap.get(figureId);
      if (!fig) return null;
      return api.figureUrl(projectId, fig.filename);
    },
    [figureMap, projectId]
  );

  const resolveAudioUrl = useCallback(
    (audioFile: string) => api.voiceUrl(projectId, audioFile),
    [projectId]
  );

  const player = usePlayerEngine({
    film,
    resolveAudioUrl,
    enableKeyboard: !cropperOpen,
  });

  const activeSceneIdx = player.frame?.sceneIndex ?? 0;
  const activeScene: SceneSpec | null = film?.scenes[activeSceneIdx] || null;

  useEffect(() => {
    if (!activeScene) return;
    setDraftChapter(activeScene.chapter);
    setDraftTitle(activeScene.title);
    setDraftSubtitle(activeScene.subtitle || "");
    setDraftType(activeScene.type);
    setDraftTransition(activeScene.transition || "");
    setDraftBeats(activeScene.beats.map((b) => ({ ...b })));
    setDraftCode(String(activeScene.data?.code || ""));
    setSelectedFocusIdx(0);
  }, [activeScene?.id, film?.scenes.length]);

  const handleThemeChange = async (nextTheme: ThemeId) => {
    if (!film) return;
    setDetail((prev) =>
      prev && prev.film
        ? { ...prev, film: { ...prev.film, settings: { ...prev.film.settings, theme: nextTheme } } }
        : prev
    );
    try {
      const res = await api.updateFilmSettings(projectId, { theme: nextTheme });
      setDetail((prev) => (prev ? { ...prev, film: res.film, project: res.project } : prev));
      onProjectUpdated();
    } catch (e: any) {
      onNotify(e?.message || "切换主题失败", "error");
    }
  };

  const handleAspectChange = async (nextAspect: AspectRatioId) => {
    if (!film) return;
    setDetail((prev) =>
      prev && prev.film
        ? {
            ...prev,
            film: { ...prev.film, settings: { ...prev.film.settings, aspectRatio: nextAspect } },
          }
        : prev
    );
    try {
      const res = await api.updateFilmSettings(projectId, { aspectRatio: nextAspect });
      setDetail((prev) => (prev ? { ...prev, film: res.film, project: res.project } : prev));
      onProjectUpdated();
    } catch (e: any) {
      onNotify(e?.message || "切换画幅失败", "error");
    }
  };

  const handleToggleSfx = async () => {
    if (!film) return;
    const nextVal = !(film.settings.sfxEnabled ?? true);
    setDetail((prev) =>
      prev && prev.film
        ? { ...prev, film: { ...prev.film, settings: { ...prev.film.settings, sfxEnabled: nextVal } } }
        : prev
    );
    try {
      const res = await api.updateFilmSettings(projectId, { sfxEnabled: nextVal });
      setDetail((prev) => (prev ? { ...prev, film: res.film, project: res.project } : prev));
      onNotify(nextVal ? "已开启轻柔动作音效" : "已关闭动作音效");
    } catch (e: any) {
      onNotify(e?.message || "切换音效失败", "error");
    }
  };

  const handleVoiceChange = async (voiceId: string) => {
    if (!film) return;
    setSynthesizingVoice(true);
    try {
      const res = await api.updateFilmSettings(projectId, {
        ttsProvider: voiceId === "__mute__" ? "mute" : "edge",
        voice: voiceId === "__mute__" ? film.settings.voice : voiceId,
        resynthesizeVoice: true,
      });
      setDetail((prev) => (prev ? { ...prev, film: res.film, project: res.project } : prev));
      onProjectUpdated();
      onNotify(voiceId === "__mute__" ? "已切换为静音纯动画" : "全片配音已更新并重新对齐时长");
    } catch (e: any) {
      onNotify(e?.message || "语音更新失败", "error");
    } finally {
      setSynthesizingVoice(false);
    }
  };

  const handleSynthesizeAll = async () => {
    setSynthesizingVoice(true);
    try {
      const res = await api.synthesizeAllVoice(projectId);
      setDetail((prev) => (prev ? { ...prev, film: res.film, project: res.project } : prev));
      onProjectUpdated();
      onNotify("全部旁白配音已合成并校准时长");
    } catch (e: any) {
      onNotify(e?.message || "配音合成失败", "error");
    } finally {
      setSynthesizingVoice(false);
    }
  };

  const handleSaveScene = async () => {
    if (!activeScene) return;
    setSavingScene(true);
    try {
      const res = await api.updateScene(projectId, activeScene.id, {
        chapter: draftChapter,
        title: draftTitle,
        subtitle: draftSubtitle || null,
        type: draftType,
        transition: draftTransition || null,
        beats: draftBeats,
        resynthesizeVoice: true,
      });
      setDetail((prev) => (prev ? { ...prev, film: res.film, project: res.project } : prev));
      onProjectUpdated();
      onNotify("本幕修改已保存，并自动同步旁白配音");
    } catch (e: any) {
      onNotify(e?.message || "保存失败", "error");
    } finally {
      setSavingScene(false);
    }
  };

  const handleSaveCustomCode = async () => {
    if (!activeScene) return;
    setSavingCode(true);
    const nextData = { ...(activeScene.data || {}), code: draftCode };
    // Instant optimistic preview on stage!
    setDetail((prev) => {
      if (!prev?.film) return prev;
      return {
        ...prev,
        film: {
          ...prev.film,
          scenes: prev.film.scenes.map((s) =>
            s.id === activeScene.id ? { ...s, type: "custom-code", data: nextData } : s
          ),
        },
      };
    });
    try {
      const res = await api.updateScene(projectId, activeScene.id, {
        type: "custom-code",
        data: nextData,
        resynthesizeVoice: false,
      });
      setDetail((prev) => (prev ? { ...prev, film: res.film, project: res.project } : prev));
      onNotify("定制动画代码已保存并实时生效");
    } catch (e: any) {
      onNotify(e?.message || "保存代码失败", "error");
    } finally {
      setSavingCode(false);
    }
  };

  const handleRemixScene = async () => {
    if (!activeScene || !remixPrompt.trim()) return;
    setRemixing(true);
    try {
      const res = await api.regenerateScene(projectId, activeScene.id, remixPrompt.trim());
      setDetail((prev) => (prev ? { ...prev, film: res.film } : prev));
      setRemixPrompt("");
      onProjectUpdated();
      onNotify("AI 已重做当前幕并更新配音");
    } catch (e: any) {
      onNotify(e?.message || "AI 重做失败", "error");
    } finally {
      setRemixing(false);
    }
  };

  const handleBindFigure = async (fig: FigureAsset) => {
    if (!activeScene || activeScene.type === "outro-credits") return;
    const prevData = activeScene.data || {};
    const nextData = {
      ...prevData,
      figureId: fig.id,
      citation: fig.source,
      focusRegions:
        Array.isArray(prevData.focusRegions) && prevData.focusRegions.length > 0
          ? prevData.focusRegions
          : [
              { x: 0.02, y: 0.02, w: 0.96, h: 0.96, label: "全图结构总览" },
              { x: 0.05, y: 0.15, w: 0.45, h: 0.7, label: "左侧核心模块" },
              { x: 0.5, y: 0.15, w: 0.45, h: 0.7, label: "右侧核心模块" },
            ],
    };
    try {
      const res = await api.updateScene(projectId, activeScene.id, {
        type: "figure-spotlight",
        data: nextData,
        resynthesizeVoice: false,
      });
      setDetail((prev) => (prev ? { ...prev, film: res.film, project: res.project } : prev));
      onNotify(`已将「${fig.label}」应用到当前幕`);
    } catch (e: any) {
      onNotify(e?.message || "绑定原图失败", "error");
    }
  };

  const handleUpdateFocusRegions = async (nextRegions: FocusRegionItem[]) => {
    if (!activeScene || !film) return;
    const nextData = { ...(activeScene.data || {}), focusRegions: nextRegions };
    // Optimistic live camera update!
    setDetail((prev) => {
      if (!prev?.film) return prev;
      return {
        ...prev,
        film: {
          ...prev.film,
          scenes: prev.film.scenes.map((s) =>
            s.id === activeScene.id ? { ...s, data: nextData } : s
          ),
        },
      };
    });
    try {
      await api.updateScene(projectId, activeScene.id, {
        data: nextData,
        resynthesizeVoice: false,
      });
    } catch (e: any) {
      onNotify(e?.message || "保存聚焦框失败", "error");
    }
  };

  const handleJumpToFocusBeat = (focusIdx: number) => {
    setSelectedFocusIdx(focusIdx);
    if (!player.timeline) return;
    const cs = player.timeline.scenes[activeSceneIdx];
    if (!cs) return;
    const matchingBeat =
      cs.beats.find((b) => (b.beat.focusIndex ?? b.index) === focusIdx) || cs.beats[focusIdx];
    if (matchingBeat) {
      player.seek(matchingBeat.startSec + Math.min(1.2, matchingBeat.durationSec * 0.55));
    }
  };

  const handleMoveScene = async (idx: number, dir: -1 | 1) => {
    if (!film) return;
    const targetIdx = idx + dir;
    if (
      targetIdx < 0 ||
      targetIdx >= film.scenes.length ||
      film.scenes[idx].type === "outro-credits" ||
      film.scenes[targetIdx].type === "outro-credits"
    ) {
      return;
    }
    const nextScenes = [...film.scenes];
    const [moved] = nextScenes.splice(idx, 1);
    nextScenes.splice(targetIdx, 0, moved);
    try {
      const res = await api.replaceFilm(projectId, { ...film, scenes: nextScenes });
      setDetail((prev) => (prev ? { ...prev, film: res.film, project: res.project } : prev));
      player.jumpToScene(targetIdx, false);
    } catch (e: any) {
      onNotify(e?.message || "调整顺序失败", "error");
    }
  };

  const handleDeleteScene = async (idx: number) => {
    if (!film || film.scenes.length <= 2) return;
    if (film.scenes[idx].type === "outro-credits") return;
    const nextScenes = film.scenes.filter((_, i) => i !== idx);
    try {
      const res = await api.replaceFilm(projectId, { ...film, scenes: nextScenes });
      setDetail((prev) => (prev ? { ...prev, film: res.film, project: res.project } : prev));
      player.jumpToScene(Math.max(0, idx - 1), false);
      onNotify("已移除该分幕");
    } catch (e: any) {
      onNotify(e?.message || "删除失败", "error");
    }
  };

  const handleExport = async (format: "html" | "mp4") => {
    if (!film) return;
    setExportMenuOpen(false);
    setExportingFormat(format);
    onNotify(
      format === "mp4"
        ? "正在使用 Chrome CDP（极速无损模式）+ FFmpeg 渲染 1080p MP4，请稍候…"
        : "正在打包离线单文件 HTML（含 O 总览 / L 激光笔 / D 批注工具）…"
    );
    try {
      await api.exportDownload(projectId, format, film.meta.shortTitle || projectId);
      onNotify(format === "mp4" ? "MP4 视频已导出并开始下载" : "独立单文件 HTML 已导出");
    } catch (e: any) {
      onNotify(e?.message || "导出失败", "error");
    } finally {
      setExportingFormat(null);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F7F7F5] flex items-center justify-center gap-2.5 text-sm text-[#575752]">
        <Loader2 className="w-4 h-4 animate-spin text-[#1F4BF4]" />
        正在打开工作台…
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="min-h-screen bg-[#F7F7F5] flex flex-col items-center justify-center gap-4">
        <div className="text-sm text-[#575752]">找不到该项目</div>
        <button
          onClick={onBack}
          className="btn-tactile px-4 py-2 rounded-xl bg-white border border-[#E6E6E1] text-sm font-medium"
        >
          返回作品库
        </button>
      </div>
    );
  }

  const { project } = detail;
  const hasAnyAudio = Boolean(player.timeline && player.timeline.audioTracks.length > 0);
  const voiceOptions = env?.voices || [];
  const activeThemeId = film ? resolveTheme(film.settings.theme).id : "cinema-obsidian";
  const boundFigureUrl =
    activeScene?.type === "figure-spotlight" && activeScene.data?.figureId
      ? resolveFigureUrl(String(activeScene.data.figureId))
      : null;

  return (
    <div className="h-screen bg-[#F7F7F5] text-[#141413] flex flex-col overflow-hidden">
      {/* Studio Top Bar */}
      <header className="h-14 bg-white border-b border-[#E6E6E1] px-4 flex items-center justify-between gap-3 shrink-0 z-20">
        <div className="flex items-center gap-2.5 min-w-0 max-w-[280px] 2xl:max-w-[380px]">
          <button
            type="button"
            onClick={onBack}
            className="btn-tactile h-8 px-2.5 rounded-lg hover:bg-[#F2F2EF] text-[#575752] hover:text-[#141413] inline-flex items-center gap-1.5 text-xs font-medium shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            作品库
          </button>
          <span className="text-[#E6E6E1]">|</span>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-[#141413] truncate">{project.title}</div>
          </div>
        </div>

        {/* Center Live Academic Template Switcher + Aspect Ratio */}
        {film && (
          <div className="hidden xl:flex items-center gap-2 shrink-0">
            <div className="inline-flex items-center gap-1 bg-[#F7F7F5] border border-[#E6E6E1] p-0.5 rounded-xl shrink-0">
              {THEME_ORDER.map((tid) => {
                const th = STAGE_THEMES[tid];
                const active = activeThemeId === tid;
                return (
                  <button
                    key={tid}
                    type="button"
                    onClick={() => handleThemeChange(tid)}
                    className={`btn-tactile px-2.5 py-1 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                      active ? "bg-white text-[#141413] shadow-2xs" : "text-[#575752]"
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-black/15 shrink-0"
                      style={{ background: th.swatch[0] }}
                    />
                    {th.shortName}
                  </button>
                );
              })}
            </div>

            <div className="inline-flex items-center gap-0.5 bg-[#F7F7F5] border border-[#E6E6E1] p-0.5 rounded-xl shrink-0">
              {(Object.keys(ASPECT_PRESETS) as AspectRatioId[]).map((ar) => (
                <button
                  key={ar}
                  type="button"
                  onClick={() => handleAspectChange(ar)}
                  className={`btn-tactile px-2 py-1 rounded-lg text-xs font-mono-num font-medium whitespace-nowrap shrink-0 ${
                    film.settings.aspectRatio === ar
                      ? "bg-white text-[#141413] shadow-2xs"
                      : "text-[#575752]"
                  }`}
                >
                  {ar}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Right Controls */}
        <div className="flex items-center gap-2 shrink-0">
          {film && (
            <>
              <div className="hidden md:flex items-center gap-1.5">
                <select
                  value={film.settings.ttsProvider === "mute" ? "__mute__" : film.settings.voice}
                  disabled={synthesizingVoice}
                  onChange={(e) => handleVoiceChange(e.target.value)}
                  className="h-8 max-w-[152px] px-2.5 rounded-lg bg-[#F7F7F5] border border-[#E6E6E1] text-xs font-medium text-[#141413] focus:outline-none focus:border-[#1F4BF4]"
                >
                  <option value="__mute__">静音纯动画</option>
                  {voiceOptions.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
                {!hasAnyAudio && film.settings.ttsProvider !== "mute" && (
                  <button
                    type="button"
                    onClick={handleSynthesizeAll}
                    disabled={synthesizingVoice}
                    className="btn-tactile h-8 px-2.5 rounded-lg bg-[#EEF2FF] text-[#1F4BF4] text-xs font-semibold inline-flex items-center gap-1 hover:bg-[#E0E7FF]"
                  >
                    {synthesizingVoice ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5" />
                    )}
                    配音
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={handleToggleSfx}
                title="开关轻柔动作音效"
                className={`btn-tactile h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 ${
                  (film.settings.sfxEnabled ?? true)
                    ? "bg-[#EEF2FF] border-[#1F4BF4]/35 text-[#1F4BF4]"
                    : "bg-white border-[#E6E6E1] text-[#8B8B84]"
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">音效</span>
              </button>

              <button
                type="button"
                onClick={() => setTheaterMode((v) => !v)}
                title={theaterMode ? "退出影院模式" : "专注放映模式"}
                className="btn-tactile w-8 h-8 rounded-lg border border-[#E6E6E1] text-[#575752] hover:bg-[#F7F7F5] flex items-center justify-center"
              >
                {theaterMode ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onOpenSettings}
            title="模型与配音设置"
            className="btn-tactile w-8 h-8 rounded-lg border border-[#E6E6E1] text-[#575752] hover:bg-[#F7F7F5] flex items-center justify-center"
          >
            <Settings className="w-3.5 h-3.5" />
          </button>

          {film && (
            <div className="relative">
              <button
                type="button"
                disabled={Boolean(exportingFormat)}
                onClick={() => setExportMenuOpen((o) => !o)}
                className="btn-tactile h-8 px-3.5 rounded-lg bg-[#1F4BF4] hover:bg-[#163DD6] text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                {exportingFormat ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                {exportingFormat === "mp4"
                  ? "渲染 MP4…"
                  : exportingFormat === "html"
                  ? "打包 HTML…"
                  : "导出"}
              </button>

              {exportMenuOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setExportMenuOpen(false)} />
                  <div className="absolute right-0 mt-2 w-64 bg-white border border-[#E6E6E1] rounded-2xl shadow-xl p-1.5 z-40">
                    <button
                      type="button"
                      onClick={() => handleExport("html")}
                      className="btn-tactile w-full text-left px-3 py-2.5 rounded-xl hover:bg-[#F7F7F5] flex items-start gap-2.5"
                    >
                      <FileCode2 className="w-4 h-4 text-[#1F4BF4] mt-0.5 shrink-0" />
                      <div>
                        <div className="text-xs font-semibold text-[#141413]">导出独立单文件 HTML</div>
                        <div className="text-[11px] text-[#8B8B84] mt-0.5">
                          离线可看，内置总览 O / 激光笔 L / 画笔 D
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExport("mp4")}
                      className="btn-tactile w-full text-left px-3 py-2.5 rounded-xl hover:bg-[#F7F7F5] flex items-start gap-2.5"
                    >
                      <Film className="w-4 h-4 text-[#1F4BF4] mt-0.5 shrink-0" />
                      <div>
                        <div className="text-xs font-semibold text-[#141413]">导出 1080p 高清 MP4</div>
                        <div className="text-[11px] text-[#8B8B84] mt-0.5">
                          极速无损帧渲染 + 配音与轻柔动作音效
                        </div>
                      </div>
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </header>

      {/* Main Studio Body */}
      {project.status === "processing" ? (
        /* affectUI-inspired Agent Pipeline Console */
        <div className="flex-1 flex items-center justify-center p-6">
          <div
            className="bg-white border border-[#E6E6E1] rounded-[24px] p-7 w-full max-w-2xl space-y-6"
            style={{ boxShadow: "var(--shadow-card)" }}
          >
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-[#EEF2FF] text-[#1F4BF4] flex items-center justify-center">
                  <Loader2 className="w-5 h-5 animate-spin" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-semibold text-[#141413]">AI 导演正在制作论文动画</h2>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#F2F2EF] text-[#575752]">
                      <Terminal className="w-3 h-3" />
                      Agent 运行中
                    </span>
                  </div>
                  <p className="text-xs text-[#8B8B84] mt-0.5">{project.title}</p>
                </div>
              </div>
              <span className="font-mono-num text-lg font-bold text-[#1F4BF4]">
                {project.progress}%
              </span>
            </div>

            <div className="w-full h-2 bg-[#EFEFEC] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#1F4BF4] rounded-full transition-all duration-300"
                style={{ width: `${Math.max(6, project.progress)}%` }}
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {PIPELINE_STEPS.map((st, idx) => {
                const stageIdx = PIPELINE_STEPS.findIndex((s) => s.key === project.stage);
                const done = stageIdx > idx || project.progress >= 100;
                const active = st.key === project.stage;
                return (
                  <div
                    key={st.key}
                    className={`p-3 rounded-2xl border space-y-1 ${
                      done
                        ? "bg-emerald-50/70 border-emerald-200 text-emerald-800"
                        : active
                        ? "bg-[#EEF2FF] border-[#1F4BF4]/40 text-[#1F4BF4]"
                        : "bg-[#FAF9F6] border-[#E6E6E1] text-[#8B8B84]"
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold">
                      {done ? (
                        <Check className="w-3.5 h-3.5 shrink-0" />
                      ) : active ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                      ) : (
                        <span className="w-2 h-2 rounded-full bg-[#D4D4CD] shrink-0" />
                      )}
                      <span className="truncate">{st.label}</span>
                    </div>
                    <div className="text-[11px] opacity-75 truncate">{st.sub}</div>
                  </div>
                );
              })}
            </div>

            <div className="bg-[#FAF9F6] border border-[#EFEFEC] rounded-2xl p-4 max-h-52 overflow-y-auto space-y-2">
              {events.length === 0 ? (
                <div className="text-xs text-[#8B8B84]">正在排队初始化 Agent 管线…</div>
              ) : (
                events.slice(-10).map((ev, i) => (
                  <div key={i} className="text-xs text-[#575752] flex items-start gap-2.5">
                    <span className="font-mono-num text-[11px] text-[#8B8B84] shrink-0 w-8">
                      {ev.progress}%
                    </span>
                    <span>{ev.message}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      ) : project.status === "error" || !film || !player.timeline ? (
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="bg-white border border-[#E6E6E1] rounded-[24px] p-8 max-w-lg w-full space-y-4 text-center">
            <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
            <h2 className="text-base font-semibold text-[#141413]">制作过程遇到问题</h2>
            <p className="text-xs text-[#575752] bg-rose-50/70 border border-rose-200 rounded-xl p-3 text-left break-words leading-relaxed">
              {project.error || "未能生成完整的动画脚本，请检查 AI 模型配置后重试。"}
            </p>
            <div className="flex items-center justify-center gap-2.5 pt-2">
              <button
                onClick={onOpenSettings}
                className="btn-tactile px-4 py-2 rounded-xl bg-[#1F4BF4] text-white text-xs font-semibold"
              >
                检查 AI 设置
              </button>
              <button
                onClick={onBack}
                className="btn-tactile px-4 py-2 rounded-xl bg-white border border-[#E6E6E1] text-xs font-medium"
              >
                返回作品库
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 min-h-0 flex overflow-hidden">
          {/* Left Rail: Chapters */}
          {!theaterMode && (
            <aside className="w-[248px] bg-white border-r border-[#E6E6E1] flex flex-col shrink-0 hidden lg:flex">
              <div className="px-4 py-3 border-b border-[#F0F0EC] flex items-center justify-between">
                <span className="text-xs font-semibold text-[#575752]">分幕目录</span>
                <span className="font-mono-num text-[11px] text-[#8B8B84]">
                  {player.timeline.scenes.length} 幕 · {formatTimecode(player.totalSec)}
                </span>
              </div>
              <div className="flex-1 overflow-y-auto p-2 space-y-1">
                {player.timeline.scenes.map((cs, idx) => {
                  const isActive = idx === activeSceneIdx;
                  const isOutro = cs.scene.type === "outro-credits";
                  return (
                    <div
                      key={cs.scene.id}
                      onClick={() => player.jumpToScene(idx, false)}
                      className={`group px-2.5 py-2.5 rounded-xl cursor-pointer transition-colors ${
                        isActive
                          ? "bg-[#EEF2FF] text-[#1F4BF4]"
                          : "hover:bg-[#F7F7F5] text-[#141413]"
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        <span className="font-mono-num text-[11px] font-bold mt-0.5 opacity-65">
                          {String(idx + 1).padStart(2, "0")}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="text-[13px] font-semibold truncate">{cs.scene.chapter}</div>
                          <div className="text-[11px] text-[#8B8B84] truncate mt-0.5">
                            {SCENE_TYPE_LABELS[cs.scene.type]}
                          </div>
                        </div>
                        <span className="font-mono-num text-[11px] text-[#8B8B84]">
                          {formatTimecode(cs.durationSec)}
                        </span>
                      </div>

                      {!isOutro && (
                        <div className="mt-1.5 pl-5 hidden group-hover:flex items-center gap-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleMoveScene(idx, -1);
                            }}
                            disabled={idx === 0}
                            className="p-1 rounded hover:bg-black/5 text-[#575752] disabled:opacity-30"
                            title="上移"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleMoveScene(idx, 1);
                            }}
                            disabled={idx >= film.scenes.length - 2}
                            className="p-1 rounded hover:bg-black/5 text-[#575752] disabled:opacity-30"
                            title="下移"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteScene(idx);
                            }}
                            className="p-1 rounded hover:bg-rose-100 text-[#8B8B84] hover:text-rose-600 ml-auto"
                            title="删除此幕"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </aside>
          )}

          {/* Center Gallery Stage + Morphing Player Dock */}
          <main className="flex-1 min-w-0 flex flex-col bg-[#EFEFEC] p-4 sm:p-5 gap-4">
            <div className="flex-1 min-h-0 relative flex items-center justify-center">
              <StageCanvas
                film={film}
                timeline={player.timeline}
                currentTime={player.currentTime}
                resolveFigureUrl={resolveFigureUrl}
                onClickStage={player.togglePlay}
              />

              {!player.isPlaying && player.currentTime < 0.08 && (
                <button
                  type="button"
                  onClick={player.togglePlay}
                  aria-label="播放"
                  className="btn-tactile absolute bottom-5 right-6 h-11 px-4 rounded-full bg-[#1F4BF4] hover:bg-[#163DD6] text-white text-xs font-semibold inline-flex items-center gap-2 shadow-xl"
                >
                  <Play className="w-3.5 h-3.5 translate-x-0.5" fill="currentColor" />
                  开始播放
                </button>
              )}
            </div>

            {/* Playback Dock with Morphicons */}
            <div className="bg-white border border-[#E6E6E1] rounded-2xl px-4 py-2.5 flex items-center gap-3 shadow-xs shrink-0">
              <button
                type="button"
                onClick={player.togglePlay}
                className="btn-tactile w-10 h-10 rounded-xl bg-[#1F4BF4] hover:bg-[#163DD6] text-white flex items-center justify-center shrink-0"
                aria-label={player.isPlaying ? "暂停" : "播放"}
              >
                <MorphPlayPauseIcon playing={player.isPlaying} className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => player.seek(0)}
                className="btn-tactile w-9 h-9 rounded-xl border border-[#E6E6E1] hover:bg-[#F7F7F5] text-[#575752] flex items-center justify-center shrink-0"
                title="从头播放"
              >
                <RotateCcw className="w-4 h-4" />
              </button>

              <div
                className="relative flex-1 h-8 flex items-center cursor-pointer"
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const r = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                  player.seek(r * player.totalSec);
                }}
              >
                <div className="w-full h-1.5 bg-[#EFEFEC] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#1F4BF4] rounded-full"
                    style={{
                      width: `${(player.currentTime / Math.max(player.totalSec, 0.1)) * 100}%`,
                    }}
                  />
                </div>
                {player.timeline.scenes.slice(1).map((cs) => (
                  <div
                    key={cs.scene.id}
                    title={cs.scene.chapter}
                    className="absolute top-1/2 -translate-y-1/2 w-0.5 h-3 bg-[#C8C8C0] pointer-events-none"
                    style={{ left: `${(cs.startSec / player.totalSec) * 100}%` }}
                  />
                ))}
              </div>

              <span className="font-mono-num text-xs font-medium text-[#575752] min-w-[82px] text-right">
                {formatTimecode(player.currentTime)} / {formatTimecode(player.totalSec)}
              </span>

              <div className="hidden sm:flex items-center gap-0.5 bg-[#F7F7F5] p-1 rounded-xl">
                {[1, 1.5, 2, 4].map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => player.setSpeed(sp)}
                    className={`btn-tactile px-2 py-1 rounded-lg text-xs font-mono-num font-medium ${
                      player.speed === sp ? "bg-white text-[#141413] shadow-2xs" : "text-[#8B8B84]"
                    }`}
                  >
                    {sp}×
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => player.setMuted(!player.muted)}
                className={`btn-tactile w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
                  player.muted
                    ? "border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100"
                    : "border-[#1F4BF4]/30 bg-[#EEF2FF] text-[#1F4BF4] hover:bg-[#E0E7FF]"
                }`}
                title={player.muted ? "已静音，点击开启声音 (M)" : "声音已开启，点击静音 (M)"}
                aria-label={player.muted ? "开启声音" : "静音"}
              >
                <MorphSoundIcon muted={player.muted} className="w-4 h-4" />
              </button>
            </div>

            <div className="text-center text-[11px] text-[#8B8B84] flex items-center justify-center gap-3 shrink-0">
              <span>空格 播放/暂停 · ←/→ 跳 5 秒 · 1/2/4 切倍速 · M 静音</span>
              <span>·</span>
              <a
                href="https://github.com/zzephyrxx/paper-cane"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-[#1F4BF4]"
              >
                paper-cane · ★ github.com/zzephyrxx/paper-cane
              </a>
            </div>
          </main>

          {/* Right Lightweight Inspector */}
          {!theaterMode && activeScene && (
            <aside className="w-[364px] bg-white border-l border-[#E6E6E1] flex flex-col shrink-0 hidden md:flex">
              <div className="p-2 border-b border-[#F0F0EC] grid grid-cols-3 gap-1 bg-[#FAF9F6]">
                {(
                  [
                    ["script", "旁白字幕", Type],
                    ["remix", "AI 重做", Wand2],
                    ["figures", "原图运镜", ImageIcon],
                  ] as const
                ).map(([key, label, Icon]) => {
                  const active = inspectorTab === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setInspectorTab(key)}
                      className={`btn-tactile py-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${
                        active
                          ? "bg-white text-[#141413] shadow-xs border border-[#E6E6E1]"
                          : "text-[#8B8B84] hover:text-[#141413]"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {label}
                    </button>
                  );
                })}
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {activeScene.type === "outro-credits" ? (
                  <div className="p-4 rounded-2xl bg-[#FAF9F6] border border-[#E6E6E1] text-xs text-[#575752] leading-relaxed space-y-2">
                    <div className="font-semibold text-[#141413]">片尾署名幕</div>
                    <p>
                      本幕自动展示论文标题、作者信息以及 paper-cane 开源署名徽章，可在上方切换整体视觉模板或画幅比例实时预览。
                    </p>
                  </div>
                ) : inspectorTab === "script" ? (
                  <>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-medium text-[#8B8B84] mb-1">章节名</label>
                        <input
                          type="text"
                          value={draftChapter}
                          onChange={(e) => setDraftChapter(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs bg-[#FAF9F6] border border-[#E6E6E1] rounded-lg focus:outline-none focus:bg-white focus:border-[#1F4BF4]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-[#8B8B84] mb-1">转场动效</label>
                        <select
                          value={draftTransition}
                          onChange={(e) => setDraftTransition(e.target.value as TransitionId | "")}
                          className="w-full px-2 py-1.5 text-xs bg-[#FAF9F6] border border-[#E6E6E1] rounded-lg focus:outline-none focus:bg-white focus:border-[#1F4BF4]"
                        >
                          <option value="">自动轮换</option>
                          {(Object.keys(TRANSITION_LABELS) as TransitionId[]).map((k) => (
                            <option key={k} value={k}>
                              {TRANSITION_LABELS[k]}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-[#8B8B84] mb-1">视觉模板类型</label>
                      <select
                        value={draftType}
                        onChange={(e) => setDraftType(e.target.value as SceneTypeId)}
                        className="w-full px-2.5 py-1.5 text-xs bg-[#FAF9F6] border border-[#E6E6E1] rounded-lg focus:outline-none focus:bg-white focus:border-[#1F4BF4]"
                      >
                        {(Object.keys(SCENE_TYPE_LABELS) as SceneTypeId[])
                          .filter((k) => k !== "outro-credits")
                          .map((k) => (
                            <option key={k} value={k}>
                              {SCENE_TYPE_LABELS[k]}
                            </option>
                          ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-[#8B8B84] mb-1">本幕主标题</label>
                      <input
                        type="text"
                        value={draftTitle}
                        onChange={(e) => setDraftTitle(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs bg-[#FAF9F6] border border-[#E6E6E1] rounded-lg focus:outline-none focus:bg-white focus:border-[#1F4BF4]"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-[#8B8B84] mb-1">副标题说明</label>
                      <input
                        type="text"
                        value={draftSubtitle}
                        onChange={(e) => setDraftSubtitle(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs bg-[#FAF9F6] border border-[#E6E6E1] rounded-lg focus:outline-none focus:bg-white focus:border-[#1F4BF4]"
                      />
                    </div>

                    <div className="pt-2 border-t border-[#F0F0EC] space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#141413]">分拍字幕与旁白</span>
                        <button
                          type="button"
                          onClick={() =>
                            setDraftBeats((prev) => [
                              ...prev,
                              {
                                id: `${activeScene.id}-b${prev.length + 1}`,
                                caption: "",
                                duration: 4.0,
                                focusIndex: prev.length,
                              },
                            ])
                          }
                          className="text-[11px] font-medium text-[#1F4BF4] hover:underline"
                        >
                          + 增加一拍
                        </button>
                      </div>

                      {draftBeats.map((b, bIdx) => (
                        <div
                          key={b.id}
                          className="p-3 rounded-xl bg-[#FAF9F6] border border-[#E6E6E1] space-y-2"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-mono-num text-[11px] font-semibold text-[#575752]">
                              Beat 0{bIdx + 1} · {Number(b.audioDuration || b.duration).toFixed(1)}s
                              {b.audioFile ? " · 已配音" : ""}
                            </span>
                            {draftBeats.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setDraftBeats((prev) => prev.filter((_, i) => i !== bIdx))
                                }
                                className="text-[11px] text-[#8B8B84] hover:text-rose-600"
                              >
                                移除
                              </button>
                            )}
                          </div>
                          <textarea
                            rows={3}
                            value={b.caption}
                            onChange={(e) =>
                              setDraftBeats((prev) =>
                                prev.map((item, i) =>
                                  i === bIdx ? { ...item, caption: e.target.value } : item
                                )
                              )
                            }
                            placeholder="屏幕字幕与默认朗读文案…"
                            className="w-full px-2.5 py-2 text-xs leading-relaxed bg-white border border-[#E6E6E1] rounded-lg focus:outline-none focus:border-[#1F4BF4] resize-none"
                          />
                          <input
                            type="text"
                            value={b.say || ""}
                            onChange={(e) =>
                              setDraftBeats((prev) =>
                                prev.map((item, i) =>
                                  i === bIdx ? { ...item, say: e.target.value || null } : item
                                )
                              )
                            }
                            placeholder="可选：口语读法覆盖（遇到公式符号读不准时填）"
                            className="w-full px-2.5 py-1.5 text-[11px] bg-white border border-[#EFEFEC] rounded-lg text-[#575752] focus:outline-none focus:border-[#1F4BF4]"
                          />
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={handleSaveScene}
                      disabled={savingScene}
                      className="btn-tactile w-full py-2.5 rounded-xl bg-[#1F4BF4] hover:bg-[#163DD6] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                    >
                      {savingScene ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Save className="w-3.5 h-3.5" />
                      )}
                      保存并自动重配本幕语音
                    </button>
                  </>
                ) : inspectorTab === "remix" ? (
                  <div className="space-y-4">
                    <div className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E6E6E1] text-xs text-[#575752] leading-relaxed">
                      用自然语言告诉 AI 如何改造「<strong className="text-[#141413]">{activeScene.chapter}</strong>」，只会重写当前这一幕并重新对齐语音，不影响其他章节。
                    </div>

                    <textarea
                      rows={4}
                      value={remixPrompt}
                      onChange={(e) => setRemixPrompt(e.target.value)}
                      placeholder="例如：把这一幕改成实验数据对比图，强调吞吐量提升 3.2 倍，并把旁白写得更有故事感…"
                      className="w-full px-3 py-2.5 text-xs leading-relaxed bg-[#FAF9F6] border border-[#E6E6E1] rounded-xl focus:outline-none focus:bg-white focus:border-[#1F4BF4] resize-none"
                    />

                    <div className="space-y-1.5">
                      <div className="text-[11px] font-medium text-[#8B8B84]">常用指令灵感</div>
                      <div className="flex flex-col gap-1.5">
                        {QUICK_REMIX_PROMPTS.map((qp, i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => setRemixPrompt(qp)}
                            className="btn-tactile text-left px-3 py-2 rounded-xl text-xs text-[#575752] bg-[#FAF9F6] hover:bg-[#EEF2FF] hover:text-[#1F4BF4] border border-[#EFEFEC]"
                          >
                            {qp}
                          </button>
                        ))}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleRemixScene}
                      disabled={remixing || !remixPrompt.trim()}
                      className="btn-tactile w-full py-2.5 rounded-xl bg-[#1F4BF4] hover:bg-[#163DD6] disabled:opacity-45 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                    >
                      {remixing ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      {remixing ? "AI 正在编写定制动画…" : "让 AI 定制重构这一幕"}
                    </button>

                    {/* Live Custom CS Code Editor (GSAP / D3 / KaTeX / Rough / Canvas 2D) */}
                    <div className="pt-3 border-t border-[#F0F0EC] space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-[#141413]">
                          定制动画源码（kit: Canvas / D3 / GSAP / KaTeX）
                        </span>
                      </div>
                      <textarea
                        rows={9}
                        value={draftCode}
                        onChange={(e) => setDraftCode(e.target.value)}
                        spellCheck={false}
                        placeholder="function mount(root, kit) { ... return (t, s) => { ... }; }"
                        className="w-full px-3 py-2 text-[11px] leading-relaxed font-mono-num bg-[#0D1117] text-[#E6EDF3] border border-[#242B35] rounded-xl focus:outline-none focus:border-[#1F4BF4] resize-y"
                      />
                      <button
                        type="button"
                        onClick={handleSaveCustomCode}
                        disabled={savingCode || !draftCode.trim()}
                        className="btn-tactile w-full py-2 rounded-xl bg-[#141413] hover:bg-[#2A2A28] disabled:opacity-45 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                      >
                        {savingCode ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                        应用并实时运行代码
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {/* Interactive Focus Region Camera Rig Editor for FigureSpotlight scenes */}
                    {activeScene.type === "figure-spotlight" && boundFigureUrl && (
                      <FocusRegionEditor
                        figureUrl={boundFigureUrl}
                        regions={
                          Array.isArray(activeScene.data?.focusRegions) &&
                          activeScene.data.focusRegions.length > 0
                            ? activeScene.data.focusRegions
                            : [{ x: 0.02, y: 0.02, w: 0.96, h: 0.96, label: "全图总览" }]
                        }
                        activeIndex={selectedFocusIdx}
                        onSelectIndex={handleJumpToFocusBeat}
                        onChange={handleUpdateFocusRegions}
                      />
                    )}

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#141413]">
                        已提取原图 ({figures.length})
                      </span>
                      {detail.hasPdf && detail.renderedPages > 0 && (
                        <button
                          type="button"
                          onClick={() => setCropperOpen(true)}
                          className="btn-tactile px-2.5 py-1.5 rounded-lg bg-[#EEF2FF] text-[#1F4BF4] text-xs font-semibold inline-flex items-center gap-1 hover:bg-[#E0E7FF]"
                        >
                          <Crop className="w-3.5 h-3.5" />
                          从论文页框选裁图
                        </button>
                      )}
                    </div>

                    {figures.length === 0 ? (
                      <div className="p-6 rounded-xl bg-[#FAF9F6] border border-[#E6E6E1] text-center text-xs text-[#8B8B84]">
                        尚未提取到论文插图
                        {detail.hasPdf && "，可点击上方按钮从 PDF 原页手动框选。"}
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {figures.map((fig) => {
                          const bound = activeScene.data?.figureId === fig.id;
                          return (
                            <div
                              key={fig.id}
                              onClick={() => handleBindFigure(fig)}
                              className={`p-2.5 rounded-xl border cursor-pointer transition-colors ${
                                bound
                                  ? "border-[#1F4BF4] bg-[#EEF2FF]/45"
                                  : "border-[#E6E6E1] hover:border-[#C5C5BC] bg-white"
                              }`}
                            >
                              <div className="aspect-[16/10] bg-[#FAF9F6] rounded-lg p-2 flex items-center justify-center overflow-hidden mb-2">
                                <img
                                  src={api.figureUrl(projectId, fig.filename)}
                                  alt={fig.label}
                                  className="max-h-full max-w-full object-contain figure-outline"
                                />
                              </div>
                              <div className="flex items-center justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="text-xs font-semibold text-[#141413] truncate">
                                    {fig.label}
                                  </div>
                                  <div className="text-[11px] text-[#8B8B84] truncate">
                                    {fig.source}
                                  </div>
                                </div>
                                <span
                                  className={`text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                                    bound
                                      ? "bg-[#1F4BF4] text-white"
                                      : "bg-[#F2F2EF] text-[#575752]"
                                  }`}
                                >
                                  {bound ? "当前使用" : "应用"}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </aside>
          )}
        </div>
      )}

      <PdfCropperModal
        open={cropperOpen}
        projectId={projectId}
        pageCount={detail.renderedPages || project.pageCount || 1}
        venueHint={[project.venue, project.year].filter(Boolean).join(" ")}
        onClose={() => setCropperOpen(false)}
        onCropped={(fig, allFigs) => {
          setDetail((prev) => (prev ? { ...prev, figures: allFigs } : prev));
          handleBindFigure(fig);
        }}
      />
    </div>
  );
};
