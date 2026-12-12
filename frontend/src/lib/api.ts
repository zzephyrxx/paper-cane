import type {
  AppSettings,
  AspectRatioId,
  BeatSpec,
  EnvironmentInfo,
  FigureAsset,
  FilmSpec,
  LanguageId,
  LengthPresetId,
  NarrationStyleId,
  PipelineEvent,
  ProjectDetailResponse,
  ProjectRecord,
  SceneTypeId,
  ThemeId,
  TransitionId,
  TtsProviderId,
} from "../engine/types";

const API_BASE = "";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, init);
  if (!res.ok) {
    let msg = `请求失败 (${res.status})`;
    try {
      const body = await res.json();
      if (body?.detail) msg = String(body.detail);
    } catch {
      const text = await res.text();
      if (text) msg = text.slice(0, 240);
    }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getEnvironment: () => request<EnvironmentInfo>("/api/environment"),

  getCliModels: (tool: string, refresh = false) =>
    request<{ tool: string; models: { id: string; name: string }[] }>(
      `/api/cli/models?tool=${encodeURIComponent(tool)}&refresh=${refresh}`
    ),

  getSettings: () => request<AppSettings>("/api/settings"),

  saveSettings: (settings: AppSettings) =>
    request<AppSettings>("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(settings),
    }),

  testAiConnection: (settings?: AppSettings) =>
    request<{ ok: boolean; reply: string }>("/api/settings/test-ai", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ settings }),
    }),

  listProjects: () => request<ProjectRecord[]>("/api/projects"),

  getProject: (id: string) => request<ProjectDetailResponse>(`/api/projects/${id}`),

  deleteProject: (id: string) =>
    request<{ ok: boolean }>(`/api/projects/${id}`, { method: "DELETE" }),

  uploadPdf: async (params: {
    file: File;
    theme: ThemeId;
    aspectRatio: AspectRatioId;
    language: LanguageId;
    lengthPreset?: LengthPresetId;
    narrationStyle?: NarrationStyleId;
    ttsProvider: TtsProviderId;
    sfxEnabled?: boolean;
    voice?: string;
    customInstructions?: string;
  }) => {
    const fd = new FormData();
    fd.append("file", params.file);
    fd.append("theme", params.theme);
    fd.append("aspectRatio", params.aspectRatio);
    fd.append("language", params.language);
    if (params.lengthPreset) fd.append("lengthPreset", params.lengthPreset);
    if (params.narrationStyle) fd.append("narrationStyle", params.narrationStyle);
    fd.append("ttsProvider", params.ttsProvider);
    fd.append("sfxEnabled", String(params.sfxEnabled ?? true));
    if (params.voice) fd.append("voice", params.voice);
    if (params.customInstructions) fd.append("customInstructions", params.customInstructions);
    return request<ProjectRecord>("/api/projects/upload", { method: "POST", body: fd });
  },

  createFromArxiv: (params: {
    arxivInput: string;
    theme: ThemeId;
    aspectRatio: AspectRatioId;
    language: LanguageId;
    lengthPreset?: LengthPresetId;
    narrationStyle?: NarrationStyleId;
    ttsProvider: TtsProviderId;
    sfxEnabled?: boolean;
    voice?: string;
    customInstructions?: string;
  }) =>
    request<ProjectRecord>("/api/projects/arxiv", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
    }),

  updateFilmSettings: (
    projectId: string,
    patch: {
      theme?: ThemeId;
      aspectRatio?: AspectRatioId;
      language?: LanguageId;
      lengthPreset?: LengthPresetId;
      narrationStyle?: NarrationStyleId;
      ttsProvider?: TtsProviderId;
      voice?: string;
      voiceRate?: string;
      sfxEnabled?: boolean;
      resynthesizeVoice?: boolean;
    }
  ) =>
    request<{ film: FilmSpec; project: ProjectRecord }>(`/api/projects/${projectId}/settings`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    }),

  replaceFilm: (projectId: string, film: FilmSpec) =>
    request<{ film: FilmSpec; project: ProjectRecord }>(`/api/projects/${projectId}/film`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(film),
    }),

  updateScene: (
    projectId: string,
    sceneId: string,
    patch: {
      chapter?: string;
      title?: string;
      subtitle?: string | null;
      type?: SceneTypeId;
      transition?: TransitionId | null;
      beats?: BeatSpec[];
      data?: Record<string, any>;
      resynthesizeVoice?: boolean;
    }
  ) =>
    request<{ film: FilmSpec; project: ProjectRecord }>(
      `/api/projects/${projectId}/scenes/${sceneId}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      }
    ),

  regenerateScene: (projectId: string, sceneId: string, instruction: string) =>
    request<{ scene: any; film: FilmSpec }>(
      `/api/projects/${projectId}/scenes/${sceneId}/regenerate`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ instruction, resynthesizeVoice: true }),
      }
    ),

  synthesizeAllVoice: (projectId: string) =>
    request<{ film: FilmSpec; project: ProjectRecord }>(
      `/api/projects/${projectId}/voice/synthesize`,
      { method: "POST" }
    ),

  cropFigure: (
    projectId: string,
    payload: { page: number; box: number[]; label: string; source: string }
  ) =>
    request<{ figure: FigureAsset; figures: FigureAsset[] }>(
      `/api/projects/${projectId}/figures/crop`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    ),

  figureUrl: (projectId: string, filename: string) =>
    `${API_BASE}/api/projects/${projectId}/figures/${encodeURIComponent(filename)}`,

  pageUrl: (projectId: string, pageNum: number) =>
    `${API_BASE}/api/projects/${projectId}/pages/${pageNum}`,

  voiceUrl: (projectId: string, filename: string) =>
    `${API_BASE}/api/projects/${projectId}/voice/${encodeURIComponent(filename)}`,

  subscribeEvents: (projectId: string, onEvent: (ev: PipelineEvent) => void): (() => void) => {
    const es = new EventSource(`${API_BASE}/api/projects/${projectId}/events`);
    es.onmessage = (msg) => {
      try {
        const parsed = JSON.parse(msg.data) as PipelineEvent;
        onEvent(parsed);
      } catch {
        // ignore keepalive parse
      }
    };
    return () => es.close();
  },

  exportDownload: async (projectId: string, format: "html" | "mp4", suggestedName: string) => {
    const res = await fetch(`${API_BASE}/api/projects/${projectId}/export/${format}`, {
      method: "POST",
    });
    if (!res.ok) {
      let msg = `导出失败 (${res.status})`;
      try {
        const body = await res.json();
        if (body?.detail) msg = String(body.detail);
      } catch {
        // ignore
      }
      throw new Error(msg);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${suggestedName}.${format}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
};
