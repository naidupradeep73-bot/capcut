import { EFFECTS_CATALOG } from './effectsCatalog';
import { MOTION_PRESETS } from './keyframes';
import { TRANSITIONS_CATALOG } from './transitionsCatalog';
import type {
  ClipTransform,
  EffectInstance,
  Keyframe,
  KeyframeProperty,
  ProjectData,
  TextLayer,
  TimelineClip,
  Track,
  TrackType,
} from './types';

export function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function defaultTransform(): ClipTransform {
  return {
    x: 0,
    y: 0,
    scaleX: 1,
    scaleY: 1,
    rotation: 0,
    flipH: false,
    flipV: false,
    opacity: 1,
    cropTop: 0,
    cropRight: 0,
    cropBottom: 0,
    cropLeft: 0,
  };
}

export function resolveDimensions(
  aspectRatio: ProjectData['aspectRatio'],
  resolution: string
): { width: number; height: number } {
  const baseShort =
    resolution === '2160p'
      ? 2160
      : resolution === '1440p'
        ? 1440
        : resolution === '1080p'
          ? 1080
          : resolution === '720p'
            ? 720
            : 480;

  switch (aspectRatio) {
    case '9:16':
      return { width: baseShort, height: Math.round((baseShort * 16) / 9) };
    case '1:1':
      return { width: baseShort, height: baseShort };
    case '4:5':
      return { width: baseShort, height: Math.round((baseShort * 5) / 4) };
    case '16:9':
    default:
      return { width: Math.round((baseShort * 16) / 9), height: baseShort };
  }
}

export function recalculateProjectDuration(project: ProjectData): ProjectData {
  const clipMax = project.clips.reduce((acc, c) => Math.max(acc, c.startTime + c.duration), 0);
  const textMax = project.textLayers.reduce((acc, t) => Math.max(acc, t.startTime + t.duration), 0);
  const duration = Math.max(5, Number(Math.max(clipMax, textMax).toFixed(3)));
  return { ...project, duration, updatedAt: Date.now() };
}

export function createDefaultProject(
  ownerId = 'local_user',
  name = 'Alpine Horizons Reel',
  aspectRatio: ProjectData['aspectRatio'] = '16:9'
): ProjectData {
  const dims = resolveDimensions(aspectRatio, '1080p');
  const tracks: Track[] = [
    { id: 'trk_v1', name: 'Video 1', type: 'video', height: 64, muted: false, locked: false, visible: true, order: 0 },
    { id: 'trk_v2', name: 'Overlay / PiP', type: 'image', height: 54, muted: false, locked: false, visible: true, order: 1 },
    { id: 'trk_t1', name: 'Text & Captions', type: 'text', height: 48, muted: false, locked: false, visible: true, order: 2 },
    { id: 'trk_3d', name: '3D Motion Layer', type: 'threejs', height: 48, muted: false, locked: false, visible: true, order: 3 },
    { id: 'trk_a1', name: 'Audio & Music', type: 'audio', height: 54, muted: false, locked: false, visible: true, order: 4 },
  ];

  const clips: TimelineClip[] = [
    {
      id: 'clip_demo_1',
      trackId: 'trk_v1',
      mediaId: 'sample_alpine_sunrise',
      name: 'Alpine Sunrise',
      type: 'image',
      startTime: 0,
      duration: 5,
      sourceStart: 0,
      sourceDuration: 5,
      speed: 1,
      reversed: false,
      freezeFrame: false,
      volume: 1,
      pan: 0,
      fadeIn: 0,
      fadeOut: 0,
      muted: false,
      transform: defaultTransform(),
      effects: [
        {
          id: 'fx_init_1',
          presetId: 'cin_teal_orange',
          name: 'Teal & Orange',
          intensity: 55,
          enabled: true,
        },
      ],
      keyframes: [
        { id: 'kf_demo_1', property: 'scaleX', timeOffset: 0, value: 1, easing: 'linear' },
        { id: 'kf_demo_2', property: 'scaleY', timeOffset: 0, value: 1, easing: 'linear' },
        { id: 'kf_demo_3', property: 'scaleX', timeOffset: 5, value: 1.12, easing: 'easeInOut' },
        { id: 'kf_demo_4', property: 'scaleY', timeOffset: 5, value: 1.12, easing: 'easeInOut' },
      ],
    },
    {
      id: 'clip_demo_2',
      trackId: 'trk_v1',
      mediaId: 'sample_coastal_cove',
      name: 'Coastal Cliffs',
      type: 'image',
      startTime: 5,
      duration: 5,
      sourceStart: 0,
      sourceDuration: 5,
      speed: 1,
      reversed: false,
      freezeFrame: false,
      volume: 1,
      pan: 0,
      fadeIn: 0,
      fadeOut: 0,
      muted: false,
      transform: defaultTransform(),
      effects: [],
      transitionIn: {
        id: 'tr_init_1',
        presetId: 'tr_cross_dissolve',
        name: 'Cross Dissolve',
        duration: 0.8,
        direction: 'left',
        intensity: 100,
      },
      keyframes: [],
    },
  ];

  const textLayers: TextLayer[] = [
    {
      id: 'txt_demo_1',
      trackId: 'trk_t1',
      text: 'CAPCUTPLUS STUDIO',
      startTime: 0.4,
      duration: 3.8,
      fontFamily: 'Plus Jakarta Sans',
      fontSize: 54,
      bold: true,
      italic: false,
      underline: false,
      color: '#FFFFFF',
      outlineColor: '#0B0D12',
      outlineWidth: 3,
      shadowColor: 'rgba(0,0,0,0.65)',
      shadowBlur: 12,
      backgroundColor: '#0B0D12',
      backgroundOpacity: 0.35,
      backgroundRadius: 8,
      align: 'center',
      letterSpacing: 2,
      lineHeight: 1.2,
      x: 0.5,
      y: 0.8,
      rotation: 0,
      opacity: 1,
      animationId: 'ta_slide_up',
      animationDuration: 0.65,
      karaokeHighlightColor: '#06B6D4',
    },
  ];

  return {
    id: makeId('proj'),
    ownerId,
    name,
    resolution: '1080p',
    width: dims.width,
    height: dims.height,
    fps: 30,
    duration: 10,
    aspectRatio,
    thumbnailUrl: '/src/assets/images/hero_capcutplus_studio_1796959040937.jpg',
    versionNumber: 1,
    tracks,
    clips,
    textLayers,
    scene3d: {
      enabled: false,
      cameraType: 'perspective',
      cameraDistance: 5.5,
      cameraElevation: 1.2,
      lightingPreset: 'studio',
      fogEnabled: false,
      objects: [
        {
          id: 'obj3d_1',
          kind: 'text3d',
          name: '3D Title Banner',
          text: 'STUDIO',
          materialPreset: 'chrome',
          color: '#06B6D4',
          x: 0,
          y: 0.2,
          z: 0,
          rotX: 0,
          rotY: 0.25,
          rotZ: 0,
          scale: 1,
          extrudeDepth: 0.35,
          bevelSize: 0.04,
          animateSpin: true,
        },
      ],
    },
    exportSettings: {
      format: 'mp4',
      resolution: '1080p',
      quality: 'high',
      fps: 30,
      bitrateKbps: 8000,
      audioBitrateKbps: 192,
      sampleRate: 48000,
      channels: 'stereo',
      filename: 'capcutplus-export',
    },
    mediaRefs: [
      { id: 'sample_alpine_sunrise', name: 'Alpine Sunrise', mediaType: 'image' },
      { id: 'sample_coastal_cove', name: 'Coastal Cliffs', mediaType: 'image' },
    ],
    collaborators: [],
    createdAt: Date.now(),
    updatedAt: Date.now(),
    syncStatus: 'offline',
  };
}

export function snapTime(
  targetTime: number,
  project: ProjectData,
  excludeClipId?: string,
  playheadTime?: number,
  thresholdSec = 0.18
): number {
  const candidates = [0];
  if (typeof playheadTime === 'number') candidates.push(playheadTime);
  for (const c of project.clips) {
    if (c.id === excludeClipId) continue;
    candidates.push(c.startTime, c.startTime + c.duration);
  }
  for (const t of project.textLayers) {
    candidates.push(t.startTime, t.startTime + t.duration);
  }

  let best = Math.max(0, targetTime);
  let bestDist = thresholdSec;
  for (const cand of candidates) {
    const dist = Math.abs(targetTime - cand);
    if (dist < bestDist) {
      bestDist = dist;
      best = cand;
    }
  }
  return Number(best.toFixed(3));
}

export function addTrack(project: ProjectData, type: TrackType, name?: string): ProjectData {
  const count = project.tracks.filter((t) => t.type === type).length + 1;
  const label = name || `${type.charAt(0).toUpperCase() + type.slice(1)} ${count}`;
  const newTrack: Track = {
    id: makeId('trk'),
    name: label,
    type,
    height: type === 'video' ? 64 : 52,
    muted: false,
    locked: false,
    visible: true,
    order: project.tracks.length,
  };
  return { ...project, tracks: [...project.tracks, newTrack], updatedAt: Date.now() };
}

export function renameTrack(project: ProjectData, trackId: string, name: string): ProjectData {
  const clean = name.trim();
  if (!clean) return project;
  return {
    ...project,
    tracks: project.tracks.map((t) => (t.id === trackId ? { ...t, name: clean.slice(0, 40) } : t)),
    updatedAt: Date.now(),
  };
}

export function toggleTrackFlag(
  project: ProjectData,
  trackId: string,
  flag: 'muted' | 'locked' | 'visible'
): ProjectData {
  return {
    ...project,
    tracks: project.tracks.map((t) => (t.id === trackId ? { ...t, [flag]: !t[flag] } : t)),
    updatedAt: Date.now(),
  };
}

export function moveTrackOrder(project: ProjectData, trackId: string, direction: 'up' | 'down'): ProjectData {
  const sorted = [...project.tracks].sort((a, b) => a.order - b.order);
  const idx = sorted.findIndex((t) => t.id === trackId);
  if (idx < 0) return project;
  const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (swapIdx < 0 || swapIdx >= sorted.length) return project;
  const tmp = sorted[idx];
  sorted[idx] = sorted[swapIdx];
  sorted[swapIdx] = tmp;
  const reindexed = sorted.map((t, i) => ({ ...t, order: i }));
  return { ...project, tracks: reindexed, updatedAt: Date.now() };
}

export function deleteTrack(project: ProjectData, trackId: string): ProjectData {
  if (project.tracks.length <= 1) return project;
  const tracks = project.tracks.filter((t) => t.id !== trackId).map((t, i) => ({ ...t, order: i }));
  const clips = project.clips.filter((c) => c.trackId !== trackId);
  const textLayers = project.textLayers.filter((l) => l.trackId !== trackId);
  return recalculateProjectDuration({ ...project, tracks, clips, textLayers });
}

export function addClipToTrack(
  project: ProjectData,
  clipInput: Omit<TimelineClip, 'id' | 'transform' | 'effects' | 'keyframes'> & {
    transform?: Partial<ClipTransform>;
  }
): ProjectData {
  const track = project.tracks.find((t) => t.id === clipInput.trackId);
  if (track?.locked) return project;

  const newClip: TimelineClip = {
    ...clipInput,
    id: makeId('clip'),
    transform: { ...defaultTransform(), ...(clipInput.transform || {}) },
    effects: [],
    keyframes: [],
  };

  const mediaRefs = project.mediaRefs.some((m) => m.id === newClip.mediaId)
    ? project.mediaRefs
    : [...project.mediaRefs, { id: newClip.mediaId, name: newClip.name, mediaType: newClip.type }];

  return recalculateProjectDuration({
    ...project,
    clips: [...project.clips, newClip],
    mediaRefs,
  });
}

export function moveClip(
  project: ProjectData,
  clipId: string,
  newStartTime: number,
  newTrackId?: string,
  enableSnap = true
): ProjectData {
  const clip = project.clips.find((c) => c.id === clipId);
  if (!clip) return project;
  const currentTrack = project.tracks.find((t) => t.id === clip.trackId);
  if (currentTrack?.locked) return project;
  if (newTrackId) {
    const destTrack = project.tracks.find((t) => t.id === newTrackId);
    if (destTrack?.locked) return project;
  }

  const snappedStart = enableSnap
    ? snapTime(newStartTime, project, clipId)
    : Math.max(0, Number(newStartTime.toFixed(3)));

  return recalculateProjectDuration({
    ...project,
    clips: project.clips.map((c) =>
      c.id === clipId
        ? { ...c, startTime: Math.max(0, snappedStart), trackId: newTrackId || c.trackId }
        : c
    ),
  });
}

export function splitClipAtTime(project: ProjectData, clipId: string, splitTime: number): ProjectData {
  const clip = project.clips.find((c) => c.id === clipId);
  if (!clip) return project;
  const track = project.tracks.find((t) => t.id === clip.trackId);
  if (track?.locked) return project;

  const rel = splitTime - clip.startTime;
  if (rel <= 0.15 || rel >= clip.duration - 0.15) return project;

  const leftClip: TimelineClip = {
    ...clip,
    duration: Number(rel.toFixed(3)),
    keyframes: clip.keyframes.filter((k) => k.timeOffset <= rel),
  };

  const rightClip: TimelineClip = {
    ...clip,
    id: makeId('clip'),
    startTime: Number(splitTime.toFixed(3)),
    duration: Number((clip.duration - rel).toFixed(3)),
    sourceStart: Number((clip.sourceStart + rel * clip.speed).toFixed(3)),
    transitionIn: undefined,
    effects: clip.effects.map((e) => ({ ...e, id: makeId('fx') })),
    keyframes: clip.keyframes
      .filter((k) => k.timeOffset >= rel)
      .map((k) => ({ ...k, id: makeId('kf'), timeOffset: Number((k.timeOffset - rel).toFixed(3)) })),
  };

  return recalculateProjectDuration({
    ...project,
    clips: project.clips.flatMap((c) => (c.id === clipId ? [leftClip, rightClip] : [c])),
  });
}

export function trimClipStart(project: ProjectData, clipId: string, newStartTime: number): ProjectData {
  const clip = project.clips.find((c) => c.id === clipId);
  if (!clip) return project;
  const track = project.tracks.find((t) => t.id === clip.trackId);
  if (track?.locked) return project;

  const maxStart = clip.startTime + clip.duration - 0.2;
  const clampedStart = Math.max(0, Math.min(maxStart, newStartTime));
  const delta = clampedStart - clip.startTime;
  const newDuration = Number((clip.duration - delta).toFixed(3));
  const newSourceStart = Math.max(0, Number((clip.sourceStart + delta * clip.speed).toFixed(3)));

  return recalculateProjectDuration({
    ...project,
    clips: project.clips.map((c) =>
      c.id === clipId
        ? {
            ...c,
            startTime: Number(clampedStart.toFixed(3)),
            duration: newDuration,
            sourceStart: newSourceStart,
          }
        : c
    ),
  });
}

export function trimClipEnd(project: ProjectData, clipId: string, newEndTime: number): ProjectData {
  const clip = project.clips.find((c) => c.id === clipId);
  if (!clip) return project;
  const track = project.tracks.find((t) => t.id === clip.trackId);
  if (track?.locked) return project;

  const newDuration = Math.max(0.2, Number((newEndTime - clip.startTime).toFixed(3)));
  return recalculateProjectDuration({
    ...project,
    clips: project.clips.map((c) => (c.id === clipId ? { ...c, duration: newDuration } : c)),
  });
}

export function duplicateClip(project: ProjectData, clipId: string): ProjectData {
  const clip = project.clips.find((c) => c.id === clipId);
  if (!clip) return project;
  const track = project.tracks.find((t) => t.id === clip.trackId);
  if (track?.locked) return project;

  const copy: TimelineClip = {
    ...clip,
    id: makeId('clip'),
    name: `${clip.name} (Copy)`,
    startTime: Number((clip.startTime + clip.duration).toFixed(3)),
    effects: clip.effects.map((e) => ({ ...e, id: makeId('fx') })),
    keyframes: clip.keyframes.map((k) => ({ ...k, id: makeId('kf') })),
    transitionIn: undefined,
  };
  return recalculateProjectDuration({
    ...project,
    clips: [...project.clips, copy],
  });
}

export function deleteClip(project: ProjectData, clipId: string, ripple = false): ProjectData {
  const clip = project.clips.find((c) => c.id === clipId);
  if (!clip) return project;
  const track = project.tracks.find((t) => t.id === clip.trackId);
  if (track?.locked) return project;

  let nextClips = project.clips.filter((c) => c.id !== clipId);
  if (ripple) {
    nextClips = nextClips.map((c) =>
      c.trackId === clip.trackId && c.startTime > clip.startTime
        ? { ...c, startTime: Math.max(0, Number((c.startTime - clip.duration).toFixed(3))) }
        : c
    );
  }
  return recalculateProjectDuration({ ...project, clips: nextClips });
}

export function updateClip(
  project: ProjectData,
  clipId: string,
  updater: (clip: TimelineClip) => TimelineClip
): ProjectData {
  return recalculateProjectDuration({
    ...project,
    clips: project.clips.map((c) => (c.id === clipId ? updater(c) : c)),
  });
}

export function freezeFrameClip(project: ProjectData, clipId: string): ProjectData {
  return updateClip(project, clipId, (c) => ({
    ...c,
    freezeFrame: !c.freezeFrame,
  }));
}

export function addEffectToClip(project: ProjectData, clipId: string, presetId: string): ProjectData {
  const preset = EFFECTS_CATALOG.find((e) => e.id === presetId);
  if (!preset) return project;
  return updateClip(project, clipId, (c) => {
    const existing = c.effects.find((fx) => fx.presetId === presetId);
    if (existing) {
      return {
        ...c,
        effects: c.effects.map((fx) => (fx.presetId === presetId ? { ...fx, enabled: true } : fx)),
      };
    }
    const inst: EffectInstance = {
      id: makeId('fx'),
      presetId: preset.id,
      name: preset.name,
      intensity: 80,
      enabled: true,
    };
    return { ...c, effects: [...c.effects, inst] };
  });
}

export function updateEffectOnClip(
  project: ProjectData,
  clipId: string,
  effectId: string,
  patch: Partial<EffectInstance>
): ProjectData {
  return updateClip(project, clipId, (c) => ({
    ...c,
    effects: c.effects.map((fx) => (fx.id === effectId ? { ...fx, ...patch } : fx)),
  }));
}

export function removeEffectFromClip(project: ProjectData, clipId: string, effectId: string): ProjectData {
  return updateClip(project, clipId, (c) => ({
    ...c,
    effects: c.effects.filter((fx) => fx.id !== effectId),
  }));
}

export function resetEffectsOnClip(project: ProjectData, clipId: string): ProjectData {
  return updateClip(project, clipId, (c) => ({ ...c, effects: [] }));
}

export function setTransitionOnClip(
  project: ProjectData,
  clipId: string,
  presetId: string | null,
  duration?: number,
  direction?: 'left' | 'right' | 'up' | 'down',
  intensity?: number
): ProjectData {
  if (!presetId) {
    return updateClip(project, clipId, (c) => ({ ...c, transitionIn: undefined }));
  }
  const preset = TRANSITIONS_CATALOG.find((t) => t.id === presetId);
  if (!preset) return project;

  return updateClip(project, clipId, (c) => ({
    ...c,
    transitionIn: {
      id: c.transitionIn?.id || makeId('tr'),
      presetId: preset.id,
      name: preset.name,
      duration: Math.min(c.duration * 0.8, duration ?? preset.defaultDuration),
      direction: direction ?? preset.defaultDirection,
      intensity: intensity ?? preset.intensity,
    },
  }));
}

export function addOrUpdateKeyframe(
  project: ProjectData,
  clipId: string,
  property: KeyframeProperty,
  timeOffset: number,
  value: number,
  easing: Keyframe['easing'] = 'easeInOut'
): ProjectData {
  return updateClip(project, clipId, (c) => {
    const clampedTime = Math.max(0, Math.min(c.duration, Number(timeOffset.toFixed(3))));
    const nearIdx = c.keyframes.findIndex(
      (k) => k.property === property && Math.abs(k.timeOffset - clampedTime) < 0.08
    );
    if (nearIdx >= 0) {
      const updated = [...c.keyframes];
      updated[nearIdx] = { ...updated[nearIdx], timeOffset: clampedTime, value, easing };
      return { ...c, keyframes: updated };
    }
    const created: Keyframe = {
      id: makeId('kf'),
      property,
      timeOffset: clampedTime,
      value,
      easing,
    };
    return { ...c, keyframes: [...c.keyframes, created] };
  });
}

export function removeKeyframe(project: ProjectData, clipId: string, keyframeId: string): ProjectData {
  return updateClip(project, clipId, (c) => ({
    ...c,
    keyframes: c.keyframes.filter((k) => k.id !== keyframeId),
  }));
}

export function applyMotionPresetToClip(project: ProjectData, clipId: string, presetId: string): ProjectData {
  const preset = MOTION_PRESETS.find((p) => p.id === presetId);
  if (!preset) return project;
  return updateClip(project, clipId, (c) => ({
    ...c,
    keyframes: preset.buildKeyframes(c),
  }));
}
