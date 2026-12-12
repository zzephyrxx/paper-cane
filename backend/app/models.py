from __future__ import annotations

from typing import Any, Literal, Optional
from pydantic import BaseModel, Field, field_validator


ThemeId = Literal[
    "cinema-obsidian",
    "distill-paper",
    "quantum-indigo",
    "minimal-monograph",
]
AspectRatioId = Literal["16:9", "3:4", "9:16"]
LanguageId = Literal["zh", "en"]
TtsProviderId = Literal["edge", "openai", "mute"]
AiModeId = Literal["api", "cli"]
ApiProviderId = Literal["openai", "anthropic", "gemini", "openai-compatible"]
CliToolId = Literal["agy", "claude", "codex"]
LengthPresetId = Literal["concise", "standard", "deep"]
NarrationStyleId = Literal["3b1b", "oral", "popular"]

SceneTypeId = Literal[
    "custom-code",
    "title-hero",
    "mechanism-duel",
    "figure-spotlight",
    "tensor-pipeline",
    "attention-matrix",
    "architecture-flow",
    "step-timeline",
    "metric-chart",
    "equation-walkthrough",
    "insight-quote",
    "key-takeaways",
    "outro-credits",
    "problem-contrast",
]

LEGACY_THEME_MAP: dict[str, ThemeId] = {
    "editorial-light": "distill-paper",
    "keynote-dark": "cinema-obsidian",
    "minimal-whiteboard": "minimal-monograph",
    "academic-defense": "distill-paper",
    "swiss-grid": "minimal-monograph",
    "consulting-clean": "distill-paper",
    "blueprint-lab": "quantum-indigo",
}


def normalize_theme(v: Any) -> str:
    if isinstance(v, str) and v in LEGACY_THEME_MAP:
        return LEGACY_THEME_MAP[v]
    return v


class AppSettings(BaseModel):
    aiMode: AiModeId = "cli"
    apiProvider: ApiProviderId = "openai"
    apiBaseUrl: str = "https://api.openai.com/v1"
    apiKey: str = ""
    apiModel: str = "gpt-4o"
    cliTool: CliToolId = "agy"
    cliModel: str = ""
    cliAllowTools: bool = True

    defaultTheme: ThemeId = "cinema-obsidian"
    defaultAspectRatio: AspectRatioId = "16:9"
    defaultLanguage: LanguageId = "zh"
    defaultLengthPreset: LengthPresetId = "standard"
    defaultNarrationStyle: NarrationStyleId = "3b1b"
    defaultTtsProvider: TtsProviderId = "edge"
    defaultSfxEnabled: bool = True
    edgeVoiceZh: str = "zh-CN-YunxiNeural"
    edgeVoiceEn: str = "en-US-AndrewNeural"
    voiceRate: str = "+12%"

    openaiTtsBaseUrl: str = "https://api.openai.com/v1"
    openaiTtsApiKey: str = ""
    openaiTtsModel: str = "tts-1"
    openaiTtsVoice: str = "alloy"

    @field_validator("defaultTheme", mode="before")
    @classmethod
    def _migrate_default_theme(cls, v: Any) -> Any:
        return normalize_theme(v)


class BeatSpec(BaseModel):
    id: str
    caption: str
    say: Optional[str] = None
    duration: float = 4.2
    audioFile: Optional[str] = None
    audioDuration: Optional[float] = None
    focusIndex: Optional[int] = None


class SceneSpec(BaseModel):
    id: str
    type: SceneTypeId
    chapter: str
    title: str
    subtitle: Optional[str] = None
    transition: Optional[Literal["wipe", "mask", "cross-blur", "zoom-fade"]] = None
    beats: list[BeatSpec] = Field(default_factory=list)
    data: dict[str, Any] = Field(default_factory=dict)


class FilmMeta(BaseModel):
    title: str
    shortTitle: str
    subtitle: Optional[str] = None
    authors: list[str] = Field(default_factory=list)
    venue: Optional[str] = None
    year: Optional[str] = None
    arxivId: Optional[str] = None
    brand: str = "paper-cane"


class FilmSettings(BaseModel):
    theme: ThemeId = "cinema-obsidian"
    aspectRatio: AspectRatioId = "16:9"
    language: LanguageId = "zh"
    lengthPreset: LengthPresetId = "standard"
    narrationStyle: NarrationStyleId = "3b1b"
    ttsProvider: TtsProviderId = "edge"
    voice: str = "zh-CN-YunxiNeural"
    voiceRate: str = "+12%"
    sfxEnabled: bool = True

    @field_validator("theme", mode="before")
    @classmethod
    def _migrate_theme(cls, v: Any) -> Any:
        return normalize_theme(v)


class FilmSpec(BaseModel):
    version: str = "4.0"
    id: str
    meta: FilmMeta
    settings: FilmSettings = Field(default_factory=FilmSettings)
    scenes: list[SceneSpec] = Field(default_factory=list)


class FigureAsset(BaseModel):
    id: str
    filename: str
    label: str
    source: str
    page: int = 1
    box: Optional[list[float]] = None
    width: int = 0
    height: int = 0


class ProjectRecord(BaseModel):
    id: str
    title: str
    shortTitle: str
    arxivId: Optional[str] = None
    venue: Optional[str] = None
    year: Optional[str] = None
    authors: list[str] = Field(default_factory=list)
    pageCount: int = 0
    status: Literal["queued", "processing", "ready", "error"] = "queued"
    stage: str = "queued"
    progress: int = 0
    error: Optional[str] = None
    createdAt: str
    updatedAt: str
    theme: ThemeId = "cinema-obsidian"
    aspectRatio: AspectRatioId = "16:9"
    language: LanguageId = "zh"
    lengthPreset: LengthPresetId = "standard"
    narrationStyle: NarrationStyleId = "3b1b"
    sceneCount: int = 0
    durationSec: float = 0.0
    coverFigure: Optional[str] = None
    isDemo: bool = False

    @field_validator("theme", mode="before")
    @classmethod
    def _migrate_project_theme(cls, v: Any) -> Any:
        return normalize_theme(v)


class CreateFromArxivRequest(BaseModel):
    arxivInput: str
    theme: ThemeId = "cinema-obsidian"
    aspectRatio: AspectRatioId = "16:9"
    language: LanguageId = "zh"
    lengthPreset: LengthPresetId = "standard"
    narrationStyle: NarrationStyleId = "3b1b"
    ttsProvider: TtsProviderId = "edge"
    sfxEnabled: bool = True
    voice: Optional[str] = None
    customInstructions: Optional[str] = None

    @field_validator("theme", mode="before")
    @classmethod
    def _migrate_req_theme(cls, v: Any) -> Any:
        return normalize_theme(v)


class CropFigureRequest(BaseModel):
    page: int
    box: list[float] = Field(..., min_length=4, max_length=4)
    label: str
    source: str


class UpdateSceneRequest(BaseModel):
    chapter: Optional[str] = None
    title: Optional[str] = None
    subtitle: Optional[str] = None
    type: Optional[SceneTypeId] = None
    transition: Optional[Literal["wipe", "mask", "cross-blur", "zoom-fade"]] = None
    beats: Optional[list[BeatSpec]] = None
    data: Optional[dict[str, Any]] = None
    resynthesizeVoice: bool = True


class RegenerateSceneRequest(BaseModel):
    instruction: str
    resynthesizeVoice: bool = True


class UpdateFilmSettingsRequest(BaseModel):
    theme: Optional[ThemeId] = None
    aspectRatio: Optional[AspectRatioId] = None
    language: Optional[LanguageId] = None
    lengthPreset: Optional[LengthPresetId] = None
    narrationStyle: Optional[NarrationStyleId] = None
    ttsProvider: Optional[TtsProviderId] = None
    voice: Optional[str] = None
    voiceRate: Optional[str] = None
    sfxEnabled: Optional[bool] = None
    resynthesizeVoice: bool = False

    @field_validator("theme", mode="before")
    @classmethod
    def _migrate_patch_theme(cls, v: Any) -> Any:
        return normalize_theme(v) if v is not None else None


class TestAiRequest(BaseModel):
    settings: Optional[AppSettings] = None
