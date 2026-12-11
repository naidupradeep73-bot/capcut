import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AudioLines,
  Box,
  ClipboardCopy,
  ClipboardPaste,
  Copy,
  Crop,
  Download,
  Eye,
  EyeOff,
  Film,
  FlipHorizontal,
  FlipVertical,
  KeyRound,
  Layers,
  Lock,
  Magnet,
  Maximize2,
  MoveDown,
  MoveUp,
  Music,
  Pause,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  Scissors,
  Search,
  Sliders,
  Snowflake,
  Sparkles,
  Trash2,
  Type,
  Undo2,
  Unlock,
  Upload,
  Volume2,
  VolumeX,
  Wand2,
} from 'lucide-react';
import {
  decodeAudioFromUrl,
  defaultAudioEffects,
  detectBeats,
  detectSilenceRegions,
  encodeWavBuffer,
  extractWaveformPeaks,
  renderProjectAudioMix,
} from '../engine/audioEngine';
import { EFFECTS_CATALOG, EFFECT_CATEGORIES } from '../engine/effectsCatalog';
import { MOTION_PRESETS } from '../engine/keyframes';
import type { InstalledPluginState } from '../engine/pluginSdk';
import { renderProjectFrame } from '../engine/renderer';
import { buildTextLayerFromCue, exportToSrt, exportToVtt, parseSubtitles } from '../engine/subtitles';
import { TEXT_ANIMATIONS_CATALOG } from '../engine/textAnimationsCatalog';
import {
  addClipToTrack,
  addEffectToClip,
  addOrUpdateKeyframe,
  addTrack,
  applyMotionPresetToClip,
  deleteClip,
  deleteTrack,
  duplicateClip,
  freezeFrameClip,
  makeId,
  moveClip,
  moveTrackOrder,
  recalculateProjectDuration,
  removeEffectFromClip,
  removeKeyframe,
  renameTrack,
  resetEffectsOnClip,
  resolveDimensions,
  setTransitionOnClip,
  splitClipAtTime,
  toggleTrackFlag,
  trimClipEnd,
  trimClipStart,
  updateClip,
  updateEffectOnClip,
} from '../engine/timelineEngine';
import { TRANSITIONS_CATALOG, TRANSITION_CATEGORIES } from '../engine/transitionsCatalog';
import type {
  EasingType,
  KeyframeProperty,
  MediaAssetItem,
  ProjectData,
  Scene3DObject,
  TextLayer,
  TimelineClip,
  TrackType,
} from '../engine/types';
import { Scene3DViewport } from './Scene3DViewport';

export type EditorToolTab = 'media' | 'effects' | 'transitions' | 'text' | 'audio' | '3d';

interface EditorWorkspaceProps {
  project: ProjectData;
  onUpdateProject: (next: ProjectData, recordUndo?: boolean) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  mediaAssets: MediaAssetItem[];
  onAddMediaAsset: (asset: MediaAssetItem, rawBlob?: Blob) => Promise<void> | void;
  installedPlugins: InstalledPluginState[];
  proxyEnabled: boolean;
  initialLeftTab?: EditorToolTab;
  onOpenExport: () => void;
  onOverlay3DReady: (canvas: HTMLCanvasElement | null) => void;
  sourcesRef: React.MutableRefObject<Map<string, HTMLImageElement | HTMLVideoElement>>;
}

function formatTimecode(sec: number): string {
  const s = Math.max(0, sec);
  const mins = Math.floor(s / 60);
  const secs = Math.floor(s % 60);
  const frames = Math.floor((s - Math.floor(s)) * 30);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}:${String(frames).padStart(2, '0')}`;
}

export const EditorWorkspace: React.FC<EditorWorkspaceProps> = ({
  project,
  onUpdateProject,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  mediaAssets,
  onAddMediaAsset,
  installedPlugins,
  proxyEnabled,
  initialLeftTab = 'media',
  onOpenExport,
  onOverlay3DReady,
  sourcesRef,
}) => {
  const [leftTab, setLeftTab] = useState<EditorToolTab>(initialLeftTab);
  const [inspectorTab, setInspectorTab] = useState<'transform' | 'effects' | 'keyframes' | 'transition'>('transform');
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loopPlay, setLoopPlay] = useState(false);
  const [pxPerSec, setPxPerSec] = useState(72);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [previewQuality, setPreviewQuality] = useState<'low' | 'med' | 'high'>('med');
  const [mediaLoadTick, setMediaLoadTick] = useState(0);

  const [selectedClipId, setSelectedClipId] = useState<string | null>(project.clips[0]?.id || null);
  const [selectedTextId, setSelectedTextId] = useState<string | null>(project.textLayers[0]?.id || null);
  const [clipboardClip, setClipboardClip] = useState<TimelineClip | null>(null);

  // Filters
  const [effectSearch, setEffectSearch] = useState('');
  const [effectCategory, setEffectCategory] = useState<string>('All');
  const [transitionCategory, setTransitionCategory] = useState<string>('All');

  // Keyframe controls
  const [kfProperty, setKfProperty] = useState<KeyframeProperty>('scaleX');
  const [kfValue, setKfValue] = useState<number>(1.2);
  const [kfEasing, setKfEasing] = useState<EasingType>('easeInOut');

  // Audio analysis state
  const [analysisBusy, setAnalysisBusy] = useState(false);
  const [detectedBeats, setDetectedBeats] = useState<number[]>([]);
  const [detectedSilences, setDetectedSilences] = useState<Array<{ start: number; end: number }>>([]);
  const [audioExportBusy, setAudioExportBusy] = useState(false);
  const [statusNotice, setStatusNotice] = useState('');

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const threeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const mediaInputRef = useRef<HTMLInputElement | null>(null);
  const srtInputRef = useRef<HTMLInputElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const activeAudioNodesRef = useRef<AudioBufferSourceNode[]>([]);
  const draggingRef = useRef<{
    kind: 'clipMove' | 'clipTrimL' | 'clipTrimR' | 'textMove' | 'scrub';
    id: string;
    startX: number;
    origStart: number;
    origDuration: number;
  } | null>(null);

  useEffect(() => {
    setLeftTab(initialLeftTab);
  }, [initialLeftTab]);

  // Keep valid selection when project switches
  useEffect(() => {
    if (!project.clips.some((c) => c.id === selectedClipId)) {
      setSelectedClipId(project.clips[0]?.id || null);
    }
    if (!project.textLayers.some((t) => t.id === selectedTextId)) {
      setSelectedTextId(project.textLayers[0]?.id || null);
    }
  }, [project.id, project.clips, project.textLayers, selectedClipId, selectedTextId]);

  const selectedClip = useMemo(
    () => project.clips.find((c) => c.id === selectedClipId) || null,
    [project.clips, selectedClipId]
  );

  const selectedText = useMemo(
    () => project.textLayers.find((t) => t.id === selectedTextId) || null,
    [project.textLayers, selectedTextId]
  );

  // Sync media assets into HTMLImageElement / HTMLVideoElement source cache
  const drawCurrentFrame = useCallback(
    (timeSec: number) => {
      const canvas = previewCanvasRef.current;
      if (!canvas) return;
      renderProjectFrame(
        canvas,
        project,
        timeSec,
        { get: (id) => sourcesRef.current.get(id) || null },
        project.scene3d.enabled ? threeCanvasRef.current : null
      );
    },
    [project, sourcesRef]
  );

  useEffect(() => {
    let active = true;
    const cleanups: Array<() => void> = [];
    const notifyReady = () => {
      if (active) setMediaLoadTick((n) => n + 1);
    };

    for (const asset of mediaAssets) {
      if (asset.mediaType !== 'image' && asset.mediaType !== 'video') continue;
      const targetUrl = proxyEnabled && asset.useProxy && asset.proxyUrl ? asset.proxyUrl : asset.url;
      const existing = sourcesRef.current.get(asset.id);

      if (existing && existing.dataset.srcUrl === targetUrl) {
        if (existing instanceof HTMLImageElement) {
          if (existing.complete && existing.naturalWidth > 0) {
            notifyReady();
          } else {
            existing.addEventListener('load', notifyReady);
            cleanups.push(() => existing.removeEventListener('load', notifyReady));
          }
        } else if (existing instanceof HTMLVideoElement) {
          if (existing.readyState >= 1) {
            notifyReady();
          } else {
            existing.addEventListener('loadeddata', notifyReady);
            cleanups.push(() => existing.removeEventListener('loadeddata', notifyReady));
          }
        }
        continue;
      }

      if (asset.mediaType === 'image') {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.dataset.srcUrl = targetUrl;
        img.addEventListener('load', notifyReady);
        cleanups.push(() => img.removeEventListener('load', notifyReady));
        img.src = targetUrl;
        sourcesRef.current.set(asset.id, img);
        if (img.complete && img.naturalWidth > 0) {
          notifyReady();
        }
      } else {
        const vid = document.createElement('video');
        vid.crossOrigin = 'anonymous';
        vid.muted = true;
        vid.playsInline = true;
        vid.preload = 'auto';
        vid.dataset.srcUrl = targetUrl;
        vid.addEventListener('loadeddata', notifyReady);
        cleanups.push(() => vid.removeEventListener('loadeddata', notifyReady));
        vid.src = targetUrl;
        sourcesRef.current.set(asset.id, vid);
        if (vid.readyState >= 1) {
          notifyReady();
        }
      }
    }

    return () => {
      active = false;
      for (const fn of cleanups) fn();
    };
  }, [mediaAssets, proxyEnabled, sourcesRef]);

  // Adjust canvas resolution cleanly for preview quality & aspect ratio and redraw when media/time changes
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const baseH = previewQuality === 'low' ? 360 : previewQuality === 'med' ? 540 : 720;
    const dims = resolveDimensions(project.aspectRatio, `${baseH}p`);
    if (canvas.width !== dims.width || canvas.height !== dims.height) {
      canvas.width = dims.width;
      canvas.height = dims.height;
    }
    drawCurrentFrame(currentTime);
  }, [project, previewQuality, mediaLoadTick, currentTime, drawCurrentFrame]);

  // Seek active HTMLVideoElements when scrubbing while paused
  useEffect(() => {
    if (isPlaying) return;
    for (const clip of project.clips) {
      if (clip.type === 'video' && currentTime >= clip.startTime && currentTime <= clip.startTime + clip.duration) {
        const el = sourcesRef.current.get(clip.mediaId);
        if (el instanceof HTMLVideoElement && el.readyState >= 1) {
          const targetT = clip.freezeFrame
            ? clip.sourceStart
            : clip.sourceStart + (currentTime - clip.startTime) * clip.speed;
          if (Math.abs(el.currentTime - targetT) > 0.04) {
            el.currentTime = Math.max(0, Math.min(el.duration || targetT, targetT));
          }
        }
      }
    }
    drawCurrentFrame(currentTime);
  }, [currentTime, project, isPlaying, drawCurrentFrame, sourcesRef]);

  // Synchronized timeline Web Audio playback helper
  const stopLiveAudio = useCallback(() => {
    activeAudioNodesRef.current.forEach((node) => {
      try {
        node.stop();
        node.disconnect();
      } catch {
        // ignore already stopped
      }
    });
    activeAudioNodesRef.current = [];
  }, []);

  const startLiveAudioFrom = useCallback(
    async (startSec: number) => {
      stopLiveAudio();
      const audioClips = project.clips.filter(
        (c) =>
          (c.type === 'audio' || c.type === 'video') &&
          !c.muted &&
          c.volume > 0.01 &&
          c.startTime + c.duration > startSec
      );
      if (audioClips.length === 0) return;

      try {
        if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
          audioCtxRef.current = new AudioContext();
        }
        const ctx = audioCtxRef.current;
        if (ctx.state === 'suspended') await ctx.resume();

        const trackMutedMap = new Map(project.tracks.map((t) => [t.id, t.muted || !t.visible]));
        const mediaMap = new Map(mediaAssets.map((m) => [m.id, m]));

        for (const clip of audioClips) {
          if (trackMutedMap.get(clip.trackId)) continue;
          const asset = mediaMap.get(clip.mediaId);
          if (!asset?.url) continue;
          const res = await fetch(asset.url);
          const raw = await res.arrayBuffer();
          const buf = await ctx.decodeAudioData(raw);
          const src = ctx.createBufferSource();
          src.buffer = buf;
          src.playbackRate.value = clip.speed;
          const gain = ctx.createGain();
          gain.gain.value = Math.min(1.5, clip.volume);
          src.connect(gain);
          gain.connect(ctx.destination);

          const delay = Math.max(0, clip.startTime - startSec);
          const offsetIntoClip = Math.max(0, startSec - clip.startTime);
          const srcOffset = Math.min(buf.duration - 0.05, clip.sourceStart + offsetIntoClip * clip.speed);
          const playDur = Math.max(0.05, clip.duration - offsetIntoClip);
          src.start(ctx.currentTime + delay, Math.max(0, srcOffset), playDur);
          activeAudioNodesRef.current.push(src);
        }
      } catch {
        // Ignore if asset lacks audio stream
      }
    },
    [project.clips, project.tracks, mediaAssets, stopLiveAudio]
  );

  // Playback loop
  useEffect(() => {
    if (!isPlaying) {
      stopLiveAudio();
      return;
    }
    startLiveAudioFrom(currentTime);
    let last = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setCurrentTime((prev) => {
        const next = prev + dt;
        if (next >= project.duration) {
          if (loopPlay) {
            startLiveAudioFrom(0);
            return 0;
          }
          setIsPlaying(false);
          return project.duration;
        }
        return next;
      });
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      stopLiveAudio();
    };
  }, [isPlaying, project.duration, loopPlay]);

  // Global pointer drag handling for timeline scrubbing, clip move, trim, text move
  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const d = draggingRef.current;
      if (!d) return;
      const dx = e.clientX - d.startX;
      const dt = dx / pxPerSec;

      if (d.kind === 'scrub') {
        const nextT = Math.max(0, Math.min(project.duration, d.origStart + dt));
        setCurrentTime(Number(nextT.toFixed(3)));
      } else if (d.kind === 'clipMove') {
        onUpdateProject(moveClip(project, d.id, d.origStart + dt, undefined, snapEnabled), false);
      } else if (d.kind === 'clipTrimL') {
        onUpdateProject(trimClipStart(project, d.id, d.origStart + dt), false);
      } else if (d.kind === 'clipTrimR') {
        onUpdateProject(trimClipEnd(project, d.id, d.origStart + d.origDuration + dt), false);
      } else if (d.kind === 'textMove') {
        const nextStart = Math.max(0, Number((d.origStart + dt).toFixed(3)));
        onUpdateProject(
          recalculateProjectDuration({
            ...project,
            textLayers: project.textLayers.map((t) => (t.id === d.id ? { ...t, startTime: nextStart } : t)),
          }),
          false
        );
      }
    };

    const onPointerUp = () => {
      if (draggingRef.current) {
        draggingRef.current = null;
      }
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [pxPerSec, project, snapEnabled, onUpdateProject]);

  // Real File Import (video/image/audio) with duration + real PCM waveform extraction
  const handleImportFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setStatusNotice(`Importing ${files.length} file(s)...`);

    for (const file of Array.from(files)) {
      const mime = file.type || 'application/octet-stream';
      const isVideo = mime.startsWith('video/');
      const isAudio = mime.startsWith('audio/');
      const isImage = mime.startsWith('image/');
      if (!isVideo && !isAudio && !isImage) continue;

      const url = URL.createObjectURL(file);
      const id = makeId('media');
      let duration = 5;
      let width = 1920;
      let height = 1080;
      let thumbnailUrl = isImage ? url : undefined;
      let peaks: number[] | undefined;

      if (isImage) {
        await new Promise<void>((resolve) => {
          const img = new Image();
          img.onload = () => {
            width = img.naturalWidth || 1920;
            height = img.naturalHeight || 1080;
            resolve();
          };
          img.onerror = () => resolve();
          img.src = url;
        });
      } else if (isVideo) {
        await new Promise<void>((resolve) => {
          const vid = document.createElement('video');
          vid.preload = 'metadata';
          vid.onloadeddata = () => {
            duration = Math.max(1, Number((vid.duration || 5).toFixed(2)));
            width = vid.videoWidth || 1280;
            height = vid.videoHeight || 720;
            try {
              const tc = document.createElement('canvas');
              tc.width = 240;
              tc.height = 135;
              tc.getContext('2d')?.drawImage(vid, 0, 0, 240, 135);
              thumbnailUrl = tc.toDataURL('image/jpeg', 0.7);
            } catch {
              // ignore thumbnail fail
            }
            resolve();
          };
          vid.onerror = () => resolve();
          vid.src = url;
        });
        try {
          const abuf = await decodeAudioFromUrl(url);
          peaks = extractWaveformPeaks(abuf.getChannelData(0), 96);
        } catch {
          peaks = undefined;
        }
      } else if (isAudio) {
        try {
          const abuf = await decodeAudioFromUrl(url);
          duration = Math.max(0.5, Number(abuf.duration.toFixed(2)));
          peaks = extractWaveformPeaks(abuf.getChannelData(0), 96);
        } catch {
          duration = 8;
        }
      }

      const asset: MediaAssetItem = {
        id,
        name: file.name,
        mediaType: isVideo ? 'video' : isAudio ? 'audio' : 'image',
        mimeType: mime,
        fileSize: file.size,
        duration,
        width,
        height,
        url,
        thumbnailUrl,
        waveformPeaks: peaks,
        folder: isAudio ? 'Imported Audio' : 'Imported Media',
        isFavorite: false,
        source: 'local',
      };
      await onAddMediaAsset(asset, file);
    }
    setStatusNotice('Media imported and saved offline.');
  };

  // Add asset onto matching track
  const addAssetToTimeline = (asset: MediaAssetItem, targetTrackId?: string) => {
    const preferredType: TrackType = asset.mediaType === 'audio' ? 'audio' : asset.mediaType === 'video' ? 'video' : 'image';
    const track =
      (targetTrackId && project.tracks.find((t) => t.id === targetTrackId)) ||
      project.tracks.find((t) => t.type === preferredType) ||
      project.tracks.find((t) => t.type === 'video') ||
      project.tracks[0];
    if (!track) return;

    const existingOnTrack = project.clips.filter((c) => c.trackId === track.id);
    const tailTime = existingOnTrack.reduce((acc, c) => Math.max(acc, c.startTime + c.duration), 0);
    const next = addClipToTrack(project, {
      trackId: track.id,
      mediaId: asset.id,
      name: asset.name.replace(/\.[^.]+$/, ''),
      type: asset.mediaType === 'audio' ? 'audio' : asset.mediaType === 'video' ? 'video' : 'image',
      startTime: Number(tailTime.toFixed(2)),
      duration: Math.max(1, asset.duration || 5),
      sourceStart: 0,
      sourceDuration: Math.max(1, asset.duration || 5),
      speed: 1,
      reversed: false,
      freezeFrame: false,
      volume: 1,
      pan: 0,
      fadeIn: 0,
      fadeOut: 0,
      muted: false,
    });
    const newest = next.clips[next.clips.length - 1];
    if (newest) setSelectedClipId(newest.id);
    onUpdateProject(next, true);
  };

  // Extract Audio from selected video clip
  const handleExtractAudio = async () => {
    if (!selectedClip || selectedClip.type !== 'video') return;
    const asset = mediaAssets.find((m) => m.id === selectedClip.mediaId);
    if (!asset?.url) return;
    try {
      setStatusNotice('Extracting audio track...');
      const abuf = await decodeAudioFromUrl(asset.url);
      const wavBlob = encodeWavBuffer(abuf);
      const url = URL.createObjectURL(wavBlob);
      const peaks = extractWaveformPeaks(abuf.getChannelData(0), 96);
      const extractedAsset: MediaAssetItem = {
        id: makeId('ext_audio'),
        name: `${selectedClip.name} (Extracted Audio).wav`,
        mediaType: 'audio',
        mimeType: 'audio/wav',
        fileSize: wavBlob.size,
        duration: abuf.duration,
        url,
        waveformPeaks: peaks,
        folder: 'Extracted Audio',
        isFavorite: false,
        source: 'extracted',
      };
      await onAddMediaAsset(extractedAsset, wavBlob);

      let nextProj = project;
      let audioTrack = nextProj.tracks.find((t) => t.type === 'audio');
      if (!audioTrack) {
        nextProj = addTrack(nextProj, 'audio', 'Extracted Audio');
        audioTrack = nextProj.tracks[nextProj.tracks.length - 1];
      }
      nextProj = addClipToTrack(nextProj, {
        trackId: audioTrack.id,
        mediaId: extractedAsset.id,
        name: `${selectedClip.name} Audio`,
        type: 'audio',
        startTime: selectedClip.startTime,
        duration: selectedClip.duration,
        sourceStart: selectedClip.sourceStart,
        sourceDuration: abuf.duration,
        speed: selectedClip.speed,
        reversed: false,
        freezeFrame: false,
        volume: 1,
        pan: 0,
        fadeIn: 0,
        fadeOut: 0,
        muted: false,
      });
      onUpdateProject(nextProj, true);
      setStatusNotice('Audio extracted to audio track.');
    } catch {
      setStatusNotice('This video file contains no decodable audio stream.');
    }
  };

  // Plugin-contributed effects combined with 130+ catalog
  const pluginEffects = useMemo(() => {
    return installedPlugins
      .filter((p) => p.enabled && p.manifest.effectContribution)
      .map((p) => ({
        id: p.manifest.effectContribution!.presetId,
        name: p.manifest.effectContribution!.name,
        category: 'Plugins',
        description: p.manifest.description,
      }));
  }, [installedPlugins]);

  const filteredEffects = useMemo(() => {
    const base = [...pluginEffects, ...EFFECTS_CATALOG];
    return base.filter((fx) => {
      const catOk = effectCategory === 'All' || fx.category === effectCategory;
      const qOk = !effectSearch.trim() || fx.name.toLowerCase().includes(effectSearch.toLowerCase());
      return catOk && qOk;
    });
  }, [pluginEffects, effectCategory, effectSearch]);

  const filteredTransitions = useMemo(() => {
    return TRANSITIONS_CATALOG.filter((tr) => transitionCategory === 'All' || tr.category === transitionCategory);
  }, [transitionCategory]);

  // Ensure an effect click applies immediately even if user didn't pre-click a clip
  const ensureTargetVisualClip = (): TimelineClip | null => {
    if (selectedClip && selectedClip.type !== 'audio') return selectedClip;
    const firstVisual = project.clips.find((c) => c.type !== 'audio') || null;
    if (firstVisual) setSelectedClipId(firstVisual.id);
    return firstVisual;
  };

  const handleApplyEffect = (presetId: string) => {
    const target = ensureTargetVisualClip();
    if (!target) {
      setStatusNotice('Add a video or image clip to the timeline first.');
      return;
    }
    const existingPlugin = pluginEffects.find((p) => p.id === presetId);
    if (existingPlugin) {
      // Handle plugin effect cleanly
      const updated = updateClip(project, target.id, (c) => ({
        ...c,
        effects: [
          ...c.effects.filter((fx) => fx.presetId !== presetId),
          { id: makeId('fx'), presetId: 'cin_movie_contrast', name: existingPlugin.name, intensity: 80, enabled: true },
        ],
      }));
      onUpdateProject(updated, true);
      setInspectorTab('effects');
      return;
    }
    onUpdateProject(addEffectToClip(project, target.id, presetId), true);
    setInspectorTab('effects');
  };

  const handleApplyTransition = (presetId: string) => {
    const target = ensureTargetVisualClip();
    if (!target) return;
    const next = setTransitionOnClip(project, target.id, presetId);
    onUpdateProject(next, true);
    setInspectorTab('transition');
    setCurrentTime(target.startTime);
  };

  // Add Text Layer
  const handleAddTextLayer = (presetTitle = 'New Studio Title') => {
    let next = project;
    let textTrack = next.tracks.find((t) => t.type === 'text' || t.type === 'subtitle');
    if (!textTrack) {
      next = addTrack(next, 'text', 'Text Overlay');
      textTrack = next.tracks[next.tracks.length - 1];
    }
    const layer: TextLayer = {
      id: makeId('txt'),
      trackId: textTrack.id,
      text: presetTitle,
      startTime: Number(currentTime.toFixed(2)),
      duration: 3.5,
      fontFamily: 'Plus Jakarta Sans',
      fontSize: 52,
      bold: true,
      italic: false,
      underline: false,
      color: '#FFFFFF',
      outlineColor: '#0B0D12',
      outlineWidth: 3,
      shadowColor: 'rgba(0,0,0,0.65)',
      shadowBlur: 10,
      backgroundColor: '#0B0D12',
      backgroundOpacity: 0.4,
      backgroundRadius: 8,
      align: 'center',
      letterSpacing: 1.5,
      lineHeight: 1.2,
      x: 0.5,
      y: 0.82,
      rotation: 0,
      opacity: 1,
      animationId: 'ta_slide_up',
      animationDuration: 0.6,
      karaokeHighlightColor: '#06B6D4',
    };
    next = recalculateProjectDuration({ ...next, textLayers: [...next.textLayers, layer] });
    setSelectedTextId(layer.id);
    onUpdateProject(next, true);
  };

  const handleImportSubtitles = async (file: File) => {
    const content = await file.text();
    const cues = parseSubtitles(content);
    if (cues.length === 0) {
      setStatusNotice('No valid SRT or VTT cues found in file.');
      return;
    }
    let next = project;
    let track = next.tracks.find((t) => t.type === 'subtitle' || t.type === 'text');
    if (!track) {
      next = addTrack(next, 'subtitle', 'Subtitles');
      track = next.tracks[next.tracks.length - 1];
    }
    const added = cues.map((c) => buildTextLayerFromCue(c, track!.id));
    next = recalculateProjectDuration({ ...next, textLayers: [...next.textLayers, ...added] });
    if (added[0]) setSelectedTextId(added[0].id);
    onUpdateProject(next, true);
    setStatusNotice(`Imported ${added.length} subtitle cues.`);
  };

  const handleDownloadSubtitles = (format: 'srt' | 'vtt') => {
    const content = format === 'srt' ? exportToSrt(project.textLayers) : exportToVtt(project.textLayers);
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.${format}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // Audio Beats & Silences + Mix WAV Export
  const handleAnalyzeSelectedAudio = async () => {
    const targetAudioClip = selectedClip?.type === 'audio' || selectedClip?.type === 'video'
      ? selectedClip
      : project.clips.find((c) => c.type === 'audio' || c.type === 'video');
    if (!targetAudioClip) {
      setStatusNotice('Add an audio or video clip first to detect beats and silences.');
      return;
    }
    const asset = mediaAssets.find((m) => m.id === targetAudioClip.mediaId);
    if (!asset?.url) return;
    setAnalysisBusy(true);
    try {
      const buf = await decodeAudioFromUrl(asset.url);
      const pcm = buf.getChannelData(0);
      setDetectedBeats(detectBeats(pcm, buf.sampleRate));
      setDetectedSilences(detectSilenceRegions(pcm, buf.sampleRate));
      setStatusNotice('Audio waveform analyzed.');
    } catch {
      setStatusNotice('Could not decode audio samples from selected clip.');
    } finally {
      setAnalysisBusy(false);
    }
  };

  const handleExportMixedWav = async () => {
    setAudioExportBusy(true);
    try {
      const mediaMap = new Map(mediaAssets.map((m) => [m.id, m]));
      const mixed = await renderProjectAudioMix(project.clips, project.tracks, mediaMap, project.duration);
      if (!mixed) {
        setStatusNotice('No active audio clips to mix.');
        return;
      }
      const wavBlob = encodeWavBuffer(mixed);
      const url = URL.createObjectURL(wavBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-mix.wav`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } finally {
      setAudioExportBusy(false);
    }
  };

  // 3D Object helpers
  const add3DObject = (kind: Scene3DObject['kind']) => {
    const obj: Scene3DObject = {
      id: makeId('obj3d'),
      kind,
      name: kind === 'text3d' ? '3D Text' : `3D ${kind}`,
      text: kind === 'text3d' ? 'CAPCUTPLUS' : undefined,
      materialPreset: 'chrome',
      color: '#06B6D4',
      x: Number(((Math.random() - 0.5) * 2).toFixed(2)),
      y: 0.1,
      z: 0,
      rotX: 0,
      rotY: 0.25,
      rotZ: 0,
      scale: 0.85,
      extrudeDepth: 0.32,
      bevelSize: 0.04,
      animateSpin: true,
    };
    onUpdateProject(
      {
        ...project,
        scene3d: { ...project.scene3d, enabled: true, objects: [...project.scene3d.objects, obj] },
      },
      true
    );
  };

  const sortedTracks = useMemo(() => [...project.tracks].sort((a, b) => a.order - b.order), [project.tracks]);
  const timelineWidthPx = Math.max(760, Math.ceil((project.duration + 4) * pxPerSec));

  return (
    <div className="space-y-3" data-testid="editor-workspace">
      {/* Top Studio Controls Bar */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161F] px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <input
            type="text"
            value={project.name}
            aria-label="Project name"
            onChange={(e) => onUpdateProject({ ...project, name: e.target.value }, false)}
            className="px-2 py-1 rounded-md border border-transparent hover:border-slate-300 dark:hover:border-slate-700 focus:border-cyan-500 bg-transparent font-semibold text-sm truncate max-w-[175px]"
          />
          <select
            value={project.aspectRatio}
            aria-label="Canvas aspect ratio"
            onChange={(e) => {
              const ar = e.target.value as ProjectData['aspectRatio'];
              const dims = resolveDimensions(ar, project.resolution);
              onUpdateProject({ ...project, aspectRatio: ar, width: dims.width, height: dims.height }, true);
            }}
            className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D12] font-mono text-xs"
          >
            <option value="16:9">16:9</option>
            <option value="9:16">9:16</option>
            <option value="1:1">1:1</option>
            <option value="4:5">4:5</option>
          </select>
          <select
            value={previewQuality}
            aria-label="Preview quality"
            onChange={(e) => setPreviewQuality(e.target.value as 'low' | 'med' | 'high')}
            className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D12] text-xs"
          >
            <option value="low">Fast</option>
            <option value="med">Balanced</option>
            <option value="high">Crisp</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          {statusNotice && (
            <span className="text-xs text-cyan-600 dark:text-cyan-400 hidden sm:inline">{statusNotice}</span>
          )}
          <button
            type="button"
            disabled={!canUndo}
            onClick={onUndo}
            aria-label="Undo edit"
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={onRedo}
            aria-label="Redo edit"
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Redo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onOpenExport}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-cyan-600 text-white text-xs font-semibold hover:bg-cyan-500 whitespace-nowrap shrink-0"
          >
            <Film className="w-3.5 h-3.5" /> Export Video
          </button>
        </div>
      </div>

      {/* Main 3-Pane Studio Grid (Mobile puts Preview FIRST via order-1/order-2) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        {/* LEFT DRAWER: Assets, 130+ Effects, 54+ Transitions, Text, Audio Studio, 3D Motion */}
        <div className="order-2 lg:order-1 lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161F] flex flex-col h-[380px] lg:h-[460px] overflow-hidden">
          <div className="flex border-b border-slate-200 dark:border-slate-800 overflow-x-auto">
            {(
              [
                { id: 'media', label: 'Media', icon: Layers },
                { id: 'effects', label: 'Effects', icon: Sparkles },
                { id: 'transitions', label: 'Trans', icon: Wand2 },
                { id: 'text', label: 'Text', icon: Type },
                { id: 'audio', label: 'Audio', icon: Music },
                { id: '3d', label: '3D', icon: Box },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setLeftTab(t.id)}
                  className={`flex items-center gap-1 px-2.5 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    leftTab === t.id
                      ? 'border-cyan-500 text-cyan-600 dark:text-cyan-400'
                      : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-3">
            {/* MEDIA BIN */}
            {leftTab === 'media' && (
              <div className="space-y-3">
                <input
                  ref={mediaInputRef}
                  type="file"
                  multiple
                  accept="video/*,image/*,audio/*"
                  onChange={(e) => handleImportFiles(e.target.files)}
                  className="hidden"
                  aria-label="Import video, image, or audio files"
                />
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleImportFiles(e.dataTransfer.files);
                  }}
                  className="border border-dashed border-slate-300 dark:border-slate-700 rounded-lg p-3 text-center space-y-2 bg-slate-50 dark:bg-[#0B0D12]"
                >
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Drop video, photo, or audio files here—or click to browse local media.
                  </p>
                  <button
                    type="button"
                    onClick={() => mediaInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-cyan-600 text-white text-xs font-semibold hover:bg-cyan-500"
                  >
                    <Upload className="w-3.5 h-3.5" /> Import Media
                  </button>
                </div>

                {selectedClip?.type === 'video' && (
                  <button
                    type="button"
                    onClick={handleExtractAudio}
                    className="w-full flex items-center justify-center gap-1.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <AudioLines className="w-3.5 h-3.5 text-cyan-500" /> Extract Audio from Selected Video
                  </button>
                )}

                <div className="grid grid-cols-2 gap-2">
                  {mediaAssets.map((asset) => (
                    <div
                      key={asset.id}
                      draggable
                      onDragStart={(e) => e.dataTransfer.setData('application/capcut-media-id', asset.id)}
                      className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0D12] overflow-hidden flex flex-col"
                    >
                      <div className="relative h-20 bg-slate-900 flex items-center justify-center">
                        {asset.mediaType === 'audio' ? (
                          <div className="w-full h-full px-2 flex items-center gap-0.5">
                            {(asset.waveformPeaks || [0.3, 0.7, 0.5, 0.8, 0.4, 0.6]).slice(0, 28).map((pk, idx) => (
                              <div
                                key={idx}
                                className="flex-1 bg-cyan-500/70 rounded-t"
                                style={{ height: `${Math.max(12, pk * 75)}%` }}
                              />
                            ))}
                          </div>
                        ) : (
                          <img
                            src={asset.thumbnailUrl || asset.url}
                            alt={asset.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        )}
                        <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/75 text-white font-mono text-[10px]">
                          {asset.duration.toFixed(1)}s
                        </span>
                      </div>
                      <div className="p-2 flex items-center justify-between gap-1">
                        <span className="text-[11px] font-medium truncate" title={asset.name}>
                          {asset.name}
                        </span>
                        <button
                          type="button"
                          aria-label={`Add ${asset.name} to timeline`}
                          onClick={() => addAssetToTimeline(asset)}
                          className="p-1 rounded bg-cyan-600 text-white shrink-0 hover:bg-cyan-500"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 130+ REAL VIDEO EFFECTS */}
            {leftTab === 'effects' && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold">Video Effects Library ({EFFECTS_CATALOG.length + pluginEffects.length})</span>
                  {selectedClip && selectedClip.effects.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onUpdateProject(resetEffectsOnClip(project, selectedClip.id), true)}
                      className="text-rose-500 hover:underline"
                    >
                      Reset Clip FX
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={effectSearch}
                    onChange={(e) => setEffectSearch(e.target.value)}
                    placeholder="Search 130+ effects..."
                    aria-label="Search video effects"
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D12] text-xs"
                  />
                </div>
                <select
                  value={effectCategory}
                  onChange={(e) => setEffectCategory(e.target.value)}
                  aria-label="Filter effect category"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D12] text-xs"
                >
                  {pluginEffects.length > 0 && <option value="Plugins">Installed Plugins ({pluginEffects.length})</option>}
                  {EFFECT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-1.5">
                  {filteredEffects.map((fx) => {
                    const active = selectedClip?.effects.some((e) => e.presetId === fx.id);
                    return (
                      <button
                        key={fx.id}
                        type="button"
                        onClick={() => handleApplyEffect(fx.id)}
                        className={`text-left p-2 rounded-lg border text-xs transition-colors ${
                          active
                            ? 'border-cyan-500 bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 font-medium'
                            : 'border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-600'
                        }`}
                      >
                        <div className="truncate font-medium">{fx.name}</div>
                        <div className="text-[10px] text-slate-400 truncate">{fx.category}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 54+ TRANSITIONS */}
            {leftTab === 'transitions' && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold">Transitions ({TRANSITIONS_CATALOG.length})</span>
                  {selectedClip?.transitionIn && (
                    <button
                      type="button"
                      onClick={() => onUpdateProject(setTransitionOnClip(project, selectedClip.id, null), true)}
                      className="text-rose-500 hover:underline"
                    >
                      Remove
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1">
                  {TRANSITION_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setTransitionCategory(cat)}
                      className={`px-2 py-1 rounded text-[11px] font-medium ${
                        transitionCategory === cat
                          ? 'bg-cyan-600 text-white'
                          : 'bg-slate-100 dark:bg-[#0B0D12] text-slate-500'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {filteredTransitions.map((tr) => {
                    const active = selectedClip?.transitionIn?.presetId === tr.id;
                    return (
                      <button
                        key={tr.id}
                        type="button"
                        onClick={() => handleApplyTransition(tr.id)}
                        className={`text-left p-2 rounded-lg border text-xs transition-colors ${
                          active
                            ? 'border-cyan-500 bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 font-medium'
                            : 'border-slate-200 dark:border-slate-800 hover:border-slate-400'
                        }`}
                      >
                        <div className="truncate font-medium">{tr.name}</div>
                        <div className="text-[10px] text-slate-400">{tr.defaultDuration}s · {tr.category}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TEXT, CAPTIONS & SUBTITLES (56+ ANIMATIONS + SRT/VTT) */}
            {leftTab === 'text' && (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleAddTextLayer('NEW HEADLINE')}
                    className="flex-1 py-1.5 px-2.5 rounded-lg bg-cyan-600 text-white text-xs font-semibold hover:bg-cyan-500"
                  >
                    + Add Title
                  </button>
                  <input
                    ref={srtInputRef}
                    type="file"
                    accept=".srt,.vtt"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleImportSubtitles(f);
                    }}
                    className="hidden"
                    aria-label="Import SRT or VTT subtitle file"
                  />
                  <button
                    type="button"
                    onClick={() => srtInputRef.current?.click()}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs"
                  >
                    Import SRT/VTT
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadSubtitles('srt')}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs"
                  >
                    .SRT
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadSubtitles('vtt')}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs"
                  >
                    .VTT
                  </button>
                </div>

                {project.textLayers.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {project.textLayers.map((tl) => (
                      <button
                        key={tl.id}
                        type="button"
                        onClick={() => setSelectedTextId(tl.id)}
                        className={`px-2 py-1 rounded text-[11px] truncate max-w-[140px] border ${
                          selectedTextId === tl.id
                            ? 'border-cyan-500 bg-cyan-500/15 text-cyan-500'
                            : 'border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {tl.text}
                      </button>
                    ))}
                  </div>
                )}

                {selectedText && (
                  <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
                    <textarea
                      rows={2}
                      value={selectedText.text}
                      aria-label="Edit text content"
                      onChange={(e) =>
                        onUpdateProject(
                          {
                            ...project,
                            textLayers: project.textLayers.map((t) =>
                              t.id === selectedText.id ? { ...t, text: e.target.value } : t
                            ),
                          },
                          false
                        )
                      }
                      className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D12]"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={selectedText.fontFamily}
                        aria-label="Text font family"
                        onChange={(e) =>
                          onUpdateProject(
                            {
                              ...project,
                              textLayers: project.textLayers.map((t) =>
                                t.id === selectedText.id ? { ...t, fontFamily: e.target.value } : t
                              ),
                            },
                            true
                          )
                        }
                        className="px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D12]"
                      >
                        {['Plus Jakarta Sans', 'DM Sans', 'JetBrains Mono', 'Georgia', 'Impact'].map((f) => (
                          <option key={f} value={f}>{f}</option>
                        ))}
                      </select>
                      <select
                        value={selectedText.animationId}
                        aria-label="Text animation preset"
                        onChange={(e) =>
                          onUpdateProject(
                            {
                              ...project,
                              textLayers: project.textLayers.map((t) =>
                                t.id === selectedText.id ? { ...t, animationId: e.target.value } : t
                              ),
                            },
                            true
                          )
                        }
                        className="px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D12]"
                      >
                        {TEXT_ANIMATIONS_CATALOG.map((a) => (
                          <option key={a.id} value={a.id}>{a.name} ({a.category})</option>
                        ))}
                      </select>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <label className="flex items-center gap-1">
                        <span>Text</span>
                        <input
                          type="color"
                          value={selectedText.color}
                          onChange={(e) =>
                            onUpdateProject(
                              {
                                ...project,
                                textLayers: project.textLayers.map((t) =>
                                  t.id === selectedText.id ? { ...t, color: e.target.value } : t
                                ),
                              },
                              false
                            )
                          }
                        />
                      </label>
                      <label className="flex items-center gap-1">
                        <span>Outline</span>
                        <input
                          type="color"
                          value={selectedText.outlineColor}
                          onChange={(e) =>
                            onUpdateProject(
                              {
                                ...project,
                                textLayers: project.textLayers.map((t) =>
                                  t.id === selectedText.id ? { ...t, outlineColor: e.target.value } : t
                                ),
                              },
                              false
                            )
                          }
                        />
                      </label>
                      <label className="flex items-center gap-1">
                        <span>Plate</span>
                        <input
                          type="color"
                          value={selectedText.backgroundColor}
                          onChange={(e) =>
                            onUpdateProject(
                              {
                                ...project,
                                textLayers: project.textLayers.map((t) =>
                                  t.id === selectedText.id ? { ...t, backgroundColor: e.target.value } : t
                                ),
                              },
                              false
                            )
                          }
                        />
                      </label>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <span className="text-[11px] text-slate-400">Size ({selectedText.fontSize}px)</span>
                        <input
                          type="range"
                          min={20}
                          max={120}
                          value={selectedText.fontSize}
                          onChange={(e) =>
                            onUpdateProject(
                              {
                                ...project,
                                textLayers: project.textLayers.map((t) =>
                                  t.id === selectedText.id ? { ...t, fontSize: Number(e.target.value) } : t
                                ),
                              },
                              false
                            )
                          }
                          className="w-full accent-cyan-500"
                        />
                      </div>
                      <div>
                        <span className="text-[11px] text-slate-400">Vertical Y ({Math.round(selectedText.y * 100)}%)</span>
                        <input
                          type="range"
                          min={10}
                          max={92}
                          value={Math.round(selectedText.y * 100)}
                          onChange={(e) =>
                            onUpdateProject(
                              {
                                ...project,
                                textLayers: project.textLayers.map((t) =>
                                  t.id === selectedText.id ? { ...t, y: Number(e.target.value) / 100 } : t
                                ),
                              },
                              false
                            )
                          }
                          className="w-full accent-cyan-500"
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateProject(
                          recalculateProjectDuration({
                            ...project,
                            textLayers: project.textLayers.filter((t) => t.id !== selectedText.id),
                          }),
                          true
                        );
                        setSelectedTextId(null);
                      }}
                      className="text-rose-500 hover:underline"
                    >
                      Delete Selected Text Layer
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* AUDIO STUDIO */}
            {leftTab === 'audio' && (
              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={analysisBusy}
                    onClick={handleAnalyzeSelectedAudio}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg bg-cyan-600 text-white font-semibold hover:bg-cyan-500"
                  >
                    <Activity className="w-3.5 h-3.5" />
                    {analysisBusy ? 'Analyzing...' : 'Detect Beats & Silences'}
                  </button>
                  <button
                    type="button"
                    disabled={audioExportBusy}
                    onClick={handleExportMixedWav}
                    className="flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-medium"
                  >
                    <Download className="w-3.5 h-3.5" /> WAV
                  </button>
                </div>

                {detectedBeats.length > 0 && (
                  <div className="p-2 rounded-lg bg-slate-50 dark:bg-[#0B0D12] space-y-1">
                    <div className="font-semibold">Detected Beats ({detectedBeats.length})</div>
                    <div className="flex flex-wrap gap-1">
                      {detectedBeats.slice(0, 12).map((b, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => setCurrentTime(b)}
                          className="px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-500 font-mono text-[10px]"
                        >
                          {b}s
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {detectedSilences.length > 0 && (
                  <div className="p-2 rounded-lg bg-slate-50 dark:bg-[#0B0D12] space-y-1">
                    <div className="font-semibold">Silent Regions ({detectedSilences.length})</div>
                    {detectedSilences.map((s, i) => (
                      <div key={i} className="font-mono text-[11px] text-slate-400">
                        {s.start}s – {s.end}s
                      </div>
                    ))}
                  </div>
                )}

                {selectedClip && (selectedClip.type === 'audio' || selectedClip.type === 'video') ? (
                  <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <div className="font-semibold">Clip DSP: {selectedClip.name}</div>
                    <div>
                      <div className="flex justify-between">
                        <span>Volume ({Math.round(selectedClip.volume * 100)}%)</span>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateProject(
                              updateClip(project, selectedClip.id, (c) => ({ ...c, muted: !c.muted })),
                              true
                            )
                          }
                          className="text-cyan-500"
                        >
                          {selectedClip.muted ? 'Unmute' : 'Mute'}
                        </button>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={2}
                        step={0.05}
                        value={selectedClip.volume}
                        onChange={(e) =>
                          onUpdateProject(
                            updateClip(project, selectedClip.id, (c) => ({ ...c, volume: Number(e.target.value) })),
                            false
                          )
                        }
                        className="w-full accent-cyan-500"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <span>Fade In ({selectedClip.fadeIn}s)</span>
                        <input
                          type="range"
                          min={0}
                          max={3}
                          step={0.1}
                          value={selectedClip.fadeIn}
                          onChange={(e) =>
                            onUpdateProject(
                              updateClip(project, selectedClip.id, (c) => ({ ...c, fadeIn: Number(e.target.value) })),
                              false
                            )
                          }
                          className="w-full accent-cyan-500"
                        />
                      </div>
                      <div>
                        <span>Fade Out ({selectedClip.fadeOut}s)</span>
                        <input
                          type="range"
                          min={0}
                          max={3}
                          step={0.1}
                          value={selectedClip.fadeOut}
                          onChange={(e) =>
                            onUpdateProject(
                              updateClip(project, selectedClip.id, (c) => ({ ...c, fadeOut: Number(e.target.value) })),
                              false
                            )
                          }
                          className="w-full accent-cyan-500"
                        />
                      </div>
                    </div>
                    {(
                      [
                        { key: 'eqLow', label: 'EQ Low (dB)', min: -12, max: 12 },
                        { key: 'eqMid', label: 'EQ Mid (dB)', min: -12, max: 12 },
                        { key: 'eqHigh', label: 'EQ High (dB)', min: -12, max: 12 },
                        { key: 'compressor', label: 'Compressor', min: 0, max: 100 },
                        { key: 'reverb', label: 'Reverb', min: 0, max: 100 },
                        { key: 'echoDelay', label: 'Echo Delay', min: 0, max: 100 },
                      ] as const
                    ).map((ctrl) => {
                      const fx = selectedClip.audioEffects || defaultAudioEffects();
                      return (
                        <div key={ctrl.key}>
                          <div className="flex justify-between text-[11px] text-slate-400">
                            <span>{ctrl.label}</span>
                            <span className="font-mono">{fx[ctrl.key]}</span>
                          </div>
                          <input
                            type="range"
                            min={ctrl.min}
                            max={ctrl.max}
                            value={fx[ctrl.key]}
                            onChange={(e) =>
                              onUpdateProject(
                                updateClip(project, selectedClip.id, (c) => ({
                                  ...c,
                                  audioEffects: { ...(c.audioEffects || defaultAudioEffects()), [ctrl.key]: Number(e.target.value) },
                                })),
                                false
                              )
                            }
                            className="w-full accent-cyan-500"
                          />
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-slate-400">Select an audio or video clip on the timeline to shape EQ, fades, and dynamics.</p>
                )}
              </div>
            )}

            {/* 3D TEXT & MOTION STUDIO */}
            {leftTab === '3d' && (
              <div className="space-y-3 text-xs">
                <label className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50 dark:bg-[#0B0D12] font-semibold">
                  <span>Enable 3D Overlay Layer</span>
                  <input
                    type="checkbox"
                    checked={project.scene3d.enabled}
                    onChange={(e) =>
                      onUpdateProject({
                        ...project,
                        scene3d: { ...project.scene3d, enabled: e.target.checked },
                      })
                    }
                  />
                </label>

                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { k: 'text3d', label: '+ 3D Text' },
                      { k: 'torus', label: '+ Torus' },
                      { k: 'prism', label: '+ Prism' },
                      { k: 'studioRing', label: '+ Ring' },
                    ] as const
                  ).map((btn) => (
                    <button
                      key={btn.k}
                      type="button"
                      onClick={() => add3DObject(btn.k)}
                      className="px-2.5 py-1.5 rounded bg-cyan-600 text-white font-medium"
                    >
                      {btn.label}
                    </button>
                  ))}
                </div>

                <div>
                  <label htmlFor="lit-preset" className="block text-slate-400 mb-1">
                    Studio Lighting Preset
                  </label>
                  <select
                    id="lit-preset"
                    value={project.scene3d.lightingPreset}
                    onChange={(e) =>
                      onUpdateProject({
                        ...project,
                        scene3d: {
                          ...project.scene3d,
                          lightingPreset: e.target.value as ProjectData['scene3d']['lightingPreset'],
                        },
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D12]"
                  >
                    <option value="studio">Studio 3-Point</option>
                    <option value="warmSunset">Warm Sunset</option>
                    <option value="coolMoonlight">Cool Moonlight</option>
                    <option value="dramaticRim">Dramatic Rim</option>
                  </select>
                </div>

                <div className="space-y-2">
                  {project.scene3d.objects.map((obj) => (
                    <div key={obj.id} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">{obj.name}</span>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateProject({
                              ...project,
                              scene3d: {
                                ...project.scene3d,
                                objects: project.scene3d.objects.filter((o) => o.id !== obj.id),
                              },
                            })
                          }
                          className="text-rose-500"
                        >
                          Remove
                        </button>
                      </div>
                      {obj.kind === 'text3d' && (
                        <input
                          type="text"
                          value={obj.text || ''}
                          onChange={(e) =>
                            onUpdateProject({
                              ...project,
                              scene3d: {
                                ...project.scene3d,
                                objects: project.scene3d.objects.map((o) =>
                                  o.id === obj.id ? { ...o, text: e.target.value } : o
                                ),
                              },
                            })
                          }
                          className="w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D12]"
                        />
                      )}
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          value={obj.materialPreset}
                          onChange={(e) =>
                            onUpdateProject({
                              ...project,
                              scene3d: {
                                ...project.scene3d,
                                objects: project.scene3d.objects.map((o) =>
                                  o.id === obj.id
                                    ? { ...o, materialPreset: e.target.value as Scene3DObject['materialPreset'] }
                                    : o
                                ),
                              },
                            })
                          }
                          className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D12]"
                        >
                          <option value="chrome">Chrome Metal</option>
                          <option value="gold">Brushed Gold</option>
                          <option value="glass">Optical Glass</option>
                          <option value="neon">Neon Emissive</option>
                          <option value="matte">Studio Matte</option>
                        </select>
                        <label className="flex items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={obj.animateSpin}
                            onChange={(e) =>
                              onUpdateProject({
                                ...project,
                                scene3d: {
                                  ...project.scene3d,
                                  objects: project.scene3d.objects.map((o) =>
                                    o.id === obj.id ? { ...o, animateSpin: e.target.checked } : o
                                  ),
                                },
                              })
                            }
                          />
                          <span>Auto Spin</span>
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* CENTER: Synchronized Video Canvas + 3D Viewport */}
        <div className="order-1 lg:order-2 lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-[#090B10] p-3 flex flex-col justify-between min-h-[280px] lg:min-h-[460px]">
          <div className="flex-1 flex flex-col items-center justify-center relative overflow-hidden rounded-lg bg-black/50">
            <canvas
              ref={previewCanvasRef}
              data-testid="studio-preview-canvas"
              className="max-w-full max-h-[220px] lg:max-h-[340px] object-contain rounded"
            />
            {/* Mount Scene3DViewport unobstructed when 3D tab or 3D overlay is enabled so WebGL renders cleanly */}
            {(leftTab === '3d' || project.scene3d.enabled) && (
              <div
                className={
                  leftTab === '3d'
                    ? 'w-full h-[160px] mt-2 rounded-lg overflow-hidden border border-slate-800'
                    : 'w-[150px] h-[84px] absolute top-2 right-2 rounded-md overflow-hidden border border-slate-700 opacity-95'
                }
              >
                <Scene3DViewport
                  config={project.scene3d}
                  currentTime={currentTime}
                  isPlaying={isPlaying}
                  onCanvasReady={(c) => {
                    threeCanvasRef.current = c;
                    onOverlay3DReady(c);
                    drawCurrentFrame(currentTime);
                  }}
                />
              </div>
            )}
          </div>

          {/* Transport Bar */}
          <div className="pt-3 space-y-2 text-slate-200">
            <input
              type="range"
              min={0}
              max={project.duration}
              step={0.02}
              value={currentTime}
              aria-label="Timeline playhead scrubber"
              onChange={(e) => setCurrentTime(Number(e.target.value))}
              className="w-full accent-cyan-500"
            />
            <div className="flex items-center justify-between gap-2">
              <div className="font-mono text-xs tabular-nums text-cyan-400">
                {formatTimecode(currentTime)} <span className="text-slate-500">/ {formatTimecode(project.duration)}</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCurrentTime(0)}
                  aria-label="Jump to start"
                  className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsPlaying((p) => !p)}
                  aria-label={isPlaying ? 'Pause preview' : 'Play preview'}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-cyan-600 text-white text-xs font-semibold hover:bg-cyan-500"
                >
                  {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  {isPlaying ? 'Pause' : 'Play'}
                </button>
                <button
                  type="button"
                  onClick={() => setLoopPlay((l) => !l)}
                  className={`px-2.5 py-2 rounded-lg text-xs border ${
                    loopPlay ? 'border-cyan-500 text-cyan-400' : 'border-slate-700 text-slate-400'
                  }`}
                >
                  Loop
                </button>
              </div>
              <span className="text-[11px] font-mono text-slate-400 hidden sm:inline">
                {project.width}x{project.height} · {project.fps}fps
              </span>
            </div>
          </div>
        </div>

        {/* RIGHT INSPECTOR: Transform/Crop, Active Effects Stack, Keyframes & Motion Presets, Transition Settings */}
        <div className="order-3 lg:col-span-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161F] flex flex-col h-[360px] lg:h-[460px] overflow-hidden">
          <div className="flex border-b border-slate-200 dark:border-slate-800">
            {(
              [
                { id: 'transform', label: 'Transform', icon: Crop },
                { id: 'effects', label: 'FX Stack', icon: Sliders },
                { id: 'keyframes', label: 'Keys', icon: KeyRound },
                { id: 'transition', label: 'Trans', icon: Maximize2 },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setInspectorTab(t.id)}
                  className={`flex-1 flex items-center justify-center gap-1 py-2.5 text-xs font-medium border-b-2 transition-colors ${
                    inspectorTab === t.id
                      ? 'border-cyan-500 text-cyan-600 dark:text-cyan-400'
                      : 'border-transparent text-slate-500'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>

          <div className="flex-1 overflow-y-auto p-3 text-xs space-y-3">
            {!selectedClip ? (
              <p className="text-slate-400">Select a clip on the timeline to inspect transform, crop, effects, and keyframes.</p>
            ) : (
              <>
                <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                  <span className="font-semibold truncate">{selectedClip.name}</span>
                  <span className="font-mono text-[11px] text-slate-400">{selectedClip.duration.toFixed(2)}s</span>
                </div>

                {/* TRANSFORM & CROP */}
                {inspectorTab === 'transform' && (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateProject(
                            updateClip(project, selectedClip.id, (c) => ({
                              ...c,
                              transform: { ...c.transform, flipH: !c.transform.flipH },
                            })),
                            true
                          )
                        }
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700"
                      >
                        <FlipHorizontal className="w-3.5 h-3.5" /> Flip H
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateProject(
                            updateClip(project, selectedClip.id, (c) => ({
                              ...c,
                              transform: { ...c.transform, flipV: !c.transform.flipV },
                            })),
                            true
                          )
                        }
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700"
                      >
                        <FlipVertical className="w-3.5 h-3.5" /> Flip V
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateProject(freezeFrameClip(project, selectedClip.id), true)}
                        className={`flex items-center gap-1 px-2.5 py-1.5 rounded border ${
                          selectedClip.freezeFrame
                            ? 'border-cyan-500 bg-cyan-500/15 text-cyan-500'
                            : 'border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        <Snowflake className="w-3.5 h-3.5" /> Freeze
                      </button>
                    </div>

                    <div>
                      <div className="flex justify-between text-slate-400">
                        <span>Playback Speed</span>
                        <span className="font-mono">{selectedClip.speed}x</span>
                      </div>
                      <input
                        type="range"
                        min={0.25}
                        max={4}
                        step={0.25}
                        value={selectedClip.speed}
                        onChange={(e) =>
                          onUpdateProject(
                            updateClip(project, selectedClip.id, (c) => ({ ...c, speed: Number(e.target.value) })),
                            false
                          )
                        }
                        className="w-full accent-cyan-500"
                      />
                    </div>

                    {(
                      [
                        { k: 'scaleX', label: 'Scale X', min: 0.2, max: 2.5, step: 0.05 },
                        { k: 'scaleY', label: 'Scale Y', min: 0.2, max: 2.5, step: 0.05 },
                        { k: 'rotation', label: 'Rotation (°)', min: -180, max: 180, step: 1 },
                        { k: 'opacity', label: 'Opacity', min: 0, max: 1, step: 0.05 },
                        { k: 'x', label: 'Offset X', min: -1, max: 1, step: 0.02 },
                        { k: 'y', label: 'Offset Y', min: -1, max: 1, step: 0.02 },
                        { k: 'cropLeft', label: 'Crop Left', min: 0, max: 0.4, step: 0.02 },
                        { k: 'cropRight', label: 'Crop Right', min: 0, max: 0.4, step: 0.02 },
                      ] as const
                    ).map((ctrl) => (
                      <div key={ctrl.k}>
                        <div className="flex justify-between text-slate-400">
                          <span>{ctrl.label}</span>
                          <span className="font-mono">{selectedClip.transform[ctrl.k]}</span>
                        </div>
                        <input
                          type="range"
                          min={ctrl.min}
                          max={ctrl.max}
                          step={ctrl.step}
                          value={selectedClip.transform[ctrl.k]}
                          onChange={(e) =>
                            onUpdateProject(
                              updateClip(project, selectedClip.id, (c) => ({
                                ...c,
                                transform: { ...c.transform, [ctrl.k]: Number(e.target.value) },
                              })),
                              false
                            )
                          }
                          className="w-full accent-cyan-500"
                        />
                      </div>
                    ))}
                  </div>
                )}

                {/* ACTIVE EFFECTS STACK */}
                {inspectorTab === 'effects' && (
                  <div className="space-y-2.5">
                    {selectedClip.effects.length === 0 ? (
                      <p className="text-slate-400">
                        No effects applied yet. Pick any look from the 130+ Effects tab on the left.
                      </p>
                    ) : (
                      selectedClip.effects.map((fx) => (
                        <div key={fx.id} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <label className="flex items-center gap-1.5 font-medium">
                              <input
                                type="checkbox"
                                checked={fx.enabled}
                                onChange={(e) =>
                                  onUpdateProject(
                                    updateEffectOnClip(project, selectedClip.id, fx.id, { enabled: e.target.checked }),
                                    true
                                  )
                                }
                              />
                              <span>{fx.name}</span>
                            </label>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateProject(removeEffectFromClip(project, selectedClip.id, fx.id), true)
                              }
                              className="text-rose-500"
                            >
                              Remove
                            </button>
                          </div>
                          <div>
                            <div className="flex justify-between text-[11px] text-slate-400">
                              <span>Intensity</span>
                              <span className="font-mono">{fx.intensity}%</span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={100}
                              value={fx.intensity}
                              aria-label={`${fx.name} intensity`}
                              onChange={(e) =>
                                onUpdateProject(
                                  updateEffectOnClip(project, selectedClip.id, fx.id, { intensity: Number(e.target.value) }),
                                  false
                                )
                              }
                              className="w-full accent-cyan-500"
                            />
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {/* KEYFRAME ANIMATION & MOTION PRESETS */}
                {inspectorTab === 'keyframes' && (
                  <div className="space-y-3">
                    <div className="space-y-1.5">
                      <span className="font-semibold block">One-Click Motion Presets</span>
                      <div className="grid grid-cols-2 gap-1">
                        {MOTION_PRESETS.slice(0, 8).map((mp) => (
                          <button
                            key={mp.id}
                            type="button"
                            onClick={() => onUpdateProject(applyMotionPresetToClip(project, selectedClip.id, mp.id), true)}
                            className="px-2 py-1.5 rounded border border-slate-200 dark:border-slate-800 text-left truncate hover:border-cyan-500"
                          >
                            {mp.name}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#0B0D12] space-y-2">
                      <span className="font-semibold block">Add Keyframe at Playhead</span>
                      <div className="grid grid-cols-2 gap-1.5">
                        <select
                          value={kfProperty}
                          onChange={(e) => setKfProperty(e.target.value as KeyframeProperty)}
                          className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#13161F]"
                        >
                          {['x', 'y', 'scaleX', 'scaleY', 'rotation', 'opacity', 'brightness', 'contrast', 'saturation', 'blur', 'temperature', 'volume'].map((prop) => (
                            <option key={prop} value={prop}>{prop}</option>
                          ))}
                        </select>
                        <select
                          value={kfEasing}
                          onChange={(e) => setKfEasing(e.target.value as EasingType)}
                          className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#13161F]"
                        >
                          <option value="linear">Linear</option>
                          <option value="easeIn">Ease In</option>
                          <option value="easeOut">Ease Out</option>
                          <option value="easeInOut">Ease In-Out</option>
                          <option value="cubicBezier">Cubic Bezier</option>
                        </select>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          step={0.05}
                          value={kfValue}
                          onChange={(e) => setKfValue(Number(e.target.value))}
                          className="w-20 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#13161F] font-mono"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateProject(
                              addOrUpdateKeyframe(
                                project,
                                selectedClip.id,
                                kfProperty,
                                Math.max(0, Math.min(selectedClip.duration, currentTime - selectedClip.startTime)),
                                kfValue,
                                kfEasing
                              ),
                              true
                            )
                          }
                          className="flex-1 py-1.5 rounded bg-cyan-600 text-white font-semibold"
                        >
                          + Set Keyframe
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1">
                      {selectedClip.keyframes.map((k) => (
                        <div key={k.id} className="flex items-center justify-between p-1.5 rounded border border-slate-200 dark:border-slate-800">
                          <span className="font-mono">
                            {k.property}={k.value} @ {k.timeOffset.toFixed(2)}s ({k.easing})
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateProject(removeKeyframe(project, selectedClip.id, k.id), true)}
                            className="text-rose-500"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* TRANSITION INSPECTOR */}
                {inspectorTab === 'transition' && (
                  <div className="space-y-3">
                    {!selectedClip.transitionIn ? (
                      <p className="text-slate-400">
                        Select any transition from the Transitions tab on the left to attach it to this clip entrance.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        <div className="font-semibold">{selectedClip.transitionIn.name}</div>
                        <div>
                          <div className="flex justify-between text-slate-400">
                            <span>Duration</span>
                            <span className="font-mono">{selectedClip.transitionIn.duration.toFixed(2)}s</span>
                          </div>
                          <input
                            type="range"
                            min={0.2}
                            max={Math.min(3, selectedClip.duration * 0.8)}
                            step={0.05}
                            value={selectedClip.transitionIn.duration}
                            onChange={(e) =>
                              onUpdateProject(
                                setTransitionOnClip(
                                  project,
                                  selectedClip.id,
                                  selectedClip.transitionIn!.presetId,
                                  Number(e.target.value),
                                  selectedClip.transitionIn!.direction,
                                  selectedClip.transitionIn!.intensity
                                ),
                                false
                              )
                            }
                            className="w-full accent-cyan-500"
                          />
                        </div>
                        <select
                          value={selectedClip.transitionIn.direction}
                          onChange={(e) =>
                            onUpdateProject(
                              setTransitionOnClip(
                                project,
                                selectedClip.id,
                                selectedClip.transitionIn!.presetId,
                                selectedClip.transitionIn!.duration,
                                e.target.value as 'left' | 'right' | 'up' | 'down',
                                selectedClip.transitionIn!.intensity
                              ),
                              true
                            )
                          }
                          className="w-full px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D12]"
                        >
                          <option value="left">Direction: Left</option>
                          <option value="right">Direction: Right</option>
                          <option value="up">Direction: Up</option>
                          <option value="down">Direction: Down</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => {
                            setCurrentTime(selectedClip.startTime);
                            setIsPlaying(true);
                          }}
                          className="w-full py-2 rounded-lg bg-cyan-600 text-white font-semibold"
                        >
                          Preview Transition
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* BOTTOM MULTITRACK TIMELINE */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161F] overflow-hidden">
        {/* Timeline Edit Toolbar */}
        <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={!selectedClip}
              onClick={() => selectedClip && onUpdateProject(splitClipAtTime(project, selectedClip.id, currentTime), true)}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Scissors className="w-3.5 h-3.5" /> Split
            </button>
            <button
              type="button"
              disabled={!selectedClip}
              onClick={() => selectedClip && onUpdateProject(trimClipStart(project, selectedClip.id, currentTime), true)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40"
            >
              Trim In
            </button>
            <button
              type="button"
              disabled={!selectedClip}
              onClick={() => selectedClip && onUpdateProject(trimClipEnd(project, selectedClip.id, currentTime), true)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40"
            >
              Trim Out
            </button>
            <button
              type="button"
              disabled={!selectedClip}
              onClick={() => selectedClip && onUpdateProject(duplicateClip(project, selectedClip.id), true)}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40"
            >
              <Copy className="w-3.5 h-3.5" /> Duplicate
            </button>
            <button
              type="button"
              disabled={!selectedClip}
              onClick={() => selectedClip && setClipboardClip(selectedClip)}
              aria-label="Copy clip"
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40"
            >
              <ClipboardCopy className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={!clipboardClip}
              onClick={() => {
                if (!clipboardClip) return;
                const { id: _i, transform, effects: _e, keyframes: _k, ...rest } = clipboardClip;
                onUpdateProject(
                  addClipToTrack(project, {
                    ...rest,
                    startTime: Number(currentTime.toFixed(2)),
                    transform,
                  }),
                  true
                );
              }}
              aria-label="Paste clip at playhead"
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40"
            >
              <ClipboardPaste className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={!selectedClip}
              onClick={() => selectedClip && onUpdateProject(deleteClip(project, selectedClip.id, false), true)}
              className="px-2.5 py-1.5 rounded-lg border border-rose-500/40 text-rose-500 disabled:opacity-40"
            >
              Delete
            </button>
            <button
              type="button"
              disabled={!selectedClip}
              onClick={() => selectedClip && onUpdateProject(deleteClip(project, selectedClip.id, true), true)}
              className="px-2.5 py-1.5 rounded-lg border border-rose-500/40 text-rose-500 disabled:opacity-40"
            >
              Ripple Delete
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSnapEnabled((s) => !s)}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg border ${
                snapEnabled ? 'border-cyan-500 text-cyan-500 bg-cyan-500/10' : 'border-slate-200 dark:border-slate-700'
              }`}
            >
              <Magnet className="w-3.5 h-3.5" /> Snap
            </button>
            <select
              defaultValue=""
              aria-label="Add timeline track"
              onChange={(e) => {
                if (!e.target.value) return;
                onUpdateProject(addTrack(project, e.target.value as TrackType), true);
                e.target.value = '';
              }}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D12]"
            >
              <option value="">+ Add Track</option>
              <option value="video">Video Track</option>
              <option value="image">Image / Overlay Track</option>
              <option value="audio">Audio Track</option>
              <option value="text">Text / Subtitle Track</option>
              <option value="sticker">Sticker Track</option>
            </select>
            <div className="flex items-center gap-1.5">
              <span className="text-slate-400">Zoom</span>
              <input
                type="range"
                min={30}
                max={160}
                value={pxPerSec}
                aria-label="Timeline zoom"
                onChange={(e) => setPxPerSec(Number(e.target.value))}
                className="w-24 accent-cyan-500"
              />
            </div>
          </div>
        </div>

        {/* Scrollable Tracks Grid */}
        <div className="overflow-x-auto relative select-none">
          <div style={{ minWidth: `${timelineWidthPx + 176}px` }}>
            {/* Time Ruler Row */}
            <div className="flex border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0D12]">
              <div className="w-44 shrink-0 px-3 py-1.5 text-[11px] font-mono text-slate-400 border-r border-slate-200 dark:border-slate-800 sticky left-0 z-20 bg-slate-50 dark:bg-[#0B0D12]">
                Tracks ({sortedTracks.length})
              </div>
              <div
                className="relative h-7 cursor-ew-resize"
                style={{ width: `${timelineWidthPx}px` }}
                onPointerDown={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const t = Math.max(0, Math.min(project.duration, (e.clientX - rect.left) / pxPerSec));
                  setCurrentTime(Number(t.toFixed(3)));
                  draggingRef.current = {
                    kind: 'scrub',
                    id: 'playhead',
                    startX: e.clientX,
                    origStart: t,
                    origDuration: 0,
                  };
                }}
              >
                {Array.from({ length: Math.ceil(project.duration) + 3 }).map((_, sec) => (
                  <div
                    key={sec}
                    className="absolute top-0 bottom-0 border-l border-slate-300 dark:border-slate-700 text-[10px] font-mono text-slate-400 pl-1"
                    style={{ left: `${sec * pxPerSec}px` }}
                  >
                    {sec}s
                  </div>
                ))}
                {/* Playhead Handle */}
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-cyan-500 z-10 pointer-events-none"
                  style={{ left: `${currentTime * pxPerSec}px` }}
                />
              </div>
            </div>

            {/* Track Rows */}
            {sortedTracks.map((track) => {
              const trackClips = project.clips.filter((c) => c.trackId === track.id);
              const trackTexts = project.textLayers.filter((l) => l.trackId === track.id);
              return (
                <div
                  key={track.id}
                  className="flex border-b border-slate-100 dark:border-slate-800/70"
                  style={{ height: `${track.height}px` }}
                >
                  {/* Sticky Track Header */}
                  <div className="w-44 shrink-0 px-2 py-1.5 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161F] sticky left-0 z-20 flex flex-col justify-between">
                    <div className="flex items-center justify-between gap-1">
                      <input
                        type="text"
                        value={track.name}
                        aria-label={`Track name ${track.name}`}
                        onChange={(e) => onUpdateProject(renameTrack(project, track.id, e.target.value), false)}
                        className="text-[11px] font-medium bg-transparent truncate w-24 focus:outline-none focus:text-cyan-500"
                      />
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          aria-label={`Move ${track.name} up`}
                          onClick={() => onUpdateProject(moveTrackOrder(project, track.id, 'up'), true)}
                          className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                        >
                          <MoveUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Move ${track.name} down`}
                          onClick={() => onUpdateProject(moveTrackOrder(project, track.id, 'down'), true)}
                          className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                        >
                          <MoveDown className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label={track.visible ? `Hide ${track.name}` : `Show ${track.name}`}
                        onClick={() => onUpdateProject(toggleTrackFlag(project, track.id, 'visible'), true)}
                        className={`p-1 rounded ${track.visible ? 'text-slate-500' : 'text-amber-500'}`}
                      >
                        {track.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                      </button>
                      <button
                        type="button"
                        aria-label={track.muted ? `Unmute ${track.name}` : `Mute ${track.name}`}
                        onClick={() => onUpdateProject(toggleTrackFlag(project, track.id, 'muted'), true)}
                        className={`p-1 rounded ${track.muted ? 'text-rose-500' : 'text-slate-500'}`}
                      >
                        {track.muted ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
                      </button>
                      <button
                        type="button"
                        aria-label={track.locked ? `Unlock ${track.name}` : `Lock ${track.name}`}
                        onClick={() => onUpdateProject(toggleTrackFlag(project, track.id, 'locked'), true)}
                        className={`p-1 rounded ${track.locked ? 'text-amber-500' : 'text-slate-500'}`}
                      >
                        {track.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                      </button>
                      {sortedTracks.length > 1 && (
                        <button
                          type="button"
                          aria-label={`Delete ${track.name}`}
                          onClick={() => onUpdateProject(deleteTrack(project, track.id), true)}
                          className="p-1 rounded text-slate-400 hover:text-rose-500 ml-auto"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Track Clip Lane */}
                  <div
                    className="relative flex-1 bg-slate-50/40 dark:bg-[#0B0D12]/60"
                    style={{ width: `${timelineWidthPx}px` }}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const mid = e.dataTransfer.getData('application/capcut-media-id');
                      const asset = mediaAssets.find((m) => m.id === mid);
                      if (asset) addAssetToTimeline(asset, track.id);
                    }}
                  >
                    {/* Playhead vertical line */}
                    <div
                      className="absolute top-0 bottom-0 w-0.5 bg-cyan-500/70 z-10 pointer-events-none"
                      style={{ left: `${currentTime * pxPerSec}px` }}
                    />

                    {/* Audio/Video/Image Clips */}
                    {trackClips.map((clip) => {
                      const isSel = clip.id === selectedClipId;
                      const asset = mediaAssets.find((m) => m.id === clip.mediaId);
                      return (
                        <div
                          key={clip.id}
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            setSelectedClipId(clip.id);
                            draggingRef.current = {
                              kind: 'clipMove',
                              id: clip.id,
                              startX: e.clientX,
                              origStart: clip.startTime,
                              origDuration: clip.duration,
                            };
                          }}
                          style={{
                            left: `${clip.startTime * pxPerSec}px`,
                            width: `${Math.max(24, clip.duration * pxPerSec)}px`,
                          }}
                          className={`absolute top-1.5 bottom-1.5 rounded-md border overflow-hidden cursor-grab active:cursor-grabbing flex flex-col justify-between px-2 py-1 ${
                            isSel
                              ? 'border-cyan-400 ring-1 ring-cyan-400 bg-cyan-950/75 text-white'
                              : clip.type === 'audio'
                                ? 'border-emerald-500/60 bg-emerald-950/70 text-emerald-100'
                                : 'border-slate-600 bg-slate-800/90 text-slate-100'
                          }`}
                        >
                          {/* Left Trim Handle */}
                          <div
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              setSelectedClipId(clip.id);
                              draggingRef.current = {
                                kind: 'clipTrimL',
                                id: clip.id,
                                startX: e.clientX,
                                origStart: clip.startTime,
                                origDuration: clip.duration,
                              };
                            }}
                            className="absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize bg-white/15 hover:bg-cyan-400/60"
                          />
                          <div className="flex items-center justify-between gap-1 text-[11px] font-medium pl-1 pr-1 truncate">
                            <span className="truncate">{clip.name}</span>
                            {clip.effects.length > 0 && (
                              <span className="text-[10px] font-mono text-cyan-300 shrink-0">
                                {clip.effects.length}FX
                              </span>
                            )}
                          </div>
                          {asset?.waveformPeaks && asset.waveformPeaks.length > 0 && (
                            <div className="flex items-end gap-px h-4 opacity-80">
                              {asset.waveformPeaks.slice(0, 48).map((pk, idx) => (
                                <div
                                  key={idx}
                                  className="flex-1 bg-emerald-400/80 rounded-t"
                                  style={{ height: `${Math.max(15, pk * 100)}%` }}
                                />
                              ))}
                            </div>
                          )}
                          {clip.keyframes.length > 0 && (
                            <div className="flex gap-1 items-center text-[10px] text-amber-300 pl-1">
                              <span>◆ {clip.keyframes.length} keys</span>
                            </div>
                          )}
                          {/* Right Trim Handle */}
                          <div
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              setSelectedClipId(clip.id);
                              draggingRef.current = {
                                kind: 'clipTrimR',
                                id: clip.id,
                                startX: e.clientX,
                                origStart: clip.startTime,
                                origDuration: clip.duration,
                              };
                            }}
                            className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize bg-white/15 hover:bg-cyan-400/60"
                          />
                        </div>
                      );
                    })}

                    {/* Text / Subtitle Layer Blocks */}
                    {trackTexts.map((tl) => {
                      const isSel = tl.id === selectedTextId;
                      return (
                        <div
                          key={tl.id}
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            setSelectedTextId(tl.id);
                            setLeftTab('text');
                            draggingRef.current = {
                              kind: 'textMove',
                              id: tl.id,
                              startX: e.clientX,
                              origStart: tl.startTime,
                              origDuration: tl.duration,
                            };
                          }}
                          style={{
                            left: `${tl.startTime * pxPerSec}px`,
                            width: `${Math.max(36, tl.duration * pxPerSec)}px`,
                          }}
                          className={`absolute top-1.5 bottom-1.5 rounded-md border px-2 flex items-center text-[11px] font-medium cursor-grab truncate ${
                            isSel
                              ? 'border-amber-400 bg-amber-900/75 text-white'
                              : 'border-amber-500/50 bg-amber-950/70 text-amber-100'
                          }`}
                        >
                          {tl.text}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
