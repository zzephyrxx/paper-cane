import React, { useEffect, useMemo, useRef, useState } from "react";
import { ASPECT_PRESETS, resolveTheme } from "./themes";
import { sceneTransitionStyle } from "./motion";
import { CompiledTimeline, evaluateAtTime } from "./timeline";
import type { FilmSpec, TransitionId } from "./types";
import {
  CaptionBar,
  OutroCreditsScene,
  SceneRenderProps,
  StageBackdrop,
  StageTopBar,
} from "./scenes/ScenePrimitives";
import {
  AttentionMatrixScene,
  MechanismDuelScene,
  TensorPipelineScene,
} from "./scenes/CsVisualScenes";
import { CustomCodeScene } from "./scenes/CustomCodeScene";
import {
  FigureSpotlightScene,
  InsightQuoteScene,
  KeyTakeawaysScene,
  TitleHeroScene,
} from "./scenes/EditorialScenes";
import {
  ArchitectureFlowScene,
  EquationWalkthroughScene,
  MetricChartScene,
  StepTimelineScene,
} from "./scenes/TechnicalScenes";

interface StageCanvasProps {
  film: FilmSpec;
  timeline: CompiledTimeline;
  currentTime: number;
  resolveFigureUrl: (figureId: string) => string | null;
  exactFit?: boolean;
  onClickStage?: () => void;
}

const DEFAULT_TRANSITIONS: TransitionId[] = ["mask", "cross-blur", "wipe", "zoom-fade"];

export const StageCanvas: React.FC<StageCanvasProps> = ({
  film,
  timeline,
  currentTime,
  resolveFigureUrl,
  exactFit = false,
  onClickStage,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [box, setBox] = useState({ w: 960, h: 540 });

  const aspect = ASPECT_PRESETS[film.settings.aspectRatio] || ASPECT_PRESETS["16:9"];
  const theme = resolveTheme(film.settings.theme);

  useEffect(() => {
    if (exactFit) return;
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setBox({ w: rect.width, h: rect.height });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [exactFit]);

  const effectiveTime =
    !exactFit && currentTime < 0.01 ? Math.min(1.35, timeline.totalSec * 0.5) : currentTime;
  const frame = useMemo(() => evaluateAtTime(timeline, effectiveTime), [timeline, effectiveTime]);

  const scale = exactFit ? 1 : Math.min(box.w / aspect.width, box.h / aspect.height);
  const renderW = exactFit ? aspect.width : Math.round(aspect.width * scale);
  const renderH = exactFit ? aspect.height : Math.round(aspect.height * scale);

  const transitionKind: TransitionId =
    frame.scene.transition || DEFAULT_TRANSITIONS[frame.sceneIndex % DEFAULT_TRANSITIONS.length];
  const transStyle = sceneTransitionStyle(
    frame.sceneLocalTime,
    frame.sceneDurationSec,
    transitionKind
  );

  const breathScale =
    frame.scene.type === "figure-spotlight" || frame.scene.type === "outro-credits"
      ? 1
      : 1 + 0.014 * frame.sceneProgress;

  const sceneProps: SceneRenderProps = {
    film,
    frame,
    theme,
    width: aspect.width,
    height: aspect.height,
    isPortrait: aspect.isPortrait,
    resolveFigureUrl,
  };

  const renderScene = () => {
    switch (frame.scene.type) {
      case "custom-code":
        return <CustomCodeScene {...sceneProps} />;
      case "title-hero":
        return <TitleHeroScene {...sceneProps} />;
      case "mechanism-duel":
      case "problem-contrast":
        return <MechanismDuelScene {...sceneProps} />;
      case "figure-spotlight":
        return <FigureSpotlightScene {...sceneProps} />;
      case "tensor-pipeline":
        return <TensorPipelineScene {...sceneProps} />;
      case "attention-matrix":
        return <AttentionMatrixScene {...sceneProps} />;
      case "architecture-flow":
        return <ArchitectureFlowScene {...sceneProps} />;
      case "step-timeline":
        return <StepTimelineScene {...sceneProps} />;
      case "metric-chart":
        return <MetricChartScene {...sceneProps} />;
      case "equation-walkthrough":
        return <EquationWalkthroughScene {...sceneProps} />;
      case "insight-quote":
        return <InsightQuoteScene {...sceneProps} />;
      case "key-takeaways":
        return <KeyTakeawaysScene {...sceneProps} />;
      case "outro-credits":
        return <OutroCreditsScene {...sceneProps} />;
      default:
        return <KeyTakeawaysScene {...sceneProps} />;
    }
  };

  return (
    <div
      ref={containerRef}
      onClick={onClickStage}
      style={{
        width: exactFit ? aspect.width : "100%",
        height: exactFit ? aspect.height : "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        position: "relative",
        userSelect: "none",
      }}
    >
      <div
        style={{
          width: renderW,
          height: renderH,
          position: "relative",
          overflow: "hidden",
          borderRadius: exactFit ? 0 : 12,
          boxShadow: exactFit ? "none" : "0 24px 68px rgba(10, 14, 24, 0.22)",
          background: theme.bg,
          cursor: onClickStage ? "pointer" : "default",
        }}
      >
        <div
          style={{
            width: aspect.width,
            height: aspect.height,
            position: "relative",
            background: theme.bg,
            color: theme.ink,
            transform: `scale(${scale})`,
            transformOrigin: "top left",
            overflow: "hidden",
          }}
        >
          <StageBackdrop
            theme={theme}
            width={aspect.width}
            height={aspect.height}
            t={effectiveTime}
            progress={frame.globalProgress}
          />

          {frame.scene.type !== "outro-credits" && (
            <StageTopBar
              film={film}
              frame={frame}
              theme={theme}
              isPortrait={aspect.isPortrait}
            />
          )}

          <div
            style={{
              position: "absolute",
              inset: 0,
              ...transStyle,
              transform: `${transStyle.transform ? transStyle.transform + " " : ""}scale(${breathScale.toFixed(4)})`,
              transformOrigin: "center center",
            }}
          >
            {renderScene()}
          </div>

          {frame.scene.type !== "outro-credits" && (
            <CaptionBar
              caption={frame.captionText}
              beatLocalTime={frame.beatLocalTime}
              beatProgress={frame.beatProgress}
              theme={theme}
              isPortrait={aspect.isPortrait}
            />
          )}

          <div
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              bottom: 0,
              height: 3,
              background: theme.hairline,
            }}
          >
            <div
              style={{
                height: "100%",
                width: `${(frame.globalProgress * 100).toFixed(2)}%`,
                background: theme.accent,
                boxShadow: `0 0 12px ${theme.accentGlow}`,
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
