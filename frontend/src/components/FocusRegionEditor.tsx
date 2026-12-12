import React, { useRef, useState } from "react";
import { Crosshair, Maximize, Plus, Trash2 } from "lucide-react";

export interface FocusRegionItem {
  x: number;
  y: number;
  w: number;
  h: number;
  label?: string;
}

interface FocusRegionEditorProps {
  figureUrl: string;
  regions: FocusRegionItem[];
  activeIndex: number;
  onSelectIndex: (idx: number) => void;
  onChange: (nextRegions: FocusRegionItem[]) => void;
}

/**
 * Interactive visual camera-rig focus box editor.
 * Drag directly on the bound paper figure to re-frame any camera stop — live stage pans immediately!
 */
export const FocusRegionEditor: React.FC<FocusRegionEditorProps> = ({
  figureUrl,
  regions,
  activeIndex,
  onSelectIndex,
  onChange,
}) => {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [startPt, setStartPt] = useState<{ x: number; y: number } | null>(null);
  const [liveBox, setLiveBox] = useState<[number, number, number, number] | null>(null);

  const safeIdx = Math.max(0, Math.min(activeIndex, Math.max(0, regions.length - 1)));

  const relPt = (e: React.MouseEvent) => {
    const el = wrapRef.current;
    if (!el) return { x: 0, y: 0 };
    const r = el.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)),
      y: Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)),
    };
  };

  const handleDown = (e: React.MouseEvent) => {
    e.preventDefault();
    const p = relPt(e);
    setStartPt(p);
    setLiveBox([p.x, p.y, p.x, p.y]);
    setDragging(true);
  };

  const handleMove = (e: React.MouseEvent) => {
    if (!dragging || !startPt) return;
    const p = relPt(e);
    setLiveBox([
      Math.min(startPt.x, p.x),
      Math.min(startPt.y, p.y),
      Math.max(startPt.x, p.x),
      Math.max(startPt.y, p.y),
    ]);
  };

  const handleUp = () => {
    if (!dragging) return;
    setDragging(false);
    if (liveBox && liveBox[2] - liveBox[0] > 0.05 && liveBox[3] - liveBox[1] > 0.05) {
      const next = regions.map((reg, idx) =>
        idx === safeIdx
          ? {
              ...reg,
              x: Number(liveBox[0].toFixed(3)),
              y: Number(liveBox[1].toFixed(3)),
              w: Number((liveBox[2] - liveBox[0]).toFixed(3)),
              h: Number((liveBox[3] - liveBox[1]).toFixed(3)),
            }
          : reg
      );
      onChange(next);
    }
    setLiveBox(null);
  };

  const handleResetOverview = () => {
    const next = regions.map((reg, idx) =>
      idx === safeIdx ? { ...reg, x: 0.02, y: 0.02, w: 0.96, h: 0.96 } : reg
    );
    onChange(next);
  };

  const handleAddRegion = () => {
    const next = [
      ...regions,
      { x: 0.25, y: 0.25, w: 0.5, h: 0.5, label: `运镜焦点 ${regions.length + 1}` },
    ];
    onChange(next);
    onSelectIndex(next.length - 1);
  };

  const handleDeleteRegion = (idx: number) => {
    if (regions.length <= 1) return;
    const next = regions.filter((_, i) => i !== idx);
    onChange(next);
    onSelectIndex(Math.max(0, idx - 1));
  };

  return (
    <div className="p-3 rounded-2xl bg-[#FAF9F6] border border-[#E6E6E1] space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#141413]">
          <Crosshair className="w-3.5 h-3.5 text-[#1F4BF4]" />
          运镜聚焦框微调
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleResetOverview}
            title="重置为全图总览"
            className="btn-tactile px-2 py-1 rounded-lg bg-white border border-[#E6E6E1] text-[11px] text-[#575752] hover:text-[#141413] inline-flex items-center gap-1"
          >
            <Maximize className="w-3 h-3" />
            全图
          </button>
          <button
            type="button"
            onClick={handleAddRegion}
            className="btn-tactile px-2 py-1 rounded-lg bg-[#EEF2FF] text-[#1F4BF4] text-[11px] font-semibold inline-flex items-center gap-0.5"
          >
            <Plus className="w-3 h-3" />
            新增
          </button>
        </div>
      </div>

      {/* Camera Stop Pills */}
      <div className="flex flex-wrap gap-1.5">
        {regions.map((r, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => onSelectIndex(idx)}
            className={`btn-tactile px-2.5 py-1 rounded-lg text-[11px] font-mono-num font-semibold border ${
              idx === safeIdx
                ? "bg-[#1F4BF4] text-white border-[#1F4BF4]"
                : "bg-white text-[#575752] border-[#E6E6E1]"
            }`}
          >
            CAM 0{idx + 1}
          </button>
        ))}
      </div>

      {/* Interactive Drag Overlay on Bound Figure */}
      <div className="bg-white rounded-xl p-2 border border-[#E6E6E1] select-none">
        <div
          ref={wrapRef}
          onMouseDown={handleDown}
          onMouseMove={handleMove}
          onMouseUp={handleUp}
          onMouseLeave={handleUp}
          className="relative w-full cursor-crosshair overflow-hidden rounded-lg"
        >
          <img src={figureUrl} alt="focus editor" draggable={false} className="w-full h-auto block" />
          {regions.map((r, idx) => {
            const isActive = idx === safeIdx;
            if (isActive && liveBox) return null;
            return (
              <div
                key={idx}
                className="absolute pointer-events-none rounded"
                style={{
                  left: `${r.x * 100}%`,
                  top: `${r.y * 100}%`,
                  width: `${r.w * 100}%`,
                  height: `${r.h * 100}%`,
                  border: isActive ? "2px solid #1F4BF4" : "1.5px dashed rgba(20,20,19,0.35)",
                  background: isActive ? "rgba(31,75,244,0.14)" : "transparent",
                }}
              >
                <span
                  className={`absolute -top-4 left-0 text-[9px] font-mono-num font-bold px-1 rounded ${
                    isActive ? "bg-[#1F4BF4] text-white" : "bg-black/60 text-white"
                  }`}
                >
                  0{idx + 1}
                </span>
              </div>
            );
          })}
          {liveBox && (
            <div
              className="absolute pointer-events-none border-2 border-[#1F4BF4] bg-[#1F4BF4]/18 rounded"
              style={{
                left: `${liveBox[0] * 100}%`,
                top: `${liveBox[1] * 100}%`,
                width: `${(liveBox[2] - liveBox[0]) * 100}%`,
                height: `${(liveBox[3] - liveBox[1]) * 100}%`,
              }}
            />
          )}
        </div>
        <div className="text-[11px] text-[#8B8B84] mt-1.5 text-center">
          在图上直接拖动画框，即可更新 CAM 0{safeIdx + 1} 运镜落点
        </div>
      </div>

      {/* Active Region Label Editor */}
      {regions[safeIdx] && (
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            value={regions[safeIdx].label || ""}
            onChange={(e) => {
              const val = e.target.value;
              onChange(regions.map((r, i) => (i === safeIdx ? { ...r, label: val } : r)));
            }}
            placeholder={`CAM 0${safeIdx + 1} 区域标注`}
            className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-[#E6E6E1] rounded-lg focus:outline-none focus:border-[#1F4BF4]"
          />
          {regions.length > 1 && (
            <button
              type="button"
              onClick={() => handleDeleteRegion(safeIdx)}
              title="删除此聚焦框"
              className="btn-tactile w-8 h-8 rounded-lg border border-[#E6E6E1] bg-white text-[#8B8B84] hover:text-rose-600 flex items-center justify-center"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
};
