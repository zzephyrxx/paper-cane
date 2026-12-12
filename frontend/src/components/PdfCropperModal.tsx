import React, { useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Crop, Loader2, X } from "lucide-react";
import type { FigureAsset } from "../engine/types";
import { api } from "../lib/api";

interface PdfCropperModalProps {
  open: boolean;
  projectId: string;
  pageCount: number;
  venueHint?: string | null;
  onClose: () => void;
  onCropped: (figure: FigureAsset, allFigures: FigureAsset[]) => void;
}

export const PdfCropperModal: React.FC<PdfCropperModalProps> = ({
  open,
  projectId,
  pageCount,
  venueHint,
  onClose,
  onCropped,
}) => {
  const [page, setPage] = useState(1);
  const [label, setLabel] = useState("");
  const [source, setSource] = useState("");
  const [box, setBox] = useState<[number, number, number, number] | null>(null);
  const [dragging, setDragging] = useState(false);
  const [startPt, setStartPt] = useState<{ x: number; y: number } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const imgWrapRef = useRef<HTMLDivElement | null>(null);

  if (!open) return null;

  const getRelPoint = (e: React.MouseEvent) => {
    const el = imgWrapRef.current;
    if (!el) return { x: 0, y: 0 };
    const rect = el.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    const pt = getRelPoint(e);
    setStartPt(pt);
    setBox([pt.x, pt.y, pt.x, pt.y]);
    setDragging(true);
    setError(null);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!dragging || !startPt) return;
    const pt = getRelPoint(e);
    setBox([
      Math.min(startPt.x, pt.x),
      Math.min(startPt.y, pt.y),
      Math.max(startPt.x, pt.x),
      Math.max(startPt.y, pt.y),
    ]);
  };

  const handleMouseUp = () => {
    setDragging(false);
  };

  const handleConfirm = async () => {
    if (!box || box[2] - box[0] < 0.03 || box[3] - box[1] < 0.03) {
      setError("请在论文页面上拖动框选出需要裁切的图表区域");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.cropFigure(projectId, {
        page,
        box,
        label: label.trim() || `第 ${page} 页精选图表`,
        source: source.trim() || `Figure (Page ${page}) · ${venueHint || "Original Paper"}`,
      });
      onCropped(res.figure, res.figures);
      onClose();
    } catch (e: any) {
      setError(e?.message || "裁图失败");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white border border-[#E6E6E1] rounded-[22px] w-full max-w-5xl h-[88vh] flex flex-col shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar */}
        <div className="px-6 py-3.5 border-b border-[#E6E6E1] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Crop className="w-4 h-4 text-[#1F4BF4]" />
            <h2 className="text-sm font-semibold text-[#141413]">从论文原页高精度框选裁图</h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setPage((p) => Math.max(1, p - 1));
                setBox(null);
              }}
              disabled={page <= 1}
              className="btn-tactile w-8 h-8 rounded-lg border border-[#E6E6E1] flex items-center justify-center disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-mono-num text-xs font-medium px-2">
              第 {page} / {pageCount} 页
            </span>
            <button
              type="button"
              onClick={() => {
                setPage((p) => Math.min(pageCount, p + 1));
                setBox(null);
              }}
              disabled={page >= pageCount}
              className="btn-tactile w-8 h-8 rounded-lg border border-[#E6E6E1] flex items-center justify-center disabled:opacity-40"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="btn-tactile w-8 h-8 rounded-lg hover:bg-[#F2F2EF] flex items-center justify-center text-[#575752]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Main crop area + metadata */}
        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-[1fr_290px]">
          <div className="bg-[#EFEFEC] p-5 overflow-auto flex items-center justify-center select-none">
            <div
              ref={imgWrapRef}
              onMouseDown={handleMouseDown}
              onMouseMove={handleMouseMove}
              onMouseUp={handleMouseUp}
              onMouseLeave={handleMouseUp}
              className="relative inline-block cursor-crosshair shadow-lg rounded-lg overflow-hidden bg-white"
            >
              <img
                src={api.pageUrl(projectId, page)}
                alt={`Page ${page}`}
                draggable={false}
                className="max-h-[70vh] w-auto block"
              />
              {box && (
                <div
                  className="absolute border-2 border-[#1F4BF4] bg-[#1F4BF4]/12 pointer-events-none"
                  style={{
                    left: `${box[0] * 100}%`,
                    top: `${box[1] * 100}%`,
                    width: `${(box[2] - box[0]) * 100}%`,
                    height: `${(box[3] - box[1]) * 100}%`,
                  }}
                />
              )}
            </div>
          </div>

          <div className="border-l border-[#E6E6E1] p-5 flex flex-col justify-between bg-white">
            <div className="space-y-4">
              <div className="p-3 rounded-xl bg-[#F7F7F5] text-xs text-[#575752] leading-relaxed">
                在左侧论文页面上按住鼠标左键拖动框选目标插图或表格，后端将自动以高 DPI（最高 500 DPI）无损裁切。
              </div>

              <div>
                <label className="block text-xs font-medium text-[#575752] mb-1">图片名称</label>
                <input
                  type="text"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder={`例如：Figure 2 · 模型结构图`}
                  className="w-full px-3 py-2 text-sm border border-[#E6E6E1] rounded-xl focus:outline-none focus:border-[#1F4BF4]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#575752] mb-1">画面出处标注</label>
                <input
                  type="text"
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                  placeholder={`Figure 2 · ${venueHint || "Original Paper"}`}
                  className="w-full px-3 py-2 text-sm border border-[#E6E6E1] rounded-xl focus:outline-none focus:border-[#1F4BF4]"
                />
              </div>

              {box && (
                <div className="text-[11px] font-mono-num text-[#8B8B84] bg-[#F7F7F5] px-3 py-2 rounded-lg">
                  区域：x={box[0].toFixed(2)}..{box[2].toFixed(2)}, y={box[1].toFixed(2)}..
                  {box[3].toFixed(2)}
                </div>
              )}

              {error && <div className="text-xs text-rose-600">{error}</div>}
            </div>

            <button
              type="button"
              onClick={handleConfirm}
              disabled={submitting || !box}
              className="btn-tactile w-full py-2.5 rounded-xl bg-[#1F4BF4] text-white text-sm font-semibold hover:bg-[#163DD6] disabled:opacity-45 inline-flex items-center justify-center gap-2"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Crop className="w-4 h-4" />}
              裁切并绑定到当前幕
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
