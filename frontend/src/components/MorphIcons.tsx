import React from "react";
import { STAGE_THEMES } from "../engine/themes";
import type { ThemeId } from "../engine/types";

/**
 * Smooth SVG morphing Play <-> Pause icon (inspired by morphicons.com)
 */
export const MorphPlayPauseIcon: React.FC<{ playing: boolean; className?: string }> = ({
  playing,
  className = "w-4 h-4",
}) => {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <rect
        x={playing ? 5.5 : 7}
        y={playing ? 4.5 : 4.5}
        width={playing ? 4.5 : 0}
        height={15}
        rx="1.6"
        style={{
          transition: "all 200ms cubic-bezier(0.22, 1, 0.36, 1)",
          opacity: playing ? 1 : 0,
        }}
      />
      <rect
        x={playing ? 14 : 14}
        y={4.5}
        width={playing ? 4.5 : 0}
        height={15}
        rx="1.6"
        style={{
          transition: "all 200ms cubic-bezier(0.22, 1, 0.36, 1)",
          opacity: playing ? 1 : 0,
        }}
      />
      <path
        d="M7.5 5.2c0-.9.98-1.45 1.75-.98l10.4 6.3a1.15 1.15 0 0 1 0 1.96l-10.4 6.3c-.77.47-1.75-.08-1.75-.98V5.2Z"
        style={{
          transformOrigin: "center",
          transform: playing ? "scale(0.45) rotate(12deg)" : "scale(1) translateX(0.5px)",
          opacity: playing ? 0 : 1,
          transition: "transform 220ms cubic-bezier(0.22, 1, 0.36, 1), opacity 160ms ease",
        }}
      />
    </svg>
  );
};

/**
 * Smooth SVG morphing Sound <-> Muted icon
 */
export const MorphSoundIcon: React.FC<{ muted: boolean; className?: string }> = ({
  muted,
  className = "w-4 h-4",
}) => (
  <svg
    viewBox="0 0 24 24"
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M11 5 6 9H3v6h3l5 4V5Z" />
    <path
      d="M15.5 8.5a5 5 0 0 1 0 7"
      style={{
        opacity: muted ? 0 : 1,
        transform: muted ? "scale(0.6)" : "scale(1)",
        transformOrigin: "15.5px 12px",
        transition: "transform 180ms ease, opacity 150ms ease",
      }}
    />
    <path
      d="M18.8 5.8a9 9 0 0 1 0 12.4"
      style={{
        opacity: muted ? 0 : 1,
        transform: muted ? "scale(0.6)" : "scale(1)",
        transformOrigin: "18.8px 12px",
        transition: "transform 220ms ease, opacity 150ms ease",
      }}
    />
    <line
      x1="15.5"
      y1="9"
      x2="21.5"
      y2="15"
      style={{
        opacity: muted ? 1 : 0,
        transition: "opacity 160ms ease",
      }}
    />
    <line
      x1="21.5"
      y1="9"
      x2="15.5"
      y2="15"
      style={{
        opacity: muted ? 1 : 0,
        transition: "opacity 160ms ease",
      }}
    />
  </svg>
);

/**
 * Live visual miniature preview card for each of the 4 academic templates (inspired by lanshu + StyleKit)
 */
export const ThemeMiniCard: React.FC<{
  themeId: ThemeId;
  selected: boolean;
  onSelect: () => void;
}> = ({ themeId, selected, onSelect }) => {
  const th = STAGE_THEMES[themeId];
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`btn-tactile group text-left rounded-2xl p-2 border transition-shadow ${
        selected
          ? "border-[#1F4BF4] bg-[#EEF2FF]/50 shadow-sm ring-1 ring-[#1F4BF4]/20"
          : "border-[#E6E6E1] bg-white hover:border-[#C5C5BC]"
      }`}
    >
      {/* Miniature authentic borderless cinema stage preview */}
      <div
        className="relative aspect-[16/9] rounded-xl overflow-hidden mb-2 p-2.5 flex flex-col justify-between"
        style={{ background: th.bg, boxShadow: "inset 0 0 0 1px rgba(128,128,128,0.14)" }}
      >
        {th.pattern === "quantum" && (
          <div
            className="absolute inset-0 pointer-events-none opacity-45"
            style={{
              backgroundImage:
                "linear-gradient(to right, rgba(125,211,252,0.16) 1px, transparent 1px), linear-gradient(to bottom, rgba(125,211,252,0.16) 1px, transparent 1px)",
              backgroundSize: "12px 12px",
            }}
          />
        )}
        {th.pattern === "obsidian" && (
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                "radial-gradient(circle at 22% 20%, rgba(56,189,248,0.22), transparent 55%), radial-gradient(circle at 82% 80%, rgba(167,139,250,0.18), transparent 50%)",
            }}
          />
        )}
        {th.pattern === "monograph" && (
          <div
            className="absolute inset-0 pointer-events-none opacity-45"
            style={{
              backgroundImage: "linear-gradient(to right, rgba(17,17,16,0.12) 1px, transparent 1px)",
              backgroundSize: "18px 100%",
            }}
          />
        )}

        <div className="relative flex items-center justify-between">
          <span
            className="text-[8px] font-mono-num font-bold tracking-wider"
            style={{ color: th.accent }}
          >
            01 / 08
          </span>
          {/* Tiny visual curve / node glyph */}
          <svg width="26" height="10" viewBox="0 0 26 10" className="opacity-85">
            <path d="M1 8 Q 9 1, 15 5 T 25 2" fill="none" stroke={th.accent} strokeWidth="1.5" />
            <circle cx="25" cy="2" r="1.8" fill={th.accent} />
          </svg>
        </div>

        <div className="relative space-y-1">
          <div
            className="text-[11px] font-bold leading-tight truncate"
            style={{ color: th.ink, fontFamily: th.titleFont }}
          >
            {th.name}
          </div>
          <div className="h-[2px] w-8" style={{ background: th.accent }} />
        </div>
      </div>

      <div className="px-1">
        <div className="flex items-center justify-between gap-1">
          <span className="text-xs font-semibold text-[#141413]">{th.name}</span>
          <div className="flex items-center gap-0.5">
            {th.swatch.map((hex, i) => (
              <span
                key={i}
                className="w-2.5 h-2.5 rounded-full border border-black/15"
                style={{ background: hex }}
              />
            ))}
          </div>
        </div>
        <div className="text-[11px] text-[#8B8B84] truncate mt-0.5">{th.tagline}</div>
      </div>
    </button>
  );
};
