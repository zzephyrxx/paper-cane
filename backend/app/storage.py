from __future__ import annotations

import asyncio
import json
import shutil
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from PIL import Image

from .config import DEMO_ASSETS_DIR, PROJECTS_DIR, ensure_dirs
from .models import BeatSpec, FigureAsset, FilmMeta, FilmSettings, FilmSpec, ProjectRecord, SceneSpec


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class EventBus:
    """In-memory pub/sub for real-time project pipeline progress (SSE)."""

    def __init__(self) -> None:
        self._subscribers: dict[str, list[asyncio.Queue[dict[str, Any]]]] = {}
        self._history: dict[str, list[dict[str, Any]]] = {}

    def subscribe(self, project_id: str) -> asyncio.Queue[dict[str, Any]]:
        q: asyncio.Queue[dict[str, Any]] = asyncio.Queue()
        self._subscribers.setdefault(project_id, []).append(q)
        return q

    def unsubscribe(self, project_id: str, q: asyncio.Queue[dict[str, Any]]) -> None:
        subs = self._subscribers.get(project_id, [])
        if q in subs:
            subs.remove(q)

    def history(self, project_id: str) -> list[dict[str, Any]]:
        return list(self._history.get(project_id, []))

    def publish(self, project_id: str, event: dict[str, Any]) -> None:
        payload = {"ts": time.time(), **event}
        hist = self._history.setdefault(project_id, [])
        hist.append(payload)
        if len(hist) > 100:
            del hist[:-100]
        for q in list(self._subscribers.get(project_id, [])):
            try:
                q.put_nowait(payload)
            except Exception:
                pass


event_bus = EventBus()


def project_dir(project_id: str) -> Path:
    return PROJECTS_DIR / project_id


def new_project_id(prefix: str = "paper") -> str:
    clean = "".join(c if c.isalnum() else "-" for c in prefix.lower()).strip("-")[:24] or "paper"
    return f"{clean}-{uuid.uuid4().hex[:6]}"


def estimate_film_duration(film: FilmSpec) -> float:
    total = 0.0
    for scene in film.scenes:
        if not scene.beats:
            total += 4.5
            continue
        for b in scene.beats:
            total += float(b.audioDuration or b.duration or 4.0) + 0.45
        total += 0.6
    # Built-in outro credit automatically appended if absent
    if not any(s.type == "outro-credits" for s in film.scenes):
        total += 5.5
    return round(total, 1)


def save_project_record(record: ProjectRecord) -> ProjectRecord:
    d = project_dir(record.id)
    d.mkdir(parents=True, exist_ok=True)
    record.updatedAt = now_iso()
    (d / "project.json").write_text(record.model_dump_json(indent=2), encoding="utf-8")
    return record


def load_project_record(project_id: str) -> ProjectRecord | None:
    p = project_dir(project_id) / "project.json"
    if not p.exists():
        return None
    return ProjectRecord.model_validate_json(p.read_text(encoding="utf-8"))


def list_projects() -> list[ProjectRecord]:
    ensure_dirs()
    seed_demo_project_if_empty()
    items: list[ProjectRecord] = []
    for d in PROJECTS_DIR.iterdir():
        if not d.is_dir():
            continue
        rec = load_project_record(d.name)
        if rec:
            items.append(rec)
    items.sort(key=lambda x: x.updatedAt, reverse=True)
    return items


def delete_project(project_id: str) -> bool:
    d = project_dir(project_id)
    if not d.exists():
        return False
    shutil.rmtree(d)
    return True


def save_film(project_id: str, film: FilmSpec) -> FilmSpec:
    # Enforce mandatory outro-credits scene at end (AGENTS.md Rule 1)
    scenes = [s for s in film.scenes if s.type != "outro-credits"]
    existing_outro = next((s for s in film.scenes if s.type == "outro-credits"), None)
    if existing_outro:
        outro = existing_outro
    else:
        outro = SceneSpec(
            id="scene-outro",
            type="outro-credits",
            chapter="片尾",
            title=film.meta.title,
            subtitle=" / ".join(filter(None, [film.meta.venue, film.meta.year, film.meta.arxivId])),
            beats=[
                BeatSpec(
                    id="outro-b1",
                    caption="感谢观看 · 原论文图表版权归原作者所有"
                    if film.settings.language == "zh"
                    else "Thanks for watching · Original paper figures belong to their authors",
                    duration=4.5,
                )
            ],
            data={
                "paperUrl": f"https://arxiv.org/abs/{film.meta.arxivId}" if film.meta.arxivId else "",
                "authors": film.meta.authors[:6],
            },
        )
    film.scenes = scenes + [outro]
    if not film.meta.brand:
        film.meta.brand = "paper-cane"

    d = project_dir(project_id)
    d.mkdir(parents=True, exist_ok=True)
    (d / "film.json").write_text(film.model_dump_json(indent=2), encoding="utf-8")

    rec = load_project_record(project_id)
    if rec:
        rec.title = film.meta.title
        rec.shortTitle = film.meta.shortTitle
        rec.theme = film.settings.theme
        rec.aspectRatio = film.settings.aspectRatio
        rec.language = film.settings.language
        rec.sceneCount = len(film.scenes)
        rec.durationSec = estimate_film_duration(film)
        save_project_record(rec)
    return film


def load_film(project_id: str) -> FilmSpec | None:
    p = project_dir(project_id) / "film.json"
    if not p.exists():
        return None
    return FilmSpec.model_validate_json(p.read_text(encoding="utf-8"))


def save_figures_manifest(project_id: str, figures: list[FigureAsset]) -> list[FigureAsset]:
    fd = project_dir(project_id) / "figures"
    fd.mkdir(parents=True, exist_ok=True)
    (fd / "manifest.json").write_text(
        json.dumps([f.model_dump() for f in figures], ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    return figures


def load_figures_manifest(project_id: str) -> list[FigureAsset]:
    p = project_dir(project_id) / "figures" / "manifest.json"
    if not p.exists():
        return []
    raw = json.loads(p.read_text(encoding="utf-8"))
    return [FigureAsset.model_validate(item) for item in raw]


def seed_demo_project_if_empty() -> None:
    """Create a rich built-in Transformer showcase on first boot so the workbench shines immediately."""
    demo_id = "demo-attention"
    demo_dir = project_dir(demo_id)
    if demo_dir.exists():
        return
    if not DEMO_ASSETS_DIR.exists() or not (DEMO_ASSETS_DIR / "attention").exists():
        return

    src_assets = DEMO_ASSETS_DIR / "attention"
    figs_dir = demo_dir / "figures"
    figs_dir.mkdir(parents=True, exist_ok=True)

    figure_specs = [
        ("fig1_arch", "fig1_arch.png", "Figure 1 · Transformer 完整架构", "Figure 1 · Vaswani et al., NeurIPS 2017", 3),
        ("fig2_attn", "fig2_attn.png", "Figure 2 · 缩放点积与多头注意力", "Figure 2 · Vaswani et al., NeurIPS 2017", 4),
        ("fig4_its", "fig4_its.png", "Figure 4 · 注意力权重可视化", "Figure 4 · Vaswani et al., NeurIPS 2017", 13),
    ]
    manifest: list[FigureAsset] = []
    for fid, fname, label, source, page in figure_specs:
        src = src_assets / fname
        if src.exists():
            dst = figs_dir / fname
            shutil.copy2(src, dst)
            w, h = 0, 0
            try:
                with Image.open(dst) as im:
                    w, h = im.size
            except Exception:
                pass
            manifest.append(
                FigureAsset(
                    id=fid,
                    filename=fname,
                    label=label,
                    source=source,
                    page=page,
                    width=w,
                    height=h,
                )
            )
    save_figures_manifest(demo_id, manifest)

    film = FilmSpec(
        id=demo_id,
        meta=FilmMeta(
            title="Attention Is All You Need",
            shortTitle="Transformer",
            subtitle="为什么彻底扔掉“逐词循环”，模型反而读得更快、理解得更深？",
            authors=["Ashish Vaswani", "Noam Shazeer", "Niki Parmar", "Jakob Uszkoreit", "Llion Jones", "Aidan N. Gomez"],
            venue="NeurIPS 2017",
            year="2017",
            arxivId="1706.03762",
            brand="paper-cane",
        ),
        settings=FilmSettings(
            theme="cinema-obsidian",
            aspectRatio="16:9",
            language="zh",
            lengthPreset="standard",
            narrationStyle="3b1b",
            ttsProvider="edge",
            voice="zh-CN-YunxiNeural",
            voiceRate="+12%",
            sfxEnabled=True,
        ),
        scenes=[
            SceneSpec(
                id="s1-cover",
                type="title-hero",
                transition="mask",
                chapter="直觉钩子",
                title="Attention Is All You Need",
                subtitle="想象一下：读一句话时，大脑真的必须从头到尾一字一顿地传话吗？",
                beats=[
                    BeatSpec(
                        id="s1-b1",
                        caption="2017 年，Google 团队抛出了一个几乎违背直觉的问题：处理语言序列，能不能彻底抛弃循环与卷积？",
                        duration=5.2,
                    ),
                    BeatSpec(
                        id="s1-b2",
                        caption="由此诞生的 Transformer，用一套纯粹的注意力矩阵计算，直接点燃了整个大语言模型时代。",
                        duration=5.0,
                    ),
                ],
                data={
                    "hookQuestion": "为什么去掉“逐词循环”的接力赛，模型反而能瞬间看懂百字之外的指代关系？",
                    "tags": ["NEURIPS 2017", "ARXIV 1706.03762", "SELF-ATTENTION", "3B1B VISUAL"],
                },
            ),
            SceneSpec(
                id="s2-duel",
                type="mechanism-duel",
                transition="cross-blur",
                chapter="动态机制对决",
                title="串行接力赛 vs 全局广播网",
                subtitle="直观对比信息在序列里的传播路径：左边一步步递减，右边一步直连",
                beats=[
                    BeatSpec(
                        id="s2-b1",
                        caption="仔细看左侧的传统 RNN：词必须排着队一个个算，第 5 个词只能苦等前面算完，远处的语义像传话游戏一样越传越淡。",
                        duration=6.0,
                        focusIndex=0,
                    ),
                    BeatSpec(
                        id="s2-b2",
                        caption="再看右侧的 Transformer：整句话同时进入计算，任意两个词之间只需 O(1) 一步直连，既吃满 GPU 并行，又彻底消除长程衰减。",
                        duration=6.2,
                        focusIndex=1,
                    ),
                ],
                data={
                    "mode": "sequential-vs-parallel",
                    "left": {
                        "badge": "LEGACY · RNN / LSTM",
                        "title": "时间步串行瓶颈",
                        "metric": "路径长度 O(n)",
                        "summary": "每个位置必须等待前序隐藏状态，难以并行训练，长距离梯度逐步衰减。",
                        "nodes": ["t₁", "t₂", "t₃", "t₄", "t₅"],
                    },
                    "right": {
                        "badge": "TRANSFORMER · SELF-ATTENTION",
                        "title": "全词一步直连",
                        "metric": "路径长度 O(1)",
                        "summary": "所有位置在同一时刻两两交互，GPU 矩阵乘法全速并行，远距语义直接命中。",
                        "nodes": ["x₁", "x₂", "x₃", "x₄", "x₅"],
                    },
                },
            ),
            SceneSpec(
                id="s3-qk-geo",
                type="custom-code",
                transition="wipe",
                chapter="几何点积直觉",
                title="注意力本质：向量在语义空间里的对齐",
                subtitle="实时观察 Query 向量旋转时，点积投影与 Softmax 权重如何同步跃变",
                beats=[
                    BeatSpec(
                        id="s3-b1",
                        caption="想象每个词都是高维空间里的一支箭头。当 Query 向量扫过全句，它和越同向的 Key 向量，点积投影就越长。",
                        duration=5.8,
                        focusIndex=0,
                    ),
                    BeatSpec(
                        id="s3-b2",
                        caption="看右侧实时联动的 Softmax 柱状分布：随着夹角缩小，最相关实体 ‘animal’ 的注意力权重瞬间放大到主峰，无关词自动归零。",
                        duration=6.2,
                        focusIndex=1,
                    ),
                ],
                data={
                    "isIllustrative": True,
                    "citation": "Geometric Intuition · Scaled Dot-Product Attention",
                    "code": """function mount(root, kit) {
  const { ctx, w, h, clear } = kit.canvas();
  const ov = kit.overlay();
  const eq = document.createElement('div');
  eq.style.cssText = `position:absolute;right:${kit.isPortrait ? 52 : 96}px;top:${kit.isPortrait ? 210 : 215}px;color:${kit.theme.ink};font-size:${kit.isPortrait ? 22 : 28}px;`;
  eq.innerHTML = kit.tex(String.raw`\\alpha_i = \\frac{\\exp(q \\cdot k_i / \\sqrt{d_k})}{\\sum_j \\exp(q \\cdot k_j / \\sqrt{d_k})}`, true);
  ov.appendChild(eq);

  const keys = [
    { name: 'animal', angle: -0.52, len: 0.92, col: kit.theme.accent },
    { name: 'tired', angle: -0.14, len: 0.78, col: kit.theme.secondary },
    { name: 'cross', angle: 0.72, len: 0.66, col: kit.theme.warm },
    { name: 'the', angle: 1.85, len: 0.54, col: kit.theme.inkMuted },
  ];

  return (t, s) => {
    clear();
    const { accent, secondary, warm, ink, inkSecondary, inkMuted, hairline } = kit.theme;
    const cx = kit.isPortrait ? w * 0.5 : w * 0.30;
    const cy = kit.isPortrait ? h * 0.44 : h * 0.56;
    const R = kit.isPortrait ? 235 : 245;

    // Coordinate polar rings & axes
    ctx.save();
    for (let r = 1; r <= 3; r++) {
      ctx.beginPath();
      ctx.arc(cx, cy, (R * r) / 3, 0, Math.PI * 2);
      ctx.strokeStyle = hairline;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(cx - R - 24, cy); ctx.lineTo(cx + R + 24, cy);
    ctx.moveTo(cx, cy - R - 24); ctx.lineTo(cx, cy + R + 24);
    ctx.strokeStyle = hairline; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.restore();

    // Smoothly sweep query vector q from angle +0.65 toward animal (-0.48)
    const sweep = kit.ease.inout(kit.ease.pr(t, 0.3, s.duration * 0.78));
    const qAngle = kit.ease.lerp(0.68, -0.46, sweep);
    const qx = Math.cos(qAngle), qy = Math.sin(qAngle);

    // Compute live dot products & softmax weights
    const dots = keys.map(k => Math.cos(k.angle - qAngle) * k.len * 2.9);
    const exps = dots.map(v => Math.exp(v));
    const sumE = exps.reduce((a, b) => a + b, 0);
    const probs = exps.map(e => e / sumE);

    // Draw Key vectors + live perpendicular projection onto q
    keys.forEach((k, idx) => {
      const kx = cx + Math.cos(k.angle) * R * k.len;
      const ky = cy + Math.sin(k.angle) * R * k.len;
      const p = probs[idx];
      const dot = Math.cos(k.angle - qAngle) * k.len * R;
      const px = cx + qx * dot, py = cy + qy * dot;

      // Dashed perpendicular projection line onto q axis
      if (dot > 15) {
        ctx.save();
        ctx.setLineDash([5, 5]);
        ctx.beginPath(); ctx.moveTo(kx, ky); ctx.lineTo(px, py);
        ctx.strokeStyle = k.col; ctx.globalAlpha = 0.25 + p * 0.7; ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.restore();
        kit.draw.glowDot(ctx, px, py, 3.5 + p * 4, k.col, 14);
      }

      kit.draw.arrow(ctx, cx, cy, kx, ky, k.col, 2 + p * 3.5);
      kit.draw.label(ctx, `k(${k.name})`, kx + Math.cos(k.angle) * 34, ky + Math.sin(k.angle) * 24, {
        color: p > 0.35 ? k.col : inkSecondary,
        size: p > 0.35 ? 21 : 18,
        mono: true,
        weight: p > 0.35 ? 700 : 500,
      });
    });

    // Draw glowing Query vector q(it)
    const qEndX = cx + qx * (R * 0.98);
    const qEndY = cy + qy * (R * 0.98);
    ctx.save();
    ctx.shadowColor = warm; ctx.shadowBlur = 22;
    kit.draw.arrow(ctx, cx, cy, qEndX, qEndY, warm, 4.2);
    ctx.restore();
    kit.draw.glowDot(ctx, cx, cy, 6, ink, 10);
    kit.draw.label(ctx, 'q(it)', qEndX + qx * 36, qEndY + qy * 30, { color: warm, size: 24, mono: true, weight: 700 });

    // Right side: Live Softmax Probability Distribution
    const bx = kit.isPortrait ? 110 : w * 0.56;
    const bw = kit.isPortrait ? w - 220 : w * 0.35;
    const by0 = kit.isPortrait ? h * 0.68 : h * 0.43;
    kit.draw.label(ctx, 'LIVE SOFTMAX ATTENTION WEIGHTS', bx, by0 - 34, { color: accent, size: 17, align: 'left', mono: true });

    keys.forEach((k, i) => {
      const y = by0 + i * 74;
      const p = probs[i];
      kit.draw.label(ctx, k.name, bx, y, { color: p > 0.4 ? ink : inkSecondary, size: 22, align: 'left', mono: true, weight: p > 0.4 ? 700 : 500 });
      ctx.fillStyle = hairline;
      ctx.fillRect(bx + 110, y - 12, bw - 190, 24);
      ctx.save();
      if (p > 0.4) { ctx.shadowColor = k.col; ctx.shadowBlur = 22; }
      ctx.fillStyle = k.col;
      ctx.fillRect(bx + 110, y - 12, Math.max(4, (bw - 190) * p), 24);
      ctx.restore();
      kit.draw.label(ctx, `${Math.round(p * 100)}%`, bx + bw, y, { color: p > 0.4 ? k.col : inkMuted, size: 22, align: 'right', mono: true, weight: 700 });
    });
  };
}""",
                },
            ),
            SceneSpec(
                id="s4-multihead-particles",
                type="custom-code",
                transition="zoom-fade",
                chapter="多头子空间演化",
                title="320 维特征粒子如何在 8 个子空间并行重组",
                subtitle="Canvas 粒子流 + 3D 等轴测张量实时演示 Multi-Head Attention 信息汇聚",
                beats=[
                    BeatSpec(
                        id="s4-b1",
                        caption="输入序列张量进入后，512 维语义被沿通道切分，化作数路独立特征流射向各自专精的注意力头。",
                        duration=5.4,
                        focusIndex=0,
                    ),
                    BeatSpec(
                        id="s4-b2",
                        caption="看中间三组并行子空间：语法头聚焦主谓结构，指代头锁住实体共指，语境头提取长程逻辑，彼此互不干扰。",
                        duration=5.8,
                        focusIndex=1,
                    ),
                    BeatSpec(
                        id="s4-b3",
                        caption="最后所有子空间的输出拼接回 512 维，经 W_O 线性混合成富含多视角语义的统一输出张量。",
                        duration=5.6,
                        focusIndex=2,
                    ),
                ],
                data={
                    "isIllustrative": False,
                    "citation": "Multi-Head Attention · d_model=512, h=8, d_k=64",
                    "code": """function mount(root, kit) {
  const { ctx, w, h, clear } = kit.canvas();
  const heads = [
    { name: 'Head 1 · 语法依存', yFrac: 0.34, col: kit.theme.accent },
    { name: 'Head 2 · 指代消解', yFrac: 0.53, col: kit.theme.secondary },
    { name: 'Head 3..8 · 长程语境', yFrac: 0.72, col: kit.theme.warm },
  ];
  const P = 140;
  return (t, s) => {
    clear();
    const { accent, secondary, warm, ink, inkSecondary, hairline } = kit.theme;
    const xIn = w * 0.16, xMid = w * 0.50, xOut = w * 0.84, cy = h * 0.53;
    const reveal = kit.ease.expo(kit.ease.pr(t, 0.08, 0.75));

    // Left Input Isometric Tensor (B x L x 512)
    kit.draw.isoBox(ctx, xIn, cy, 96, 175, 48, accent, 0.28 * reveal);
    kit.draw.label(ctx, 'B × L × 512', xIn + 14, cy + 128, { color: accent, size: 22, mono: true, weight: 700 });
    kit.draw.label(ctx, '输入表征 X', xIn + 14, cy + 158, { color: inkSecondary, size: 19 });

    // Middle 3 Parallel Subspace Tensors (h x L x 64)
    heads.forEach((hd, idx) => {
      const hy = h * hd.yFrac;
      const isFocus = s.beatIndex === 1;
      // Smooth cubic guide curves
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(xIn + 65, cy);
      ctx.bezierCurveTo(xIn + 200, cy, xMid - 190, hy, xMid - 72, hy);
      ctx.moveTo(xMid + 78, hy);
      ctx.bezierCurveTo(xMid + 200, hy, xOut - 190, cy, xOut - 65, cy);
      ctx.strokeStyle = hd.col;
      ctx.globalAlpha = isFocus ? 0.42 : 0.24;
      ctx.lineWidth = isFocus ? 2.4 : 1.5;
      ctx.stroke();
      ctx.restore();

      kit.draw.isoBox(ctx, xMid, hy, 82, 58, 32, hd.col, (isFocus ? 0.42 : 0.26) * reveal);
      kit.draw.label(ctx, hd.name, xMid + 12, hy + 56, { color: hd.col, size: 18, mono: true, weight: 700 });
    });

    // Right Output Isometric Tensor (B x L x 512)
    const outHi = s.beatIndex >= 2;
    kit.draw.isoBox(ctx, xOut, cy, 96, 175, 48, outHi ? warm : secondary, (outHi ? 0.42 : 0.25) * reveal);
    kit.draw.label(ctx, 'Concat + W_O', xOut + 14, cy - 122, { color: warm, size: 19, mono: true, weight: 700 });
    kit.draw.label(ctx, 'B × L × 512', xOut + 14, cy + 128, { color: outHi ? warm : ink, size: 22, mono: true, weight: 700 });
    kit.draw.label(ctx, '多视角融合输出', xOut + 14, cy + 158, { color: inkSecondary, size: 19 });

    // 140 Deterministic glowing feature particles flowing across all 8 subspaces!
    for (let i = 0; i < P; i++) {
      const hIdx = i % heads.length;
      const hd = heads[hIdx];
      const hy = h * hd.yFrac;
      const speed = 0.22 + kit.ease.hash(i * 13) * 0.16;
      const phase = (t * speed + kit.ease.hash(i * 29)) % 1;
      const jitterY = (kit.ease.hash(i * 7) - 0.5) * 24;

      let px, py;
      if (phase < 0.5) {
        const u = phase * 2;
        const inv = 1 - u;
        const p0x = xIn + 65, p0y = cy + jitterY * 1.4;
        const p1x = xIn + 200, p1y = cy;
        const p2x = xMid - 190, p2y = hy;
        const p3x = xMid - 72, p3y = hy + jitterY * 0.6;
        px = inv**3*p0x + 3*inv**2*u*p1x + 3*inv*u**2*p2x + u**3*p3x;
        py = inv**3*p0y + 3*inv**2*u*p1y + 3*inv*u**2*p2y + u**3*p3y;
      } else {
        const u = (phase - 0.5) * 2;
        const inv = 1 - u;
        const p0x = xMid + 78, p0y = hy + jitterY * 0.6;
        const p1x = xMid + 200, p1y = hy;
        const p2x = xOut - 190, p2y = cy;
        const p3x = xOut - 65, p3y = cy + jitterY * 1.4;
        px = inv**3*p0x + 3*inv**2*u*p1x + 3*inv*u**2*p2x + u**3*p3x;
        py = inv**3*p0y + 3*inv**2*u*p1y + 3*inv*u**2*p2y + u**3*p3y;
      }
      const r = 2.2 + kit.ease.hash(i * 5) * 2.2;
      kit.draw.glowDot(ctx, px, py, r, hd.col, 10);
    }
  };
}""",
                },
            ),
            SceneSpec(
                id="s5-arch",
                type="figure-spotlight",
                transition="mask",
                chapter="原图影院运镜",
                title="论文 Figure 1 完整结构巡检",
                subtitle="从全局对称蓝图出发，镜头推近编码器与解码器两大核心塔",
                beats=[
                    BeatSpec(
                        id="s5-b1",
                        caption="回到论文最经典的 Figure 1：整套架构只有左边的 6 层编码器和右边的 6 层解码器，简洁得令人惊叹。",
                        duration=5.4,
                        focusIndex=0,
                    ),
                    BeatSpec(
                        id="s5-b2",
                        caption="镜头推近左侧编码器：多头自注意力负责读懂上下文，前馈网络负责逐位置提炼特征，每层外裹残差与层归一化。",
                        duration=5.8,
                        focusIndex=1,
                    ),
                    BeatSpec(
                        id="s5-b3",
                        caption="移向右侧解码器：掩码注意力堵住偷看未来词的漏洞，再通过交叉注意力不断回望源句生成译文。",
                        duration=5.8,
                        focusIndex=2,
                    ),
                ],
                data={
                    "figureId": "fig1_arch",
                    "citation": "Figure 1 · Vaswani et al., NeurIPS 2017",
                    "focusRegions": [
                        {"x": 0.02, "y": 0.02, "w": 0.96, "h": 0.96, "label": "Encoder-Decoder 全图总览"},
                        {"x": 0.06, "y": 0.28, "w": 0.42, "h": 0.44, "label": "Encoder ×6 · 双向语义理解"},
                        {"x": 0.50, "y": 0.22, "w": 0.44, "h": 0.52, "label": "Decoder ×6 · 掩码与交叉注意力"},
                    ],
                },
            ),
            SceneSpec(
                id="s6-equation",
                type="equation-walkthrough",
                transition="cross-blur",
                chapter="核心公式直觉",
                title="为什么点积一定要除以 √d_k？",
                subtitle="一行公式背后的几何直觉与梯度稳定性秘密",
                beats=[
                    BeatSpec(
                        id="s6-b1",
                        caption="Transformer 的灵魂浓缩在这行缩放点积公式里：Q 与 K 的转置相乘，瞬间算出全句两两相关分数。",
                        duration=5.4,
                        focusIndex=0,
                    ),
                    BeatSpec(
                        id="s6-b2",
                        caption="关键细节在分母 √d_k：维度越高，点积方差越大，若不缩放会把 Softmax 推入极度平坦的梯度死亡区。",
                        duration=5.8,
                        focusIndex=1,
                    ),
                    BeatSpec(
                        id="s6-b3",
                        caption="缩放拉回敏感区后，Softmax 输出干净的概率权重，对 Value 加权求和即得到融合全局上下文的新向量。",
                        duration=5.6,
                        focusIndex=2,
                    ),
                ],
                data={
                    "equation": r"\mathrm{Attention}(Q, K, V) = \mathrm{softmax}\!\left(\frac{Q K^{\top}}{\sqrt{d_k}}\right) V",
                    "steps": [
                        {"token": r"Q K^{\top}", "title": "全局相似度矩阵", "desc": "一次矩阵乘法建立任意两词间的直接关联，彻底取代串行隐状态。"},
                        {"token": r"\frac{1}{\sqrt{d_k}}", "title": "方差稳压器", "desc": "抵消高维内积方差爆炸，让 Softmax 始终保持清晰可导的梯度。"},
                        {"token": r"\mathrm{softmax}(\cdot)\,V", "title": "语义动态汇聚", "desc": "按相关性概率对所有值向量加权，让每个词瞬间吸收全句语境。"},
                    ],
                },
            ),
            SceneSpec(
                id="s7-metrics",
                type="metric-chart",
                transition="wipe",
                chapter="实验结果",
                title="WMT 2014 英德翻译刷新纪录",
                subtitle="更高 BLEU 分数的同时，训练算力骤降一个数量级",
                beats=[
                    BeatSpec(
                        id="s7-b1",
                        caption="在 WMT 2014 英译德基准上，Transformer (big) 拿下 28.4 BLEU，把过往最强集成模型甩开超过 2 分。",
                        duration=5.8,
                        focusIndex=0,
                    ),
                    BeatSpec(
                        id="s7-b2",
                        caption="更震撼的是效率：仅 8 张 P100 训练 3.5 天即可收敛，让算力从此可以直接兑换成模型智能。",
                        duration=5.4,
                        focusIndex=1,
                    ),
                ],
                data={
                    "chartType": "bars",
                    "unit": "BLEU",
                    "source": "Table 2 · WMT 2014 English-to-German (Vaswani et al., 2017)",
                    "isIllustrative": False,
                    "bars": [
                        {"label": "ByteNet", "value": 23.75, "note": "CNN 基线"},
                        {"label": "GNMT + RL", "value": 24.6, "note": "RNN 强基线"},
                        {"label": "ConvS2S", "value": 25.16, "note": "全卷积序列"},
                        {"label": "MoE", "value": 26.03, "note": "混合专家"},
                        {"label": "Transformer (base)", "value": 27.3, "note": "8×P100 · 12h", "highlight": True},
                        {"label": "Transformer (big)", "value": 28.4, "note": "SOTA · +2.0 BLEU", "highlight": True},
                    ],
                },
            ),
            SceneSpec(
                id="s8-quote",
                type="insight-quote",
                transition="zoom-fade",
                chapter="时代启示",
                title="核心洞见",
                beats=[
                    BeatSpec(
                        id="s8-b1",
                        caption="用 O(1) 全局交互与高度并行矩阵乘法统一序列建模——这就是 Transformer 统治文本、视觉与多模态十年的底层秘密。",
                        duration=5.8,
                    ),
                ],
                data={
                    "quote": "抛弃串行归纳偏置，用 *全局并行注意力* 让算力直接兑现为理解力",
                    "attribution": "Attention Is All You Need · NeurIPS 2017",
                    "subPoints": ["O(1) 任意词距直连", "8 头并行特征子空间", "Scaling Laws 工程底座"],
                },
            ),
        ],
    )

    rec = ProjectRecord(
        id=demo_id,
        title=film.meta.title,
        shortTitle=film.meta.shortTitle,
        arxivId="1706.03762",
        venue="NeurIPS 2017",
        year="2017",
        authors=film.meta.authors,
        pageCount=15,
        status="ready",
        stage="ready",
        progress=100,
        createdAt=now_iso(),
        updatedAt=now_iso(),
        theme=film.settings.theme,
        aspectRatio=film.settings.aspectRatio,
        language=film.settings.language,
        sceneCount=len(film.scenes) + 1,
        durationSec=estimate_film_duration(film),
        coverFigure="fig1_arch.png",
        isDemo=True,
    )
    save_project_record(rec)
    save_film(demo_id, film)
