from __future__ import annotations

import asyncio
import json
import re
from pathlib import Path
from typing import Any

import httpx

from ..config import detect_cli_binary
from ..models import AppSettings, BeatSpec, FilmMeta, FilmSettings, FilmSpec, SceneSpec
from ..storage import project_dir
from .tts import estimate_speech_seconds

VALID_SCENE_TYPES = {
    "custom-code",
    "title-hero",
    "mechanism-duel",
    "problem-contrast",
    "figure-spotlight",
    "tensor-pipeline",
    "attention-matrix",
    "architecture-flow",
    "step-timeline",
    "metric-chart",
    "equation-walkthrough",
    "insight-quote",
    "key-takeaways",
}

LENGTH_PRESET_GUIDANCE = {
    "concise": {
        "label": "速览精讲（约 1.5 分钟）",
        "scenes": "5–6 幕",
        "beats_per_scene": "每幕 2 拍（每拍 28–48 字，干脆高能）",
        "focus": "1 个震撼开篇 + 至少 2 个为论文量身手绘代码的 custom-code 动态可视化 + 1 张核心原图运镜 + 1 幕核心实验数据",
    },
    "standard": {
        "label": "深度拆解（约 3.5 分钟）",
        "scenes": "8–10 幕",
        "beats_per_scene": "每幕 2–3 拍（每拍 32–58 字，像 3Blue1Brown 一样边画边讲）",
        "focus": "至少 4–5 幕必须用 custom-code 为这篇论文量身编写独一无二的科学动画（矢量场/粒子流/信号波束/频谱/GPU内存搬运/几何旋转/张量变换/算法动态推演），搭配真实论文原图运镜、LaTeX 公式拆解与实验曲线",
    },
    "deep": {
        "label": "硬核大师课（约 6 分钟）",
        "scenes": "12–15 幕",
        "beats_per_scene": "每幕 3–4 拍（每拍 35–65 字，深入浅出讲透每一个算法与数学细节）",
        "focus": "至少 6–8 幕用 custom-code 手写定制动态可视化，逐模块讲透数学推导（KaTeX）、维度变换、训练动态、消融实验与边界条件",
    },
}

NARRATION_STYLE_GUIDANCE = {
    "3b1b": "3Blue1Brown 启发式口吻：先抛直觉谜题，再带着观众看着画面里的几何/物理/信息流一步步‘自己发明’出论文的核心方法。严禁摘要体八股。",
    "oral": "顶会 Oral 精炼风：犀利、直接、高信息密度，每个观点都配具体动态画面和论文实测指标。",
    "popular": "硬核科普类比风：用极其形象的工程或物理直觉把复杂 CS 算法讲活，画面感拉满。",
}

DIRECTOR_SCHEMA_GUIDE = """
你是一名世界顶级的计算机科学动画导演与可视化工程师（对标 3Blue1Brown + Distill.pub + Manim）。
你的核心使命：**绝不套死板 PPT 模板！为当前这篇计算机论文量身编写独一无二、极度形象的定制科学动画代码（`custom-code`）！**

====================================================================
一、头号利器：`type: "custom-code"`（至少占核心原理解析幕的 50%~70%！）
====================================================================
当 `type: "custom-code"` 时，`data` 格式为：
```json
{
  "isIllustrative": false,
  "citation": "可选：若画面引用论文图表/数据则注明出处",
  "code": "function mount(root, kit) { ... return (t, state) => { ... }; }"
}
```
你的 JS 代码 `mount(root, kit)` 运行在 1920×1080（或竖屏 1080×1440 / 1080×1920）无边框开放画布上！
**必须遵守的黄金规则**：
1. 必须是时间的**纯函数**：严禁 `Date.now()`、`Math.random()`、`setInterval`、`requestAnimationFrame`！一切位置/透明度/粒子/波纹都从 `update(t, state)` 的参数计算（用 `kit.ease.hash(seed)` 生成确定性伪随机数）。
2. `state` 包含：`{ t, duration, progress, beatIndex, beatTime, beatProgress, focusIndex, width, height, isPortrait }`。
3. 画布安全区：顶部 `0..195px` 留给场景主/副标题（由引擎自动绘制），底部 `height-155..height` 留给电影字幕，所以你的核心可视化画在 **`y ∈ [210, height - 165]`、`x ∈ [88, width - 88]`** 内最清晰美观！
4. **不要画丑陋的厚边框圆角大盒子**！让向量、波形、粒子、矩阵、张量、坐标系、曲线、LaTeX 公式直接悬浮在开放空间里，善用微光 `shadowBlur`、极细 `1px` 辅助线与鲜明色彩语义！

`kit` 内置了 4 大顶级科学绘图与动画库，任你调用：
- `kit.canvas()` → 创建高分 `<canvas>`，返回 `{ canvas, ctx, w, h, clear() }`
- `kit.svg()` → 创建全屏 `<svg viewBox="0 0 W H">`，返回 `{ svg, d3svg }`（可直接用 D3 绘图！）
- `kit.d3` → 完整 **D3 v7**（`d3.scaleLinear`, `d3.line().curve(d3.curveCatmullRom)`, `d3.interpolateViridis`, `d3.interpolateTurbo`, `d3.interpolatePlasma`, `d3.forceSimulation`, `d3.arc` 等！）
- `kit.gsap` → 完整 **GSAP 3**（建 `const tl = kit.gsap.timeline({ paused: true })`，在 `update(t)` 里直接 `tl.time(t)` 即可丝滑驱动任意 SVG/DOM 编舞！）
- `kit.tex(latex, displayMode?)` → **真实 KaTeX LaTeX 排版**！返回精美 HTML，可直接插入 `kit.overlay()` 的绝对定位 div 中！
- `kit.overlay()` → 返回绝对定位的透明 HTML 覆盖层 `div`，用来放 KaTeX 公式、清晰标注文字或图片！
- `kit.rough` → **Rough.js**（`kit.rough.canvas(canvas)` 或 `kit.rough.svg(svg)`，适合手绘直觉草图）
- `kit.fig(figureId)` → 获取已裁切论文原图 URL（可把原图与你自绘的动态箭头/公式合成！）
- `kit.theme` → `{ bg, ink, inkSecondary, inkMuted, accent, secondary, warm, danger, hairline, isDark, monoFont, bodyFont, titleFont }`（务必优先用 `kit.theme` 配色，这样用户切亮/暗主题时你的动画依然惊艳！）
- `kit.ease` → `{ expo, out, out5, inout, spring, back, pr(t,a,b), lerp(a,b,x), clamp(x,0,1), hash(n), noise(t) }`
- `kit.draw` → 精选 Canvas 2D 科学绘图助手：
  - `kit.draw.glowDot(ctx, x, y, r, color)`
  - `kit.draw.arrow(ctx, x1, y1, x2, y2, color, width?)`
  - `kit.draw.isoBox(ctx, cx, cy, w, h, d, color, alpha?)`（真 3D 等轴测张量/矩阵块！）
  - `kit.draw.label(ctx, text, x, y, { color, size, align, mono })`
  - `kit.draw.wave(ctx, x, y, w, amp, freq, phase, color)`（实时波形！）

示例（比如讲解声学波束、扩散向量场、或几何旋转的 `custom-code`）：
```js
function mount(root, kit) {
  const { ctx, w, h, clear } = kit.canvas();
  const ov = kit.overlay();
  const eq = document.createElement('div');
  eq.style.cssText = `position:absolute;left:${w*0.58}px;top:${h*0.26}px;color:${kit.theme.ink};font-size:32px;`;
  eq.innerHTML = kit.tex(String.raw`\\mathbf{y}(t) = \\sum_{m=1}^{M} w_m^* \\, x_m(t - \\tau_m(\\theta))`, true);
  ov.appendChild(eq);
  return (t, s) => {
    clear();
    const { accent, secondary, warm, ink } = kit.theme;
    const cx = w * 0.30, cy = h * 0.56;
    const steer = kit.ease.lerp(-0.45, 0.35, kit.ease.inout(kit.ease.pr(t, 0.5, s.duration * 0.8)));
    // 绘制动态声波波前 + 阵列麦克风 + 随时间转向的波束主瓣...
    for (let k = 0; k < 5; k++) {
      const r = ((t * 90 + k * 55) % 275) + 30;
      ctx.beginPath(); ctx.arc(cx, cy, r, steer - 0.6, steer + 0.6);
      ctx.strokeStyle = accent; ctx.globalAlpha = 1 - r / 310; ctx.lineWidth = 2.5; ctx.stroke();
    }
    ctx.globalAlpha = 1;
    kit.draw.arrow(ctx, cx, cy, cx + Math.cos(steer) * 210, cy + Math.sin(steer) * 210, warm, 3.5);
    kit.draw.label(ctx, 'DOA Beamformer', cx, cy + 210, { color: ink, size: 22, mono: true });
  };
}
```
请充分发挥想象力，针对论文的真实算法编写高密度、高美感、与 `s.beatIndex` 同步推进的定制科学动画！

====================================================================
二、辅助场景类型（与 custom-code 搭配构成完整叙事弧线）
====================================================================
- `"title-hero"`: data = { "hookQuestion": "直击灵魂的开篇问题", "tags": ["会议/年份", "关键范式"] }
- `"figure-spotlight"`: 展示论文真实原图 + 全幅精准居中运镜（必须用真实 figureId 和 citation）：
  data = { "figureId": "fig1", "citation": "Figure 1 · 出处", "focusRegions": [ { "x":0.02,"y":0.02,"w":0.96,"h":0.96,"label":"全图总览" }, ... ] }
- `"equation-walkthrough"`: 真实 **KaTeX LaTeX** 开放画布公式拆解！`equation` 和 `steps[].token` 请直接写标准 LaTeX 语法（JSON 中反斜杠记得双写 `\\`）！
  data = { "equation": "\\\\text{Attention}(Q,K,V) = \\\\text{softmax}\\\\left(\\\\frac{QK^\\\\top}{\\\\sqrt{d_k}}\\\\right)V", "steps": [ { "token": "QK^\\\\top", "title": "...", "desc": "..." } ] }
- `"metric-chart"`: 实验曲线（`chartType: "curve"`, `series: [{name, highlight, points: [[x,y],...]}]`, `xLabel`, `yLabel`）或柱图（`chartType: "bars"`, `bars: [{label, value, note, highlight}]`, `unit`），写清 `source` 与 `isIllustrative`。
- `"insight-quote"`: data = { "quote": "一句振聋发聩的洞见，用 *关键词* 高亮", "attribution": "出处", "subPoints": ["支撑1", "支撑2"] }

严格只输出合法 JSON 对象（不要输出代码块以外的多余解释），顶层结构：
{
  "meta": { "title": "...", "shortTitle": "...", "subtitle": "...", "authors": [...], "venue": "...", "year": "YYYY" },
  "scenes": [
    {
      "id": "s1",
      "type": "custom-code" | "title-hero" | "figure-spotlight" | "equation-walkthrough" | "metric-chart" | "insight-quote",
      "transition": "mask" | "wipe" | "cross-blur" | "zoom-fade",
      "chapter": "2-6字章节名",
      "title": "本幕主标题",
      "subtitle": "一句直觉副标题",
      "beats": [ { "id": "s1-b1", "caption": "生动自然的口播字幕", "say": "可选口语念法", "focusIndex": 0 } ],
      "data": { ... }
    }
  ]
}
"""


def _extract_json_block(text: str) -> dict[str, Any]:
    raw = text.strip()
    fence = re.search(r"```(?:json)?\s*(\{.*\})\s*```", raw, re.S)
    if fence:
        raw = fence.group(1)
    else:
        start = raw.find("{")
        end = raw.rfind("}")
        if start != -1 and end != -1 and end > start:
            raw = raw[start : end + 1]
    return json.loads(raw)


async def _call_api_llm(prompt: str, settings: AppSettings, system_prompt: str) -> str:
    provider = settings.apiProvider
    key = (settings.apiKey or "").strip()
    if not key:
        raise RuntimeError("请先在右上角「设置」中填写大模型 API Key，或切换为本机 CLI 模式（Antigravity / Claude / Codex）。")

    async with httpx.AsyncClient(timeout=240) as client:
        if provider in ("openai", "openai-compatible"):
            base = (settings.apiBaseUrl or "https://api.openai.com/v1").rstrip("/")
            model = settings.apiModel or "gpt-4o"
            resp = await client.post(
                f"{base}/chat/completions",
                headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
                json={
                    "model": model,
                    "temperature": 0.5,
                    "messages": [
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": prompt},
                    ],
                },
            )
            resp.raise_for_status()
            data = resp.json()
            return data["choices"][0]["message"]["content"]

        if provider == "anthropic":
            base = (settings.apiBaseUrl or "https://api.anthropic.com").rstrip("/")
            url = f"{base}/messages" if base.endswith("/v1") else f"{base}/v1/messages"
            model = settings.apiModel or "claude-sonnet-4-20250514"
            resp = await client.post(
                url,
                headers={
                    "x-api-key": key,
                    "anthropic-version": "2023-06-01",
                    "Content-Type": "application/json",
                },
                json={
                    "model": model,
                    "max_tokens": 16000,
                    "system": system_prompt,
                    "messages": [{"role": "user", "content": prompt}],
                },
            )
            resp.raise_for_status()
            data = resp.json()
            parts = [b.get("text", "") for b in data.get("content", []) if b.get("type") == "text"]
            return "\n".join(parts)

        if provider == "gemini":
            model = settings.apiModel or "gemini-2.5-pro"
            base = (settings.apiBaseUrl or "https://generativelanguage.googleapis.com/v1beta").rstrip("/")
            url = f"{base}/models/{model}:generateContent?key={key}"
            resp = await client.post(
                url,
                headers={"Content-Type": "application/json"},
                json={
                    "systemInstruction": {"parts": [{"text": system_prompt}]},
                    "contents": [{"role": "user", "parts": [{"text": prompt}]}],
                    "generationConfig": {"temperature": 0.5, "responseMimeType": "application/json"},
                },
            )
            resp.raise_for_status()
            data = resp.json()
            return data["candidates"][0]["content"]["parts"][0]["text"]

    raise RuntimeError(f"不支持的 API 提供商：{provider}")


async def _call_cli_llm(
    prompt: str,
    settings: AppSettings,
    system_prompt: str,
    workspace_dir: Path | None = None,
) -> str:
    tool = settings.cliTool
    binary = detect_cli_binary(tool)
    if not binary:
        raise RuntimeError(f"本机未检测到 `{tool}` 命令，请在「设置」切换其他 CLI 或配置大模型 API。")

    allow_tools = bool(getattr(settings, "cliAllowTools", True))
    extra_hint = ""
    if allow_tools and workspace_dir and workspace_dir.exists():
        extra_hint = (
            f"\n[工作区权限已开放] 你拥有读取目录 `{workspace_dir}` 的权限："
            f"内含完整论文 `source/paper.txt`、`source/captions.txt`、页面图 `source/pages/pNN.png` 以及裁好的 `figures/*.png`。"
            f"如有需要，你可以查阅完整原文公式、消融表格或图片细节，确保数字与推导 100% 准确，最终请直接输出符合规范的完整 JSON。\n"
        )

    full_prompt = f"{system_prompt}{extra_hint}\n---\n\n{prompt}"

    if tool == "agy":
        cmd = [
            binary,
            "--output-format=text",
            "--disable-slash-commands",
            "--print-timeout=360s",
        ]
        if allow_tools and workspace_dir and workspace_dir.exists():
            cmd.append(f"--add-dir={workspace_dir}")
            cmd.append("--mode=auto")
        if settings.cliModel:
            cmd.append(f"--model={settings.cliModel}")
        cmd.append(f"-p={full_prompt}")
        proc = await asyncio.create_subprocess_exec(
            *cmd,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        stdout, stderr = await asyncio.wait_for(proc.communicate(), timeout=370)
        out_text = stdout.decode("utf-8", errors="ignore")
        if proc.returncode != 0 or "AGY_ERROR:" in out_text:
            err = stderr.decode("utf-8", errors="ignore").strip() or out_text.strip()
            raise RuntimeError(f"Antigravity CLI (agy) 执行失败：{err[:500]}")
        return out_text

    if tool == "claude":
        cmd = [binary, "-p", "--output-format", "text"]
        if settings.cliModel:
            cmd.extend(["--model", settings.cliModel])
        if allow_tools and workspace_dir and workspace_dir.exists():
            cmd.extend(["--add-dir", str(workspace_dir), "--allowedTools", "Read,Glob,Grep"])
        proc = await asyncio.create_subprocess_exec(
            *cmd,
            stdin=asyncio.subprocess.PIPE,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        stdout, stderr = await asyncio.wait_for(proc.communicate(full_prompt.encode("utf-8")), timeout=360)
        if proc.returncode != 0:
            err = stderr.decode("utf-8", errors="ignore").strip() or stdout.decode("utf-8", errors="ignore").strip()
            raise RuntimeError(f"Claude CLI 执行失败：{err[:500]}")
        return stdout.decode("utf-8", errors="ignore")

    if tool == "codex":
        cmd = [binary, "exec"]
        if settings.cliModel:
            cmd.extend(["-m", settings.cliModel])
        if allow_tools and workspace_dir and workspace_dir.exists():
            cmd.extend(["-C", str(workspace_dir)])
        cmd.append("-")
        proc = await asyncio.create_subprocess_exec(
            *cmd,
            stdin=asyncio.subprocess.PIPE,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        stdout, stderr = await asyncio.wait_for(proc.communicate(full_prompt.encode("utf-8")), timeout=360)
        if proc.returncode != 0:
            err = stderr.decode("utf-8", errors="ignore").strip() or stdout.decode("utf-8", errors="ignore").strip()
            raise RuntimeError(f"Codex CLI 执行失败：{err[:500]}")
        return stdout.decode("utf-8", errors="ignore")

    raise RuntimeError(f"不支持的 CLI 工具：{tool}")


async def invoke_llm(
    prompt: str,
    settings: AppSettings,
    system_prompt: str,
    workspace_dir: Path | None = None,
) -> str:
    if settings.aiMode == "cli":
        return await _call_cli_llm(prompt, settings, system_prompt, workspace_dir=workspace_dir)
    return await _call_api_llm(prompt, settings, system_prompt)


def _normalize_scenes(raw_scenes: list[dict[str, Any]], valid_figure_ids: set[str]) -> list[SceneSpec]:
    scenes: list[SceneSpec] = []
    for idx, sc in enumerate(raw_scenes, 1):
        st = sc.get("type", "key-takeaways")
        if st not in VALID_SCENE_TYPES:
            st = "key-takeaways"
        data = dict(sc.get("data") or {})
        if st == "figure-spotlight":
            fid = data.get("figureId")
            if fid not in valid_figure_ids:
                if valid_figure_ids:
                    data["figureId"] = next(iter(valid_figure_ids))
                else:
                    st = "insight-quote"
                    data = {"quote": str(sc.get("title") or "核心机制解析"), "attribution": str(sc.get("chapter") or "")}

        beats: list[BeatSpec] = []
        raw_beats = sc.get("beats") or []
        for bidx, b in enumerate(raw_beats, 1):
            cap = str(b.get("caption") or "").strip()
            if not cap:
                continue
            say = b.get("say")
            dur = float(b.get("duration") or estimate_speech_seconds(say or cap))
            beats.append(
                BeatSpec(
                    id=str(b.get("id") or f"s{idx}-b{bidx}"),
                    caption=cap,
                    say=str(say).strip() if say else None,
                    duration=round(max(2.4, dur), 2),
                    focusIndex=b.get("focusIndex") if b.get("focusIndex") is not None else (bidx - 1),
                )
            )
        if not beats:
            beats = [
                BeatSpec(
                    id=f"s{idx}-b1",
                    caption=str(sc.get("subtitle") or sc.get("title") or "核心要点解读"),
                    duration=4.2,
                    focusIndex=0,
                )
            ]

        tr = sc.get("transition")
        if tr not in ("wipe", "mask", "cross-blur", "zoom-fade"):
            tr = None

        scenes.append(
            SceneSpec(
                id=str(sc.get("id") or f"scene-{idx}"),
                type=st,
                transition=tr,
                chapter=str(sc.get("chapter") or f"第{idx}幕")[:14],
                title=str(sc.get("title") or f"Scene {idx}"),
                subtitle=str(sc.get("subtitle") or "") or None,
                beats=beats,
                data=data,
            )
        )
    return scenes


async def generate_film_from_paper(
    project_id: str,
    context: dict[str, Any],
    film_settings: FilmSettings,
    app_settings: AppSettings,
    custom_instructions: str | None = None,
) -> FilmSpec:
    meta = context.get("meta") or {}
    figures = context.get("figures") or []
    lang_label = (
        "简体中文（保留关键英文学术术语、方法名与符号）"
        if film_settings.language == "zh"
        else "Vivid, intuitive academic English (3Blue1Brown style)"
    )

    lp = LENGTH_PRESET_GUIDANCE.get(film_settings.lengthPreset, LENGTH_PRESET_GUIDANCE["standard"])
    persona = NARRATION_STYLE_GUIDANCE.get(film_settings.narrationStyle, NARRATION_STYLE_GUIDANCE["3b1b"])

    fig_summary = json.dumps(
        [{"id": f["id"], "label": f["label"], "source": f["source"], "page": f["page"]} for f in figures],
        ensure_ascii=False,
        indent=2,
    )

    user_prompt = f"""
目标讲解语言：{lang_label}
目标篇幅与深度：{lp['label']}
- 幕数要求：{lp['scenes']}（不要包含 outro-credits，引擎会自动追加）
- 分拍节奏：{lp['beats_per_scene']}
- 内容重点：{lp['focus']}

讲解风格人格：
{persona}

用户额外导演指令：{custom_instructions or "请大力发挥 custom-code 定制代码动画的优势，为这篇计算机论文的独有算法/物理/信号/数学机制写出令人拍案叫绝的定制动态可视化！"}

论文元信息：
{json.dumps(meta, ensure_ascii=False, indent=2)}

已自动提取的论文原图列表（可用于 figure-spotlight 或 kit.fig(id)）：
{fig_summary}

论文图表标题索引：
{context.get("captions", "")[:4000]}

论文正文节选：
{context.get("paper_text", "")}

请严格按 JSON Schema 输出完整剧本 JSON。
"""
    raw_output = await invoke_llm(
        user_prompt,
        app_settings,
        DIRECTOR_SCHEMA_GUIDE,
        workspace_dir=project_dir(project_id),
    )
    parsed = _extract_json_block(raw_output)

    parsed_meta = parsed.get("meta") or {}
    valid_fig_ids = {f["id"] for f in figures}
    scenes = _normalize_scenes(parsed.get("scenes") or [], valid_fig_ids)
    if not scenes:
        raise RuntimeError("AI 未返回有效的分幕内容，请重试或更换模型。")

    film_meta = FilmMeta(
        title=str(parsed_meta.get("title") or meta.get("title") or "Untitled Paper"),
        shortTitle=str(parsed_meta.get("shortTitle") or meta.get("title", "Paper")[:28]),
        subtitle=parsed_meta.get("subtitle"),
        authors=list(parsed_meta.get("authors") or meta.get("authors") or [])[:8],
        venue=parsed_meta.get("venue") or meta.get("venue"),
        year=str(parsed_meta.get("year") or meta.get("year") or ""),
        arxivId=meta.get("arxiv_id"),
        brand="paper-cane",
    )
    return FilmSpec(
        id=project_id,
        meta=film_meta,
        settings=film_settings,
        scenes=scenes,
    )


async def regenerate_single_scene(
    film: FilmSpec,
    scene_id: str,
    instruction: str,
    context: dict[str, Any],
    app_settings: AppSettings,
) -> SceneSpec:
    target = next((s for s in film.scenes if s.id == scene_id), None)
    if target is None:
        raise ValueError(f"找不到分幕 {scene_id}")
    if target.type == "outro-credits":
        raise ValueError("片尾署名幕不支持重做")

    figures = context.get("figures") or []
    fig_summary = json.dumps(
        [{"id": f["id"], "label": f["label"], "source": f["source"]} for f in figures],
        ensure_ascii=False,
    )
    lang_label = "简体中文" if film.settings.language == "zh" else "English"
    persona = NARRATION_STYLE_GUIDANCE.get(film.settings.narrationStyle, NARRATION_STYLE_GUIDANCE["3b1b"])

    prompt = f"""
你正在局部重做计算机论文动画《{film.meta.title}》中的**单幕**。
讲解语言：{lang_label}
讲解风格：{persona}
用户的修改指令：{instruction}

当前这一幕的 JSON：
{target.model_dump_json(indent=2)}

可用论文原图列表：
{fig_summary}

论文正文参考（节选）：
{context.get("paper_text", "")[:14000]}

如果用户希望更生动形象的定制动画，请直接输出 `type: "custom-code"` 并用 `kit`（Canvas 2D / D3 / GSAP / KaTeX / Rough.js）编写纯时间函数定制可视化代码！
只返回一个修改后的单幕 JSON 对象（保持原 id "{target.id}"，不输出多余说明文字）。
"""
    raw_output = await invoke_llm(
        prompt,
        app_settings,
        DIRECTOR_SCHEMA_GUIDE,
        workspace_dir=project_dir(film.id),
    )
    parsed = _extract_json_block(raw_output)
    scene_dict = parsed.get("scene") if "scene" in parsed and isinstance(parsed["scene"], dict) else parsed
    scene_dict["id"] = target.id
    normalized = _normalize_scenes([scene_dict], {f["id"] for f in figures})
    return normalized[0]


async def test_ai_connection(settings: AppSettings) -> dict[str, Any]:
    reply = await invoke_llm(
        '请只回复 JSON：{"ok": true, "message": "连接正常"}',
        settings,
        "你是一个测试连通性的助手，只返回合法 JSON。",
    )
    return {"ok": True, "reply": reply.strip()[:200]}
