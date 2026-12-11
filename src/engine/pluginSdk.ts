export type PluginPermission =
  | 'effects:register'
  | 'transitions:register'
  | 'text:register'
  | 'audio:analyze'
  | 'timeline:read'
  | 'export:presets';

export interface PluginConfigField {
  key: string;
  label: string;
  type: 'slider' | 'toggle' | 'select' | 'color';
  min?: number;
  max?: number;
  defaultValue: number | boolean | string;
  options?: string[];
}

export interface CapCutPlusPluginManifest {
  id: string;
  name: string;
  version: string;
  minStudioVersion: string;
  author: string;
  category: string;
  description: string;
  permissions: PluginPermission[];
  license: string;
  isFree: boolean;
  configSchema: PluginConfigField[];
  effectContribution?: {
    presetId: string;
    name: string;
    params: Record<string, number | string>;
  };
}

export interface InstalledPluginState {
  manifest: CapCutPlusPluginManifest;
  enabled: boolean;
  config: Record<string, number | boolean | string>;
  installedAt: number;
}

export const STUDIO_SDK_VERSION = '2.4.0';

export function validatePluginManifest(
  manifest: CapCutPlusPluginManifest
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!manifest.id || !/^[a-z0-9._-]+$/i.test(manifest.id)) {
    errors.push('Invalid plugin ID (alphanumeric, dots, underscores, hyphens only).');
  }
  if (!manifest.name || manifest.name.trim().length < 2) {
    errors.push('Plugin name must be at least 2 characters.');
  }
  if (!/^\d+\.\d+\.\d+$/.test(manifest.version)) {
    errors.push('Version must follow semantic versioning (e.g. 1.0.0).');
  }
  const major = Number(manifest.minStudioVersion.split('.')[0]);
  const currentMajor = Number(STUDIO_SDK_VERSION.split('.')[0]);
  if (Number.isNaN(major) || major > currentMajor) {
    errors.push(`Requires CapCutPlus SDK v${manifest.minStudioVersion} (current v${STUDIO_SDK_VERSION}).`);
  }
  const allowed: PluginPermission[] = [
    'effects:register',
    'transitions:register',
    'text:register',
    'audio:analyze',
    'timeline:read',
    'export:presets',
  ];
  for (const p of manifest.permissions) {
    if (!allowed.includes(p)) {
      errors.push(`Unsupported permission requested: ${p}`);
    }
  }
  return { valid: errors.length === 0, errors };
}

export const EXAMPLE_PLUGINS: CapCutPlusPluginManifest[] = [
  {
    id: 'com.capcutplus.cinehalide',
    name: 'CineHalide 2383 Print',
    version: '1.2.0',
    minStudioVersion: '2.0.0',
    author: 'Studio Optics Lab',
    category: 'Video Effects',
    description: 'Emulates classic 2383 cinema print curve with warm highlight rolloff and tight shadow density.',
    permissions: ['effects:register'],
    license: 'MIT Open Plugin License',
    isFree: true,
    configSchema: [
      { key: 'warmth', label: 'Print Warmth', type: 'slider', min: 0, max: 100, defaultValue: 65 },
      { key: 'grain', label: 'Halide Grain', type: 'toggle', defaultValue: true },
    ],
    effectContribution: {
      presetId: 'plug_cinehalide_2383',
      name: 'Plugin: CineHalide 2383',
      params: { contrast: 26, temperature: 18, shadowsTint: '#0f172a', highlightsTint: '#f59e0b', tintStrength: 0.22, grain: 0.22 },
    },
  },
  {
    id: 'com.capcutplus.vhspro',
    name: 'VHS Tracking Deck',
    version: '1.0.4',
    minStudioVersion: '2.0.0',
    author: 'RetroWave Audio/Video',
    category: 'Video Effects',
    description: 'Adds analog magnetic head-switch jitter, scanline phosphor mask, and chroma drift.',
    permissions: ['effects:register'],
    license: 'Apache-2.0',
    isFree: true,
    configSchema: [
      { key: 'tracking', label: 'Tracking Drift', type: 'slider', min: 0, max: 100, defaultValue: 50 },
    ],
    effectContribution: {
      presetId: 'plug_vhs_deck',
      name: 'Plugin: VHS Deck',
      params: { scanlines: 0.52, chromaticOffset: 7, glitchAmount: 0.35, grain: 0.3 },
    },
  },
  {
    id: 'com.capcutplus.broadcasteq',
    name: 'Broadcast Voice Strip',
    version: '2.1.0',
    minStudioVersion: '2.0.0',
    author: 'Clarity DSP',
    category: 'Audio Tools',
    description: 'One-click podcast vocal presence curve with de-rumble high-pass and gentle leveling.',
    permissions: ['audio:analyze'],
    license: 'MIT Open Plugin License',
    isFree: true,
    configSchema: [
      { key: 'presence', label: 'Vocal Presence', type: 'slider', min: 0, max: 12, defaultValue: 4 },
    ],
  },
  {
    id: 'com.capcutplus.kinetictype',
    name: 'Kinetic Lower-Thirds Pack',
    version: '1.1.0',
    minStudioVersion: '2.0.0',
    author: 'TypeCraft',
    category: 'Text & Typography',
    description: 'Broadcast-ready animated title callouts and clean documentary lower-third presets.',
    permissions: ['text:register'],
    license: 'MIT Open Plugin License',
    isFree: true,
    configSchema: [
      { key: 'accent', label: 'Accent Color', type: 'color', defaultValue: '#06B6D4' },
    ],
  },
  {
    id: 'com.capcutplus.prismwipe',
    name: 'Prism Optical Wipe',
    version: '1.0.2',
    minStudioVersion: '2.0.0',
    author: 'OpticFX',
    category: 'Transitions',
    description: 'Directional spectral glass wipe transition for high-tempo reels.',
    permissions: ['transitions:register'],
    license: 'MIT Open Plugin License',
    isFree: true,
    configSchema: [
      { key: 'dispersion', label: 'Dispersion', type: 'slider', min: 0, max: 100, defaultValue: 75 },
    ],
  },
  {
    id: 'com.capcutplus.captionpolish',
    name: 'Smart Caption Formatter',
    version: '1.0.0',
    minStudioVersion: '2.0.0',
    author: 'CapCutPlus Labs',
    category: 'AI Tools',
    description: 'Formats recognized transcript cues into balanced 2-line social captions.',
    permissions: ['text:register', 'timeline:read'],
    license: 'MIT Open Plugin License',
    isFree: true,
    configSchema: [
      { key: 'maxChars', label: 'Max Line Length', type: 'slider', min: 20, max: 64, defaultValue: 38 },
    ],
  },
  {
    id: 'com.capcutplus.clarityraw',
    name: 'Clarity Micro-Contrast',
    version: '1.3.0',
    minStudioVersion: '2.0.0',
    author: 'PixelForge',
    category: 'Photo Editing',
    description: 'Boosts midtone texture separation without clipping skin highlights.',
    permissions: ['effects:register'],
    license: 'Apache-2.0',
    isFree: true,
    configSchema: [
      { key: 'clarity', label: 'Clarity Strength', type: 'slider', min: 0, max: 100, defaultValue: 60 },
    ],
    effectContribution: {
      presetId: 'plug_clarity_raw',
      name: 'Plugin: Clarity Raw',
      params: { sharpen: 0.72, contrast: 22, saturation: 8 },
    },
  },
  {
    id: 'com.capcutplus.3dchrome',
    name: '3D Anodized Chrome Kit',
    version: '1.0.1',
    minStudioVersion: '2.0.0',
    author: 'Spatial Motion Works',
    category: '3D Tools',
    description: 'Adds studio chrome and gold metallic bevel presets for 3D title extrusion.',
    permissions: ['timeline:read'],
    license: 'MIT Open Plugin License',
    isFree: true,
    configSchema: [
      { key: 'metalness', label: 'Reflectivity', type: 'slider', min: 50, max: 100, defaultValue: 95 },
    ],
  },
  {
    id: 'com.capcutplus.socialexport',
    name: 'Social Delivery Presets',
    version: '1.0.0',
    minStudioVersion: '2.0.0',
    author: 'DeliveryFlow',
    category: 'Export Tools',
    description: 'One-click bitrate and aspect presets tuned for YouTube, Reels, and TikTok.',
    permissions: ['export:presets'],
    license: 'MIT Open Plugin License',
    isFree: true,
    configSchema: [
      { key: 'platform', label: 'Target Platform', type: 'select', options: ['YouTube 4K', 'Reels 1080p', 'Shorts 60fps'], defaultValue: 'Reels 1080p' },
    ],
  },
  {
    id: 'com.capcutplus.beatmarker',
    name: 'Timeline Beat Snapper',
    version: '1.1.0',
    minStudioVersion: '2.0.0',
    author: 'CutFlow Tools',
    category: 'Workflow Automation',
    description: 'Reads audio onset beats to align timeline cuts with musical transients.',
    permissions: ['audio:analyze', 'timeline:read'],
    license: 'MIT Open Plugin License',
    isFree: true,
    configSchema: [
      { key: 'sensitivity', label: 'Beat Sensitivity', type: 'slider', min: 10, max: 100, defaultValue: 65 },
    ],
  },
];
