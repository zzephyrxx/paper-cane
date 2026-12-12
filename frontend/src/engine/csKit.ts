import * as d3 from "d3";
import gsap from "gsap";
import katex from "katex";
import rough from "roughjs";
import { clamp, EZ, lerp, pr, seededHash, seededNoise } from "./motion";
import type { StageTheme } from "./themes";

export function renderTexHtml(latex: string, displayMode = false): string {
  try {
    return katex.renderToString(latex, {
      displayMode,
      throwOnError: false,
      strict: false,
      trust: false,
    });
  } catch {
    return latex;
  }
}

export interface CsKit {
  width: number;
  height: number;
  isPortrait: boolean;
  theme: StageTheme;
  d3: typeof d3;
  gsap: typeof gsap;
  katex: typeof katex;
  rough: typeof rough;
  tex: (latex: string, displayMode?: boolean) => string;
  fig: (figureId: string) => string | null;
  ease: {
    expo: typeof EZ.expo;
    out: typeof EZ.out;
    out5: typeof EZ.out5;
    inout: typeof EZ.inout;
    spring: typeof EZ.spring;
    back: typeof EZ.back;
    in: typeof EZ.in;
    pr: typeof pr;
    lerp: typeof lerp;
    clamp: typeof clamp;
    hash: typeof seededHash;
    noise: typeof seededNoise;
  };
  canvas: () => {
    canvas: HTMLCanvasElement;
    ctx: CanvasRenderingContext2D;
    w: number;
    h: number;
    clear: () => void;
  };
  svg: () => {
    svg: SVGSVGElement;
    d3svg: d3.Selection<SVGSVGElement, unknown, null, undefined>;
    w: number;
    h: number;
  };
  overlay: () => HTMLDivElement;
  draw: {
    glowDot: (ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, glow?: number) => void;
    arrow: (ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, color: string, width?: number) => void;
    isoBox: (ctx: CanvasRenderingContext2D, cx: number, cy: number, w: number, h: number, d: number, color: string, alpha?: number) => void;
    label: (
      ctx: CanvasRenderingContext2D,
      text: string,
      x: number,
      y: number,
      opt?: { color?: string; size?: number; align?: CanvasTextAlign; mono?: boolean; weight?: number }
    ) => void;
    wave: (
      ctx: CanvasRenderingContext2D,
      x: number,
      y: number,
      w: number,
      amp: number,
      freq: number,
      phase: number,
      color: string,
      lineWidth?: number
    ) => void;
    grid: (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, step: number, color: string) => void;
  };
}

export function createCsKit(
  root: HTMLElement,
  opts: {
    width: number;
    height: number;
    isPortrait: boolean;
    theme: StageTheme;
    resolveFigureUrl: (id: string) => string | null;
  }
): CsKit {
  const { width, height, isPortrait, theme, resolveFigureUrl } = opts;

  return {
    width,
    height,
    isPortrait,
    theme,
    d3,
    gsap,
    katex,
    rough,
    tex: renderTexHtml,
    fig: resolveFigureUrl,
    ease: {
      expo: EZ.expo,
      out: EZ.out,
      out5: EZ.out5,
      inout: EZ.inout,
      spring: EZ.spring,
      back: EZ.back,
      in: EZ.in,
      pr,
      lerp,
      clamp,
      hash: seededHash,
      noise: seededNoise,
    },
    canvas: () => {
      const c = document.createElement("canvas");
      c.width = width;
      c.height = height;
      c.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
      root.appendChild(c);
      const ctx = c.getContext("2d")!;
      return {
        canvas: c,
        ctx,
        w: width,
        h: height,
        clear: () => ctx.clearRect(0, 0, width, height),
      };
    },
    svg: () => {
      const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      s.setAttribute("viewBox", `0 0 ${width} ${height}`);
      s.setAttribute("width", String(width));
      s.setAttribute("height", String(height));
      s.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;overflow:visible;";
      root.appendChild(s);
      return {
        svg: s,
        d3svg: d3.select(s),
        w: width,
        h: height,
      };
    },
    overlay: () => {
      const div = document.createElement("div");
      div.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;";
      root.appendChild(div);
      return div;
    },
    draw: {
      glowDot: (ctx, x, y, r, color, glow = 18) => {
        ctx.save();
        ctx.shadowColor = color;
        ctx.shadowBlur = glow;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      },
      arrow: (ctx, x1, y1, x2, y2, color, lineW = 2.6) => {
        const ang = Math.atan2(y2 - y1, x2 - x1);
        const head = Math.max(10, lineW * 4.2);
        ctx.save();
        ctx.strokeStyle = color;
        ctx.fillStyle = color;
        ctx.lineWidth = lineW;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2 - Math.cos(ang) * head * 0.65, y2 - Math.sin(ang) * head * 0.65);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x2, y2);
        ctx.lineTo(x2 - head * Math.cos(ang - 0.42), y2 - head * Math.sin(ang - 0.42));
        ctx.lineTo(x2 - head * Math.cos(ang + 0.42), y2 - head * Math.sin(ang + 0.42));
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      },
      isoBox: (ctx, cx, cy, w, h, d, color, alpha = 0.32) => {
        const ix = d * 0.86;
        const iy = d * 0.5;
        const x0 = cx - w / 2;
        const y0 = cy - h / 2;
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.6;
        // Top
        ctx.fillStyle = color;
        ctx.globalAlpha = alpha * 0.85;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x0 + ix, y0 - iy);
        ctx.lineTo(x0 + w + ix, y0 - iy);
        ctx.lineTo(x0 + w, y0);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = 0.85;
        ctx.stroke();
        // Side
        ctx.globalAlpha = alpha * 0.55;
        ctx.beginPath();
        ctx.moveTo(x0 + w, y0);
        ctx.lineTo(x0 + w + ix, y0 - iy);
        ctx.lineTo(x0 + w + ix, y0 + h - iy);
        ctx.lineTo(x0 + w, y0 + h);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = 0.85;
        ctx.stroke();
        // Front
        ctx.globalAlpha = alpha;
        ctx.fillRect(x0, y0, w, h);
        ctx.globalAlpha = 0.95;
        ctx.strokeRect(x0, y0, w, h);
        ctx.restore();
      },
      label: (ctx, text, x, y, opt = {}) => {
        ctx.save();
        ctx.fillStyle = opt.color || theme.ink;
        ctx.font = `${opt.weight || 600} ${opt.size || 20}px ${opt.mono ? theme.monoFont : theme.bodyFont}`;
        ctx.textAlign = opt.align || "center";
        ctx.textBaseline = "middle";
        ctx.fillText(text, x, y);
        ctx.restore();
      },
      wave: (ctx, x, y, w, amp, freq, phase, color, lineWidth = 2.4) => {
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = lineWidth;
        ctx.beginPath();
        const steps = 90;
        for (let i = 0; i <= steps; i++) {
          const u = i / steps;
          const env = Math.sin(u * Math.PI);
          const py = y + Math.sin(u * Math.PI * 2 * freq + phase) * amp * env;
          if (i === 0) ctx.moveTo(x + u * w, py);
          else ctx.lineTo(x + u * w, py);
        }
        ctx.stroke();
        ctx.restore();
      },
      grid: (ctx, x, y, w, h, step, color) => {
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let gx = x; gx <= x + w; gx += step) {
          ctx.moveTo(gx, y);
          ctx.lineTo(gx, y + h);
        }
        for (let gy = y; gy <= y + h; gy += step) {
          ctx.moveTo(x, gy);
          ctx.lineTo(x + w, gy);
        }
        ctx.stroke();
        ctx.restore();
      },
    },
  };
}
