import React from "react";
import type { StageTheme } from "../themes";
import { EZ, pr, revealStyle, seededHash } from "../motion";
import type { EvaluatedFrame } from "../timeline";
import type { FilmSpec } from "../types";

export interface SceneRenderProps {
  film: FilmSpec;
  frame: EvaluatedFrame;
  theme: StageTheme;
  width: number;
  height: number;
  isPortrait: boolean;
  resolveFigureUrl: (figureId: string) => string | null;
}

/**
 * Deterministic living ambient cinema backdrop (100% pure function of t).
 * Gives every frame organic motion-graphics depth without cluttering readability.
 */
export const StageBackdrop: React.FC<{
  theme: StageTheme;
  width: number;
  height: number;
  t: number;
  progress: number;
}> = ({ theme, width, height, t, progress }) => {
  if (theme.pattern === "obsidian") {
    // Subtle drifting vector-field nodes + soft dual nebula glow
    const nodes = Array.from({ length: 18 }, (_, i) => {
      const bx = seededHash(i * 11 + 3) * width;
      const by = seededHash(i * 17 + 7) * height;
      const driftX = Math.sin(t * 0.25 + i * 1.3) * 28;
      const driftY = Math.cos(t * 0.22 + i * 1.9) * 22;
      return { x: bx + driftX, y: by + driftY, r: 1.8 + seededHash(i * 5) * 2.2 };
    });

    return (
      <svg
        width={width}
        height={height}
        style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
      >
        <defs>
          <radialGradient id="pc-obs-g1" cx="18%" cy="15%" r="55%">
            <stop offset="0%" stopColor={theme.accent} stopOpacity="0.14" />
            <stop offset="100%" stopColor={theme.accent} stopOpacity="0" />
          </radialGradient>
          <radialGradient id="pc-obs-g2" cx="84%" cy="82%" r="52%">
            <stop offset="0%" stopColor={theme.secondary} stopOpacity="0.12" />
            <stop offset="100%" stopColor={theme.secondary} stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width={width} height={height} fill={theme.bg} />
        <ellipse
          cx={width * 0.2 + Math.sin(t * 0.15) * 60}
          cy={height * 0.18}
          rx={width * 0.52}
          ry={height * 0.52}
          fill="url(#pc-obs-g1)"
        />
        <ellipse
          cx={width * 0.82 - Math.cos(t * 0.12) * 50}
          cy={height * 0.82}
          rx={width * 0.48}
          ry={height * 0.48}
          fill="url(#pc-obs-g2)"
        />
        {/* Delicate ambient constellation edges */}
        {nodes.map((a, i) =>
          nodes.slice(i + 1).map((b, j) => {
            const d = Math.hypot(a.x - b.x, a.y - b.y);
            if (d > 340) return null;
            return (
              <line
                key={`${i}-${j}`}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke={theme.accent}
                strokeOpacity={((1 - d / 340) * 0.11).toFixed(3)}
                strokeWidth="1"
              />
            );
          })
        )}
        {nodes.map((n, i) => (
          <circle key={i} cx={n.x} cy={n.y} r={n.r} fill={theme.accent} opacity="0.22" />
        ))}
      </svg>
    );
  }

  if (theme.pattern === "quantum") {
    const scanY = ((t * 36) % (height + 240)) - 120;
    return (
      <svg
        width={width}
        height={height}
        style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
      >
        <defs>
          <pattern id="pc-q-grid" width="80" height="80" patternUnits="userSpaceOnUse">
            <path d="M 80 0 L 0 0 0 80" fill="none" stroke="rgba(125,211,252,0.065)" strokeWidth="1" />
          </pattern>
          <linearGradient id="pc-q-scan" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={theme.accent} stopOpacity="0" />
            <stop offset="50%" stopColor={theme.accent} stopOpacity="0.06" />
            <stop offset="100%" stopColor={theme.accent} stopOpacity="0" />
          </linearGradient>
        </defs>
        <rect width={width} height={height} fill={theme.bg} />
        <rect width={width} height={height} fill="url(#pc-q-grid)" />
        <rect x="0" y={scanY} width={width} height="120" fill="url(#pc-q-scan)" />
      </svg>
    );
  }

  if (theme.pattern === "monograph") {
    return (
      <svg
        width={width}
        height={height}
        style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
      >
        <rect width={width} height={height} fill={theme.bg} />
        {[0.08, 0.36, 0.64, 0.92].map((rx, idx) => (
          <line
            key={idx}
            x1={width * rx}
            y1={0}
            x2={width * rx}
            y2={height}
            stroke={theme.hairline}
            strokeWidth="1"
          />
        ))}
      </svg>
    );
  }

  // Distill Paper: pure open editorial light space with whisper-soft tint
  return (
    <svg
      width={width}
      height={height}
      style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
    >
      <defs>
        <radialGradient id="pc-distill-tint" cx="85%" cy="12%" r="55%">
          <stop offset="0%" stopColor={theme.accent} stopOpacity="0.045" />
          <stop offset="100%" stopColor={theme.accent} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width={width} height={height} fill={theme.bg} />
      <rect width={width} height={height} fill="url(#pc-distill-tint)" />
      <rect x="0" y="0" width={Math.max(80, width * progress)} height="3" fill={theme.accent} opacity="0.7" />
    </svg>
  );
};

/**
 * Whisper-quiet cinema top HUD — zero clunky pills or heavy borders.
 */
export const StageTopBar: React.FC<{
  film: FilmSpec;
  frame: EvaluatedFrame;
  theme: StageTheme;
  isPortrait: boolean;
}> = ({ film, frame, theme, isPortrait }) => {
  const sceneNum = String(frame.sceneIndex + 1).padStart(2, "0");
  const totalCount = String(Math.max(1, film.scenes.length)).padStart(2, "0");
  const padX = isPortrait ? 56 : 88;

  return (
    <div
      style={{
        position: "absolute",
        left: padX,
        right: padX,
        top: 34,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        zIndex: 12,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        <span
          style={{
            fontFamily: theme.monoFont,
            fontVariantNumeric: "tabular-nums",
            fontSize: 18,
            fontWeight: 700,
            color: theme.accent,
            letterSpacing: "0.04em",
          }}
        >
          {sceneNum} / {totalCount}
        </span>
        <span style={{ width: 22, height: 1, background: theme.hairlineStrong, display: "inline-block" }} />
        <span
          style={{
            fontFamily: theme.bodyFont,
            fontSize: 19,
            fontWeight: 500,
            color: theme.inkSecondary,
          }}
        >
          {frame.scene.chapter}
        </span>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 9, opacity: 0.78 }}>
        <span
          style={{
            width: 7,
            height: 7,
            borderRadius: 999,
            background: theme.accent,
            boxShadow: `0 0 12px ${theme.accentGlow}`,
          }}
        />
        <span
          style={{
            fontFamily: theme.monoFont,
            fontSize: 17,
            fontWeight: 600,
            color: theme.ink,
            letterSpacing: "0.02em",
          }}
        >
          {film.meta.brand || "paper-cane"}
        </span>
      </div>
    </div>
  );
};

/**
 * Clean borderless open-canvas SceneHeader.
 */
export const SceneHeader: React.FC<{
  title: string;
  subtitle?: string | null;
  localTime: number;
  theme: StageTheme;
  isPortrait: boolean;
  compact?: boolean;
}> = ({ title, subtitle, localTime, theme, isPortrait, compact = false }) => {
  const titleAnim = revealStyle(localTime, 0.04, 0.56, "mask");
  const subAnim = revealStyle(localTime, 0.16, 0.5, "up-blur", { dist: 14 });
  const ruleP = EZ.expo(pr(localTime, 0.08, 0.6));

  return (
    <div style={{ marginBottom: compact ? 18 : isPortrait ? 26 : 22 }}>
      <h2
        style={{
          margin: 0,
          fontFamily: theme.titleFont,
          fontSize: compact ? 42 : isPortrait ? 48 : 50,
          lineHeight: 1.12,
          fontWeight: 700,
          color: theme.ink,
          letterSpacing: "-0.028em",
          textWrap: "balance",
          ...titleAnim,
        }}
      >
        {title}
      </h2>
      {subtitle && (
        <div
          style={{
            marginTop: 10,
            display: "flex",
            alignItems: "center",
            gap: 14,
            ...subAnim,
          }}
        >
          <span
            style={{
              width: Math.round(32 * ruleP),
              height: 2,
              background: theme.accent,
              flexShrink: 0,
            }}
          />
          <p
            style={{
              margin: 0,
              fontFamily: theme.bodyFont,
              fontSize: compact ? 21 : 23,
              lineHeight: 1.4,
              color: theme.inkSecondary,
            }}
          >
            {subtitle}
          </p>
        </div>
      )}
    </div>
  );
};

/**
 * Cinema-grade borderless subtitle overlay with soft gradient scrim — ZERO boxy rectangle!
 */
export const CaptionBar: React.FC<{
  caption: string;
  beatLocalTime: number;
  beatProgress: number;
  theme: StageTheme;
  isPortrait: boolean;
}> = ({ caption, beatLocalTime, beatProgress, theme, isPortrait }) => {
  if (!caption) return null;
  const enterAnim = revealStyle(beatLocalTime, 0, 0.34, "up-blur", { dist: 10 });
  const padX = isPortrait ? 52 : 140;

  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 0,
        padding: isPortrait ? `64px ${padX}px 44px` : `58px ${padX}px 32px`,
        background: `linear-gradient(to bottom, ${theme.scrimTop} 0%, ${theme.scrimBottom} 74%)`,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        zIndex: 25,
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          maxWidth: isPortrait ? 940 : 1420,
          fontFamily: theme.bodyFont,
          fontSize: isPortrait ? 28 : 28,
          lineHeight: 1.48,
          fontWeight: 500,
          textAlign: "center",
          color: theme.captionInk,
          textShadow: theme.isDark ? "0 2px 18px rgba(0,0,0,0.85)" : "none",
          letterSpacing: "0.005em",
          ...enterAnim,
        }}
      >
        {caption}
      </div>
      {/* Hairline subtle beat timer bar */}
      <div
        style={{
          marginTop: 14,
          width: isPortrait ? 180 : 240,
          height: 2,
          background: theme.hairline,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            height: "100%",
            width: `${Math.round(beatProgress * 100)}%`,
            background: theme.accent,
          }}
        />
      </div>
    </div>
  );
};

export const OutroCreditsScene: React.FC<SceneRenderProps> = ({
  film,
  frame,
  theme,
  isPortrait,
}) => {
  const t = frame.sceneLocalTime;
  const block1 = revealStyle(t, 0.08, 0.65, "up-blur", { dist: 24 });
  const block2 = revealStyle(t, 0.36, 0.62, "pop");
  const authors = (film.meta.authors || []).slice(0, 6).join(" · ");
  const metaLine = [film.meta.venue, film.meta.year, film.meta.arxivId ? `arXiv:${film.meta.arxivId}` : null]
    .filter(Boolean)
    .join(" · ");

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: isPortrait ? "120px 72px" : "96px 160px",
        textAlign: "center",
      }}
    >
      <div style={{ maxWidth: isPortrait ? 880 : 1240, ...block1 }}>
        {metaLine && (
          <div
            style={{
              fontFamily: theme.monoFont,
              fontSize: 21,
              fontWeight: 600,
              color: theme.accent,
              letterSpacing: "0.06em",
              marginBottom: 22,
            }}
          >
            {metaLine}
          </div>
        )}
        <h1
          style={{
            margin: 0,
            fontFamily: theme.titleFont,
            fontSize: isPortrait ? 58 : 68,
            lineHeight: 1.12,
            fontWeight: 700,
            color: theme.ink,
            letterSpacing: "-0.028em",
            textWrap: "balance",
          }}
        >
          {film.meta.title}
        </h1>
        {authors && (
          <p
            style={{
              margin: "22px 0 0",
              fontFamily: theme.bodyFont,
              fontSize: 23,
              lineHeight: 1.5,
              color: theme.inkSecondary,
            }}
          >
            {authors}
          </p>
        )}
      </div>

      {/* Mandatory paper-cane attribution block (AGENTS.md Rule 1) — clean cinema styling */}
      <div
        style={{
          marginTop: 64,
          paddingTop: 32,
          borderTop: `1px solid ${theme.hairline}`,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 18,
          ...block2,
        }}
      >
        <div style={{ fontFamily: theme.bodyFont, fontSize: 24, fontWeight: 500, color: theme.inkSecondary }}>
          本视频由开源工具 paper-cane 生成
        </div>
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 14,
            padding: "11px 28px",
            borderRadius: 999,
            background: theme.accent,
            color: theme.accentInk,
            fontSize: 22,
            fontWeight: 700,
            boxShadow: `0 0 36px ${theme.accentGlow}`,
          }}
        >
          <span>★ Star</span>
          <span style={{ opacity: 0.4 }}>|</span>
          <span style={{ fontFamily: theme.monoFont, fontWeight: 600 }}>zzephyrxx/paper-cane</span>
        </div>
      </div>
    </div>
  );
};
