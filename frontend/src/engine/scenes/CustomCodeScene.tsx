import React, { useEffect, useRef, useState } from "react";
import { createCsKit } from "../csKit";
import { SceneHeader, SceneRenderProps } from "./ScenePrimitives";

type UpdateFn = (
  t: number,
  state: {
    t: number;
    duration: number;
    progress: number;
    beatIndex: number;
    beatTime: number;
    beatProgress: number;
    focusIndex: number;
    width: number;
    height: number;
    isPortrait: boolean;
  }
) => void;

/**
 * Sandboxed Bespoke CS Visualization Runtime (`type: "custom-code"`).
 * Executes pure-function-of-time scene code with GSAP, D3 v7, KaTeX, Rough.js, and HiDPI Canvas 2D!
 */
export const CustomCodeScene: React.FC<SceneRenderProps> = ({
  frame,
  theme,
  width,
  height,
  isPortrait,
  resolveFigureUrl,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const updateRef = useRef<UpdateFn | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const data = frame.scene.data || {};
  const code: string = String(data.code || "");
  const isIllustrative = Boolean(data.isIllustrative);
  const citation: string = String(data.citation || "");
  const padX = isPortrait ? 52 : 88;

  // Mount / re-compile whenever code, theme, or stage dimensions change
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    host.innerHTML = "";
    updateRef.current = null;
    setErrMsg(null);

    if (!code.trim()) {
      setErrMsg("尚未编写定制动画代码（可在右侧「代码 / AI 重做」生成）");
      return;
    }

    try {
      const kit = createCsKit(host, {
        width,
        height,
        isPortrait,
        theme,
        resolveFigureUrl,
      });

      // Compile user/AI mount function cleanly
      const factory = new Function(
        "root",
        "kit",
        `"use strict";\n${code}\nif (typeof mount === "function") return mount(root, kit);\nreturn null;`
      );
      const updater = factory(host, kit);
      if (typeof updater === "function") {
        updateRef.current = updater as UpdateFn;
      } else {
        setErrMsg("定制代码必须定义 function mount(root, kit) 并返回 (t, state) => void 更新函数");
      }
    } catch (e: any) {
      setErrMsg(`定制动画编译失败：${e?.message || String(e)}`);
    }

    return () => {
      if (host) host.innerHTML = "";
      updateRef.current = null;
    };
  }, [code, theme.id, width, height, isPortrait, resolveFigureUrl]);

  // Synchronous deterministic frame update on every t change (works for scrubbing & 30fps MP4 capture!)
  useEffect(() => {
    const fn = updateRef.current;
    if (!fn) return;
    try {
      fn(frame.sceneLocalTime, {
        t: frame.sceneLocalTime,
        duration: frame.sceneDurationSec,
        progress: frame.sceneProgress,
        beatIndex: frame.beatIndex,
        beatTime: frame.beatLocalTime,
        beatProgress: frame.beatProgress,
        focusIndex: frame.activeFocusIndex,
        width,
        height,
        isPortrait,
      });
    } catch (e: any) {
      setErrMsg(`动画帧渲染异常：${e?.message || String(e)}`);
    }
  }, [
    frame.sceneLocalTime,
    frame.sceneDurationSec,
    frame.sceneProgress,
    frame.beatIndex,
    frame.beatLocalTime,
    frame.beatProgress,
    frame.activeFocusIndex,
    width,
    height,
    isPortrait,
    code,
    theme.id,
  ]);

  return (
    <div style={{ position: "absolute", inset: 0 }}>
      {/* Bespoke Canvas / SVG / D3 / GSAP / KaTeX Layer */}
      <div
        ref={hostRef}
        style={{ position: "absolute", inset: 0, width, height, pointerEvents: "none" }}
      />

      {/* Top Clean Editorial Header */}
      <div
        style={{
          position: "absolute",
          left: padX,
          right: padX,
          top: isPortrait ? 104 : 90,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          pointerEvents: "none",
          zIndex: 8,
        }}
      >
        <SceneHeader
          title={frame.scene.title}
          subtitle={frame.scene.subtitle}
          localTime={frame.sceneLocalTime}
          theme={theme}
          isPortrait={isPortrait}
          compact
        />
        {isIllustrative && (
          <span
            style={{
              fontFamily: theme.monoFont,
              fontSize: 15,
              fontWeight: 600,
              color: theme.warm,
              background: theme.warmSoft,
              padding: "5px 13px",
              borderRadius: 999,
              marginTop: 6,
              flexShrink: 0,
            }}
          >
            示意演示
          </span>
        )}
      </div>

      {/* Optional figure/data citation */}
      {citation && (
        <div
          style={{
            position: "absolute",
            left: padX,
            bottom: 138,
            fontFamily: theme.monoFont,
            fontSize: 15,
            color: theme.inkMuted,
            zIndex: 8,
            pointerEvents: "none",
          }}
        >
          {citation}
        </div>
      )}

      {/* Clean non-crashing error fallback */}
      {errMsg && (
        <div
          style={{
            position: "absolute",
            left: padX,
            right: padX,
            top: "45%",
            padding: "22px 28px",
            background: theme.dangerSoft,
            borderLeft: `4px solid ${theme.danger}`,
            color: theme.ink,
            fontFamily: theme.monoFont,
            fontSize: 20,
            zIndex: 15,
          }}
        >
          {errMsg}
        </div>
      )}
    </div>
  );
};
