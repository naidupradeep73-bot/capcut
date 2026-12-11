import { evaluateKeyframes } from './keyframes';
import type { AudioEffectsConfig, MediaAssetItem, TimelineClip, Track } from './types';

/**
 * Computes real normalized amplitude peaks [0..1] directly from decoded PCM samples.
 */
export function extractWaveformPeaks(channelData: Float32Array, buckets = 160): number[] {
  if (!channelData || channelData.length === 0 || buckets <= 0) return [];
  const blockSize = Math.max(1, Math.floor(channelData.length / buckets));
  const peaks: number[] = [];
  for (let i = 0; i < buckets; i++) {
    const start = i * blockSize;
    const end = Math.min(channelData.length, start + blockSize);
    let maxVal = 0;
    for (let j = start; j < end; j++) {
      const abs = Math.abs(channelData[j]);
      if (abs > maxVal) maxVal = abs;
    }
    peaks.push(Number(Math.min(1, maxVal).toFixed(3)));
  }
  return peaks;
}

/**
 * Detects silent segments directly from decoded audio samples below an RMS threshold.
 */
export function detectSilenceRegions(
  channelData: Float32Array,
  sampleRate: number,
  thresholdLinear = 0.015,
  minSilenceSec = 0.6
): Array<{ start: number; end: number }> {
  if (!channelData.length || sampleRate <= 0) return [];
  const windowSamples = Math.max(1, Math.floor(sampleRate * 0.05));
  const regions: Array<{ start: number; end: number }> = [];
  let silenceStart: number | null = null;

  for (let i = 0; i < channelData.length; i += windowSamples) {
    const end = Math.min(channelData.length, i + windowSamples);
    let sumSq = 0;
    for (let j = i; j < end; j++) {
      sumSq += channelData[j] * channelData[j];
    }
    const rms = Math.sqrt(sumSq / Math.max(1, end - i));
    const timeSec = i / sampleRate;
    if (rms < thresholdLinear) {
      if (silenceStart === null) silenceStart = timeSec;
    } else if (silenceStart !== null) {
      if (timeSec - silenceStart >= minSilenceSec) {
        regions.push({ start: Number(silenceStart.toFixed(2)), end: Number(timeSec.toFixed(2)) });
      }
      silenceStart = null;
    }
  }
  const totalSec = channelData.length / sampleRate;
  if (silenceStart !== null && totalSec - silenceStart >= minSilenceSec) {
    regions.push({ start: Number(silenceStart.toFixed(2)), end: Number(totalSec.toFixed(2)) });
  }
  return regions;
}

/**
 * Energy-flux onset detector for real beat timestamps in seconds.
 */
export function detectBeats(channelData: Float32Array, sampleRate: number, minGapSec = 0.28): number[] {
  if (!channelData.length || sampleRate <= 0) return [];
  const hop = Math.max(1, Math.floor(sampleRate * 0.02));
  const energies: number[] = [];
  for (let i = 0; i < channelData.length; i += hop) {
    const end = Math.min(channelData.length, i + hop);
    let sum = 0;
    for (let j = i; j < end; j++) sum += channelData[j] * channelData[j];
    energies.push(sum / Math.max(1, end - i));
  }

  const beats: number[] = [];
  const historyWin = 20;
  let lastBeat = -minGapSec;

  for (let i = historyWin; i < energies.length; i++) {
    let avg = 0;
    for (let k = i - historyWin; k < i; k++) avg += energies[k];
    avg /= historyWin;
    const t = (i * hop) / sampleRate;
    if (energies[i] > Math.max(0.002, avg * 1.65) && t - lastBeat >= minGapSec) {
      beats.push(Number(t.toFixed(2)));
      lastBeat = t;
    }
  }
  return beats;
}

/**
 * Encodes an AudioBuffer into a standard PCM 16-bit RIFF WAV Blob.
 */
export function encodeWavBuffer(audioBuffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, audioBuffer.numberOfChannels);
  const sampleRate = audioBuffer.sampleRate;
  const length = audioBuffer.length * numChannels * 2;
  const buffer = new ArrayBuffer(44 + length);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + length, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * 2, true);
  view.setUint16(32, numChannels * 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, length, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    channels.push(audioBuffer.getChannelData(c));
  }

  let offset = 44;
  for (let i = 0; i < audioBuffer.length; i++) {
    for (let c = 0; c < numChannels; c++) {
      const sample = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

export async function decodeAudioFromUrl(url: string): Promise<AudioBuffer> {
  const res = await fetch(url);
  const arr = await res.arrayBuffer();
  const ctx = new AudioContext();
  try {
    return await ctx.decodeAudioData(arr);
  } finally {
    await ctx.close();
  }
}

export function defaultAudioEffects(): AudioEffectsConfig {
  return {
    eqLow: 0,
    eqMid: 0,
    eqHigh: 0,
    compressor: 0,
    reverb: 0,
    echoDelay: 0,
    highPassHz: 20,
    lowPassHz: 20000,
    noiseGate: 0,
    normalize: false,
    voiceEnhance: false,
    ducking: false,
  };
}

/**
 * Renders the complete multitrack audio mix (video clips + audio tracks + volume keyframes + fades + EQ + reverb + echo)
 * using OfflineAudioContext so exported videos and WAV exports contain the exact edited mix.
 */
export async function renderProjectAudioMix(
  clips: TimelineClip[],
  tracks: Track[],
  mediaMap: Map<string, MediaAssetItem>,
  durationSec: number,
  sampleRate = 48000,
  channels: 'stereo' | 'mono' = 'stereo'
): Promise<AudioBuffer | null> {
  const channelCount = channels === 'mono' ? 1 : 2;
  const totalSamples = Math.max(1, Math.ceil(durationSec * sampleRate));
  const offline = new OfflineAudioContext(channelCount, totalSamples, sampleRate);

  const trackMap = new Map(tracks.map((t) => [t.id, t]));
  const decodedCache = new Map<string, AudioBuffer>();

  let scheduledAny = false;

  for (const clip of clips) {
    const track = trackMap.get(clip.trackId);
    if (!track || track.muted || !track.visible || clip.muted || clip.volume <= 0.001) continue;
    if (clip.type !== 'audio' && clip.type !== 'video') continue;

    const asset = mediaMap.get(clip.mediaId);
    if (!asset?.url) continue;

    let buf = decodedCache.get(asset.id);
    if (!buf) {
      try {
        const res = await fetch(asset.url);
        const raw = await res.arrayBuffer();
        buf = await offline.decodeAudioData(raw);
        decodedCache.set(asset.id, buf);
      } catch {
        continue;
      }
    }

    const src = offline.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = Math.max(0.25, Math.min(4, clip.speed));

    const fx = clip.audioEffects || defaultAudioEffects();
    let tail: AudioNode = src;

    // High-pass / Low-pass filters
    if (fx.highPassHz > 25 || fx.voiceEnhance) {
      const hp = offline.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = fx.voiceEnhance ? Math.max(90, fx.highPassHz) : fx.highPassHz;
      tail.connect(hp);
      tail = hp;
    }
    if (fx.lowPassHz < 19500) {
      const lp = offline.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = fx.lowPassHz;
      tail.connect(lp);
      tail = lp;
    }

    // 3-band Equalizer
    if (fx.eqLow !== 0 || fx.eqMid !== 0 || fx.eqHigh !== 0 || fx.voiceEnhance) {
      const low = offline.createBiquadFilter();
      low.type = 'lowshelf';
      low.frequency.value = 180;
      low.gain.value = fx.eqLow;

      const mid = offline.createBiquadFilter();
      mid.type = 'peaking';
      mid.frequency.value = 1800;
      mid.gain.value = fx.voiceEnhance ? fx.eqMid + 3 : fx.eqMid;

      const high = offline.createBiquadFilter();
      high.type = 'highshelf';
      high.frequency.value = 6000;
      high.gain.value = fx.voiceEnhance ? fx.eqHigh + 2 : fx.eqHigh;

      tail.connect(low);
      low.connect(mid);
      mid.connect(high);
      tail = high;
    }

    // Dynamics compressor
    if (fx.compressor > 5 || fx.normalize || fx.voiceEnhance) {
      const comp = offline.createDynamicsCompressor();
      const amount = fx.voiceEnhance ? Math.max(50, fx.compressor) : fx.compressor;
      comp.threshold.value = -12 - (amount / 100) * 24;
      comp.ratio.value = 2 + (amount / 100) * 10;
      tail.connect(comp);
      tail = comp;
    }

    // Gain + Fades + Volume Keyframes
    const gainNode = offline.createGain();
    const steps = Math.max(8, Math.ceil(clip.duration * 10));
    for (let i = 0; i <= steps; i++) {
      const rel = (i / steps) * clip.duration;
      const absT = clip.startTime + rel;
      let vol = evaluateKeyframes(clip.keyframes, 'volume', rel, clip.volume);
      if (clip.fadeIn > 0 && rel < clip.fadeIn) {
        vol *= rel / clip.fadeIn;
      }
      if (clip.fadeOut > 0 && rel > clip.duration - clip.fadeOut) {
        vol *= Math.max(0, (clip.duration - rel) / clip.fadeOut);
      }
      if (i === 0) gainNode.gain.setValueAtTime(Math.max(0, vol), absT);
      else gainNode.gain.linearRampToValueAtTime(Math.max(0, vol), absT);
    }

    tail.connect(gainNode);
    tail = gainNode;

    // Stereo Pan
    if (channelCount === 2 && Math.abs(clip.pan) > 0.01) {
      const panner = offline.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, clip.pan));
      tail.connect(panner);
      tail = panner;
    }

    // Echo Delay send
    if (fx.echoDelay > 5) {
      const delay = offline.createDelay(1.0);
      delay.delayTime.value = 0.28;
      const fb = offline.createGain();
      fb.gain.value = Math.min(0.65, (fx.echoDelay / 100) * 0.55);
      const wet = offline.createGain();
      wet.gain.value = (fx.echoDelay / 100) * 0.45;
      tail.connect(delay);
      delay.connect(fb);
      fb.connect(delay);
      delay.connect(wet);
      wet.connect(offline.destination);
    }

    // Reverb send (procedural impulse)
    if (fx.reverb > 5) {
      const conv = offline.createConvolver();
      const irLen = Math.floor(sampleRate * 1.4);
      const ir = offline.createBuffer(channelCount, irLen, sampleRate);
      for (let c = 0; c < channelCount; c++) {
        const d = ir.getChannelData(c);
        for (let n = 0; n < irLen; n++) {
          d[n] = (Math.random() * 2 - 1) * Math.pow(1 - n / irLen, 2.8);
        }
      }
      conv.buffer = ir;
      const wet = offline.createGain();
      wet.gain.value = (fx.reverb / 100) * 0.5;
      tail.connect(conv);
      conv.connect(wet);
      wet.connect(offline.destination);
    }

    tail.connect(offline.destination);

    const maxPlayable = Math.max(0.05, Math.min(clip.duration, (buf.duration - clip.sourceStart) / clip.speed));
    src.start(clip.startTime, Math.min(clip.sourceStart, Math.max(0, buf.duration - 0.05)), maxPlayable);
    scheduledAny = true;
  }

  if (!scheduledAny) return null;
  return await offline.startRendering();
}
