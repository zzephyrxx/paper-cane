from __future__ import annotations

import json
import re
import time
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

import pymupdf
from PIL import Image

from ..models import FigureAsset
from ..storage import load_figures_manifest, project_dir, save_figures_manifest

UA = {"User-Agent": "paper-cane/2.0 (https://github.com/zzephyrxx/paper-cane)"}
ARXIV_RE = re.compile(r"(\d{4}\.\d{4,5})(v\d+)?")


def _http_get(url: str, tries: int = 4) -> bytes:
    last_err: Exception | None = None
    for k in range(tries):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=60) as r:
                return r.read()
        except Exception as e:
            last_err = e
            if k < tries - 1:
                time.sleep(2 * (k + 1))
    raise RuntimeError(f"下载失败 {url}: {last_err}")


def _opt_xml(elem: ET.Element, tag: str, ns: dict[str, str]) -> str | None:
    node = elem.find(tag, ns)
    if node is not None and node.text:
        return " ".join(node.text.split())
    return None


def parse_arxiv_id(raw: str) -> str | None:
    m = ARXIV_RE.search(raw.strip())
    return m.group(1) if m else None


def fetch_arxiv_metadata(arxiv_id: str) -> dict:
    xml_bytes = _http_get(f"https://export.arxiv.org/api/query?id_list={arxiv_id}")
    ns = {"a": "http://www.w3.org/2005/Atom", "arxiv": "http://arxiv.org/schemas/atom"}
    entry = ET.fromstring(xml_bytes).find("a:entry", ns)
    if entry is None or entry.find("a:title", ns) is None:
        raise ValueError(f"arXiv 上找不到编号 {arxiv_id}")
    txt = lambda tag: " ".join((entry.find(tag, ns).text or "").split())
    published = txt("a:published")[:10]
    comment = _opt_xml(entry, "arxiv:comment", ns)
    journal_ref = _opt_xml(entry, "arxiv:journal_ref", ns)
    venue = journal_ref or (comment[:48] if comment else f"arXiv {published[:4]}")
    return {
        "arxiv_id": arxiv_id,
        "title": txt("a:title"),
        "authors": [a.find("a:name", ns).text for a in entry.findall("a:author", ns) if a.find("a:name", ns) is not None],
        "published": published,
        "year": published[:4],
        "venue": venue,
        "abs_url": f"https://arxiv.org/abs/{arxiv_id}",
        "pdf_url": f"https://arxiv.org/pdf/{arxiv_id}",
        "comment": comment,
        "journal_ref": journal_ref,
    }


def _column_of(page: pymupdf.Page, cap: pymupdf.Rect) -> tuple[float, float]:
    w = page.rect.width
    mid = w / 2
    if cap.width > 0.55 * w or (cap.x0 < mid - 10 and cap.x1 > mid + 10):
        return 0.0, w
    return (0.0, mid + 4) if cap.x0 + cap.width / 2 < mid else (mid - 4, w)


def auto_figure_rect(page: pymupdf.Page, fig_num: int) -> pymupdf.Rect | None:
    cap = None
    for b in page.get_text("blocks"):
        if re.match(rf"^\s*(Figure|Fig\.)\s*{fig_num}\s*[:.]", b[4]):
            cap = pymupdf.Rect(b[:4])
            break
    if cap is None:
        return None
    cx0, cx1 = _column_of(page, cap)
    inside = lambda r: min(r.x1, cx1) - max(r.x0, cx0) >= 0.5 * max(r.width, 1)
    blocks = [(pymupdf.Rect(b[:4]), b[4]) for b in page.get_text("blocks")]
    ceil = 0.072 * page.rect.height
    for r, t in blocks:
        if r.y1 <= cap.y0 - 1 and inside(r) and (
            re.match(r"^\s*(Figure|Fig\.|Table|Algorithm)\s*\d", t)
            or (len(t) > 250 and r.width > 0.8 * (cx1 - cx0))
        ):
            ceil = max(ceil, r.y1)
    ok = lambda r: inside(r) and r.y0 >= ceil - 1 and r.y1 <= cap.y0 + 1
    graphics = [pymupdf.Rect(d["rect"]) for d in page.get_drawings()] + [
        pymupdf.Rect(i["bbox"]) for i in page.get_image_info()
    ]
    graphics = [r for r in graphics if r.width > 2 and r.height > 2 and ok(r)]
    texts = [r for r, _ in blocks if r.y1 <= cap.y0 - 1 and ok(r)]
    near = [r for r in graphics if cap.y0 - r.y1 < 42]
    if not near:
        return None
    box = pymupdf.Rect(near[0])
    for r in near[1:]:
        box |= r
    grew = True
    while grew:
        grew = False
        for r in graphics:
            if r not in box and r.y1 >= box.y0 - 14 and r.y0 < box.y0:
                box |= r
                grew = True
    for _ in range(2):
        for r in texts:
            if r.y1 >= box.y0 - 14 and r.y0 <= box.y1 and r.height < 42:
                box |= r
    box.y1 = min(box.y1, cap.y0 - 2)
    box = (box + (-6, -6, 6, 4)) & page.rect
    if box.width < 60 or box.height < 45:
        return None
    return box


def _guess_title_from_pdf(doc: pymupdf.Document, fallback: str) -> str:
    if doc.metadata and doc.metadata.get("title") and len(doc.metadata["title"].strip()) > 6:
        return doc.metadata["title"].strip()
    if doc.page_count > 0:
        first_page = doc[0]
        blocks = first_page.get_text("dict").get("blocks", [])
        best_size = 0.0
        best_text = ""
        for b in blocks:
            if b.get("type") != 0:
                continue
            lines_text = []
            max_sz = 0.0
            for ln in b.get("lines", []):
                for sp in ln.get("spans", []):
                    t = sp.get("text", "").strip()
                    if t:
                        lines_text.append(t)
                        max_sz = max(max_sz, float(sp.get("size", 0)))
            joined = " ".join(lines_text).strip()
            if max_sz > best_size and 10 <= len(joined) <= 180 and "arXiv:" not in joined:
                best_size = max_sz
                best_text = joined
        if best_text:
            return best_text
    return fallback


def ingest_pdf_bytes(project_id: str, pdf_bytes: bytes, meta: dict) -> tuple[dict, list[FigureAsset]]:
    """Save PDF, extract text + captions, render preview pages, and auto-crop detected figures."""
    pdir = project_dir(project_id)
    source_dir = pdir / "source"
    pages_dir = source_dir / "pages"
    figs_dir = pdir / "figures"
    pages_dir.mkdir(parents=True, exist_ok=True)
    figs_dir.mkdir(parents=True, exist_ok=True)

    pdf_path = source_dir / "paper.pdf"
    pdf_path.write_bytes(pdf_bytes)

    doc = pymupdf.open(pdf_path)
    meta = dict(meta)
    meta["pages"] = doc.page_count
    meta["fetched_at"] = time.strftime("%Y-%m-%d")
    if not meta.get("title") or meta["title"] == "Untitled Paper":
        meta["title"] = _guess_title_from_pdf(doc, meta.get("title", "Untitled Paper"))

    texts: list[str] = []
    captions: list[dict] = []
    seen_figs: set[int] = set()
    auto_figures: list[FigureAsset] = []

    for idx, page in enumerate(doc, 1):
        t = page.get_text()
        texts.append(f"=== page {idx} ===\n{t}")
        # Render page PNG (120 dpi for crisp visual cropper UI)
        page.get_pixmap(dpi=120).save(pages_dir / f"p{idx:02d}.png")

        for line in t.splitlines():
            m = re.match(r"^\s*(Figure|Fig\.|Table)\s*(\d+)\s*[:.]\s*(.*)", line.strip())
            if m:
                kind, num_s, desc = m.group(1), m.group(2), m.group(3).strip()
                captions.append({"page": idx, "kind": kind, "num": int(num_s), "text": line.strip()})
                if kind.startswith("Fig") and int(num_s) not in seen_figs and len(auto_figures) < 6:
                    fig_num = int(num_s)
                    rect = auto_figure_rect(page, fig_num)
                    if rect is not None:
                        seen_figs.add(fig_num)
                        w, h = page.rect.width, page.rect.height
                        dpi = max(180, min(420, round(1500 / max(rect.width / 72, 1.0))))
                        fname = f"fig{fig_num}_p{idx}.png"
                        out_path = figs_dir / fname
                        pix = page.get_pixmap(dpi=dpi, clip=rect)
                        pix.save(out_path)
                        short_desc = desc[:56] + ("…" if len(desc) > 56 else "")
                        label = f"Figure {fig_num}" + (f" · {short_desc}" if short_desc else "")
                        citation_tail = meta.get("venue") or meta.get("year") or "Original Paper"
                        auto_figures.append(
                            FigureAsset(
                                id=f"fig{fig_num}",
                                filename=fname,
                                label=label,
                                source=f"Figure {fig_num} · {citation_tail}",
                                page=idx,
                                box=[
                                    round(rect.x0 / w, 4),
                                    round(rect.y0 / h, 4),
                                    round(rect.x1 / w, 4),
                                    round(rect.y1 / h, 4),
                                ],
                                width=pix.width,
                                height=pix.height,
                            )
                        )

    doc.close()

    (source_dir / "paper.txt").write_text("\n".join(texts), encoding="utf-8")
    (source_dir / "captions.txt").write_text(
        "\n".join(f"p{c['page']}\t{c['text']}" for c in captions) + "\n",
        encoding="utf-8",
    )
    (source_dir / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    save_figures_manifest(project_id, auto_figures)
    return meta, auto_figures


def crop_custom_figure(
    project_id: str,
    page_num: int,
    box: list[float],
    label: str,
    source: str,
) -> FigureAsset:
    """High-DPI crop of a normalized [x0, y0, x1, y1] region from paper.pdf."""
    pdir = project_dir(project_id)
    pdf_path = pdir / "source" / "paper.pdf"
    if not pdf_path.exists():
        raise FileNotFoundError("该项目缺少原始 paper.pdf，无法框选裁图")

    doc = pymupdf.open(pdf_path)
    if page_num < 1 or page_num > doc.page_count:
        doc.close()
        raise ValueError(f"页码超出范围：1..{doc.page_count}")

    page = doc[page_num - 1]
    w, h = page.rect.width, page.rect.height
    x0, y0, x1, y1 = [max(0.0, min(1.0, float(v))) for v in box]
    if x1 <= x0 + 0.01 or y1 <= y0 + 0.01:
        doc.close()
        raise ValueError("裁图框面积过小，请重新框选")

    rect = pymupdf.Rect(x0 * w, y0 * h, x1 * w, y1 * h) & page.rect
    dpi = max(200, min(500, round(1600 / max(rect.width / 72, 1.0))))
    figs_dir = pdir / "figures"
    figs_dir.mkdir(parents=True, exist_ok=True)

    fig_id = f"crop_{int(time.time() * 1000) % 1000000}"
    fname = f"{fig_id}_p{page_num}.png"
    out_path = figs_dir / fname
    pix = page.get_pixmap(dpi=dpi, clip=rect)
    pix.save(out_path)
    doc.close()

    asset = FigureAsset(
        id=fig_id,
        filename=fname,
        label=label.strip() or f"第 {page_num} 页精选原图",
        source=source.strip() or f"Page {page_num} · Original Paper",
        page=page_num,
        box=[round(x0, 4), round(y0, 4), round(x1, 4), round(y1, 4)],
        width=pix.width,
        height=pix.height,
    )
    existing = load_figures_manifest(project_id)
    existing.append(asset)
    save_figures_manifest(project_id, existing)
    return asset


def load_paper_context(project_id: str, max_chars: int = 26000) -> dict:
    pdir = project_dir(project_id)
    source_dir = pdir / "source"
    meta = {}
    if (source_dir / "meta.json").exists():
        meta = json.loads((source_dir / "meta.json").read_text(encoding="utf-8"))
    paper_txt = ""
    if (source_dir / "paper.txt").exists():
        paper_txt = (source_dir / "paper.txt").read_text(encoding="utf-8")
    captions_txt = ""
    if (source_dir / "captions.txt").exists():
        captions_txt = (source_dir / "captions.txt").read_text(encoding="utf-8")
    figures = load_figures_manifest(project_id)

    # Smart truncation: keep beginning (abstract/intro/method) + end (experiments/conclusion)
    if len(paper_txt) > max_chars:
        head = int(max_chars * 0.72)
        tail = max_chars - head
        paper_txt = (
            paper_txt[:head]
            + "\n\n[... 中间章节已省略以适应上下文窗口 ...]\n\n"
            + paper_txt[-tail:]
        )

    return {
        "meta": meta,
        "paper_text": paper_txt,
        "captions": captions_txt,
        "figures": [f.model_dump() for f in figures],
    }
