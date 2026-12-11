export type TrackType = 'video' | 'image' | 'audio' | 'text' | 'subtitle' | 'sticker' | 'effect' | 'threejs';

export type EasingType = 'linear' | 'easeIn' | 'easeOut' | 'easeInOut' | 'cubicBezier';

export type KeyframeProperty =
  | 'x'
  | 'y'
  | 'scaleX'
  | 'scaleY'
  | 'rotation'
  | 'opacity'
  | 'volume'
  | 'brightness'
  | 'contrast'
  | 'saturation'
  | 'blur'
  | 'temperature';

export interface Keyframe {
  id: string;
  property: KeyframeProperty;
  timeOffset: number; // seconds relative to clip start
  value: number;
  easing: EasingType;
  bezier?: [number, number, number, number];
}

export interface EffectParams {
  brightness?: number;       // -100 to 100 (0 = neutral)
  contrast?: number;         // -100 to 100 (0 = neutral)
  saturation?: number;       // -100 to 100 (0 = neutral)
  hue?: number;              // -180 to 180
  sepia?: number;            // 0 to 100
  temperature?: number;      // -100 (cool) to 100 (warm)
  tintColor?: string;        // hex
  tintStrength?: number;     // 0 to 1
  shadowsTint?: string;      // hex
  highlightsTint?: string;   // hex
  vignette?: number;         // 0 to 1
  grain?: number;            // 0 to 1
  blur?: number;             // 0 to 30 px
  motionBlur?: number;       // 0 to 1
  radialBlur?: number;       // 0 to 1
  sharpen?: number;          // 0 to 1
  chromaticOffset?: number;  // 0 to 25 px
  glitchAmount?: number;     // 0 to 1
  scanlines?: number;        // 0 to 1
  pixelate?: number;         // 0 to 32 px
  posterize?: number;        // 0 (off) or 2..16 levels
  solarize?: number;         // 0 to 1
  invert?: number;           // 0 to 1
  thermal?: number;          // 0 to 1
  blueprint?: number;        // 0 to 1
  halftone?: number;         // 0 to 1
  edgeDetect?: number;       // 0 to 1
  glow?: number;             // 0 to 1
  letterbox?: number;        // 0 to 0.25
  grayscale?: number;        // 0 to 1
}

export interface EffectPreset {
  id: string;
  name: string;
  category: string;
  description: string;
  params: EffectParams;
}

export interface EffectInstance {
  id: string;
  presetId: string;
  name: string;
  intensity: number; // 0 to 100
  enabled: boolean;
}

export type TransitionRenderType =
  | 'fade'
  | 'dissolve'
  | 'dipBlack'
  | 'dipWhite'
  | 'wipe'
  | 'slide'
  | 'push'
  | 'pull'
  | 'zoomIn'
  | 'zoomOut'
  | 'zoomThrough'
  | 'blur'
  | 'motionBlur'
  | 'radialBlur'
  | 'glitch'
  | 'rgbSplit'
  | 'flash'
  | 'spin'
  | 'whipPan'
  | 'shake'
  | 'lightLeak'
  | 'filmBurn'
  | 'pixelDissolve'
  | 'mosaic'
  | 'wave'
  | 'ripple'
  | 'liquid'
  | 'shatter'
  | 'iris'
  | 'blinds'
  | 'swirl'
  | 'curtain';

export interface TransitionPreset {
  id: string;
  name: string;
  category: string;
  renderType: TransitionRenderType;
  defaultDuration: number;
  supportsDirection: boolean;
  defaultDirection: 'left' | 'right' | 'up' | 'down';
  intensity: number; // 0-100
  description: string;
}

export interface TransitionInstance {
  id: string;
  presetId: string;
  name: string;
  duration: number;
  direction: 'left' | 'right' | 'up' | 'down';
  intensity: number;
}

export interface AudioEffectsConfig {
  eqLow: number;      // -12 to +12 dB
  eqMid: number;      // -12 to +12 dB
  eqHigh: number;     // -12 to +12 dB
  compressor: number; // 0 to 100
  reverb: number;     // 0 to 100
  echoDelay: number;  // 0 to 100
  highPassHz: number; // 20 to 400
  lowPassHz: number;  // 2000 to 20000
  noiseGate: number;  // 0 to 100
  normalize: boolean;
  voiceEnhance: boolean;
  ducking: boolean;
}

export interface ClipTransform {
  x: number;        // -1 to 1 normalized offset
  y: number;        // -1 to 1 normalized offset
  scaleX: number;   // 0.1 to 4
  scaleY: number;   // 0.1 to 4
  rotation: number; // degrees
  flipH: boolean;
  flipV: boolean;
  opacity: number;  // 0 to 1
  cropTop: number;    // 0 to 0.45
  cropRight: number;  // 0 to 0.45
  cropBottom: number; // 0 to 0.45
  cropLeft: number;   // 0 to 0.45
}

export interface TimelineClip {
  id: string;
  trackId: string;
  mediaId: string;
  name: string;
  type: 'video' | 'image' | 'audio' | 'sticker' | 'threejs';
  startTime: number;    // timeline start in seconds
  duration: number;     // clip duration on timeline in seconds
  sourceStart: number;  // trim in offset in seconds
  sourceDuration: number;
  speed: number;        // 0.25 to 4
  reversed: boolean;
  freezeFrame: boolean;
  volume: number;       // 0 to 2
  pan: number;          // -1 to 1
  fadeIn: number;       // seconds
  fadeOut: number;      // seconds
  muted: boolean;
  transform: ClipTransform;
  effects: EffectInstance[];
  transitionIn?: TransitionInstance;
  keyframes: Keyframe[];
  audioEffects?: AudioEffectsConfig;
  stickerSymbol?: string;
  colorSwatch?: string;
}

export interface TextWordTiming {
  word: string;
  startOffset: number;
  endOffset: number;
}

export interface TextAnimationPreset {
  id: string;
  name: string;
  category: 'Entrance' | 'Exit' | 'Loop' | 'Word & Character';
  mode: string;
  defaultDuration: number;
  description: string;
}

export interface TextLayer {
  id: string;
  trackId: string;
  text: string;
  startTime: number;
  duration: number;
  fontFamily: string;
  fontSize: number;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  color: string;
  gradientTo?: string;
  outlineColor: string;
  outlineWidth: number;
  shadowColor: string;
  shadowBlur: number;
  backgroundColor: string;
  backgroundOpacity: number;
  backgroundRadius: number;
  align: 'left' | 'center' | 'right';
  letterSpacing: number;
  lineHeight: number;
  x: number; // 0..1 normalized
  y: number; // 0..1 normalized
  rotation: number;
  opacity: number;
  animationId: string;
  animationDuration: number;
  karaokeHighlightColor?: string;
  words?: TextWordTiming[];
  isSubtitle?: boolean;
}

export interface Track {
  id: string;
  name: string;
  type: TrackType;
  height: number;
  muted: boolean;
  locked: boolean;
  visible: boolean;
  order: number;
}

export interface Scene3DObject {
  id: string;
  kind: 'text3d' | 'torus' | 'prism' | 'studioRing' | 'pillar' | 'importedGltf';
  name: string;
  text?: string;
  materialPreset: 'chrome' | 'gold' | 'glass' | 'neon' | 'matte';
  color: string;
  x: number;
  y: number;
  z: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  scale: number;
  extrudeDepth: number;
  bevelSize: number;
  animateSpin: boolean;
}

export interface Scene3DConfig {
  enabled: boolean;
  cameraType: 'perspective' | 'orthographic';
  cameraDistance: number;
  cameraElevation: number;
  lightingPreset: 'studio' | 'warmSunset' | 'coolMoonlight' | 'dramaticRim';
  fogEnabled: boolean;
  objects: Scene3DObject[];
}

export interface ExportSettings {
  format: 'mp4' | 'webm' | 'gif';
  resolution: 'source' | '480p' | '720p' | '1080p' | '1440p' | '2160p';
  quality: 'high' | 'balanced' | 'small';
  fps: 24 | 30 | 60;
  bitrateKbps: number;
  audioBitrateKbps: number;
  sampleRate: 44100 | 48000;
  channels: 'stereo' | 'mono';
  filename: string;
}

export interface MediaAssetItem {
  id: string;
  name: string;
  mediaType: 'video' | 'image' | 'audio' | 'model3d';
  mimeType: string;
  fileSize: number;
  duration: number;
  width?: number;
  height?: number;
  url: string;
  proxyUrl?: string;
  useProxy?: boolean;
  thumbnailUrl?: string;
  waveformPeaks?: number[];
  folder: string;
  isFavorite: boolean;
  source: 'local' | 'stock' | 'ai' | 'recording' | 'extracted';
  licenseInfo?: string;
  missing?: boolean;
}

export interface ProjectData {
  id: string;
  ownerId: string;
  name: string;
  resolution: string;
  width: number;
  height: number;
  fps: number;
  duration: number;
  aspectRatio: '16:9' | '9:16' | '1:1' | '4:5';
  thumbnailUrl: string;
  versionNumber: number;
  tracks: Track[];
  clips: TimelineClip[];
  textLayers: TextLayer[];
  scene3d: Scene3DConfig;
  exportSettings: ExportSettings;
  mediaRefs: Array<{ id: string; name: string; mediaType: string }>;
  collaborators: string[];
  updatedAt: number;
  createdAt: number;
  syncStatus: 'synced' | 'pending' | 'offline' | 'conflict';
}

export interface ProjectVersionSnapshot {
  id: string;
  projectId: string;
  versionNumber: number;
  label: string;
  createdAt: number;
  projectSnapshot: ProjectData;
}

export interface TemplatePreset {
  id: string;
  title: string;
  description: string;
  category: string;
  aspectRatio: '16:9' | '9:16' | '1:1' | '4:5';
  duration: number;
  thumbnailUrl: string;
  creatorName: string;
  isFree: boolean;
  licenseName: string;
  usageCount: number;
  status: 'approved' | 'pending' | 'rejected';
  buildProject: (ownerId: string) => ProjectData;
}
