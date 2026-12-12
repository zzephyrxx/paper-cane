import React from "react";
import { renderTexHtml } from "../csKit";
import { clamp, EZ, pr, revealStyle } from "../motion";
import { SceneHeader, SceneRenderProps } from "./ScenePrimitives";

/**
 * Open-Canvas Neural Signal Flow (borderless architectural diagram with luminous data packets)
 */
export const ArchitectureFlowScene: React.FC<SceneRenderProps> = ({
  frame,
  theme,
  isPortrait,
}) => {
  const t = frame.sceneLocalTime;
  const data = frame.scene.data || {};
  const nodes: any[] = Array.isArray(data.nodes) ? data.nodes : [];
  const edges: any[] = Array.isArray(data.edges) ? data.edges : [];
  const groups: any[] = Array.isArray(data.groups) ? data.groups : [];
  const padX = isPortrait ? 48 : 84;

  const boxW = isPortrait ? 980 : 1752;
  const boxH = isPortrait ? 850 : 620;
  const cardW = isPortrait ? 248 : 272;
  const cardH = isPortrait ? 100 : 108;

  const nodeMap = new Map<string, any>();
  nodes.forEach((n) => nodeMap.set(n.id, n));

  const posOf = (n: any) => {
    const nx = isPortrait ? Number(n.y ?? 0.5) : Number(n.x ?? 0.5);
    const ny = isPortrait ? Number(n.x ?? 0.5) : Number(n.y ?? 0.5);
    return {
      cx: 155 + nx * (boxW - 310),
      cy: 84 + ny * (boxH - 168),
    };
  };

  const pulseCycle = (frame.sceneLocalTime * 0.48) % 1;

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        padding: isPortrait ? `116px ${padX}px 180px` : `104px ${padX}px 154px`,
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

      {/* Open borderless signal canvas */}
      <div style={{ flex: 1, minHeight: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <svg viewBox={`0 0 ${boxW} ${boxH}`} style={{ width: "100%", height: "100%" }}>
          <defs>
            <marker
              id="pc-sig-arrow"
              viewBox="0 0 10 10"
              refX="8.5"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto"
            >
              <path d="M 0 1.2 L 9.5 5 L 0 8.8 z" fill={theme.accent} />
            </marker>
          </defs>

          {/* Subtle swimlane zones (no clunky borders, soft translucent tint + razor 1px dashed line) */}
          {!isPortrait &&
            groups.map((g, idx) => {
              const gp = EZ.out(pr(t, 0.08 + idx * 0.1, 0.52));
              const gx = g.x * boxW;
              const gy = g.y * boxH;
              const gw = g.w * boxW;
              const gh = g.h * boxH;
              const isAcc = g.tone === "accent";
              return (
                <g key={idx} opacity={gp}>
                  <rect
                    x={gx}
                    y={gy}
                    width={gw}
                    height={gh}
                    rx="6"
                    fill={isAcc ? theme.accentSoft : theme.surfaceSubtle}
                    stroke={isAcc ? theme.hairlineStrong : theme.hairline}
                    strokeWidth="1"
                    strokeDasharray="6 6"
                  />
                  {g.label && (
                    <text
                      x={gx + 16}
                      y={gy + 26}
                      fill={isAcc ? theme.accent : theme.inkMuted}
                      fontSize="16"
                      fontWeight="700"
                      fontFamily={theme.monoFont}
                    >
                      {g.label}
                    </text>
                  )}
                </g>
              );
            })}

          {/* Glowing signal routes with trailing particle packets */}
          {edges.map((e, idx) => {
            const from = nodeMap.get(e.from);
            const to = nodeMap.get(e.to);
            if (!from || !to) return null;
            const p1 = posOf(from);
            const p2 = posOf(to);

            const horiz = Math.abs(p2.cx - p1.cx) >= Math.abs(p2.cy - p1.cy);
            const sx = horiz ? p1.cx + (p2.cx >= p1.cx ? cardW / 2 : -cardW / 2) : p1.cx;
            const sy = horiz ? p1.cy : p1.cy + (p2.cy >= p1.cy ? cardH / 2 : -cardH / 2);
            const ex = horiz ? p2.cx + (p2.cx >= p1.cx ? -cardW / 2 - 4 : cardW / 2 + 4) : p2.cx;
            const ey = horiz ? p2.cy : p2.cy + (p2.cy >= p1.cy ? -cardH / 2 - 4 : cardH / 2 + 4);

            const c1x = horiz ? sx + (ex - sx) * 0.48 : sx;
            const c1y = horiz ? sy : sy + (ey - sy) * 0.48;
            const c2x = horiz ? ex - (ex - sx) * 0.48 : ex;
            const c2y = horiz ? ey : ey - (ey - sy) * 0.48;

            const edgeReveal = EZ.out(pr(t, 0.32 + idx * 0.06, 0.8 + idx * 0.06));
            const u = clamp((pulseCycle + idx * 0.14) % 1);
            const inv = 1 - u;
            const px =
              inv * inv * inv * sx +
              3 * inv * inv * u * c1x +
              3 * inv * u * u * c2x +
              u * u * u * ex;
            const py =
              inv * inv * inv * sy +
              3 * inv * inv * u * c1y +
              3 * inv * u * u * c2y +
              u * u * u * ey;

            return (
              <g key={idx} opacity={edgeReveal}>
                <path
                  d={`M ${sx} ${sy} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${ex} ${ey}`}
                  fill="none"
                  stroke={theme.accent}
                  strokeWidth="2.2"
                  strokeOpacity="0.62"
                  markerEnd="url(#pc-sig-arrow)"
                />
                <circle cx={sx} cy={sy} r="3.5" fill={theme.accent} />
                {edgeReveal > 0.6 && (
                  <>
                    <circle cx={px} cy={py} r="13" fill={theme.accent} opacity="0.2" />
                    <circle cx={px} cy={py} r="5" fill={theme.accent} />
                  </>
                )}
                {e.label && (
                  <text
                    x={(sx + ex) / 2}
                    y={(sy + ey) / 2 - 12}
                    textAnchor="middle"
                    fill={theme.accent}
                    fontSize="15"
                    fontWeight="600"
                    fontFamily={theme.monoFont}
                  >
                    {e.label}
                  </text>
                )}
              </g>
            );
          })}

          {/* Sleek flat architectural modules (razor 1px hairline + glowing top/left bar — zero thick rounded borders!) */}
          {nodes.map((n, idx) => {
            const { cx, cy } = posOf(n);
            const nodeP = EZ.spring(pr(t, 0.12 + idx * 0.08, 0.68 + idx * 0.08));
            const highlighted =
              frame.activeFocusIndex === 0
                ? idx < Math.ceil(nodes.length / 2)
                : idx >= Math.floor(nodes.length / 3);

            return (
              <g
                key={n.id || idx}
                transform={`translate(${cx}, ${cy + (1 - nodeP) * 14})`}
                opacity={clamp(nodeP * 2)}
              >
                <rect
                  x={-cardW / 2}
                  y={-cardH / 2}
                  width={cardW}
                  height={cardH}
                  rx="4"
                  fill={highlighted ? theme.accentSoft : theme.surface}
                  stroke={highlighted ? theme.hairlineStrong : theme.hairline}
                  strokeWidth="1"
                />
                <rect
                  x={-cardW / 2}
                  y={-cardH / 2}
                  width="4"
                  height={cardH}
                  fill={highlighted ? theme.accent : theme.secondary}
                />
                {n.badge && (
                  <text
                    x={-cardW / 2 + 18}
                    y={-cardH / 2 + 24}
                    fill={highlighted ? theme.accent : theme.inkMuted}
                    fontSize="14"
                    fontWeight="700"
                    fontFamily={theme.monoFont}
                  >
                    {n.badge}
                  </text>
                )}
                <text
                  x={-cardW / 2 + 18}
                  y={n.badge ? 10 : -4}
                  fill={theme.ink}
                  fontSize="22"
                  fontWeight="700"
                  fontFamily={theme.bodyFont}
                >
                  {n.label}
                </text>
                {n.sub && (
                  <text
                    x={-cardW / 2 + 18}
                    y={n.badge ? 38 : 28}
                    fill={highlighted ? theme.accent : theme.inkMuted}
                    fontSize="16"
                    fontWeight="500"
                    fontFamily={theme.monoFont}
                  >
                    {n.sub}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};

/**
 * Progressive Methodology Step Timeline — Open glowing spine line, zero thick boxes!
 */
export const StepTimelineScene: React.FC<SceneRenderProps> = ({
  frame,
  theme,
  isPortrait,
}) => {
  const t = frame.sceneLocalTime;
  const steps: any[] = Array.isArray(frame.scene.data?.steps) ? frame.scene.data.steps : [];
  const count = Math.max(1, Math.min(steps.length, 4));
  const activeStep = Math.min(count - 1, Math.max(0, frame.activeFocusIndex));
  const lineFill = clamp(
    count <= 1
      ? 1
      : (activeStep + 0.15 + 0.85 * EZ.inout(pr(frame.beatLocalTime, 0, 0.72))) / (count - 1),
    0,
    1
  );
  const padX = isPortrait ? 52 : 90;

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

      <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center" }}>
        {!isPortrait && count > 1 && (
          <div
            style={{
              position: "relative",
              height: 3,
              margin: "0 80px 44px",
              background: theme.hairline,
            }}
          >
            <div
              style={{
                height: "100%",
                width: `${(lineFill * 100).toFixed(1)}%`,
                background: theme.accent,
                boxShadow: `0 0 18px ${theme.accentGlow}`,
              }}
            />
          </div>
        )}

        <div
          style={{
            display: "grid",
            gridTemplateColumns: isPortrait ? "1fr" : `repeat(${count}, 1fr)`,
            gap: isPortrait ? 24 : 36,
          }}
        >
          {steps.slice(0, 4).map((st, idx) => {
            const isCur = idx === activeStep;
            const isReached = idx <= activeStep;
            const anim = revealStyle(t, 0.14 + idx * 0.15, 0.56, "up-blur", { dist: 20 });

            return (
              <div
                key={idx}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 12,
                  ...anim,
                  opacity: Number(anim.opacity ?? 1) * (isReached ? 1 : 0.45),
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                  <div
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: 999,
                      background: isCur ? theme.accent : theme.accentSoft,
                      color: isCur ? theme.accentInk : theme.accent,
                      fontFamily: theme.monoFont,
                      fontSize: 18,
                      fontWeight: 700,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      boxShadow: isCur ? `0 0 24px ${theme.accentGlow}` : "none",
                    }}
                  >
                    {st.num || `0${idx + 1}`}
                  </div>
                  {st.tag && (
                    <span style={{ fontFamily: theme.monoFont, fontSize: 16, color: theme.inkMuted }}>
                      {st.tag}
                    </span>
                  )}
                </div>
                <div style={{ fontFamily: theme.titleFont, fontSize: 30, fontWeight: 700, color: theme.ink }}>
                  {st.title}
                </div>
                <div style={{ fontFamily: theme.bodyFont, fontSize: 21, lineHeight: 1.5, color: theme.inkSecondary }}>
                  {st.desc}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/**
 * Benchmark Arena — Supports BOTH animated SVG Curves (`chartType: "curve"`) AND Open Horizontal Bars!
 */
export const MetricChartScene: React.FC<SceneRenderProps> = ({
  frame,
  theme,
  isPortrait,
}) => {
  const t = frame.sceneLocalTime;
  const data = frame.scene.data || {};
  const isCurve = data.chartType === "curve" && Array.isArray(data.series) && data.series.length > 0;
  const unit: string = data.unit || "";
  const source: string = data.source || "";
  const isIllustrative = Boolean(data.isIllustrative);
  const padX = isPortrait ? 52 : 92;

  const renderCurveArena = () => {
    const series: any[] = data.series;
    const allPts: [number, number][] = series.flatMap((s) => s.points || []);
    const xs = allPts.map((p) => Number(p[0]));
    const ys = allPts.map((p) => Number(p[1]));
    const minX = Math.min(...xs, 0);
    const maxX = Math.max(...xs, 1);
    const minY = Math.min(...ys) * 0.9;
    const maxY = Math.max(...ys) * 1.08;

    const W = isPortrait ? 940 : 1680;
    const H = isPortrait ? 680 : 500;
    const ml = 96;
    const mr = 80;
    const mt = 36;
    const mb = 74;
    const pw = W - ml - mr;
    const ph = H - mt - mb;

    const sx = (x: number) => ml + ((x - minX) / Math.max(1e-6, maxX - minX)) * pw;
    const sy = (y: number) => mt + ph - ((y - minY) / Math.max(1e-6, maxY - minY)) * ph;

    const drawP = EZ.expo(pr(t, 0.2, 1.45));

    return (
      <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
        <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", flex: 1 }}>
          {/* Subtle horizontal grid hairlines */}
          {[0, 0.25, 0.5, 0.75, 1].map((f, i) => {
            const y = mt + ph * (1 - f);
            const val = minY + (maxY - minY) * f;
            return (
              <g key={i}>
                <line x1={ml} y1={y} x2={W - mr} y2={y} stroke={theme.hairline} strokeWidth="1" />
                <text
                  x={ml - 16}
                  y={y + 6}
                  textAnchor="end"
                  fill={theme.inkMuted}
                  fontSize="17"
                  fontFamily={theme.monoFont}
                >
                  {val.toFixed(1)}
                </text>
              </g>
            );
          })}

          {/* Axes */}
          <line x1={ml} y1={mt + ph} x2={W - mr} y2={mt + ph} stroke={theme.hairlineStrong} strokeWidth="1.5" />
          <line x1={ml} y1={mt} x2={ml} y2={mt + ph} stroke={theme.hairlineStrong} strokeWidth="1.5" />

          {data.xLabel && (
            <text x={ml + pw / 2} y={H - 16} textAnchor="middle" fill={theme.inkSecondary} fontSize="19" fontFamily={theme.bodyFont}>
              {data.xLabel}
            </text>
          )}
          {data.yLabel && (
            <text x={ml} y={mt - 12} fill={theme.inkSecondary} fontSize="18" fontFamily={theme.bodyFont}>
              {data.yLabel}
            </text>
          )}

          {/* Animated Curves */}
          {series.map((s, sIdx) => {
            const pts: [number, number][] = s.points || [];
            if (pts.length < 2) return null;
            const hi = Boolean(s.highlight);
            const col = hi ? theme.accent : sIdx === 1 ? theme.secondary : theme.inkMuted;
            const d = pts
              .map(([x, y], i) => `${i === 0 ? "M" : "L"} ${sx(x).toFixed(1)} ${sy(y).toFixed(1)}`)
              .join(" ");
            const totalLen = 2400;
            const last = pts[pts.length - 1];

            return (
              <g key={sIdx}>
                <path
                  d={d}
                  fill="none"
                  stroke={col}
                  strokeWidth={hi ? 4.2 : 2.2}
                  strokeDasharray={totalLen}
                  strokeDashoffset={totalLen * (1 - drawP)}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {pts.map(([x, y], pi) => {
                  const ptP = EZ.spring(pr(t, 0.35 + pi * 0.14, 0.8 + pi * 0.14));
                  return (
                    <g key={pi} opacity={clamp(ptP * 2)}>
                      {hi && <circle cx={sx(x)} cy={sy(y)} r="13" fill={col} opacity="0.2" />}
                      <circle cx={sx(x)} cy={sy(y)} r={hi ? 6.5 : 4.5} fill={col} />
                    </g>
                  );
                })}
                {drawP > 0.75 && (
                  <text
                    x={sx(last[0]) + 14}
                    y={sy(last[1]) + 6}
                    fill={col}
                    fontSize={hi ? "21" : "18"}
                    fontWeight={hi ? "700" : "500"}
                    fontFamily={theme.bodyFont}
                  >
                    {s.name}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    );
  };

  const renderBarsArena = () => {
    const bars: any[] = Array.isArray(data.bars) ? data.bars : [];
    const maxVal = Math.max(1, ...bars.map((b) => Number(b.value || 0))) * 1.12;

    return (
      <div
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          gap: isPortrait ? 24 : 20,
        }}
      >
        {bars.slice(0, 7).map((bar, idx) => {
          const p = EZ.expo(pr(t, 0.14 + idx * 0.1, 0.98 + idx * 0.1));
          const val = Number(bar.value || 0);
          const shownVal = (val * p).toFixed(val % 1 === 0 ? 0 : 2);
          const widthPct = Math.max(4, (val / maxVal) * 100 * p);
          const isHi = Boolean(bar.highlight);

          return (
            <div
              key={idx}
              style={{
                display: "grid",
                gridTemplateColumns: isPortrait ? "200px 1fr 160px" : "280px 1fr 310px",
                alignItems: "center",
                gap: 24,
                ...revealStyle(t, 0.1 + idx * 0.07, 0.4, "up-blur", { dist: 12 }),
              }}
            >
              <div
                style={{
                  fontFamily: theme.bodyFont,
                  fontSize: 24,
                  fontWeight: isHi ? 700 : 400,
                  color: isHi ? theme.ink : theme.inkSecondary,
                  textAlign: "right",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {bar.label}
              </div>

              <div style={{ height: 34, background: theme.surface, position: "relative" }}>
                <div
                  style={{
                    height: "100%",
                    width: `${widthPct}%`,
                    background: isHi
                      ? `linear-gradient(90deg, ${theme.accent}, ${theme.secondary})`
                      : theme.hairlineStrong,
                    boxShadow: isHi ? `0 0 26px ${theme.accentGlow}` : "none",
                  }}
                />
              </div>

              <div style={{ display: "flex", alignItems: "baseline", gap: 12, whiteSpace: "nowrap" }}>
                <span
                  style={{
                    fontFamily: theme.monoFont,
                    fontVariantNumeric: "tabular-nums",
                    fontSize: 27,
                    fontWeight: 700,
                    color: isHi ? theme.accent : theme.ink,
                  }}
                >
                  {shownVal}
                  {unit ? ` ${unit}` : ""}
                </span>
                {!isPortrait && bar.note && (
                  <span style={{ fontFamily: theme.bodyFont, fontSize: 17, color: isHi ? theme.accent : theme.inkMuted }}>
                    {bar.note}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        padding: isPortrait ? `116px ${padX}px 186px` : `104px ${padX}px 168px`,
        display: "flex",
        flexDirection: "column",
      }}
    >
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 20 }}>
        <SceneHeader
          title={frame.scene.title}
          subtitle={frame.scene.subtitle}
          localTime={t}
          theme={theme}
          isPortrait={isPortrait}
        />
        {isIllustrative && (
          <span
            style={{
              fontFamily: theme.monoFont,
              fontSize: 16,
              color: theme.warm,
              background: theme.warmSoft,
              padding: "6px 14px",
              borderRadius: 999,
              marginTop: 8,
            }}
          >
            示意数据
          </span>
        )}
      </div>

      {isCurve ? renderCurveArena() : renderBarsArena()}

      {source && (
        <div
          style={{
            marginTop: 14,
            paddingTop: 12,
            borderTop: `1px solid ${theme.hairline}`,
            fontFamily: theme.monoFont,
            fontSize: 16,
            color: theme.inkMuted,
            display: "flex",
            justifyContent: "space-between",
          }}
        >
          <span>SOURCE: {source}</span>
          {unit && <span>UNIT: {unit}</span>}
        </div>
      )}
    </div>
  );
};

/**
 * 3Blue1Brown Open Math Stage — Giant floating formula + curved leader annotations, ZERO boxes!
 */
export const EquationWalkthroughScene: React.FC<SceneRenderProps> = ({
  frame,
  theme,
  isPortrait,
}) => {
  const t = frame.sceneLocalTime;
  const data = frame.scene.data || {};
  const equation: string = data.equation || "";
  const steps: any[] = Array.isArray(data.steps) ? data.steps : [];
  const activeStep = Math.max(0, Math.min(frame.activeFocusIndex, Math.max(0, steps.length - 1)));
  const eqAnim = revealStyle(t, 0.1, 0.62, "zoom");
  const padX = isPortrait ? 52 : 94;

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

      {/* Giant Open-Space Real KaTeX Formula Floating in Cinema Stage */}
      <div
        style={{
          padding: isPortrait ? "30px 12px" : "36px 20px",
          textAlign: "center",
          borderBottom: `1px solid ${theme.hairline}`,
          marginBottom: 32,
          color: theme.ink,
          fontSize: isPortrait ? 34 : 46,
          textShadow: theme.isDark ? `0 0 38px ${theme.accentGlow}` : "none",
          ...eqAnim,
        }}
        dangerouslySetInnerHTML={{ __html: renderTexHtml(equation, true) }}
      />

      {/* Stepped open typographic annotations with real KaTeX tokens */}
      <div
        style={{
          flex: 1,
          display: "grid",
          gridTemplateColumns: isPortrait
            ? "1fr"
            : `repeat(${Math.min(Math.max(steps.length, 1), 3)}, 1fr)`,
          gap: isPortrait ? 22 : 40,
          alignContent: "start",
        }}
      >
        {steps.slice(0, 3).map((st, idx) => {
          const anim = revealStyle(t, 0.26 + idx * 0.16, 0.54, "up-blur", { dist: 18 });
          const isCur = idx === activeStep;
          return (
            <div
              key={idx}
              style={{
                paddingLeft: 22,
                borderLeft: `3px solid ${isCur ? theme.accent : theme.hairline}`,
                ...anim,
                opacity: Number(anim.opacity ?? 1) * (isCur ? 1 : 0.44),
              }}
            >
              <div
                style={{
                  fontSize: 28,
                  color: isCur ? theme.accent : theme.inkMuted,
                  marginBottom: 10,
                }}
                dangerouslySetInnerHTML={{ __html: renderTexHtml(String(st.token || ""), false) }}
              />
              <div
                style={{
                  fontFamily: theme.titleFont,
                  fontSize: 28,
                  fontWeight: 700,
                  color: theme.ink,
                  marginBottom: 8,
                }}
              >
                {st.title}
              </div>
              <div
                style={{
                  fontFamily: theme.bodyFont,
                  fontSize: 21,
                  lineHeight: 1.52,
                  color: theme.inkSecondary,
                }}
              >
                {st.desc}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
