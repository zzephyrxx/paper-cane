import React, { useState } from "react";
import { cameraShake, clamp, EZ, lerp, pr, revealStyle } from "../motion";
import { SceneHeader, SceneRenderProps } from "./ScenePrimitives";

export const TitleHeroScene: React.FC<SceneRenderProps> = ({
  film,
  frame,
  theme,
  isPortrait,
}) => {
  const t = frame.sceneLocalTime;
  const tagAnim = revealStyle(t, 0.05, 0.45, "up-blur", { dist: 14 });
  const titleAnim = revealStyle(t, 0.14, 0.72, "mask");
  const ruleP = EZ.expo(pr(t, 0.34, 0.96));
  const hookAnim = revealStyle(t, 0.48, 0.62, "up-blur", { dist: 18 });
  const authorAnim = revealStyle(t, 0.74, 0.55, "up-blur", { dist: 12 });

  const data = frame.scene.data || {};
  const tags: string[] = Array.isArray(data.tags)
    ? data.tags
    : [film.meta.venue, film.meta.year, film.meta.arxivId].filter(Boolean);
  const hookQuestion: string = data.hookQuestion || frame.scene.subtitle || film.meta.subtitle || "";
  const authors = (film.meta.authors || []).slice(0, 5);
  const padX = isPortrait ? 64 : 132;

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        padding: isPortrait ? `164px ${padX}px 200px` : `136px ${padX}px 180px`,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
      }}
    >
      {/* Crisp typographic metadata line — zero bulky pills */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 18,
          marginBottom: 28,
          fontFamily: theme.monoFont,
          fontSize: 20,
          fontWeight: 600,
          color: theme.accent,
          letterSpacing: "0.05em",
          ...tagAnim,
        }}
      >
        {tags.slice(0, 4).map((tag, idx) => (
          <React.Fragment key={idx}>
            {idx > 0 && <span style={{ color: theme.inkMuted }}>·</span>}
            <span style={{ color: idx === 0 ? theme.accent : theme.inkSecondary }}>{tag}</span>
          </React.Fragment>
        ))}
      </div>

      {/* Giant Cinema Title */}
      <h1
        style={{
          margin: 0,
          fontFamily: theme.titleFont,
          fontSize: isPortrait ? 82 : 96,
          lineHeight: 1.06,
          fontWeight: 700,
          color: theme.ink,
          letterSpacing: "-0.032em",
          maxWidth: isPortrait ? "100%" : "88%",
          textWrap: "balance",
          ...titleAnim,
        }}
      >
        {frame.scene.title || film.meta.title}
      </h1>

      {/* Luminous expanding horizon rule */}
      <div
        style={{
          marginTop: 38,
          marginBottom: 38,
          height: 3,
          width: `${Math.round(ruleP * (isPortrait ? 200 : 280))}px`,
          background: `linear-gradient(90deg, ${theme.accent}, ${theme.secondary})`,
          boxShadow: `0 0 24px ${theme.accentGlow}`,
        }}
      />

      {/* Open borderless hook question with vertical laser accent bar */}
      {hookQuestion && (
        <div
          style={{
            maxWidth: isPortrait ? "100%" : "76%",
            paddingLeft: 28,
            borderLeft: `3px solid ${theme.accent}`,
            ...hookAnim,
          }}
        >
          <div
            style={{
              fontFamily: theme.bodyFont,
              fontSize: isPortrait ? 34 : 36,
              lineHeight: 1.42,
              fontWeight: 500,
              color: theme.ink,
              letterSpacing: "-0.015em",
            }}
          >
            {hookQuestion}
          </div>
        </div>
      )}

      {authors.length > 0 && (
        <div
          style={{
            marginTop: 42,
            fontFamily: theme.bodyFont,
            fontSize: 21,
            color: theme.inkMuted,
            ...authorAnim,
          }}
        >
          {authors.join(" · ")}
          {(film.meta.authors || []).length > 5 ? " et al." : ""}
        </div>
      )}
    </div>
  );
};

interface FocusRegion {
  x: number;
  y: number;
  w: number;
  h: number;
  label?: string;
}

/**
 * Full-Bleed Borderless Figure Theater:
 * - No bulky side-panel cards eating 30% of the stage!
 * - Exact mathematically guaranteed zero-clipping Pan & Zoom camera rig
 * - Crisp SVG cutout mask + corner laser brackets [ ] + minimal HUD step dots
 */
export const FigureSpotlightScene: React.FC<SceneRenderProps> = ({
  frame,
  theme,
  width,
  height,
  isPortrait,
  resolveFigureUrl,
}) => {
  const [natSize, setNatSize] = useState<{ w: number; h: number }>({ w: 1200, h: 720 });
  const t = frame.sceneLocalTime;
  const data = frame.scene.data || {};
  const figUrl = data.figureId ? resolveFigureUrl(String(data.figureId)) : null;
  const citation: string = data.citation || "Figure · Original Paper";

  const regions: FocusRegion[] =
    Array.isArray(data.focusRegions) && data.focusRegions.length > 0
      ? data.focusRegions
      : [{ x: 0.02, y: 0.02, w: 0.96, h: 0.96, label: frame.scene.chapter }];

  const currIdx = Math.max(0, Math.min(frame.activeFocusIndex, regions.length - 1));
  const prevIdx = Math.max(0, Math.min(frame.prevFocusIndex, regions.length - 1));
  const curr = regions[currIdx];

  const overview: FocusRegion = { x: 0.01, y: 0.01, w: 0.98, h: 0.98, label: curr.label };
  const fromRegion = frame.beatIndex === 0 ? overview : regions[prevIdx] || overview;
  const camStart = frame.beatIndex === 0 ? 0.35 : 0.0;
  const camP = EZ.inout(pr(frame.beatLocalTime, camStart, camStart + 0.85));

  const rx = lerp(fromRegion.x, curr.x, camP);
  const ry = lerp(fromRegion.y, curr.y, camP);
  const rw = clamp(lerp(fromRegion.w, curr.w, camP), 0.08, 1.0);
  const rh = clamp(lerp(fromRegion.h, curr.h, camP), 0.08, 1.0);

  const padX = isPortrait ? 44 : 84;
  const frameW = width - padX * 2;
  const frameH = height - (isPortrait ? 390 : 350);
  const innerPad = 32;
  const availW = Math.max(240, frameW - innerPad * 2);
  const availH = Math.max(200, frameH - innerPad * 2);

  const imgAspect = natSize.w / Math.max(1, natSize.h);
  const boxAspect = availW / availH;
  const baseW = imgAspect > boxAspect ? availW : availH * imgAspect;
  const baseH = imgAspect > boxAspect ? availW / imgAspect : availH;

  const isOverview = rw > 0.86 && rh > 0.86;
  const fw = rw * baseW;
  const fh = rh * baseH;
  const targetFitZoom = isOverview
    ? 1.0
    : clamp(
        Math.min((availW * 0.82) / Math.max(fw, 48), (availH * 0.8) / Math.max(fh, 48)),
        1.0,
        2.65
      );
  const breath = isOverview ? 1.0 + 0.015 * frame.beatProgress : 1.0 + 0.025 * frame.beatProgress;
  const zoom = targetFitZoom * breath;

  const dx = (rx + rw / 2 - 0.5) * baseW;
  const dy = (ry + rh / 2 - 0.5) * baseH;
  const tx = isOverview ? 0 : -dx * zoom;
  const ty = isOverview ? 0 : -dy * zoom;

  const enterAnim = revealStyle(t, 0.08, 0.56, "zoom");
  const maskId = `pc-theater-mask-${frame.scene.id}`;
  const showMask = !isOverview && camP > 0.05;

  // Corner bracket geometry in 0..1000 SVG space
  const bx = rx * 1000;
  const by = ry * 1000;
  const bw = rw * 1000;
  const bh = rh * 1000;
  const arm = Math.min(34, bw * 0.18, bh * 0.18);
  const sw = Math.max(3, Math.round(6 / zoom));

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        padding: isPortrait ? `106px ${padX}px 170px` : `96px ${padX}px 144px`,
        display: "flex",
        flexDirection: "column",
      }}
    >
      <SceneHeader
        title={frame.scene.title}
        subtitle={frame.scene.subtitle}
        localTime={t}
        theme={theme}
        isPortrait={isPortrait}
        compact
      />

      {/* Full-width cinema plate (crisp white paper plate floats cleanly without heavy border) */}
      <div
        style={{
          width: frameW,
          height: frameH,
          background: "#FFFFFF",
          borderRadius: 10,
          position: "relative",
          overflow: "hidden",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          boxShadow: theme.isDark
            ? "0 30px 90px rgba(0, 0, 0, 0.65), 0 0 0 1px rgba(255,255,255,0.08)"
            : "0 18px 50px rgba(15, 20, 30, 0.08), 0 0 0 1px rgba(15,20,30,0.06)",
          ...enterAnim,
        }}
      >
        {figUrl ? (
          <div
            style={{
              position: "relative",
              width: baseW,
              height: baseH,
              transform: `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale(${zoom.toFixed(4)})`,
              transformOrigin: "center center",
              willChange: "transform",
            }}
          >
            <img
              src={figUrl}
              alt={citation}
              onLoad={(e) => {
                const im = e.currentTarget;
                if (im.naturalWidth > 0 && im.naturalHeight > 0) {
                  setNatSize({ w: im.naturalWidth, h: im.naturalHeight });
                }
              }}
              style={{ width: baseW, height: baseH, display: "block", objectFit: "contain" }}
            />

            {showMask && (
              <svg
                viewBox="0 0 1000 1000"
                preserveAspectRatio="none"
                style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}
              >
                <defs>
                  <mask id={maskId}>
                    <rect x="0" y="0" width="1000" height="1000" fill="white" />
                    <rect x={bx} y={by} width={bw} height={bh} rx="8" ry="8" fill="black" />
                  </mask>
                </defs>
                <rect
                  x="0"
                  y="0"
                  width="1000"
                  height="1000"
                  fill={`rgba(7, 10, 18, ${(0.28 * camP).toFixed(3)})`}
                  mask={`url(#${maskId})`}
                />
                {/* Crisp cinema viewfinder corner brackets [ ] */}
                <g stroke={theme.accent} strokeWidth={sw} fill="none" strokeLinecap="square">
                  <path d={`M ${bx} ${by + arm} L ${bx} ${by} L ${bx + arm} ${by}`} />
                  <path d={`M ${bx + bw - arm} ${by} L ${bx + bw} ${by} L ${bx + bw} ${by + arm}`} />
                  <path d={`M ${bx} ${by + bh - arm} L ${bx} ${by + bh} L ${bx + arm} ${by + bh}`} />
                  <path d={`M ${bx + bw - arm} ${by + bh} L ${bx + bw} ${by + bh} L ${bx + bw} ${by + bh - arm}`} />
                </g>
              </svg>
            )}
          </div>
        ) : (
          <div style={{ color: "#64748B", fontSize: 24 }}>
            请在右侧「原图运镜」中绑定或框选论文原图
          </div>
        )}

        {/* Top-left floating camera HUD */}
        {curr.label && (
          <div
            style={{
              position: "absolute",
              left: 22,
              top: 18,
              display: "inline-flex",
              alignItems: "center",
              gap: 12,
              background: "rgba(7, 10, 18, 0.84)",
              color: "#FFFFFF",
              fontSize: 19,
              fontWeight: 600,
              padding: "8px 18px",
              borderRadius: 6,
            }}
          >
            <span style={{ fontFamily: theme.monoFont, color: "#38BDF8" }}>
              CAM 0{currIdx + 1}
            </span>
            <span>{curr.label}</span>
            {!isOverview && (
              <span style={{ fontFamily: theme.monoFont, fontSize: 16, opacity: 0.72 }}>
                {zoom.toFixed(1)}×
              </span>
            )}
          </div>
        )}

        {/* Bottom-left citation + Bottom-right camera stop dots */}
        <div
          style={{
            position: "absolute",
            left: 22,
            bottom: 16,
            background: "rgba(7, 10, 18, 0.78)",
            color: "#FFFFFF",
            fontSize: 16,
            padding: "5px 13px",
            borderRadius: 5,
          }}
        >
          {citation}
        </div>

        {regions.length > 1 && (
          <div
            style={{
              position: "absolute",
              right: 22,
              bottom: 18,
              display: "flex",
              alignItems: "center",
              gap: 8,
              background: "rgba(7, 10, 18, 0.75)",
              padding: "7px 12px",
              borderRadius: 999,
            }}
          >
            {regions.map((_, idx) => (
              <span
                key={idx}
                style={{
                  width: idx === currIdx ? 22 : 7,
                  height: 7,
                  borderRadius: 999,
                  background: idx === currIdx ? "#38BDF8" : "rgba(255,255,255,0.38)",
                }}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export const InsightQuoteScene: React.FC<SceneRenderProps> = ({
  frame,
  theme,
  isPortrait,
}) => {
  const t = frame.sceneLocalTime;
  const data = frame.scene.data || {};
  const quote: string = data.quote || frame.scene.title;
  const attribution: string = data.attribution || frame.scene.subtitle || "";
  const subPoints: string[] = Array.isArray(data.subPoints) ? data.subPoints : [];

  const slamAnim = revealStyle(t, 0.1, 0.5, "slam");
  const [sx, sy] = cameraShake(t, 0.18, 0.28, 9);
  const attrAnim = revealStyle(t, 0.48, 0.5, "up-blur", { dist: 14 });
  const padX = isPortrait ? 64 : 150;
  const parts = quote.split(/(\*[^*]+\*)/g);

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        padding: isPortrait ? `150px ${padX}px 200px` : `124px ${padX}px 170px`,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        textAlign: "center",
        transform: `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`,
      }}
    >
      <div
        style={{
          fontFamily: theme.titleFont,
          fontSize: isPortrait ? 64 : 78,
          lineHeight: 1.16,
          fontWeight: 700,
          color: theme.ink,
          letterSpacing: "-0.03em",
          maxWidth: isPortrait ? "100%" : 1480,
          textWrap: "balance",
          ...slamAnim,
        }}
      >
        {parts.map((seg, i) =>
          seg.startsWith("*") && seg.endsWith("*") ? (
            <span
              key={i}
              style={{
                color: theme.accent,
                textShadow: theme.isDark ? `0 0 36px ${theme.accentGlow}` : "none",
              }}
            >
              {seg.slice(1, -1)}
            </span>
          ) : (
            <React.Fragment key={i}>{seg}</React.Fragment>
          )
        )}
      </div>

      {attribution && (
        <div
          style={{
            marginTop: 34,
            fontFamily: theme.monoFont,
            fontSize: 21,
            fontWeight: 600,
            color: theme.inkMuted,
            ...attrAnim,
          }}
        >
          — {attribution}
        </div>
      )}

      {subPoints.length > 0 && (
        <div
          style={{
            marginTop: 42,
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "center",
            gap: 32,
          }}
        >
          {subPoints.slice(0, 3).map((sp, idx) => (
            <div
              key={idx}
              style={{
                paddingLeft: 16,
                borderLeft: `2px solid ${theme.accent}`,
                fontFamily: theme.bodyFont,
                fontSize: 22,
                fontWeight: 500,
                color: theme.inkSecondary,
                ...revealStyle(t, 0.54 + idx * 0.14, 0.48, "up-blur", { dist: 12 }),
              }}
            >
              {sp}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const KeyTakeawaysScene: React.FC<SceneRenderProps> = ({
  frame,
  theme,
  isPortrait,
}) => {
  const t = frame.sceneLocalTime;
  const points: any[] = Array.isArray(frame.scene.data?.points) ? frame.scene.data.points : [];
  const activeIdx = frame.activeFocusIndex;
  const padX = isPortrait ? 56 : 92;

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        padding: isPortrait ? `116px ${padX}px 180px` : `104px ${padX}px 156px`,
        display: "flex",
        flexDirection: "column",
      }}
    >
      <SceneHeader
        title={frame.scene.title}
        subtitle={frame.scene.subtitle}
        localTime={t}
        theme={theme}
        isPortrait={isPortrait}
      />

      {/* Open architectural columns separated ONLY by razor hairlines — ZERO boxes! */}
      <div
        style={{
          flex: 1,
          display: "grid",
          gridTemplateColumns: isPortrait
            ? "1fr"
            : `repeat(${Math.min(Math.max(points.length, 1), 3)}, 1fr)`,
          gap: isPortrait ? 28 : 44,
          alignContent: "center",
        }}
      >
        {points.slice(0, 3).map((pt, idx) => {
          const anim = revealStyle(t, 0.16 + idx * 0.18, 0.56, "up-blur", { dist: 24 });
          const isCurrent = idx === activeIdx;
          const isReached = idx <= activeIdx;

          return (
            <div
              key={idx}
              style={{
                paddingTop: 26,
                borderTop: `2px solid ${isCurrent ? theme.accent : theme.hairline}`,
                display: "flex",
                flexDirection: "column",
                gap: 14,
                ...anim,
                opacity: Number(anim.opacity ?? 1) * (isReached ? 1 : 0.48),
              }}
            >
              <div
                style={{
                  fontFamily: theme.monoFont,
                  fontSize: 44,
                  fontWeight: 700,
                  lineHeight: 1,
                  color: isCurrent ? theme.accent : theme.inkMuted,
                }}
              >
                0{idx + 1}
              </div>
              <div
                style={{
                  fontFamily: theme.monoFont,
                  fontSize: 16,
                  fontWeight: 600,
                  color: theme.inkMuted,
                  letterSpacing: "0.04em",
                }}
              >
                {pt.badge || `TAKEAWAY 0${idx + 1}`}
              </div>
              <h3
                style={{
                  margin: 0,
                  fontFamily: theme.titleFont,
                  fontSize: isPortrait ? 31 : 34,
                  lineHeight: 1.24,
                  fontWeight: 700,
                  color: theme.ink,
                }}
              >
                {pt.title}
              </h3>
              <p
                style={{
                  margin: 0,
                  fontFamily: theme.bodyFont,
                  fontSize: 23,
                  lineHeight: 1.54,
                  color: theme.inkSecondary,
                }}
              >
                {pt.desc}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
};
