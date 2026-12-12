/**
 * Pure deterministic cinema motion primitives inspired by adu-motion-video/template/lib.js.
 * ZERO Date.now(), ZERO Math.random(), ZERO CSS timers — 100% pure function of t.
 */
import type React from "react";
import type { TransitionId } from "./types";

export const clamp = (x: number, a = 0, b = 1): number => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, x: number): number => a + (b - a) * x;
export const pr = (t: number, a: number, b: number): number =>
  b <= a ? (t >= a ? 1 : 0) : clamp((t - a) / (b - a));

export const seededHash = (n: number): number => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

export const seededNoise = (t: number): number => {
  const i = Math.floor(t);
  const f = t - i;
  const u = f * f * (3 - 2 * f);
  return lerp(seededHash(i), seededHash(i + 1), u) * 2 - 1;
};

export const EZ = {
  out: (x: number): number => {
    const c = clamp(x);
    return 1 - Math.pow(1 - c, 3);
  },
  out5: (x: number): number => {
    const c = clamp(x);
    return 1 - Math.pow(1 - c, 5);
  },
  expo: (x: number): number => {
    const c = clamp(x);
    return c >= 1 ? 1 : 1 - Math.pow(2, -10 * c);
  },
  inout: (x: number): number => {
    const c = clamp(x);
    return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
  },
  in: (x: number): number => {
    const c = clamp(x);
    return c * c * c;
  },
  back: (x: number): number => {
    const c = clamp(x);
    const c1 = 1.55;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2);
  },
  // Critically-damped Apple-like spring curve
  spring: (x: number): number => {
    const c = clamp(x);
    return c >= 1 ? 1 : 1 - Math.exp(-7 * c) * Math.cos(8.2 * c) * (1 - c * 0.22);
  },
};

export type RevealKind = "up-blur" | "mask" | "pop" | "slam" | "zoom" | "left" | "right";

export function revealStyle(
  localTime: number,
  start: number,
  dur = 0.58,
  kind: RevealKind = "up-blur",
  opt: { dist?: number; scaleBase?: number; exitAt?: number; exitDur?: number } = {}
): React.CSSProperties {
  const x = pr(localTime, start, start + dur);
  const E = EZ.expo(x);
  let opacity = clamp(x * 3.2);
  let tx = 0;
  let ty = 0;
  let scale = opt.scaleBase ?? 1;
  let blur = 0;
  let clipPath: string | undefined;
  const dist = opt.dist ?? 38;

  if (kind === "up-blur") {
    ty = (1 - E) * dist;
    blur = (1 - E) * 6;
  } else if (kind === "left") {
    tx = -(1 - E) * (opt.dist ?? 90);
    blur = (1 - E) * 4;
  } else if (kind === "right") {
    tx = (1 - E) * (opt.dist ?? 90);
    blur = (1 - E) * 4;
  } else if (kind === "pop") {
    scale *= 0.68 + 0.32 * EZ.spring(x);
    opacity = clamp(x * 4.5);
  } else if (kind === "slam") {
    scale *= 1 + (1 - EZ.out5(x)) * 0.52;
    blur = (1 - x) * 8;
    opacity = clamp(x * 5);
  } else if (kind === "zoom") {
    scale *= 0.94 + 0.06 * E;
    blur = (1 - E) * 10;
  } else if (kind === "mask") {
    opacity = clamp(x * 4);
    ty = (1 - E) * 24;
    clipPath = `inset(${((1 - E) * 100).toFixed(1)}% 0 0 0)`;
  }

  if (opt.exitAt != null) {
    const y = pr(localTime, opt.exitAt, opt.exitAt + (opt.exitDur ?? 0.32));
    if (y > 0) {
      opacity *= 1 - y;
      ty -= EZ.in(y) * 16;
      blur += EZ.in(y) * 5;
    }
  }

  const style: React.CSSProperties = {
    opacity: Number(opacity.toFixed(3)),
    transform: `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(${scale.toFixed(4)})`,
  };
  if (blur > 0.15) style.filter = `blur(${blur.toFixed(2)}px)`;
  if (clipPath) style.clipPath = clipPath;
  return style;
}

export function cameraShake(t: number, at: number, dur = 0.28, amp = 8): [number, number] {
  const x = pr(t, at, at + dur);
  if (x <= 0 || x >= 1) return [0, 0];
  const decay = (1 - x) * (1 - x);
  return [
    seededNoise(t * 48 + 1.3) * amp * decay,
    seededNoise(t * 48 + 9.7) * amp * decay,
  ];
}

export function sceneTransitionStyle(
  sceneLocalTime: number,
  sceneDuration: number,
  kind: TransitionId
): React.CSSProperties {
  const enterDur = 0.42;
  const p = pr(sceneLocalTime, 0, enterDur);
  const E = EZ.expo(p);

  // Subtle exit soften right before cut
  const outStart = Math.max(enterDur, sceneDuration - 0.24);
  const outP = pr(sceneLocalTime, outStart, sceneDuration);
  const outFade = 1 - EZ.in(outP) * 0.65;

  if (kind === "wipe") {
    const insetRight = (1 - E) * 100;
    return {
      opacity: outFade,
      clipPath: insetRight > 0.2 ? `inset(0 ${insetRight.toFixed(2)}% 0 0)` : undefined,
    };
  }
  if (kind === "mask") {
    const insetBottom = (1 - E) * 14;
    return {
      opacity: clamp(p * 3) * outFade,
      clipPath: insetBottom > 0.1 ? `inset(${insetBottom.toFixed(2)}% 0 0 0)` : undefined,
      transform: `translateY(${((1 - E) * 26).toFixed(1)}px)`,
    };
  }
  if (kind === "cross-blur") {
    const blur = (1 - E) * 12;
    return {
      opacity: E * outFade,
      filter: blur > 0.15 ? `blur(${blur.toFixed(2)}px)` : undefined,
      transform: `scale(${(1.02 - 0.02 * E).toFixed(4)})`,
    };
  }
  // zoom-fade
  return {
    opacity: E * outFade,
    transform: `scale(${(0.975 + 0.025 * E).toFixed(4)})`,
  };
}
