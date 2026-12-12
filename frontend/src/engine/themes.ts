import type { AspectRatioId, ThemeId } from "./types";

export interface StageTheme {
  id: ThemeId;
  name: string;
  shortName: string;
  tagline: string;
  isDark: boolean;
  bg: string;
  bgDeep: string;
  surface: string;
  surfaceSubtle: string;
  hairline: string;
  hairlineStrong: string;
  ink: string;
  inkSecondary: string;
  inkMuted: string;
  accent: string;
  accentGlow: string;
  accentSoft: string;
  accentInk: string;
  secondary: string;
  secondarySoft: string;
  warm: string;
  warmSoft: string;
  danger: string;
  dangerSoft: string;
  scrimTop: string;
  scrimBottom: string;
  captionInk: string;
  titleFont: string;
  bodyFont: string;
  monoFont: string;
  pattern: "obsidian" | "distill" | "quantum" | "monograph";
  swatch: [string, string, string];
}

export const STAGE_THEMES: Record<ThemeId, StageTheme> = {
  "cinema-obsidian": {
    id: "cinema-obsidian",
    name: "3B1B 暗夜影院",
    shortName: "暗夜影院",
    tagline: "无框深空舞台 · 发光张量与动态场",
    isDark: true,
    bg: "#070A12",
    bgDeep: "#04060B",
    surface: "rgba(255, 255, 255, 0.04)",
    surfaceSubtle: "rgba(255, 255, 255, 0.025)",
    hairline: "rgba(255, 255, 255, 0.09)",
    hairlineStrong: "rgba(56, 189, 248, 0.36)",
    ink: "#F4F7FC",
    inkSecondary: "#A9B6CE",
    inkMuted: "#687690",
    accent: "#38BDF8",
    accentGlow: "rgba(56, 189, 248, 0.34)",
    accentSoft: "rgba(56, 189, 248, 0.12)",
    accentInk: "#04131E",
    secondary: "#A78BFA",
    secondarySoft: "rgba(167, 139, 250, 0.14)",
    warm: "#FBBF24",
    warmSoft: "rgba(251, 191, 36, 0.14)",
    danger: "#FB7185",
    dangerSoft: "rgba(251, 113, 133, 0.14)",
    scrimTop: "rgba(7, 10, 18, 0)",
    scrimBottom: "rgba(4, 6, 11, 0.92)",
    captionInk: "#F8FAFC",
    titleFont: '"Inter Tight", "PingFang SC", "Noto Sans SC", sans-serif',
    bodyFont: '"Inter", "PingFang SC", "Noto Sans SC", sans-serif',
    monoFont: '"JetBrains Mono", ui-monospace, monospace',
    pattern: "obsidian",
    swatch: ["#070A12", "#38BDF8", "#A78BFA"],
  },
  "distill-paper": {
    id: "distill-paper",
    name: "Distill 期刊白",
    shortName: "Distill 白",
    tagline: "无框交互论文 · 极细标尺与清爽留白",
    isDark: false,
    bg: "#FCFCFA",
    bgDeep: "#F3F2EC",
    surface: "rgba(15, 20, 30, 0.028)",
    surfaceSubtle: "rgba(15, 20, 30, 0.015)",
    hairline: "rgba(15, 20, 30, 0.10)",
    hairlineStrong: "rgba(29, 78, 216, 0.32)",
    ink: "#0F141E",
    inkSecondary: "#454D5E",
    inkMuted: "#848C9E",
    accent: "#1D4ED8",
    accentGlow: "rgba(29, 78, 216, 0.18)",
    accentSoft: "rgba(29, 78, 216, 0.08)",
    accentInk: "#FFFFFF",
    secondary: "#0D9488",
    secondarySoft: "rgba(13, 148, 136, 0.10)",
    warm: "#D97706",
    warmSoft: "rgba(217, 119, 6, 0.11)",
    danger: "#DC2626",
    dangerSoft: "rgba(220, 38, 38, 0.10)",
    scrimTop: "rgba(252, 252, 250, 0)",
    scrimBottom: "rgba(252, 252, 250, 0.96)",
    captionInk: "#0F141E",
    titleFont: '"Source Serif 4", "Songti SC", "Noto Serif SC", Georgia, serif',
    bodyFont: '"IBM Plex Sans", "PingFang SC", "Noto Sans SC", sans-serif',
    monoFont: '"JetBrains Mono", ui-monospace, monospace',
    pattern: "distill",
    swatch: ["#FCFCFA", "#1D4ED8", "#0D9488"],
  },
  "quantum-indigo": {
    id: "quantum-indigo",
    name: "深空科研蓝图",
    shortName: "科研蓝图",
    tagline: "精密遥测网格 · 激光青与系统架构感",
    isDark: true,
    bg: "#061326",
    bgDeep: "#030B17",
    surface: "rgba(125, 211, 252, 0.055)",
    surfaceSubtle: "rgba(125, 211, 252, 0.028)",
    hairline: "rgba(125, 211, 252, 0.14)",
    hairlineStrong: "rgba(45, 212, 191, 0.44)",
    ink: "#ECF6FF",
    inkSecondary: "#A8CAE8",
    inkMuted: "#5F86AC",
    accent: "#2DD4BF",
    accentGlow: "rgba(45, 212, 191, 0.34)",
    accentSoft: "rgba(45, 212, 191, 0.14)",
    accentInk: "#031C1A",
    secondary: "#7DD3FC",
    secondarySoft: "rgba(125, 211, 252, 0.14)",
    warm: "#FCD34D",
    warmSoft: "rgba(252, 211, 77, 0.14)",
    danger: "#FB7185",
    dangerSoft: "rgba(251, 113, 133, 0.15)",
    scrimTop: "rgba(6, 19, 38, 0)",
    scrimBottom: "rgba(3, 11, 23, 0.94)",
    captionInk: "#ECF6FF",
    titleFont: '"Barlow Condensed", "PingFang SC", "Noto Sans SC", sans-serif',
    bodyFont: '"Inter", "PingFang SC", "Noto Sans SC", sans-serif',
    monoFont: '"JetBrains Mono", ui-monospace, monospace',
    pattern: "quantum",
    swatch: ["#061326", "#2DD4BF", "#7DD3FC"],
  },
  "minimal-monograph": {
    id: "minimal-monograph",
    name: "瑞士极简画廊",
    shortName: "瑞士画廊",
    tagline: "温润画廊纸 · 锐利红黑与零多余线条",
    isDark: false,
    bg: "#F4F3EE",
    bgDeep: "#EAE8E0",
    surface: "rgba(17, 17, 16, 0.032)",
    surfaceSubtle: "rgba(17, 17, 16, 0.018)",
    hairline: "rgba(17, 17, 16, 0.11)",
    hairlineStrong: "rgba(225, 29, 72, 0.35)",
    ink: "#111110",
    inkSecondary: "#454440",
    inkMuted: "#84827B",
    accent: "#E11D48",
    accentGlow: "rgba(225, 29, 72, 0.18)",
    accentSoft: "rgba(225, 29, 72, 0.09)",
    accentInk: "#FFFFFF",
    secondary: "#111110",
    secondarySoft: "rgba(17, 17, 16, 0.07)",
    warm: "#B45309",
    warmSoft: "rgba(180, 83, 9, 0.10)",
    danger: "#E11D48",
    dangerSoft: "rgba(225, 29, 72, 0.10)",
    scrimTop: "rgba(244, 243, 238, 0)",
    scrimBottom: "rgba(244, 243, 238, 0.96)",
    captionInk: "#111110",
    titleFont: '"Inter Tight", "PingFang SC", "Noto Sans SC", sans-serif',
    bodyFont: '"Inter", "PingFang SC", "Noto Sans SC", sans-serif',
    monoFont: '"JetBrains Mono", ui-monospace, monospace',
    pattern: "monograph",
    swatch: ["#F4F3EE", "#E11D48", "#111110"],
  },
};

export const THEME_ORDER: ThemeId[] = [
  "cinema-obsidian",
  "distill-paper",
  "quantum-indigo",
  "minimal-monograph",
];

const LEGACY_MAP: Record<string, ThemeId> = {
  "editorial-light": "distill-paper",
  "keynote-dark": "cinema-obsidian",
  "minimal-whiteboard": "minimal-monograph",
  "academic-defense": "distill-paper",
  "swiss-grid": "minimal-monograph",
  "consulting-clean": "distill-paper",
  "blueprint-lab": "quantum-indigo",
};

export function resolveTheme(id: string | undefined | null): StageTheme {
  if (!id) return STAGE_THEMES["cinema-obsidian"];
  if (id in STAGE_THEMES) return STAGE_THEMES[id as ThemeId];
  if (id in LEGACY_MAP) return STAGE_THEMES[LEGACY_MAP[id]];
  return STAGE_THEMES["cinema-obsidian"];
}

export interface AspectDimensions {
  id: AspectRatioId;
  label: string;
  shortLabel: string;
  width: number;
  height: number;
  isPortrait: boolean;
}

export const ASPECT_PRESETS: Record<AspectRatioId, AspectDimensions> = {
  "16:9": {
    id: "16:9",
    label: "16:9 横屏影院",
    shortLabel: "16:9",
    width: 1920,
    height: 1080,
    isPortrait: false,
  },
  "3:4": {
    id: "3:4",
    label: "3:4 深度图文",
    shortLabel: "3:4",
    width: 1080,
    height: 1440,
    isPortrait: true,
  },
  "9:16": {
    id: "9:16",
    label: "9:16 竖屏短视频",
    shortLabel: "9:16",
    width: 1080,
    height: 1920,
    isPortrait: true,
  },
};
