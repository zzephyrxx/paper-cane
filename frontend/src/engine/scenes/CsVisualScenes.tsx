import React from "react";
import { clamp, EZ, pr, revealStyle } from "../motion";
import { SceneHeader, SceneRenderProps } from "./ScenePrimitives";

/**
 * 1. MECHANISM DUEL — Live animated simulation comparing Old Paradigm vs New Mechanism.
 * Completely replaces static bullet-point PPT comparison boxes!
 */
export const MechanismDuelScene: React.FC<SceneRenderProps> = ({
  frame,
  theme,
  isPortrait,
}) => {
  const t = frame.sceneLocalTime;
  const data = frame.scene.data || {};
  const mode: string = data.mode || "sequential-vs-parallel";
  const left = data.left || { badge: "旧范式", title: "顺序串行", metric: "O(n)", summary: "" };
  const right = data.right || { badge: "新范式", title: "全局并行", metric: "O(1)", summary: "" };
  const leftNodes: string[] = Array.isArray(left.nodes) ? left.nodes : ["t₁", "t₂", "t₃", "t₄", "t₅"];
  const rightNodes: string[] = Array.isArray(right.nodes) ? right.nodes : ["x₁", "x₂", "x₃", "x₄", "x₅"];

  const focus = frame.activeFocusIndex;
  const leftAnim = revealStyle(t, 0.12, 0.55, "left", { dist: 48 });
  const rightAnim = revealStyle(t, 0.3, 0.55, "right", { dist: 48 });
  const padX = isPortrait ? 52 : 88;

  // Deterministic animation clock for visual simulations
  const seqCycle = (t * 0.55) % 1; // 0..1 stepping slowly across nodes
  const seqActiveIdx = Math.min(leftNodes.length - 1, Math.floor(seqCycle * leftNodes.length));
  const parPulse = EZ.expo(pr((t * 0.72) % 1, 0, 0.7));

  const renderLeftSim = () => {
    const W = 740;
    const H = 260;
    const n = leftNodes.length;
    const xs = leftNodes.map((_, i) => 70 + (i * (W - 140)) / Math.max(1, n - 1));
    const cy = 128;

    return (
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: isPortrait ? 210 : 250 }}>
        {/* Sequential chain arrows ticking one by one with signal decay */}
        {xs.slice(0, -1).map((x, i) => {
          const reached = i < seqActiveIdx;
          const active = i === seqActiveIdx - 1;
          const decay = 1 - i * 0.16;
          return (
            <g key={i}>
              <line
                x1={x + 34}
                y1={cy}
                x2={xs[i + 1] - 34}
                y2={cy}
                stroke={reached ? theme.danger : theme.hairline}
                strokeWidth={active ? 3.5 : 2}
                strokeDasharray={reached ? undefined : "6 6"}
                opacity={reached ? decay : 0.7}
              />
              {active && (
                <circle
                  cx={x + 34 + ((xs[i + 1] - 34) - (x + 34)) * ((seqCycle * n) % 1)}
                  cy={cy}
                  r="6"
                  fill={theme.danger}
                />
              )}
            </g>
          );
        })}

        {xs.map((x, i) => {
          const isCur = i === seqActiveIdx;
          const passed = i < seqActiveIdx;
          const decay = Math.max(0.28, 1 - (seqActiveIdx - i) * 0.22);
          return (
            <g key={i} transform={`translate(${x}, ${cy})`}>
              {isCur && <circle r="44" fill={theme.danger} opacity="0.16" />}
              <circle
                r="30"
                fill={isCur ? theme.dangerSoft : theme.surface}
                stroke={isCur ? theme.danger : passed ? theme.danger : theme.hairline}
                strokeWidth={isCur ? 2.5 : 1.2}
                opacity={passed ? decay : isCur ? 1 : 0.55}
              />
              <text
                textAnchor="middle"
                dy="7"
                fill={isCur ? theme.danger : theme.ink}
                fontSize="20"
                fontWeight="700"
                fontFamily={theme.monoFont}
                opacity={passed ? decay : 1}
              >
                {leftNodes[i]}
              </text>
              {/* Signal strength bar underneath showing information decay */}
              <rect
                x="-22"
                y="46"
                width="44"
                height="5"
                rx="2.5"
                fill={theme.hairline}
              />
              <rect
                x="-22"
                y="46"
                width={passed || isCur ? Math.round(44 * (isCur ? 1 : decay)) : 0}
                height="5"
                rx="2.5"
                fill={theme.danger}
              />
            </g>
          );
        })}

        <text
          x={W / 2}
          y={H - 14}
          textAnchor="middle"
          fill={theme.danger}
          fontSize="16"
          fontFamily={theme.monoFont}
          opacity="0.85"
        >
          STEP {seqActiveIdx + 1} / {n} · 必须等待前序状态，长程信号衰减
        </text>
      </svg>
    );
  };

  const renderRightSim = () => {
    const W = 740;
    const H = 260;
    const n = rightNodes.length;
    const xs = rightNodes.map((_, i) => 70 + (i * (W - 140)) / Math.max(1, n - 1));
    const cy = 172;

    return (
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: isPortrait ? 210 : 250 }}>
        {/* Simultaneous parallel all-to-all glowing arcs */}
        {xs.map((x1, i) =>
          xs.slice(i + 1).map((x2, jIdx) => {
            const j = i + 1 + jIdx;
            const span = j - i;
            const arch = 44 + span * 26;
            const d = `M ${x1} ${cy - 30} Q ${(x1 + x2) / 2} ${cy - 30 - arch} ${x2} ${cy - 30}`;
            const isSparseSkip = mode === "dense-vs-sparse" && span === 3;
            if (isSparseSkip) return null;
            return (
              <path
                key={`${i}-${j}`}
                d={d}
                fill="none"
                stroke={span === n - 1 ? theme.secondary : theme.accent}
                strokeWidth={span === n - 1 ? 2.6 : 1.5}
                strokeOpacity={clamp(0.18 + 0.58 * parPulse)}
              />
            );
          })
        )}

        {xs.map((x, i) => (
          <g key={i} transform={`translate(${x}, ${cy})`}>
            <circle r={34 + parPulse * 8} fill={theme.accent} opacity={(0.14 * (1 - parPulse * 0.4)).toFixed(3)} />
            <circle
              r="30"
              fill={theme.accentSoft}
              stroke={theme.accent}
              strokeWidth="2"
            />
            <text
              textAnchor="middle"
              dy="7"
              fill={theme.ink}
              fontSize="20"
              fontWeight="700"
              fontFamily={theme.monoFont}
            >
              {rightNodes[i]}
            </text>
            <rect x="-22" y="44" width="44" height="5" rx="2.5" fill={theme.accent} />
          </g>
        ))}

        <text
          x={W / 2}
          y={H - 8}
          textAnchor="middle"
          fill={theme.accent}
          fontSize="16"
          fontFamily={theme.monoFont}
        >
          PARALLEL 1-STEP · 所有位置一步直连，信号零衰减
        </text>
      </svg>
    );
  };

  const renderSideText = (item: any, color: string) => {
    const pts: string[] = Array.isArray(item.points) ? item.points.slice(0, 2) : [];
    const summary: string = item.summary || pts.join(" · ");
    return (
      <div style={{ marginTop: 18, display: "flex", flexDirection: "column", gap: 10 }}>
        <div
          style={{
            fontFamily: theme.bodyFont,
            fontSize: 22,
            lineHeight: 1.5,
            color: theme.inkSecondary,
          }}
        >
          {summary}
        </div>
        {item.metric && (
          <div
            style={{
              marginTop: 4,
              fontFamily: theme.monoFont,
              fontSize: 32,
              fontWeight: 700,
              color,
              letterSpacing: "-0.02em",
            }}
          >
            {item.metric}
          </div>
        )}
      </div>
    );
  };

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

      {/* Open borderless split stage — only a single razor hairline divider! */}
      <div
        style={{
          flex: 1,
          minHeight: 0,
          display: "grid",
          gridTemplateColumns: isPortrait ? "1fr" : "1fr 1px 1fr",
          gap: isPortrait ? 28 : 48,
          alignItems: "center",
        }}
      >
        <div style={{ ...leftAnim, opacity: Number(leftAnim.opacity ?? 1) * (focus >= 1 ? 0.6 : 1) }}>
          <div style={{ fontFamily: theme.monoFont, fontSize: 17, fontWeight: 700, color: theme.danger, letterSpacing: "0.06em" }}>
            {left.badge}
          </div>
          <h3 style={{ margin: "6px 0 18px", fontFamily: theme.titleFont, fontSize: 36, fontWeight: 700, color: theme.ink }}>
            {left.title}
          </h3>
          {renderLeftSim()}
          {renderSideText(left, theme.danger)}
        </div>

        {!isPortrait && <div style={{ height: "78%", background: theme.hairline }} />}

        <div style={{ ...rightAnim, opacity: Number(rightAnim.opacity ?? 1) * (focus === 0 ? 0.68 : 1) }}>
          <div style={{ fontFamily: theme.monoFont, fontSize: 17, fontWeight: 700, color: theme.accent, letterSpacing: "0.06em" }}>
            {right.badge}
          </div>
          <h3 style={{ margin: "6px 0 18px", fontFamily: theme.titleFont, fontSize: 36, fontWeight: 700, color: theme.ink }}>
            {right.title}
          </h3>
          {renderRightSim()}
          {renderSideText(right, theme.accent)}
        </div>
      </div>
    </div>
  );
};

/**
 * 2. ATTENTION MATRIX — Live Token Arc Graph + N×N Glowing Heatmap Matrix!
 */
export const AttentionMatrixScene: React.FC<SceneRenderProps> = ({
  frame,
  theme,
  isPortrait,
}) => {
  const t = frame.sceneLocalTime;
  const data = frame.scene.data || {};
  const tokens: string[] = Array.isArray(data.tokens) && data.tokens.length >= 2
    ? data.tokens.slice(0, 7)
    : ["The", "animal", "didn't", "cross", "it", "tired"];
  const n = tokens.length;

  const matrix: number[][] =
    Array.isArray(data.matrix) && data.matrix.length === n
      ? data.matrix
      : tokens.map((_, r) =>
          tokens.map((__, c) => (r === c ? 0.42 : Math.max(0.05, 0.55 - Math.abs(r - c) * 0.14)))
        );

  const queryIndices: number[] =
    Array.isArray(data.queryIndices) && data.queryIndices.length > 0
      ? data.queryIndices
      : [Math.min(n - 1, 4), 1, Math.min(n - 1, 2)];

  const activeQ = clamp(
    queryIndices[Math.min(frame.activeFocusIndex, queryIndices.length - 1)] ?? 0,
    0,
    n - 1
  );
  const rowReveal = EZ.expo(pr(frame.beatLocalTime, 0.05, 0.78));
  const isIllustrative = data.isIllustrative !== false;
  const padX = isPortrait ? 52 : 88;

  // Matrix cell geometry
  const cellSize = isPortrait ? Math.min(82, Math.floor(540 / n)) : Math.min(82, Math.floor(520 / n));
  const matPadLeft = 118;
  const matPadTop = 64;
  const matW = matPadLeft + n * cellSize + 24;
  const matH = matPadTop + n * cellSize + 24;

  // Token arc diagram geometry
  const arcW = 680;
  const arcH = Math.max(380, n * 76 + 40);
  const rowY = (i: number) => 48 + i * ((arcH - 96) / Math.max(1, n - 1));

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
              fontWeight: 600,
              color: theme.warm,
              background: theme.warmSoft,
              padding: "6px 14px",
              borderRadius: 999,
              marginTop: 8,
              flexShrink: 0,
            }}
          >
            示意权重
          </span>
        )}
      </div>

      <div
        style={{
          flex: 1,
          minHeight: 0,
          display: "grid",
          gridTemplateColumns: isPortrait ? "1fr" : "1fr 1.05fr",
          gap: isPortrait ? 20 : 48,
          alignItems: "center",
        }}
      >
        {/* Left: Live Token-to-Token Attention Arc Flow */}
        <div style={revealStyle(t, 0.14, 0.58, "up-blur", { dist: 20 })}>
          <div style={{ fontFamily: theme.monoFont, fontSize: 16, color: theme.accent, marginBottom: 10 }}>
            QUERY TOKEN → KEY WEIGHTS
          </div>
          <svg viewBox={`0 0 ${arcW} ${arcH}`} style={{ width: "100%", maxHeight: isPortrait ? 360 : 520 }}>
            {/* Attention curves from active Query (left) to all Keys (right) */}
            {tokens.map((_, targetIdx) => {
              const weight = clamp(Number(matrix[activeQ]?.[targetIdx] ?? 0.1), 0, 1);
              const y1 = rowY(activeQ);
              const y2 = rowY(targetIdx);
              const x1 = 190;
              const x2 = 490;
              const isPeak = weight >= 0.3;
              const pathLen = 420;
              return (
                <g key={targetIdx}>
                  <path
                    d={`M ${x1} ${y1} C ${x1 + 120} ${y1}, ${x2 - 120} ${y2}, ${x2} ${y2}`}
                    fill="none"
                    stroke={isPeak ? theme.accent : theme.secondary}
                    strokeWidth={1.2 + weight * 11}
                    strokeOpacity={clamp(0.14 + weight * 0.85) * rowReveal}
                    strokeDasharray={pathLen}
                    strokeDashoffset={pathLen * (1 - rowReveal)}
                    strokeLinecap="round"
                  />
                  {isPeak && rowReveal > 0.7 && (
                    <text
                      x={(x1 + x2) / 2}
                      y={(y1 + y2) / 2 - 8}
                      textAnchor="middle"
                      fill={theme.accent}
                      fontSize="17"
                      fontWeight="700"
                      fontFamily={theme.monoFont}
                    >
                      {Math.round(weight * 100)}%
                    </text>
                  )}
                </g>
              );
            })}

            {/* Left column (Queries) & Right column (Keys) */}
            {tokens.map((tok, i) => {
              const y = rowY(i);
              const isQ = i === activeQ;
              const w = clamp(Number(matrix[activeQ]?.[i] ?? 0.1), 0, 1);
              return (
                <g key={i}>
                  {/* Query node */}
                  <text
                    x="168"
                    y={y + 7}
                    textAnchor="end"
                    fill={isQ ? theme.accent : theme.inkMuted}
                    fontSize={isQ ? "26" : "22"}
                    fontWeight={isQ ? "700" : "500"}
                    fontFamily={theme.monoFont}
                  >
                    {tok}
                  </text>
                  <circle
                    cx="186"
                    cy={y}
                    r={isQ ? 8 : 4.5}
                    fill={isQ ? theme.accent : theme.hairline}
                  />
                  {isQ && <circle cx="186" cy={y} r="16" fill={theme.accent} opacity="0.22" />}

                  {/* Key node */}
                  <circle
                    cx="494"
                    cy={y}
                    r={4.5 + w * 6}
                    fill={w > 0.25 ? theme.accent : theme.secondary}
                    opacity={0.3 + w * 0.7}
                  />
                  <text
                    x="516"
                    y={y + 7}
                    textAnchor="start"
                    fill={w > 0.25 ? theme.ink : theme.inkMuted}
                    fontSize={w > 0.25 ? "25" : "21"}
                    fontWeight={w > 0.25 ? "700" : "400"}
                    fontFamily={theme.monoFont}
                  >
                    {tok}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Right: N×N Glowing Heatmap Matrix */}
        <div style={revealStyle(t, 0.24, 0.58, "zoom")}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 8 }}>
            <span style={{ fontFamily: theme.monoFont, fontSize: 16, color: theme.secondary }}>
              ATTENTION MATRIX ({n}×{n})
            </span>
            {data.captionNote && (
              <span style={{ fontFamily: theme.bodyFont, fontSize: 17, color: theme.inkSecondary }}>
                {data.captionNote}
              </span>
            )}
          </div>
          <svg viewBox={`0 0 ${matW} ${matH}`} style={{ width: "100%", maxHeight: isPortrait ? 390 : 520 }}>
            {/* Column labels */}
            {tokens.map((tok, c) => (
              <text
                key={c}
                x={matPadLeft + c * cellSize + cellSize / 2}
                y={matPadTop - 16}
                textAnchor="middle"
                fill={theme.inkSecondary}
                fontSize="16"
                fontFamily={theme.monoFont}
              >
                {tok}
              </text>
            ))}

            {/* Rows & cells */}
            {tokens.map((tok, r) => {
              const isActiveRow = r === activeQ;
              return (
                <g key={r}>
                  <text
                    x={matPadLeft - 14}
                    y={matPadTop + r * cellSize + cellSize / 2 + 6}
                    textAnchor="end"
                    fill={isActiveRow ? theme.accent : theme.inkMuted}
                    fontSize="17"
                    fontWeight={isActiveRow ? "700" : "500"}
                    fontFamily={theme.monoFont}
                  >
                    {tok}
                  </text>
                  {tokens.map((_, c) => {
                    const val = clamp(Number(matrix[r]?.[c] ?? 0), 0, 1);
                    const cellP = EZ.out(pr(t, 0.2 + (r * n + c) * 0.015, 0.52 + (r * n + c) * 0.015));
                    const shown = isActiveRow ? val * rowReveal : val * cellP;
                    return (
                      <g key={c}>
                        <rect
                          x={matPadLeft + c * cellSize + 3}
                          y={matPadTop + r * cellSize + 3}
                          width={cellSize - 6}
                          height={cellSize - 6}
                          rx="4"
                          fill={theme.accent}
                          fillOpacity={(0.06 + shown * (isActiveRow ? 0.86 : 0.42)).toFixed(3)}
                        />
                        <text
                          x={matPadLeft + c * cellSize + cellSize / 2}
                          y={matPadTop + r * cellSize + cellSize / 2 + 6}
                          textAnchor="middle"
                          fill={shown > 0.5 && isActiveRow ? theme.accentInk : theme.ink}
                          fontSize="15"
                          fontWeight={isActiveRow ? "700" : "500"}
                          fontFamily={theme.monoFont}
                          opacity={isActiveRow ? 0.96 : 0.55}
                        >
                          {val.toFixed(2)}
                        </text>
                      </g>
                    );
                  })}
                  {/* Laser highlight band around active query row */}
                  {isActiveRow && (
                    <rect
                      x={matPadLeft}
                      y={matPadTop + r * cellSize}
                      width={n * cellSize}
                      height={cellSize}
                      rx="5"
                      fill="none"
                      stroke={theme.accent}
                      strokeWidth="2.4"
                    />
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      </div>
    </div>
  );
};

/**
 * 3. TENSOR PIPELINE — True Isometric 3D Tensor Blocks transforming shapes across operations!
 */
export const TensorPipelineScene: React.FC<SceneRenderProps> = ({
  frame,
  theme,
  isPortrait,
}) => {
  const t = frame.sceneLocalTime;
  const data = frame.scene.data || {};
  const stages: any[] =
    Array.isArray(data.stages) && data.stages.length > 0
      ? data.stages.slice(0, 4)
      : [
          { name: "输入序列", shape: "B × L × 512", dims: [4, 6, 4], op: "Linear", note: "词嵌入向量" },
          { name: "多头切分", shape: "8 × L × 64", dims: [6, 5, 3], op: "Attention", note: "8组并行子空间", accent: true },
          { name: "汇聚输出", shape: "B × L × 512", dims: [4, 6, 4], op: "W_O", note: "统一语义表征" },
        ];

  const activeIdx = Math.min(stages.length - 1, Math.max(0, frame.activeFocusIndex));
  const isIllustrative = Boolean(data.isIllustrative);
  const padX = isPortrait ? 52 : 88;
  const W = isPortrait ? 960 : 1740;
  const H = isPortrait ? 860 : 560;

  // Isometric 3D cuboid helper
  const renderIsoTensor = (
    cx: number,
    cy: number,
    dims: [number, number, number],
    isAccent: boolean,
    isActive: boolean,
    revealP: number
  ) => {
    const [dxRaw, dyRaw, dzRaw] = dims || [4, 5, 4];
    const w = 22 * clamp(dxRaw, 2, 7);
    const h = 24 * clamp(dyRaw, 2, 7);
    const d = 14 * clamp(dzRaw, 2, 6);
    const ix = d * 0.86;
    const iy = d * 0.5;
    const baseFill = isAccent ? theme.accent : theme.secondary;
    const scale = 0.88 + 0.12 * revealP + (isActive ? 0.06 : 0);
    const lift = isActive ? -14 : 0;

    // Front face centered around (0,0)
    const x0 = -w / 2;
    const y0 = -h / 2;

    const frontPts = `${x0},${y0} ${x0 + w},${y0} ${x0 + w},${y0 + h} ${x0},${y0 + h}`;
    const topPts = `${x0},${y0} ${x0 + ix},${y0 - iy} ${x0 + w + ix},${y0 - iy} ${x0 + w},${y0}`;
    const sidePts = `${x0 + w},${y0} ${x0 + w + ix},${y0 - iy} ${x0 + w + ix},${y0 + h - iy} ${x0 + w},${y0 + h}`;

    // Internal slice lines to visually show channels/heads!
    const slices = Math.min(6, Math.max(2, Math.round(dzRaw)));

    return (
      <g
        transform={`translate(${cx}, ${cy + lift + (1 - revealP) * 28}) scale(${scale.toFixed(3)})`}
        opacity={clamp(revealP * 2.2)}
      >
        {isActive && (
          <ellipse
            cx={ix * 0.3}
            cy={h / 2 + 28}
            rx={w * 0.72}
            ry={16}
            fill={baseFill}
            opacity="0.2"
          />
        )}
        <polygon points={topPts} fill={baseFill} fillOpacity={isActive ? 0.34 : 0.18} stroke={baseFill} strokeWidth="1.4" />
        <polygon points={sidePts} fill={baseFill} fillOpacity={isActive ? 0.22 : 0.11} stroke={baseFill} strokeWidth="1.4" />
        <polygon points={frontPts} fill={baseFill} fillOpacity={isActive ? 0.46 : 0.26} stroke={baseFill} strokeWidth={isActive ? 2.2 : 1.4} />
        {/* Slice hairlines across depth */}
        {Array.from({ length: slices - 1 }).map((_, si) => {
          const frac = (si + 1) / slices;
          const sx = ix * frac;
          const sy = -iy * frac;
          return (
            <path
              key={si}
              d={`M ${x0 + sx} ${y0 + sy} L ${x0 + w + sx} ${y0 + sy} L ${x0 + w + sx} ${y0 + h + sy}`}
              fill="none"
              stroke={baseFill}
              strokeOpacity="0.45"
              strokeWidth="1"
            />
          );
        })}
      </g>
    );
  };

  const pulse = (t * 0.65) % 1;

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
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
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
            示意维度
          </span>
        )}
      </div>

      <div style={{ flex: 1, minHeight: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "100%" }}>
          {stages.map((st, idx) => {
            const stepX = (W - 260) / Math.max(1, stages.length - 1);
            const cx = stages.length === 1 ? W / 2 : 130 + idx * stepX;
            const cy = H * 0.44;
            const p = EZ.spring(pr(t, 0.14 + idx * 0.2, 0.78 + idx * 0.2));
            const isActive = idx === activeIdx;
            const isAcc = Boolean(st.accent) || isActive;

            return (
              <g key={idx}>
                {/* Laser operator beam to next stage */}
                {idx < stages.length - 1 && (
                  <g opacity={EZ.out(pr(t, 0.3 + idx * 0.2, 0.72 + idx * 0.2))}>
                    <line
                      x1={cx + 95}
                      y1={cy}
                      x2={cx + stepX - 95}
                      y2={cy}
                      stroke={theme.accent}
                      strokeWidth="2"
                      strokeDasharray="6 6"
                      opacity="0.55"
                    />
                    <circle
                      cx={cx + 95 + (stepX - 190) * ((pulse + idx * 0.25) % 1)}
                      cy={cy}
                      r="5.5"
                      fill={theme.accent}
                    />
                    {st.op && (
                      <text
                        x={cx + stepX / 2}
                        y={cy - 18}
                        textAnchor="middle"
                        fill={theme.accent}
                        fontSize="17"
                        fontWeight="700"
                        fontFamily={theme.monoFont}
                      >
                        {st.op}
                      </text>
                    )}
                  </g>
                )}

                {renderIsoTensor(cx, cy, st.dims || [4, 5, 4], isAcc, isActive, p)}

                {/* Tensor shape & description floating directly underneath — zero boxes! */}
                <g opacity={clamp(p * 2)} transform={`translate(${cx}, ${cy + 148})`}>
                  <text
                    textAnchor="middle"
                    fill={isActive ? theme.accent : theme.ink}
                    fontSize="24"
                    fontWeight="700"
                    fontFamily={theme.monoFont}
                  >
                    {st.shape}
                  </text>
                  <text
                    y="36"
                    textAnchor="middle"
                    fill={theme.ink}
                    fontSize="23"
                    fontWeight="700"
                    fontFamily={theme.bodyFont}
                  >
                    {st.name}
                  </text>
                  {st.note && (
                    <text
                      y="68"
                      textAnchor="middle"
                      fill={theme.inkSecondary}
                      fontSize="18"
                      fontFamily={theme.bodyFont}
                    >
                      {st.note}
                    </text>
                  )}
                </g>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};
