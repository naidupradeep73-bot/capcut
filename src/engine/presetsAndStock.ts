import { createDefaultProject, makeId } from './timelineEngine';
import type { MediaAssetItem, ProjectData, TemplatePreset } from './types';

/**
 * Generates a real deterministic WAV Blob URL for royalty-free procedural audio tracks/SFX
 * so music and sound effects preview, generate real PCM waveforms, and mix into exported MP4s offline!
 */
export function synthesizeProceduralAudioUrl(
  kind: 'cinematic' | 'ambient' | 'electronic' | 'whoosh' | 'impact' | 'chime',
  durationSec = 8
): { url: string; peaks: number[]; duration: number } {
  const sampleRate = 22050;
  const totalSamples = Math.floor(sampleRate * durationSec);
  const pcm = new Float32Array(totalSamples);
  const peaks: number[] = [];

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    let sample = 0;
    if (kind === 'cinematic') {
      const env = Math.min(1, t / 0.8) * Math.min(1, (durationSec - t) / 1.0);
      sample =
        (Math.sin(2 * Math.PI * 110 * t) * 0.35 +
          Math.sin(2 * Math.PI * 164.81 * t) * 0.25 +
          Math.sin(2 * Math.PI * 220 * t) * 0.2) *
        (0.75 + 0.25 * Math.sin(2 * Math.PI * 0.5 * t)) *
        env;
    } else if (kind === 'ambient') {
      const env = Math.min(1, t / 1.2) * Math.min(1, (durationSec - t) / 1.2);
      sample =
        (Math.sin(2 * Math.PI * 196 * t) * 0.3 +
          Math.sin(2 * Math.PI * 293.66 * t) * 0.22 +
          Math.sin(2 * Math.PI * 392 * t) * 0.14) *
        env;
    } else if (kind === 'electronic') {
      const beat = (t * 2) % 1;
      const kick = Math.exp(-beat * 14) * Math.sin(2 * Math.PI * (55 + 90 * Math.exp(-beat * 20)) * t);
      const arpFreq = [220, 261.6, 329.6, 392][Math.floor(t * 4) % 4];
      const arp = Math.sin(2 * Math.PI * arpFreq * t) * 0.22 * Math.exp(-((t * 4) % 1) * 4);
      sample = kick * 0.45 + arp;
    } else if (kind === 'whoosh') {
      const env = Math.sin((t / durationSec) * Math.PI);
      const noise = (Math.sin(i * 12.9898) * 43758.5453) % 1;
      sample = (noise * 2 - 1) * env * 0.45;
    } else if (kind === 'impact') {
      const env = Math.exp(-t * 3.5);
      sample = Math.sin(2 * Math.PI * (72 * Math.exp(-t * 1.5)) * t) * env * 0.8;
    } else {
      const env = Math.exp(-t * 2.5);
      sample = (Math.sin(2 * Math.PI * 523.25 * t) + 0.5 * Math.sin(2 * Math.PI * 783.99 * t)) * env * 0.4;
    }
    pcm[i] = Math.max(-0.95, Math.min(0.95, sample));
  }

  const bucketCount = 96;
  const block = Math.max(1, Math.floor(totalSamples / bucketCount));
  for (let b = 0; b < bucketCount; b++) {
    let maxV = 0;
    for (let j = b * block; j < Math.min(totalSamples, (b + 1) * block); j++) {
      const v = Math.abs(pcm[j]);
      if (v > maxV) maxV = v;
    }
    peaks.push(Number(maxV.toFixed(3)));
  }

  // Encode WAV
  const dataLen = totalSamples * 2;
  const buffer = new ArrayBuffer(44 + dataLen);
  const view = new DataView(buffer);
  const writeStr = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(o + i, s.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataLen, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataLen, true);
  let off = 44;
  for (let i = 0; i < totalSamples; i++) {
    view.setInt16(off, pcm[i] < 0 ? pcm[i] * 0x8000 : pcm[i] * 0x7fff, true);
    off += 2;
  }
  const blob = new Blob([buffer], { type: 'audio/wav' });
  const url = typeof URL !== 'undefined' ? URL.createObjectURL(blob) : '';
  return { url, peaks, duration: durationSec };
}

export function getBundledSeedMedia(): MediaAssetItem[] {
  const cinAudio = synthesizeProceduralAudioUrl('cinematic', 10);
  const ambAudio = synthesizeProceduralAudioUrl('ambient', 8);
  const elecAudio = synthesizeProceduralAudioUrl('electronic', 8);
  const whooshAudio = synthesizeProceduralAudioUrl('whoosh', 1.5);
  const impactAudio = synthesizeProceduralAudioUrl('impact', 2.0);

  return [
    {
      id: 'sample_alpine_sunrise',
      name: 'Alpine Sunrise Ridge.jpg',
      mediaType: 'image',
      mimeType: 'image/jpeg',
      fileSize: 420_000,
      duration: 5,
      width: 1920,
      height: 1080,
      url: '/src/assets/images/hero_capcutplus_studio_1796959040937.jpg',
      thumbnailUrl: '/src/assets/images/hero_capcutplus_studio_1796959040937.jpg',
      folder: 'Stock Photos',
      isFavorite: true,
      source: 'stock',
      licenseInfo: 'CC0 Royalty-Free Studio Asset · Commercial Use Permitted',
    },
    {
      id: 'sample_coastal_cove',
      name: 'Mediterranean Coastline.jpg',
      mediaType: 'image',
      mimeType: 'image/jpeg',
      fileSize: 390_000,
      duration: 5,
      width: 1920,
      height: 1080,
      url: '/src/assets/images/template_coastal_travel_1796959040011.jpg',
      thumbnailUrl: '/src/assets/images/template_coastal_travel_1796959040011.jpg',
      folder: 'Stock Photos',
      isFavorite: false,
      source: 'stock',
      licenseInfo: 'CC0 Royalty-Free Studio Asset · Commercial Use Permitted',
    },
    {
      id: 'sample_urban_rain',
      name: 'Tokyo Rain Dusk.jpg',
      mediaType: 'image',
      mimeType: 'image/jpeg',
      fileSize: 410_000,
      duration: 5,
      width: 1920,
      height: 1080,
      url: '/src/assets/images/template_urban_reel_1796959040287.jpg',
      thumbnailUrl: '/src/assets/images/template_urban_reel_1796959040287.jpg',
      folder: 'Stock Photos',
      isFavorite: true,
      source: 'stock',
      licenseInfo: 'CC0 Royalty-Free Studio Asset · Commercial Use Permitted',
    },
    {
      id: 'sample_cinema_lens',
      name: 'Studio Prime Lens.jpg',
      mediaType: 'image',
      mimeType: 'image/jpeg',
      fileSize: 310_000,
      duration: 4,
      width: 1600,
      height: 1200,
      url: '/src/assets/images/template_studio_product_1796959039726.jpg',
      thumbnailUrl: '/src/assets/images/template_studio_product_1796959039726.jpg',
      folder: 'Product Assets',
      isFavorite: false,
      source: 'stock',
      licenseInfo: 'CC0 Royalty-Free Studio Asset · Commercial Use Permitted',
    },
    {
      id: 'audio_cinematic_pad',
      name: 'Horizon Cinematic Score.wav',
      mediaType: 'audio',
      mimeType: 'audio/wav',
      fileSize: 441_000,
      duration: cinAudio.duration,
      url: cinAudio.url,
      waveformPeaks: cinAudio.peaks,
      folder: 'Music',
      isFavorite: true,
      source: 'stock',
      licenseInfo: 'CapCutPlus Procedural Royalty-Free Audio · No Attribution Required',
    },
    {
      id: 'audio_ambient_sky',
      name: 'Ambient Travel Drift.wav',
      mediaType: 'audio',
      mimeType: 'audio/wav',
      fileSize: 352_800,
      duration: ambAudio.duration,
      url: ambAudio.url,
      waveformPeaks: ambAudio.peaks,
      folder: 'Music',
      isFavorite: false,
      source: 'stock',
      licenseInfo: 'CapCutPlus Procedural Royalty-Free Audio · No Attribution Required',
    },
    {
      id: 'audio_electronic_pulse',
      name: 'Electro Reel Beat 120BPM.wav',
      mediaType: 'audio',
      mimeType: 'audio/wav',
      fileSize: 352_800,
      duration: elecAudio.duration,
      url: elecAudio.url,
      waveformPeaks: elecAudio.peaks,
      folder: 'Music',
      isFavorite: false,
      source: 'stock',
      licenseInfo: 'CapCutPlus Procedural Royalty-Free Audio · No Attribution Required',
    },
    {
      id: 'sfx_whoosh_cut',
      name: 'Transition Whoosh.wav',
      mediaType: 'audio',
      mimeType: 'audio/wav',
      fileSize: 66_150,
      duration: whooshAudio.duration,
      url: whooshAudio.url,
      waveformPeaks: whooshAudio.peaks,
      folder: 'Sound Effects',
      isFavorite: false,
      source: 'stock',
      licenseInfo: 'CapCutPlus Procedural Royalty-Free SFX',
    },
    {
      id: 'sfx_sub_impact',
      name: 'Cinematic Sub Impact.wav',
      mediaType: 'audio',
      mimeType: 'audio/wav',
      fileSize: 88_200,
      duration: impactAudio.duration,
      url: impactAudio.url,
      waveformPeaks: impactAudio.peaks,
      folder: 'Sound Effects',
      isFavorite: false,
      source: 'stock',
      licenseInfo: 'CapCutPlus Procedural Royalty-Free SFX',
    },
  ];
}

export const MARKETPLACE_TEMPLATES: TemplatePreset[] = [
  {
    id: 'tpl_cinematic_travel',
    title: 'Cinematic Travel Montage',
    description: 'Anamorphic Teal & Orange look with cross dissolves, Ken Burns scale keyframes, and rising title.',
    category: 'Travel Videos',
    aspectRatio: '16:9',
    duration: 10,
    thumbnailUrl: '/src/assets/images/hero_capcutplus_studio_1796959040937.jpg',
    creatorName: 'CapCutPlus Originals',
    isFree: true,
    licenseName: 'Commercial Free · Studio Template License',
    usageCount: 4820,
    status: 'approved',
    buildProject: (ownerId: string): ProjectData => {
      const p = createDefaultProject(ownerId, 'Travel Montage', '16:9');
      p.clips.push({
        id: makeId('clip'),
        trackId: 'trk_a1',
        mediaId: 'audio_cinematic_pad',
        name: 'Horizon Cinematic Score',
        type: 'audio',
        startTime: 0,
        duration: 10,
        sourceStart: 0,
        sourceDuration: 10,
        speed: 1,
        reversed: false,
        freezeFrame: false,
        volume: 0.75,
        pan: 0,
        fadeIn: 0.8,
        fadeOut: 1.2,
        muted: false,
        transform: {
          x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0, flipH: false, flipV: false, opacity: 1,
          cropTop: 0, cropRight: 0, cropBottom: 0, cropLeft: 0,
        },
        effects: [],
        keyframes: [],
      });
      return p;
    },
  },
  {
    id: 'tpl_urban_reels',
    title: 'Night Street Shorts / Reels',
    description: '9:16 vertical reel with Cyberpunk glow, Glitch Cut transition, and bold social captions.',
    category: 'Instagram Reels',
    aspectRatio: '9:16',
    duration: 8,
    thumbnailUrl: '/src/assets/images/template_urban_reel_1796959040287.jpg',
    creatorName: 'Kaito Visuals',
    isFree: true,
    licenseName: 'Commercial Free · Attribution Optional',
    usageCount: 3910,
    status: 'approved',
    buildProject: (ownerId: string): ProjectData => {
      const p = createDefaultProject(ownerId, 'Night Street Reel', '9:16');
      p.thumbnailUrl = '/src/assets/images/template_urban_reel_1796959040287.jpg';
      p.clips[0].mediaId = 'sample_urban_rain';
      p.clips[0].name = 'Tokyo Rain Dusk';
      p.clips[0].duration = 4;
      p.clips[0].effects = [{ id: makeId('fx'), presetId: 'neo_cyberpunk', name: 'Cyberpunk', intensity: 65, enabled: true }];
      p.clips[1].startTime = 4;
      p.clips[1].duration = 4;
      p.clips[1].transitionIn = { id: makeId('tr'), presetId: 'tr_glitch_cut', name: 'Digital Glitch', duration: 0.5, direction: 'left', intensity: 90 };
      p.textLayers[0].text = 'AFTER MIDNIGHT';
      p.textLayers[0].animationId = 'ta_pop_up';
      p.duration = 8;
      return p;
    },
  },
  {
    id: 'tpl_product_launch',
    title: 'Minimal Product Showcase',
    description: 'Clean studio commercial layout with 3D chrome title and smooth focus rack transition.',
    category: 'Product Advertisements',
    aspectRatio: '4:5',
    duration: 6,
    thumbnailUrl: '/src/assets/images/template_studio_product_1796959039726.jpg',
    creatorName: 'Atelier Motion',
    isFree: true,
    licenseName: 'Commercial Free · Studio Template License',
    usageCount: 2140,
    status: 'approved',
    buildProject: (ownerId: string): ProjectData => {
      const p = createDefaultProject(ownerId, 'Product Launch 4:5', '4:5');
      p.thumbnailUrl = '/src/assets/images/template_studio_product_1796959039726.jpg';
      p.clips[0].mediaId = 'sample_cinema_lens';
      p.clips[0].name = 'Studio Prime Lens';
      p.clips[0].duration = 6;
      p.clips[0].effects = [{ id: makeId('fx'), presetId: 'pro_clean_white', name: 'Clean Commercial', intensity: 70, enabled: true }];
      p.clips.splice(1, 1);
      p.scene3d.enabled = true;
      p.scene3d.objects[0].text = 'PRIME 50MM';
      p.textLayers[0].text = 'PRECISION OPTICS';
      p.duration = 6;
      return p;
    },
  },
  {
    id: 'tpl_coastal_vlog',
    title: 'Golden Coast Vlog Intro',
    description: 'Sunlit Golden Hour color grade with ambient score and karaoke-ready intro titles.',
    category: 'YouTube Videos',
    aspectRatio: '16:9',
    duration: 10,
    thumbnailUrl: '/src/assets/images/template_coastal_travel_1796959040011.jpg',
    creatorName: 'Maya Lin',
    isFree: true,
    licenseName: 'CC-BY 4.0 · Attribution Requested',
    usageCount: 1680,
    status: 'approved',
    buildProject: (ownerId: string): ProjectData => {
      const p = createDefaultProject(ownerId, 'Golden Coast Vlog', '16:9');
      p.thumbnailUrl = '/src/assets/images/template_coastal_travel_1796959040011.jpg';
      p.clips[0].mediaId = 'sample_coastal_cove';
      p.clips[0].name = 'Mediterranean Coastline';
      p.clips[0].effects = [{ id: makeId('fx'), presetId: 'col_golden_hour', name: 'Golden Hour', intensity: 75, enabled: true }];
      p.textLayers[0].text = 'SUMMER DISPATCH';
      p.textLayers[0].animationId = 'ta_word_by_word';
      return p;
    },
  },
];
