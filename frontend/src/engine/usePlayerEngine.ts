import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { sfxSynth } from "./sfxEngine";
import { compileTimeline, evaluateAtTime } from "./timeline";
import type { FilmSpec } from "./types";

export interface UsePlayerOptions {
  film: FilmSpec | null;
  resolveAudioUrl: (audioFile: string) => string | null;
  enableKeyboard?: boolean;
}

export function usePlayerEngine({
  film,
  resolveAudioUrl,
  enableKeyboard = true,
}: UsePlayerOptions) {
  const timeline = useMemo(() => (film ? compileTimeline(film) : null), [film]);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState<number>(1);
  const [muted, setMuted] = useState(false);

  const timeRef = useRef(0);
  const lastWallRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const activeBeatAudioRef = useRef<string | null>(null);
  const firedSfxRef = useRef<Set<string>>(new Set());

  const totalSec = timeline ? timeline.totalSec : 0;
  const sfxEnabled = film?.settings.sfxEnabled ?? true;

  useEffect(() => {
    if (timeline && timeRef.current > timeline.totalSec) {
      timeRef.current = Math.max(0, timeline.totalSec - 0.1);
      setCurrentTime(timeRef.current);
    }
  }, [timeline]);

  const stopAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = "";
      audioRef.current = null;
    }
    activeBeatAudioRef.current = null;
  }, []);

  const syncAudioAt = useCallback(
    (t: number, playing: boolean, playbackRate: number, isMuted: boolean) => {
      if (!timeline || !playing || isMuted) {
        if (audioRef.current && !audioRef.current.paused) {
          audioRef.current.pause();
        }
        return;
      }
      const ev = evaluateAtTime(timeline, t);
      if (!ev.activeAudio) {
        if (audioRef.current && !audioRef.current.paused) {
          audioRef.current.pause();
        }
        activeBeatAudioRef.current = null;
        return;
      }
      const url = resolveAudioUrl(ev.activeAudio.audioFile);
      if (!url) return;

      const key = `${ev.activeAudio.beatId}:${ev.activeAudio.audioFile}`;
      if (activeBeatAudioRef.current !== key || !audioRef.current) {
        stopAudio();
        const el = new Audio(url);
        el.playbackRate = playbackRate;
        el.currentTime = Math.max(0, ev.activeAudio.offsetSec);
        el.play().catch(() => {});
        audioRef.current = el;
        activeBeatAudioRef.current = key;
      } else {
        const el = audioRef.current;
        if (Math.abs(el.playbackRate - playbackRate) > 0.05) {
          el.playbackRate = playbackRate;
        }
        if (el.paused) {
          el.currentTime = Math.max(0, ev.activeAudio.offsetSec);
          el.play().catch(() => {});
        } else if (Math.abs(el.currentTime - ev.activeAudio.offsetSec) > 0.35) {
          el.currentTime = Math.max(0, ev.activeAudio.offsetSec);
        }
      }
    },
    [timeline, resolveAudioUrl, stopAudio]
  );

  useEffect(() => {
    if (!isPlaying || !timeline) {
      lastWallRef.current = null;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (audioRef.current && !audioRef.current.paused) {
        audioRef.current.pause();
      }
      return;
    }

    const tick = (wallNow: number) => {
      if (lastWallRef.current === null) {
        lastWallRef.current = wallNow;
      }
      const dt = Math.min(0.1, (wallNow - lastWallRef.current) / 1000);
      lastWallRef.current = wallNow;

      const prevT = timeRef.current;
      const next = prevT + dt * speed;

      // Trigger subtle deterministic motion SFX when crossing cues
      if (sfxEnabled && !muted) {
        for (const cue of timeline.sfxEvents) {
          if (cue.t >= prevT && cue.t < next && !firedSfxRef.current.has(cue.id)) {
            firedSfxRef.current.add(cue.id);
            sfxSynth.play(cue.kind, cue.gain * 0.45);
          }
        }
      }

      if (next >= timeline.totalSec) {
        timeRef.current = timeline.totalSec;
        setCurrentTime(timeline.totalSec);
        setIsPlaying(false);
        stopAudio();
        return;
      }
      timeRef.current = next;
      setCurrentTime(next);
      syncAudioAt(next, true, speed, muted);
      rafRef.current = requestAnimationFrame(tick);
    };

    syncAudioAt(timeRef.current, true, speed, muted);
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [isPlaying, speed, muted, sfxEnabled, timeline, syncAudioAt, stopAudio]);

  useEffect(() => () => stopAudio(), [stopAudio]);

  const seek = useCallback(
    (t: number) => {
      if (!timeline) return;
      const clamped = Math.max(0, Math.min(t, timeline.totalSec));
      timeRef.current = clamped;
      setCurrentTime(clamped);
      activeBeatAudioRef.current = null;
      // Reset future SFX cues so scrubbing backward replays them naturally
      const nextFired = new Set<string>();
      for (const cue of timeline.sfxEvents) {
        if (cue.t < clamped - 0.05) nextFired.add(cue.id);
      }
      firedSfxRef.current = nextFired;
      syncAudioAt(clamped, isPlaying, speed, muted);
    },
    [timeline, isPlaying, speed, muted, syncAudioAt]
  );

  const togglePlay = useCallback(() => {
    if (!timeline) return;
    if (!isPlaying && timeRef.current >= timeline.totalSec - 0.15) {
      timeRef.current = 0;
      setCurrentTime(0);
      firedSfxRef.current.clear();
    }
    setIsPlaying((p) => !p);
  }, [isPlaying, timeline]);

  const jumpToScene = useCallback(
    (sceneIndex: number, autoplay = false) => {
      if (!timeline || !timeline.scenes[sceneIndex]) return;
      const sc = timeline.scenes[sceneIndex];
      const offset = autoplay ? 0.02 : Math.min(1.45, sc.durationSec * 0.28);
      seek(sc.startSec + offset);
      if (autoplay) setIsPlaying(true);
    },
    [timeline, seek]
  );

  useEffect(() => {
    if (!enableKeyboard) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        (e.target as HTMLElement)?.isContentEditable
      ) {
        return;
      }
      if (e.code === "Space") {
        e.preventDefault();
        togglePlay();
      } else if (e.code === "ArrowLeft") {
        e.preventDefault();
        seek(timeRef.current - 5);
      } else if (e.code === "ArrowRight") {
        e.preventDefault();
        seek(timeRef.current + 5);
      } else if (e.key === "1") {
        setSpeed(1);
      } else if (e.key === "2") {
        setSpeed(2);
      } else if (e.key === "4") {
        setSpeed(4);
      } else if (e.key.toLowerCase() === "m") {
        setMuted((m) => !m);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [enableKeyboard, togglePlay, seek]);

  const frame = useMemo(
    () => (timeline ? evaluateAtTime(timeline, currentTime) : null),
    [timeline, currentTime]
  );

  return {
    timeline,
    frame,
    currentTime,
    totalSec,
    isPlaying,
    speed,
    muted,
    setSpeed,
    setMuted,
    setIsPlaying,
    togglePlay,
    seek,
    jumpToScene,
  };
}
