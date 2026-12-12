import React, { useMemo, useRef, useState } from "react";
import {
  FileText,
  Film,
  Link2,
  Loader2,
  Play,
  Search,
  Settings,
  Sparkles,
  Trash2,
  Upload,
  CheckCircle2,
  AlertCircle,
  Volume2,
} from "lucide-react";
import { ASPECT_PRESETS, resolveTheme, THEME_ORDER } from "../engine/themes";
import { formatTimecode } from "../engine/timeline";
import type {
  AppSettings,
  AspectRatioId,
  EnvironmentInfo,
  LanguageId,
  LengthPresetId,
  NarrationStyleId,
  ProjectRecord,
  ThemeId,
  TtsProviderId,
} from "../engine/types";
import { api } from "../lib/api";
import { ThemeMiniCard } from "./MorphIcons";

interface LibraryViewProps {
  projects: ProjectRecord[];
  settings: AppSettings;
  env: EnvironmentInfo | null;
  onOpenProject: (projectId: string) => void;
  onProjectCreated: (project: ProjectRecord) => void;
  onProjectDeleted: (projectId: string) => void;
  onOpenSettings: () => void;
  onNotify: (msg: string, tone?: "info" | "error") => void;
}

const CLI_LABEL: Record<string, string> = {
  agy: "Antigravity CLI",
  claude: "Claude CLI",
  codex: "Codex CLI",
};

export const LibraryView: React.FC<LibraryViewProps> = ({
  projects,
  settings,
  env,
  onOpenProject,
  onProjectCreated,
  onProjectDeleted,
  onOpenSettings,
  onNotify,
}) => {
  const [inputMode, setInputMode] = useState<"pdf" | "arxiv">("pdf");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [arxivInput, setArxivInput] = useState("");
  const [theme, setTheme] = useState<ThemeId>(resolveTheme(settings.defaultTheme).id);
  const [aspectRatio, setAspectRatio] = useState<AspectRatioId>(settings.defaultAspectRatio || "16:9");
  const [language, setLanguage] = useState<LanguageId>(settings.defaultLanguage || "zh");
  const [lengthPreset, setLengthPreset] = useState<LengthPresetId>(settings.defaultLengthPreset || "standard");
  const [narrationStyle, setNarrationStyle] = useState<NarrationStyleId>(settings.defaultNarrationStyle || "3b1b");
  const [ttsProvider, setTtsProvider] = useState<TtsProviderId>(settings.defaultTtsProvider || "edge");
  const [sfxEnabled, setSfxEnabled] = useState<boolean>(settings.defaultSfxEnabled ?? true);
  const [customNote, setCustomNote] = useState("");
  const [creating, setCreating] = useState(false);
  const [search, setSearch] = useState("");
  const [spotPos, setSpotPos] = useState<{ x: number; y: number } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const aiReadyLabel = useMemo(() => {
    if (settings.aiMode === "cli") {
      const ok = env?.cli?.[settings.cliTool]?.available;
      const name = CLI_LABEL[settings.cliTool] || settings.cliTool;
      const modelTag = settings.cliModel ? ` · ${settings.cliModel}` : "";
      return {
        ok: Boolean(ok),
        text: ok ? `${name}${modelTag}` : `${name} 未检测到`,
      };
    }
    const hasKey = Boolean(settings.apiKey?.trim());
    return {
      ok: hasKey,
      text: hasKey ? `${settings.apiModel || settings.apiProvider} 已配置` : "需配置 API Key",
    };
  }, [settings, env]);

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.shortTitle.toLowerCase().includes(q) ||
        (p.venue || "").toLowerCase().includes(q) ||
        (p.arxivId || "").toLowerCase().includes(q)
    );
  }, [projects, search]);

  const handleFilePick = (file: File | null) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      onNotify("请选择 .pdf 格式的论文文件", "error");
      return;
    }
    setSelectedFile(file);
    setInputMode("pdf");
  };

  const handleCreate = async () => {
    if (inputMode === "pdf" && !selectedFile) {
      onNotify("请先拖入或选择一篇 PDF 论文", "error");
      return;
    }
    if (inputMode === "arxiv" && !arxivInput.trim()) {
      onNotify("请粘贴 arXiv 编号或链接，例如 1706.03762", "error");
      return;
    }

    setCreating(true);
    try {
      const voice = language === "zh" ? settings.edgeVoiceZh : settings.edgeVoiceEn;
      const rec =
        inputMode === "pdf" && selectedFile
          ? await api.uploadPdf({
              file: selectedFile,
              theme,
              aspectRatio,
              language,
              lengthPreset,
              narrationStyle,
              ttsProvider,
              sfxEnabled,
              voice,
              customInstructions: customNote.trim() || undefined,
            })
          : await api.createFromArxiv({
              arxivInput: arxivInput.trim(),
              theme,
              aspectRatio,
              language,
              lengthPreset,
              narrationStyle,
              ttsProvider,
              sfxEnabled,
              voice,
              customInstructions: customNote.trim() || undefined,
            });
      onProjectCreated(rec);
    } catch (e: any) {
      onNotify(e?.message || "创建任务失败", "error");
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (e: React.MouseEvent, project: ProjectRecord) => {
    e.stopPropagation();
    if (!window.confirm(`确定删除《${project.title}》吗？本地项目文件将一并移除。`)) return;
    try {
      await api.deleteProject(project.id);
      onProjectDeleted(project.id);
      onNotify("项目已删除");
    } catch (err: any) {
      onNotify(err?.message || "删除失败", "error");
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F7F5] text-[#141413] flex flex-col">
      {/* Editorial Top Bar */}
      <header className="sticky top-0 z-30 h-15 bg-[#F7F7F5]/90 backdrop-blur border-b border-[#E6E6E1]">
        <div className="max-w-[1200px] h-full mx-auto px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-[7px] bg-[#1F4BF4] text-white flex items-center justify-center text-xs font-bold shadow-xs">
              P
            </span>
            <span className="font-semibold text-[15px] tracking-tight">paper-cane</span>
            <span className="text-xs text-[#8B8B84] hidden sm:inline">论文动画创作工作台</span>
          </div>

          <button
            type="button"
            onClick={onOpenSettings}
            className="btn-tactile h-9 px-3.5 rounded-xl bg-white border border-[#E6E6E1] hover:border-[#C5C5BC] text-xs font-medium text-[#141413] inline-flex items-center gap-2 shadow-2xs"
          >
            <span
              className={`w-2 h-2 rounded-full ${
                aiReadyLabel.ok ? "bg-emerald-500" : "bg-amber-500"
              }`}
            />
            <span>{aiReadyLabel.text}</span>
            <Settings className="w-3.5 h-3.5 text-[#8B8B84]" />
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-[1200px] w-full mx-auto px-6 pt-9 pb-16 space-y-12">
        {/* Hero + Creation Composer */}
        <section className="space-y-6">
          <div className="max-w-3xl space-y-2">
            <h1 className="font-editorial text-[40px] sm:text-[46px] leading-[1.15] tracking-tight text-[#141413] text-balance">
              上传一篇论文，一键生成可交互的动效解读
            </h1>
            <p className="text-[15px] leading-relaxed text-[#575752] text-pretty">
              自动提取论文原图、编排精准运镜与编辑级架构图，配齐同步语音与轻柔动作音效；出片后可逐幕微调，并导出离线 HTML 或 1080p MP4。
            </p>
          </div>

          {/* React Bits inspired Spotlight Composer Card */}
          <div
            onMouseMove={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              setSpotPos({ x: e.clientX - r.left, y: e.clientY - r.top });
            }}
            onMouseLeave={() => setSpotPos(null)}
            className="relative bg-white border border-[#E6E6E1] rounded-[24px] p-5 sm:p-6 space-y-5 overflow-hidden"
            style={{ boxShadow: "var(--shadow-card)" }}
          >
            {spotPos && (
              <div
                className="pointer-events-none absolute -inset-px rounded-[24px] opacity-60"
                style={{
                  background: `radial-gradient(420px circle at ${spotPos.x}px ${spotPos.y}px, rgba(31,75,244,0.055), transparent 60%)`,
                }}
              />
            )}

            <div className="relative space-y-5">
              {/* Source mode toggle */}
              <div className="flex items-center justify-between gap-4 flex-wrap">
                <div className="inline-flex bg-[#F2F2EF] p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setInputMode("pdf")}
                    className={`btn-tactile px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 ${
                      inputMode === "pdf"
                        ? "bg-white text-[#141413] shadow-xs"
                        : "text-[#575752] hover:text-[#141413]"
                    }`}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    上传本地 PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => setInputMode("arxiv")}
                    className={`btn-tactile px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 ${
                      inputMode === "arxiv"
                        ? "bg-white text-[#141413] shadow-xs"
                        : "text-[#575752] hover:text-[#141413]"
                    }`}
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    粘贴 arXiv 链接 / ID
                  </button>
                </div>

                {!aiReadyLabel.ok && (
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="text-xs text-amber-700 bg-amber-50 border border-amber-200 px-3 py-1 rounded-full hover:bg-amber-100"
                  >
                    尚未配置可用 AI 模型，点此设置 →
                  </button>
                )}
              </div>

              {/* Dropzone / arXiv Input */}
              {inputMode === "pdf" ? (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOver(true);
                  }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOver(false);
                    const f = e.dataTransfer.files?.[0];
                    if (f) handleFilePick(f);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className={`rounded-2xl border-2 border-dashed px-6 py-7 text-center cursor-pointer transition-colors ${
                    dragOver
                      ? "border-[#1F4BF4] bg-[#EEF2FF]/60"
                      : selectedFile
                      ? "border-[#1F4BF4]/55 bg-[#FAF9F6]"
                      : "border-[#DFDFD8] bg-[#FAF9F6] hover:border-[#C5C5BC]"
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/pdf,.pdf"
                    className="hidden"
                    onChange={(e) => handleFilePick(e.target.files?.[0] || null)}
                  />
                  {selectedFile ? (
                    <div className="flex flex-col items-center gap-1.5">
                      <div className="w-11 h-11 rounded-2xl bg-[#EEF2FF] text-[#1F4BF4] flex items-center justify-center">
                        <FileText className="w-5 h-5" />
                      </div>
                      <div className="text-sm font-semibold text-[#141413]">{selectedFile.name}</div>
                      <div className="text-xs text-[#8B8B84] tabular-nums">
                        {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB · 点击更换文件
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-1.5">
                      <div className="w-11 h-11 rounded-2xl bg-white border border-[#E6E6E1] text-[#575752] flex items-center justify-center shadow-2xs">
                        <Upload className="w-5 h-5" />
                      </div>
                      <div className="text-sm font-medium text-[#141413]">
                        将论文 PDF 拖到这里，或点击选择文件
                      </div>
                      <div className="text-xs text-[#8B8B84]">
                        本地 PyMuPDF 无损解析全文与高清插图，数据仅保存在你的本机
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  <input
                    type="text"
                    value={arxivInput}
                    onChange={(e) => setArxivInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleCreate();
                    }}
                    placeholder="粘贴 arXiv 编号或链接，例如 1706.03762 或 https://arxiv.org/abs/2010.11929"
                    className="w-full px-4 py-3.5 text-sm bg-[#FAF9F6] border border-[#E6E6E1] rounded-2xl focus:outline-none focus:bg-white focus:border-[#1F4BF4]"
                  />
                  <div className="flex items-center gap-2 text-xs text-[#8B8B84]">
                    <span>快捷试试：</span>
                    {[
                      { id: "2010.11929", name: "ViT" },
                      { id: "2006.11239", name: "DDPM" },
                      { id: "2104.09864", name: "RoPE" },
                    ].map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setArxivInput(s.id)}
                        className="px-2 py-0.5 rounded-md bg-[#F2F2EF] hover:bg-[#E6E6E1] text-[#575752] font-mono-num"
                      >
                        {s.name} ({s.id})
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Length & Depth + Narration Style Row */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="bg-[#FAF9F6] border border-[#EFEFEC] rounded-2xl p-3 space-y-2">
                  <div className="text-[11px] font-semibold text-[#575752]">篇幅与讲解深度</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        ["concise", "速览精讲", "~1.5m · 5幕"],
                        ["standard", "深度拆解", "~3.5m · 9幕"],
                        ["deep", "硬核大师课", "~6m · 14幕"],
                      ] as const
                    ).map(([id, title, sub]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setLengthPreset(id)}
                        className={`btn-tactile px-2.5 py-2 rounded-xl border text-left ${
                          lengthPreset === id
                            ? "bg-white border-[#1F4BF4] shadow-2xs"
                            : "bg-transparent border-transparent hover:bg-white/70"
                        }`}
                      >
                        <div className="text-xs font-semibold text-[#141413]">{title}</div>
                        <div className="text-[10px] font-mono-num text-[#8B8B84] mt-0.5">{sub}</div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="bg-[#FAF9F6] border border-[#EFEFEC] rounded-2xl p-3 space-y-2">
                  <div className="text-[11px] font-semibold text-[#575752]">口播叙事风格</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        ["3b1b", "3B1B 启发", "直觉推导"],
                        ["popular", "硬核科普", "形象类比"],
                        ["oral", "顶会 Oral", "犀利精炼"],
                      ] as const
                    ).map(([id, title, sub]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setNarrationStyle(id)}
                        className={`btn-tactile px-2.5 py-2 rounded-xl border text-left ${
                          narrationStyle === id
                            ? "bg-white border-[#1F4BF4] shadow-2xs"
                            : "bg-transparent border-transparent hover:bg-white/70"
                        }`}
                      >
                        <div className="text-xs font-semibold text-[#141413]">{title}</div>
                        <div className="text-[10px] text-[#8B8B84] mt-0.5">{sub}</div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* 4 Cinema Visual Style Cards */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#575752]">选择无边框视觉风格（出片后随时可实时切换）</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {THEME_ORDER.map((tid) => (
                    <ThemeMiniCard
                      key={tid}
                      themeId={tid}
                      selected={theme === tid}
                      onSelect={() => setTheme(tid)}
                    />
                  ))}
                </div>
              </div>

              {/* Aspect Ratio + Language + TTS + SFX + Primary CTA */}
              <div className="pt-3 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-t border-[#F0F0EC]">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex items-center gap-1 bg-[#F7F7F5] border border-[#E6E6E1] p-1 rounded-xl">
                    {(Object.keys(ASPECT_PRESETS) as AspectRatioId[]).map((ar) => (
                      <button
                        key={ar}
                        type="button"
                        onClick={() => setAspectRatio(ar)}
                        className={`btn-tactile px-2.5 py-1 rounded-lg text-xs font-mono-num font-medium ${
                          aspectRatio === ar ? "bg-white text-[#141413] shadow-xs" : "text-[#575752]"
                        }`}
                      >
                        {ar}
                      </button>
                    ))}
                  </div>

                  <div className="inline-flex items-center gap-1 bg-[#F7F7F5] border border-[#E6E6E1] p-1 rounded-xl">
                    {(
                      [
                        ["zh", "中文解读"],
                        ["en", "English"],
                      ] as const
                    ).map(([code, lbl]) => (
                      <button
                        key={code}
                        type="button"
                        onClick={() => setLanguage(code)}
                        className={`btn-tactile px-2.5 py-1 rounded-lg text-xs font-medium ${
                          language === code ? "bg-white text-[#141413] shadow-xs" : "text-[#575752]"
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>

                  <select
                    value={ttsProvider}
                    onChange={(e) => setTtsProvider(e.target.value as TtsProviderId)}
                    className="h-8 px-2.5 rounded-xl bg-[#F7F7F5] border border-[#E6E6E1] text-xs font-medium text-[#141413] focus:outline-none focus:border-[#1F4BF4]"
                  >
                    <option value="edge">配音：Edge TTS（免费）</option>
                    <option value="openai">配音：OpenAI TTS</option>
                    <option value="mute">静音纯动画</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => setSfxEnabled((v) => !v)}
                    className={`btn-tactile h-8 px-2.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 ${
                      sfxEnabled
                        ? "bg-[#EEF2FF] border-[#1F4BF4]/35 text-[#1F4BF4]"
                        : "bg-[#F7F7F5] border-[#E6E6E1] text-[#8B8B84]"
                    }`}
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    动作音效 {sfxEnabled ? "开" : "关"}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleCreate}
                  disabled={creating}
                  className="btn-tactile h-11 px-6 rounded-xl bg-[#1F4BF4] hover:bg-[#163DD6] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-sm disabled:opacity-55 shrink-0"
                >
                  {creating ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4" />
                  )}
                  一键制作动画
                </button>
              </div>

              <input
                type="text"
                value={customNote}
                onChange={(e) => setCustomNote(e.target.value)}
                placeholder="可选导演提示：例如「重点讲解 Figure 1 的三个模块运镜，再展示实验对比收益，控制在 2 分钟左右」"
                className="w-full px-3.5 py-2 text-xs bg-[#FAF9F6] border border-[#EFEFEC] rounded-xl text-[#575752] placeholder:text-[#A3A39B] focus:outline-none focus:bg-white focus:border-[#D4D4CD]"
              />
            </div>
          </div>
        </section>

        {/* Project Library Grid */}
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-2.5">
              <h2 className="text-lg font-semibold tracking-tight text-[#141413]">作品库</h2>
              <span className="font-mono-num text-xs font-medium px-2 py-0.5 rounded-full bg-[#EFEFEC] text-[#575752]">
                {projects.length}
              </span>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-[#8B8B84] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="搜索论文标题、会议或编号…"
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-[#E6E6E1] rounded-xl focus:outline-none focus:border-[#1F4BF4]"
              />
            </div>
          </div>

          {filteredProjects.length === 0 ? (
            <div className="bg-white border border-[#E6E6E1] rounded-2xl p-12 text-center space-y-2">
              <Film className="w-7 h-7 text-[#A3A39B] mx-auto" />
              <div className="text-sm font-medium text-[#575752]">还没有匹配的作品</div>
              <div className="text-xs text-[#8B8B84]">在上方拖入一篇论文 PDF 或粘贴 arXiv 链接即可开始制作</div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredProjects.map((project) => {
                const coverUrl = project.coverFigure
                  ? api.figureUrl(project.id, project.coverFigure)
                  : null;
                const themeObj = resolveTheme(project.theme);

                return (
                  <article
                    key={project.id}
                    onClick={() => onOpenProject(project.id)}
                    className="group bg-white border border-[#E6E6E1] hover:border-[#C5C5BC] rounded-[20px] overflow-hidden cursor-pointer flex flex-col transition-shadow hover:shadow-md"
                    style={{ boxShadow: "var(--shadow-card)" }}
                  >
                    <div
                      className="relative aspect-[16/10] p-4 flex items-center justify-center overflow-hidden border-b border-[#EFEFEC]"
                      style={{ background: themeObj.bg }}
                    >
                      {coverUrl ? (
                        <img
                          src={coverUrl}
                          alt={project.title}
                          className="max-h-full max-w-full object-contain rounded-lg bg-white p-2 figure-outline shadow-xs transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      ) : (
                        <div className="text-center px-4">
                          <div
                            className="text-2xl font-bold leading-tight line-clamp-2"
                            style={{ color: themeObj.ink, fontFamily: themeObj.titleFont }}
                          >
                            {project.shortTitle}
                          </div>
                        </div>
                      )}

                      <div className="absolute top-3 left-3 flex items-center gap-1.5">
                        <span
                          className="px-2 py-0.5 rounded-full text-[10px] font-semibold border shadow-2xs"
                          style={{
                            background: themeObj.isDark ? "rgba(7,10,18,0.82)" : "rgba(255,255,255,0.92)",
                            color: themeObj.ink,
                            borderColor: themeObj.hairline,
                          }}
                        >
                          {themeObj.shortName}
                        </span>
                        {project.isDemo && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-white/95 text-[#1F4BF4] border border-black/5 shadow-2xs">
                            精选示例
                          </span>
                        )}
                        {project.status === "processing" && (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-[#1F4BF4] text-white inline-flex items-center gap-1">
                            <Loader2 className="w-3 h-3 animate-spin" />
                            制作中 {project.progress}%
                          </span>
                        )}
                        {project.status === "error" && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200 inline-flex items-center gap-1">
                            <AlertCircle className="w-3 h-3" />
                            需处理
                          </span>
                        )}
                      </div>

                      <div className="absolute right-3 bottom-3 w-9 h-9 rounded-full bg-[#141413]/85 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                        <Play className="w-4 h-4 translate-x-0.5" fill="currentColor" />
                      </div>
                    </div>

                    <div className="p-4 flex-1 flex flex-col gap-2">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-[15px] font-semibold text-[#141413] leading-snug line-clamp-2 text-balance">
                          {project.title}
                        </h3>
                        <button
                          type="button"
                          onClick={(e) => handleDelete(e, project)}
                          title="删除项目"
                          className="btn-tactile w-7 h-7 rounded-lg text-[#A3A39B] hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center shrink-0 opacity-0 group-hover:opacity-100"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="mt-auto pt-2 flex items-center justify-between text-xs text-[#8B8B84]">
                        <span className="truncate">
                          {[project.venue, project.year].filter(Boolean).join(" · ") || "本地论文"}
                        </span>
                        <span className="font-mono-num shrink-0 flex items-center gap-1.5">
                          {project.status === "ready" && (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          )}
                          {project.sceneCount} 幕 · {formatTimecode(project.durationSec)}
                        </span>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      <footer className="border-t border-[#E6E6E1] py-5 px-6 text-center text-xs text-[#8B8B84]">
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
