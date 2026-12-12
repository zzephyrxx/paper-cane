export type ThemeId =
  | "cinema-obsidian"
  | "distill-paper"
  | "quantum-indigo"
  | "minimal-monograph";
export type AspectRatioId = "16:9" | "3:4" | "9:16";
export type LanguageId = "zh" | "en";
export type LengthPresetId = "concise" | "standard" | "deep";
export type NarrationStyleId = "3b1b" | "oral" | "popular";
export type TtsProviderId = "edge" | "openai" | "mute";
export type AiModeId = "api" | "cli";
export type ApiProviderId = "openai" | "anthropic" | "gemini" | "openai-compatible";
export type CliToolId = "agy" | "claude" | "codex";
export type TransitionId = "wipe" | "mask" | "cross-blur" | "zoom-fade";

export type SceneTypeId =
  | "custom-code"
  | "title-hero"
  | "mechanism-duel"
  | "problem-contrast"
  | "figure-spotlight"
  | "tensor-pipeline"
  | "attention-matrix"
  | "architecture-flow"
  | "step-timeline"
  | "metric-chart"
  | "equation-walkthrough"
  | "insight-quote"
  | "key-takeaways"
  | "outro-credits";

export interface BeatSpec {
  id: string;
  caption: string;
  say?: string | null;
  duration: number;
  audioFile?: string | null;
  audioDuration?: number | null;
  focusIndex?: number | null;
}

export interface SceneSpec {
  id: string;
  type: SceneTypeId;
  chapter: string;
  title: string;
  subtitle?: string | null;
  transition?: TransitionId | null;
  beats: BeatSpec[];
  data: Record<string, any>;
}

export interface FilmMeta {
  title: string;
  shortTitle: string;
  subtitle?: string | null;
  authors: string[];
  venue?: string | null;
  year?: string | null;
  arxivId?: string | null;
  brand: string;
}

export interface FilmSettings {
  theme: ThemeId;
  aspectRatio: AspectRatioId;
  language: LanguageId;
  lengthPreset?: LengthPresetId;
  narrationStyle?: NarrationStyleId;
  ttsProvider: TtsProviderId;
  voice: string;
  voiceRate: string;
  sfxEnabled?: boolean;
}

export interface FilmSpec {
  version: string;
  id: string;
  meta: FilmMeta;
  settings: FilmSettings;
  scenes: SceneSpec[];
}

export interface FigureAsset {
  id: string;
  filename: string;
  label: string;
  source: string;
  page: number;
  box?: number[] | null;
  width: number;
  height: number;
}

export interface ProjectRecord {
  id: string;
  title: string;
  shortTitle: string;
  arxivId?: string | null;
  venue?: string | null;
  year?: string | null;
  authors: string[];
  pageCount: number;
  status: "queued" | "processing" | "ready" | "error";
  stage: string;
  progress: number;
  error?: string | null;
  createdAt: string;
  updatedAt: string;
  theme: ThemeId;
  aspectRatio: AspectRatioId;
  language: LanguageId;
  lengthPreset?: LengthPresetId;
  narrationStyle?: NarrationStyleId;
  sceneCount: number;
  durationSec: number;
  coverFigure?: string | null;
  isDemo: boolean;
}

export interface PipelineEvent {
  ts: number;
  stage: string;
  progress: number;
  message: string;
  status: string;
  error?: string | null;
}

export interface ProjectDetailResponse {
  project: ProjectRecord;
  film: FilmSpec | null;
  figures: FigureAsset[];
  hasPdf: boolean;
  renderedPages: number;
  events: PipelineEvent[];
}

export interface AppSettings {
  aiMode: AiModeId;
  apiProvider: ApiProviderId;
  apiBaseUrl: string;
  apiKey: string;
  apiModel: string;
  cliTool: CliToolId;
  cliModel: string;
  cliAllowTools?: boolean;
  defaultTheme: ThemeId;
  defaultAspectRatio: AspectRatioId;
  defaultLanguage: LanguageId;
  defaultLengthPreset?: LengthPresetId;
  defaultNarrationStyle?: NarrationStyleId;
  defaultTtsProvider: TtsProviderId;
  defaultSfxEnabled?: boolean;
  edgeVoiceZh: string;
  edgeVoiceEn: string;
  voiceRate: string;
  openaiTtsBaseUrl: string;
  openaiTtsApiKey: string;
  openaiTtsModel: string;
  openaiTtsVoice: string;
}

export interface EnvironmentInfo {
  cli: {
    agy: { available: boolean; path?: string | null };
    claude: { available: boolean; path?: string | null };
    codex: { available: boolean; path?: string | null };
  };
  ffmpeg: { available: boolean; path?: string | null };
  chrome: { available: boolean; path?: string | null };
  voices: { id: string; name: string; lang: LanguageId }[];
}
