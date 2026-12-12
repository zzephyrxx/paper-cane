import type { BeatSpec, FilmSpec, SceneSpec } from "./types";
import type { SfxKind } from "./sfxEngine";

export interface CompiledBeat {
  index: number;
  beat: BeatSpec;
  startSec: number;
  endSec: number;
  durationSec: number;
}

export interface CompiledScene {
  index: number;
  scene: SceneSpec;
  startSec: number;
  endSec: number;
  durationSec: number;
  beats: CompiledBeat[];
}

export interface SfxCue {
  id: string;
  t: number;
  kind: SfxKind;
  gain: number;
}

export interface CompiledTimeline {
  totalSec: number;
  scenes: CompiledScene[];
  audioTracks: { beatId: string; sceneId: string; startSec: number; endSec: number; audioFile: string }[];
  sfxEvents: SfxCue[];
}

export interface EvaluatedFrame {
  t: number;
  totalSec: number;
  globalProgress: number;
  sceneIndex: number;
  scene: SceneSpec;
  sceneStartSec: number;
  sceneDurationSec: number;
  sceneLocalTime: number;
  sceneProgress: number;
  beatIndex: number;
  beat: BeatSpec | null;
  beatLocalTime: number;
  beatProgress: number;
  activeFocusIndex: number;
  prevFocusIndex: number;
  captionText: string;
  activeAudio: { beatId: string; audioFile: string; offsetSec: number } | null;
}

const BEAT_GAP_SEC = 0.42;
const SCENE_TAIL_SEC = 0.55;

export function compileTimeline(film: FilmSpec): CompiledTimeline {
  let cursor = 0;
  const compiledScenes: CompiledScene[] = [];
  const audioTracks: CompiledTimeline["audioTracks"] = [];
  const sfxEvents: SfxCue[] = [];

  film.scenes.forEach((scene, sIdx) => {
    const sceneStart = cursor;
    const compiledBeats: CompiledBeat[] = [];

    if (sIdx > 0) {
      sfxEvents.push({
        id: `sfx-scene-${scene.id}`,
        t: Number(sceneStart.toFixed(3)),
        kind: scene.type === "insight-quote" ? "chime" : "whoosh",
        gain: 0.48,
      });
    } else {
      sfxEvents.push({
        id: `sfx-open-${scene.id}`,
        t: 0.08,
        kind: "chime",
        gain: 0.4,
      });
    }

    if (!scene.beats || scene.beats.length === 0) {
      cursor += 4.5;
    } else {
      scene.beats.forEach((beat, bIdx) => {
        const dur = Math.max(1.8, Number(beat.audioDuration || beat.duration || 4.0));
        const bStart = cursor;
        const bEnd = bStart + dur;
        compiledBeats.push({
          index: bIdx,
          beat,
          startSec: bStart,
          endSec: bEnd,
          durationSec: dur,
        });
        if (bIdx > 0) {
          sfxEvents.push({
            id: `sfx-beat-${beat.id}`,
            t: Number(bStart.toFixed(3)),
            kind: scene.type === "problem-contrast" && bIdx === 1 ? "slash" : "pop",
            gain: 0.42,
          });
        }
        if (beat.audioFile) {
          audioTracks.push({
            beatId: beat.id,
            sceneId: scene.id,
            startSec: bStart,
            endSec: bEnd,
            audioFile: beat.audioFile,
          });
        }
        cursor = bEnd + BEAT_GAP_SEC;
      });
      cursor += SCENE_TAIL_SEC;
    }

    compiledScenes.push({
      index: sIdx,
      scene,
      startSec: sceneStart,
      endSec: cursor,
      durationSec: Math.max(0.1, cursor - sceneStart),
      beats: compiledBeats,
    });
  });

  return {
    totalSec: Math.max(1, cursor),
    scenes: compiledScenes,
    audioTracks,
    sfxEvents,
  };
}

export function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

export function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

export function easeOutExpo(t: number): number {
  const x = clamp01(t);
  return x === 1 ? 1 : 1 - Math.pow(2, -10 * x);
}

export function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function windowProgress(localTime: number, startSec: number, durationSec: number): number {
  if (durationSec <= 0) return localTime >= startSec ? 1 : 0;
  return clamp01((localTime - startSec) / durationSec);
}

export function evaluateAtTime(timeline: CompiledTimeline, rawT: number): EvaluatedFrame {
  const t = Math.max(0, Math.min(rawT, timeline.totalSec));
  let cs = timeline.scenes[timeline.scenes.length - 1];
  for (let i = 0; i < timeline.scenes.length; i++) {
    const candidate = timeline.scenes[i];
    if (t < candidate.endSec || i === timeline.scenes.length - 1) {
      cs = candidate;
      break;
    }
  }

  const sceneLocalTime = Math.max(0, t - cs.startSec);
  const sceneProgress = clamp01(sceneLocalTime / cs.durationSec);

  let activeBeat = cs.beats[0] || null;
  let prevBeat: CompiledBeat | null = null;
  for (let i = 0; i < cs.beats.length; i++) {
    const b = cs.beats[i];
    if (t >= b.startSec) {
      if (i > 0) prevBeat = cs.beats[i - 1];
      activeBeat = b;
    }
  }

  const beatIndex = activeBeat ? activeBeat.index : 0;
  const beatLocalTime = activeBeat ? Math.max(0, t - activeBeat.startSec) : sceneLocalTime;
  const beatProgress = activeBeat ? clamp01(beatLocalTime / activeBeat.durationSec) : sceneProgress;
  const activeFocusIndex =
    activeBeat && typeof activeBeat.beat.focusIndex === "number"
      ? activeBeat.beat.focusIndex
      : beatIndex;
  const prevFocusIndex =
    prevBeat && typeof prevBeat.beat.focusIndex === "number"
      ? prevBeat.beat.focusIndex
      : Math.max(0, activeFocusIndex - 1);

  let activeAudio: EvaluatedFrame["activeAudio"] = null;
  if (activeBeat && activeBeat.beat.audioFile && t >= activeBeat.startSec && t < activeBeat.endSec + 0.08) {
    activeAudio = {
      beatId: activeBeat.beat.id,
      audioFile: activeBeat.beat.audioFile,
      offsetSec: Math.max(0, t - activeBeat.startSec),
    };
  }

  return {
    t,
    totalSec: timeline.totalSec,
    globalProgress: clamp01(t / timeline.totalSec),
    sceneIndex: cs.index,
    scene: cs.scene,
    sceneStartSec: cs.startSec,
    sceneDurationSec: cs.durationSec,
    sceneLocalTime,
    sceneProgress,
    beatIndex,
    beat: activeBeat ? activeBeat.beat : null,
    beatLocalTime,
    beatProgress,
    activeFocusIndex,
    prevFocusIndex,
    captionText: activeBeat ? activeBeat.beat.caption : "",
    activeAudio,
  };
}

export function formatTimecode(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, "0")}`;
}
