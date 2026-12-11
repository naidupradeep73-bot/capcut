import { Muxer as Mp4Muxer, ArrayBufferTarget as Mp4ArrayBufferTarget } from 'mp4-muxer';
import { Muxer as WebmMuxer, ArrayBufferTarget as WebmArrayBufferTarget } from 'webm-muxer';
import { renderProjectAudioMix } from './audioEngine';
import { EFFECTS_CATALOG } from './effectsCatalog';
import { evaluateKeyframes } from './keyframes';
import { TEXT_ANIMATIONS_CATALOG } from './textAnimationsCatalog';
import { TRANSITIONS_CATALOG } from './transitionsCatalog';
import type {
  EffectInstance,
  EffectParams,
  ExportSettings,
  MediaAssetItem,
  ProjectData,
  TextLayer,
  TimelineClip,
  Track,
} from './types';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [0, 0, 0];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function mergeEffectParams(
  effects: EffectInstance[],
  extraParams?: Partial<EffectParams>
): EffectParams {
  const merged: EffectParams = { ...(extraParams || {}) };
  for (const fx of effects) {
    if (!fx.enabled || fx.intensity <= 0) continue;
    const preset = EFFECTS_CATALOG.find((p) => p.id === fx.presetId);
    if (!preset) continue;
    const w = fx.intensity / 100;
    const p = preset.params;
    if (p.brightness) merged.brightness = (merged.brightness || 0) + p.brightness * w;
    if (p.contrast) merged.contrast = (merged.contrast || 0) + p.contrast * w;
    if (p.saturation) merged.saturation = (merged.saturation || 0) + p.saturation * w;
    if (p.hue) merged.hue = (merged.hue || 0) + p.hue * w;
    if (p.sepia) merged.sepia = Math.min(100, (merged.sepia || 0) + p.sepia * w);
    if (p.temperature) merged.temperature = (merged.temperature || 0) + p.temperature * w;
    if (p.vignette) merged.vignette = Math.min(1, (merged.vignette || 0) + p.vignette * w);
    if (p.grain) merged.grain = Math.min(1, (merged.grain || 0) + p.grain * w);
    if (p.blur) merged.blur = (merged.blur || 0) + p.blur * w;
    if (p.motionBlur) merged.motionBlur = Math.min(1, (merged.motionBlur || 0) + p.motionBlur * w);
    if (p.radialBlur) merged.radialBlur = Math.min(1, (merged.radialBlur || 0) + p.radialBlur * w);
    if (p.sharpen) merged.sharpen = Math.min(1, (merged.sharpen || 0) + p.sharpen * w);
    if (p.chromaticOffset) merged.chromaticOffset = (merged.chromaticOffset || 0) + p.chromaticOffset * w;
    if (p.glitchAmount) merged.glitchAmount = Math.min(1, (merged.glitchAmount || 0) + p.glitchAmount * w);
    if (p.scanlines) merged.scanlines = Math.min(1, (merged.scanlines || 0) + p.scanlines * w);
    if (p.pixelate) merged.pixelate = Math.max(merged.pixelate || 0, Math.round(p.pixelate * w));
    if (p.posterize && p.posterize > 1) merged.posterize = p.posterize;
    if (p.solarize) merged.solarize = Math.min(1, (merged.solarize || 0) + p.solarize * w);
    if (p.invert) merged.invert = Math.min(1, (merged.invert || 0) + p.invert * w);
    if (p.thermal) merged.thermal = Math.min(1, (merged.thermal || 0) + p.thermal * w);
    if (p.blueprint) merged.blueprint = Math.min(1, (merged.blueprint || 0) + p.blueprint * w);
    if (p.halftone) merged.halftone = Math.min(1, (merged.halftone || 0) + p.halftone * w);
    if (p.edgeDetect) merged.edgeDetect = Math.min(1, (merged.edgeDetect || 0) + p.edgeDetect * w);
    if (p.glow) merged.glow = Math.min(1, (merged.glow || 0) + p.glow * w);
    if (p.letterbox) merged.letterbox = Math.max(merged.letterbox || 0, p.letterbox * w);
    if (p.grayscale) merged.grayscale = Math.min(1, (merged.grayscale || 0) + p.grayscale * w);
    if (p.tintColor && p.tintStrength) {
      merged.tintColor = p.tintColor;
      merged.tintStrength = Math.min(1, (merged.tintStrength || 0) + p.tintStrength * w);
    }
    if (p.shadowsTint && p.tintStrength) {
      merged.shadowsTint = p.shadowsTint;
      merged.tintStrength = Math.min(1, (merged.tintStrength || 0) + p.tintStrength * w);
    }
    if (p.highlightsTint && p.tintStrength) {
      merged.highlightsTint = p.highlightsTint;
      merged.tintStrength = Math.min(1, (merged.tintStrength || 0) + p.tintStrength * w);
    }
  }
  return merged;
}

/**
 * Applies pixel-level and canvas-level effects cleanly so Live Preview and Export Output are identical.
 */
export function applyEffectsToCanvas(
  ctx: CanvasRenderingContext2D,
  sourceCanvas: HTMLCanvasElement,
  params: EffectParams,
  timeSec: number
): void {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  ctx.clearRect(0, 0, w, h);

  // Pixelation pass (downsample -> upsample crisp)
  let drawSrc: HTMLCanvasElement = sourceCanvas;
  if (params.pixelate && params.pixelate >= 2) {
    const step = Math.max(2, Math.round(params.pixelate));
    const tiny = document.createElement('canvas');
    tiny.width = Math.max(16, Math.floor(w / step));
    tiny.height = Math.max(16, Math.floor(h / step));
    const tCtx = tiny.getContext('2d');
    if (tCtx) {
      tCtx.drawImage(sourceCanvas, 0, 0, tiny.width, tiny.height);
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(tiny, 0, 0, w, h);
      ctx.restore();
      drawSrc = ctx.canvas;
    }
  }

  // CSS Filter fast-path for brightness/contrast/sat/hue/sepia/grayscale/invert/blur
  const b = Math.max(0.1, 1 + (params.brightness || 0) / 100);
  const c = Math.max(0.1, 1 + (params.contrast || 0) / 100);
  const s = Math.max(0, 1 + (params.saturation || 0) / 100);
  const hue = params.hue || 0;
  const sep = Math.max(0, Math.min(100, params.sepia || 0));
  const gray = Math.max(0, Math.min(100, (params.grayscale || 0) * 100));
  const inv = Math.max(0, Math.min(100, (params.invert || 0) * 100));
  const blurPx = Math.max(0, params.blur || 0);

  ctx.save();
  ctx.filter = `brightness(${b}) contrast(${c}) saturate(${s}) hue-rotate(${hue}deg) sepia(${sep}%) grayscale(${gray}%) invert(${inv}%) blur(${blurPx}px)`;
  if (drawSrc !== ctx.canvas) {
    ctx.drawImage(drawSrc, 0, 0, w, h);
  } else {
    // Re-filter in place via temp
    const copy = document.createElement('canvas');
    copy.width = w;
    copy.height = h;
    copy.getContext('2d')?.drawImage(ctx.canvas, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(copy, 0, 0, w, h);
  }
  ctx.restore();

  // Motion blur / radial blur multi-pass
  if (params.motionBlur && params.motionBlur > 0.05) {
    ctx.save();
    ctx.globalAlpha = 0.25 * params.motionBlur;
    for (let k = -2; k <= 2; k++) {
      if (k === 0) continue;
      ctx.drawImage(ctx.canvas, k * 6 * params.motionBlur, 0);
    }
    ctx.restore();
  }
  if (params.radialBlur && params.radialBlur > 0.05) {
    ctx.save();
    ctx.globalAlpha = 0.2 * params.radialBlur;
    for (let k = 1; k <= 3; k++) {
      const sc = 1 + k * 0.025 * params.radialBlur;
      const dw = w * sc;
      const dh = h * sc;
      ctx.drawImage(ctx.canvas, (w - dw) / 2, (h - dh) / 2, dw, dh);
    }
    ctx.restore();
  }

  // Pixel manipulation passes (only when needed for high FPS!)
  const needsPixelPass = Boolean(
    (params.temperature && Math.abs(params.temperature) > 1) ||
      (params.chromaticOffset && params.chromaticOffset > 0.5) ||
      (params.posterize && params.posterize >= 2) ||
      (params.solarize && params.solarize > 0.05) ||
      (params.thermal && params.thermal > 0.05) ||
      (params.blueprint && params.blueprint > 0.05) ||
      (params.edgeDetect && params.edgeDetect > 0.05) ||
      (params.halftone && params.halftone > 0.05) ||
      (params.sharpen && params.sharpen > 0.08) ||
      (params.shadowsTint && params.tintStrength) ||
      (params.highlightsTint && params.tintStrength) ||
      (params.grain && params.grain > 0.05)
  );

  if (needsPixelPass) {
    const img = ctx.getImageData(0, 0, w, h);
    const data = img.data;
    const orig = params.chromaticOffset || params.edgeDetect || params.sharpen ? new Uint8ClampedArray(data) : null;
    const chrom = Math.round(params.chromaticOffset || 0);
    const temp = (params.temperature || 0) * 0.55;
    const shRgb = params.shadowsTint ? hexToRgb(params.shadowsTint) : null;
    const hiRgb = params.highlightsTint ? hexToRgb(params.highlightsTint) : null;
    const splitStr = params.tintStrength || 0;
    const grainAmt = (params.grain || 0) * 44;
    const seed = Math.floor(timeSec * 24) * 1337;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        let r = data[idx];
        let g = data[idx + 1];
        let bVal = data[idx + 2];

        // Chromatic RGB split
        if (chrom > 0 && orig) {
          const rx = Math.min(w - 1, Math.max(0, x + chrom));
          const bx = Math.min(w - 1, Math.max(0, x - chrom));
          r = orig[(y * w + rx) * 4];
          bVal = orig[(y * w + bx) * 4 + 2];
        }

        // Edge detect (sketch) / Sharpen
        if (orig && (params.edgeDetect || params.sharpen) && x > 0 && y > 0 && x < w - 1 && y < h - 1) {
          const leftIdx = (y * w + (x - 1)) * 4;
          const upIdx = ((y - 1) * w + x) * 4;
          if (params.edgeDetect && params.edgeDetect > 0.05) {
            const lumC = (orig[idx] + orig[idx + 1] + orig[idx + 2]) / 3;
            const lumL = (orig[leftIdx] + orig[leftIdx + 1] + orig[leftIdx + 2]) / 3;
            const lumU = (orig[upIdx] + orig[upIdx + 1] + orig[upIdx + 2]) / 3;
            const edge = Math.min(255, (Math.abs(lumC - lumL) + Math.abs(lumC - lumU)) * 2.2);
            const sketch = 255 - edge;
            const mix = params.edgeDetect;
            r = r * (1 - mix) + sketch * mix;
            g = g * (1 - mix) + sketch * mix;
            bVal = bVal * (1 - mix) + sketch * mix;
          } else if (params.sharpen && params.sharpen > 0.08) {
            const rightIdx = (y * w + (x + 1)) * 4;
            const downIdx = ((y + 1) * w + x) * 4;
            const sh = params.sharpen * 0.75;
            r = Math.min(255, Math.max(0, r * (1 + 4 * sh) - sh * (orig[leftIdx] + orig[rightIdx] + orig[upIdx] + orig[downIdx])));
            g = Math.min(255, Math.max(0, g * (1 + 4 * sh) - sh * (orig[leftIdx + 1] + orig[rightIdx + 1] + orig[upIdx + 1] + orig[downIdx + 1])));
            bVal = Math.min(255, Math.max(0, bVal * (1 + 4 * sh) - sh * (orig[leftIdx + 2] + orig[rightIdx + 2] + orig[upIdx + 2] + orig[downIdx + 2])));
          }
        }

        // Temperature
        if (temp !== 0) {
          r += temp;
          bVal -= temp;
        }

        // Split toning
        if (splitStr > 0 && (shRgb || hiRgb)) {
          const lum = (0.299 * r + 0.587 * g + 0.114 * bVal) / 255;
          if (shRgb && lum < 0.55) {
            const wSh = (1 - lum / 0.55) * splitStr;
            r = r * (1 - wSh) + shRgb[0] * wSh;
            g = g * (1 - wSh) + shRgb[1] * wSh;
            bVal = bVal * (1 - wSh) + shRgb[2] * wSh;
          }
          if (hiRgb && lum > 0.45) {
            const wHi = ((lum - 0.45) / 0.55) * splitStr;
            r = r * (1 - wHi) + hiRgb[0] * wHi;
            g = g * (1 - wHi) + hiRgb[1] * wHi;
            bVal = bVal * (1 - wHi) + hiRgb[2] * wHi;
          }
        }

        // Posterize
        if (params.posterize && params.posterize >= 2) {
          const step = 255 / (params.posterize - 1);
          r = Math.round(r / step) * step;
          g = Math.round(g / step) * step;
          bVal = Math.round(bVal / step) * step;
        }

        // Solarize
        if (params.solarize && params.solarize > 0.05) {
          const thresh = 128;
          const m = params.solarize;
          if (r > thresh) r = r * (1 - m) + (255 - r) * m;
          if (g > thresh) g = g * (1 - m) + (255 - g) * m;
          if (bVal > thresh) bVal = bVal * (1 - m) + (255 - bVal) * m;
        }

        // Thermal
        if (params.thermal && params.thermal > 0.05) {
          const lum = (0.299 * r + 0.587 * g + 0.114 * bVal) / 255;
          const m = params.thermal;
          const tr = lum < 0.5 ? lum * 2 * 220 : 255;
          const tg = lum < 0.35 ? 30 : (lum - 0.35) * 390;
          const tb = lum < 0.4 ? (1 - lum * 2) * 255 : 20;
          r = r * (1 - m) + tr * m;
          g = g * (1 - m) + tg * m;
          bVal = bVal * (1 - m) + tb * m;
        }

        // Blueprint
        if (params.blueprint && params.blueprint > 0.05) {
          const lum = (0.299 * r + 0.587 * g + 0.114 * bVal) / 255;
          const m = params.blueprint;
          const br = 12 + lum * 170;
          const bg = 46 + lum * 195;
          const bb = 130 + lum * 125;
          r = r * (1 - m) + br * m;
          g = g * (1 - m) + bg * m;
          bVal = bVal * (1 - m) + bb * m;
        }

        // Halftone dot grid
        if (params.halftone && params.halftone > 0.05) {
          const cell = 6;
          const dx = (x % cell) - cell / 2;
          const dy = (y % cell) - cell / 2;
          const dist = Math.sqrt(dx * dx + dy * dy) / (cell * 0.7);
          const lum = (0.299 * r + 0.587 * g + 0.114 * bVal) / 255;
          if (dist > lum * 1.1) {
            const m = params.halftone * 0.75;
            r *= 1 - m;
            g *= 1 - m;
            bVal *= 1 - m;
          }
        }

        // Film grain
        if (grainAmt > 0) {
          const hash = Math.sin(x * 12.9898 + y * 78.233 + seed) * 43758.5453;
          const n = (hash - Math.floor(hash) - 0.5) * grainAmt;
          r += n;
          g += n;
          bVal += n;
        }

        data[idx] = Math.max(0, Math.min(255, r));
        data[idx + 1] = Math.max(0, Math.min(255, g));
        data[idx + 2] = Math.max(0, Math.min(255, bVal));
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  // Tint wash
  if (params.tintColor && params.tintStrength && !params.shadowsTint && !params.highlightsTint) {
    ctx.save();
    ctx.globalCompositeOperation = 'color';
    ctx.globalAlpha = Math.min(0.85, params.tintStrength);
    ctx.fillStyle = params.tintColor;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  // Glow / Bloom pass
  if (params.glow && params.glow > 0.04) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = Math.min(0.65, params.glow * 0.6);
    ctx.filter = `blur(${Math.round(8 + params.glow * 14)}px)`;
    ctx.drawImage(ctx.canvas, 0, 0);
    ctx.restore();
  }

  // Glitch slice offsets
  if (params.glitchAmount && params.glitchAmount > 0.05) {
    const slices = Math.max(3, Math.round(params.glitchAmount * 14));
    const sliceSource = document.createElement('canvas');
    sliceSource.width = w;
    sliceSource.height = h;
    sliceSource.getContext('2d')?.drawImage(ctx.canvas, 0, 0);
    for (let i = 0; i < slices; i++) {
      const seed = Math.sin((timeSec * 15 + i * 7.3) * 19.7);
      const sy = Math.abs(seed) * h;
      const sh = 4 + Math.abs(Math.cos(i * 3.1 + timeSec * 12)) * 22;
      const dx = Math.sin(timeSec * 33 + i * 5) * params.glitchAmount * 36;
      ctx.drawImage(sliceSource, 0, sy, w, sh, dx, sy, w, sh);
    }
  }

  // CRT Scanlines
  if (params.scanlines && params.scanlines > 0.04) {
    ctx.save();
    ctx.fillStyle = `rgba(0, 0, 0, ${Math.min(0.65, params.scanlines * 0.55)})`;
    const step = 4;
    for (let y = 0; y < h; y += step) {
      ctx.fillRect(0, y, w, 2);
    }
    ctx.restore();
  }

  // Vignette
  if (params.vignette && params.vignette > 0.04) {
    ctx.save();
    const grad = ctx.createRadialGradient(w / 2, h / 2, w * 0.22, w / 2, h / 2, w * 0.72);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, `rgba(0,0,0,${Math.min(0.92, params.vignette * 0.85)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  // Cinema Letterbox
  if (params.letterbox && params.letterbox > 0.02) {
    const barH = h * Math.min(0.22, params.letterbox);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, barH);
    ctx.fillRect(0, h - barH, w, barH);
  }
}

function drawTextLayer(ctx: CanvasRenderingContext2D, layer: TextLayer, timeSec: number): void {
  if (timeSec < layer.startTime || timeSec > layer.startTime + layer.duration) return;

  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const rel = timeSec - layer.startTime;
  const anim = TEXT_ANIMATIONS_CATALOG.find((a) => a.id === layer.animationId);
  const mode = anim?.mode || 'none';
  const dur = Math.max(0.15, layer.animationDuration || 0.6);

  let alpha = layer.opacity;
  let dx = 0;
  let dy = 0;
  let scale = 1;
  let rot = layer.rotation;
  let displayText = layer.text;

  if (mode === 'fadeIn') alpha *= Math.min(1, rel / dur);
  else if (mode === 'slideInLeft') dx = -w * 0.35 * (1 - Math.min(1, rel / dur));
  else if (mode === 'slideInRight') dx = w * 0.35 * (1 - Math.min(1, rel / dur));
  else if (mode === 'slideInUp') dy = h * 0.14 * (1 - Math.min(1, rel / dur));
  else if (mode === 'slideInDown') dy = -h * 0.14 * (1 - Math.min(1, rel / dur));
  else if (mode === 'zoomIn' || mode === 'popUp') {
    const p = Math.min(1, rel / dur);
    scale = mode === 'popUp' && p < 0.7 ? 0.5 + (p / 0.7) * 0.62 : 0.4 + p * 0.6;
    alpha *= Math.min(1, p * 1.4);
  } else if (mode === 'bounceIn') {
    const p = Math.min(1, rel / dur);
    dy = -Math.abs(Math.sin(p * Math.PI * 2.5)) * (1 - p) * 60;
  } else if (mode === 'rotateIn') {
    const p = Math.min(1, rel / dur);
    rot += (1 - p) * -45;
    alpha *= p;
  } else if (mode === 'fadeOut') {
    const rem = layer.duration - rel;
    if (rem < dur) alpha *= Math.max(0, rem / dur);
  } else if (mode === 'slideOutLeft') {
    const rem = layer.duration - rel;
    if (rem < dur) dx = -w * 0.35 * (1 - rem / dur);
  } else if (mode === 'pulse' || mode === 'breathe' || mode === 'heartbeat') {
    scale = 1 + Math.sin(rel * 4.2) * 0.06;
  } else if (mode === 'float' || mode === 'wave') {
    dy = Math.sin(rel * 3.1) * 10;
  } else if (mode === 'shake' || mode === 'glitchJitter' || mode === 'vibrate') {
    dx = Math.sin(rel * 45) * 6;
    dy = Math.cos(rel * 39) * 4;
  } else if (mode === 'swing' || mode === 'tiltRock') {
    rot += Math.sin(rel * 3.5) * 6;
  } else if (mode === 'flicker') {
    alpha *= Math.sin(rel * 28) > -0.3 ? 1 : 0.35;
  } else if (mode === 'typewriter' || mode === 'typewriterCursor' || mode === 'typeFast') {
    const p = Math.min(1, rel / Math.max(0.4, dur));
    const count = Math.max(1, Math.floor(layer.text.length * p));
    displayText = layer.text.slice(0, count) + (mode === 'typewriterCursor' && Math.floor(rel * 3) % 2 === 0 ? '|' : '');
  } else if (mode === 'wordByWord' || mode === 'wordPop') {
    const words = layer.text.split(/\s+/);
    const p = Math.min(1, rel / Math.max(0.5, dur));
    const count = Math.max(1, Math.ceil(words.length * p));
    displayText = words.slice(0, count).join(' ');
  }

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  const cx = layer.x * w + dx;
  const cy = layer.y * h + dy;
  ctx.translate(cx, cy);
  ctx.rotate((rot * Math.PI) / 180);
  ctx.scale(scale, scale);

  const scaledFontSize = Math.round((layer.fontSize / 1080) * h);
  ctx.font = `${layer.italic ? 'italic ' : ''}${layer.bold ? '700 ' : '500 '}${scaledFontSize}px "${layer.fontFamily}", sans-serif`;
  ctx.textAlign = layer.align;
  ctx.textBaseline = 'middle';

  const lines = displayText.split('\n');
  const lineH = scaledFontSize * (layer.lineHeight || 1.2);
  const totalH = lines.length * lineH;
  const maxWidth = Math.max(...lines.map((l) => ctx.measureText(l).width), 40);

  // Background plate
  if (layer.backgroundOpacity > 0.02) {
    const padX = scaledFontSize * 0.55;
    const padY = scaledFontSize * 0.32;
    const bx = layer.align === 'center' ? -maxWidth / 2 - padX : layer.align === 'left' ? -padX : -maxWidth - padX;
    const by = -totalH / 2 - padY;
    const bw = maxWidth + padX * 2;
    const bh = totalH + padY * 2;
    const r = Math.min(layer.backgroundRadius || 8, bh / 2);

    ctx.save();
    ctx.globalAlpha *= layer.backgroundOpacity;
    ctx.fillStyle = layer.backgroundColor;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, r);
    ctx.fill();
    ctx.restore();
  }

  // Karaoke word highlighting
  if (mode === 'karaoke' && lines.length === 1) {
    const words = displayText.split(/\s+/);
    const activeIdx = layer.words?.length
      ? layer.words.findIndex((wt) => rel >= wt.startOffset && rel <= wt.endOffset)
      : Math.floor((rel / layer.duration) * words.length);
    const totalW = ctx.measureText(displayText).width;
    let curX = layer.align === 'center' ? -totalW / 2 : layer.align === 'right' ? -totalW : 0;
    ctx.textAlign = 'left';
    for (let i = 0; i < words.length; i++) {
      const wordStr = words[i] + (i < words.length - 1 ? ' ' : '');
      const ww = ctx.measureText(wordStr).width;
      if (layer.outlineWidth > 0) {
        ctx.lineWidth = layer.outlineWidth * 2;
        ctx.strokeStyle = layer.outlineColor;
        ctx.strokeText(wordStr, curX, 0);
      }
      ctx.fillStyle = i === activeIdx ? layer.karaokeHighlightColor || '#06B6D4' : layer.color;
      ctx.fillText(wordStr, curX, 0);
      curX += ww;
    }
    ctx.restore();
    return;
  }

  for (let i = 0; i < lines.length; i++) {
    const ly = -totalH / 2 + lineH * (i + 0.5);
    if (layer.shadowBlur > 0) {
      ctx.shadowColor = layer.shadowColor;
      ctx.shadowBlur = layer.shadowBlur;
    }
    if (layer.outlineWidth > 0) {
      ctx.lineWidth = layer.outlineWidth * 2;
      ctx.strokeStyle = layer.outlineColor;
      ctx.strokeText(lines[i], 0, ly);
    }
    ctx.fillStyle = layer.color;
    ctx.fillText(lines[i], 0, ly);
    if (layer.underline) {
      const lw = ctx.measureText(lines[i]).width;
      const ux = layer.align === 'center' ? -lw / 2 : layer.align === 'right' ? -lw : 0;
      ctx.fillRect(ux, ly + scaledFontSize * 0.48, lw, Math.max(2, scaledFontSize * 0.06));
    }
  }

  ctx.restore();
}

function renderClipToCanvas(
  targetCtx: CanvasRenderingContext2D,
  clip: TimelineClip,
  timeSec: number,
  sourceEl: HTMLImageElement | HTMLVideoElement | null,
  scratchCanvas: HTMLCanvasElement,
  effectScratch: HTMLCanvasElement
): void {
  const w = targetCtx.canvas.width;
  const h = targetCtx.canvas.height;
  const rel = timeSec - clip.startTime;

  const sCtx = scratchCanvas.getContext('2d');
  const eCtx = effectScratch.getContext('2d', { willReadFrequently: true });
  if (!sCtx || !eCtx) return;

  sCtx.clearRect(0, 0, w, h);

  if (clip.type === 'sticker') {
    sCtx.save();
    sCtx.font = `${Math.round(h * 0.25)}px sans-serif`;
    sCtx.textAlign = 'center';
    sCtx.textBaseline = 'middle';
    sCtx.fillText(clip.stickerSymbol || '★', w / 2, h / 2);
    sCtx.restore();
  } else if (
    sourceEl &&
    (sourceEl instanceof HTMLVideoElement ? sourceEl.readyState >= 1 : sourceEl.complete && sourceEl.naturalWidth > 0)
  ) {
    const sw = sourceEl instanceof HTMLVideoElement ? sourceEl.videoWidth || w : sourceEl.naturalWidth || w;
    const sh = sourceEl instanceof HTMLVideoElement ? sourceEl.videoHeight || h : sourceEl.naturalHeight || h;

    const cropL = clip.transform.cropLeft * sw;
    const cropR = clip.transform.cropRight * sw;
    const cropT = clip.transform.cropTop * sh;
    const cropB = clip.transform.cropBottom * sh;
    const srcW = Math.max(10, sw - cropL - cropR);
    const srcH = Math.max(10, sh - cropT - cropB);

    const scaleFit = Math.min(w / srcW, h / srcH);
    const drawW = srcW * scaleFit;
    const drawH = srcH * scaleFit;
    sCtx.drawImage(sourceEl, cropL, cropT, srcW, srcH, (w - drawW) / 2, (h - drawH) / 2, drawW, drawH);
  } else {
    sCtx.fillStyle = clip.colorSwatch || '#1E293B';
    sCtx.fillRect(0, 0, w, h);
  }

  // Evaluate Keyframed visual adjustments + clip effects
  const extraParams: Partial<EffectParams> = {
    brightness: evaluateKeyframes(clip.keyframes, 'brightness', rel, 0),
    contrast: evaluateKeyframes(clip.keyframes, 'contrast', rel, 0),
    saturation: evaluateKeyframes(clip.keyframes, 'saturation', rel, 0),
    blur: evaluateKeyframes(clip.keyframes, 'blur', rel, 0),
    temperature: evaluateKeyframes(clip.keyframes, 'temperature', rel, 0),
  };

  const mergedParams = mergeEffectParams(clip.effects, extraParams);
  applyEffectsToCanvas(eCtx, scratchCanvas, mergedParams, timeSec);

  // Transform + Keyframed transform
  const posX = evaluateKeyframes(clip.keyframes, 'x', rel, clip.transform.x);
  const posY = evaluateKeyframes(clip.keyframes, 'y', rel, clip.transform.y);
  const scaleX = evaluateKeyframes(clip.keyframes, 'scaleX', rel, clip.transform.scaleX) * (clip.transform.flipH ? -1 : 1);
  const scaleY = evaluateKeyframes(clip.keyframes, 'scaleY', rel, clip.transform.scaleY) * (clip.transform.flipV ? -1 : 1);
  const rotation = evaluateKeyframes(clip.keyframes, 'rotation', rel, clip.transform.rotation);
  const opacity = evaluateKeyframes(clip.keyframes, 'opacity', rel, clip.transform.opacity);

  targetCtx.save();
  targetCtx.globalAlpha = Math.max(0, Math.min(1, opacity));
  targetCtx.translate(w / 2 + posX * w * 0.5, h / 2 + posY * h * 0.5);
  targetCtx.rotate((rotation * Math.PI) / 180);
  targetCtx.scale(scaleX, scaleY);
  targetCtx.drawImage(effectScratch, -w / 2, -h / 2, w, h);
  targetCtx.restore();
}

function drawTransitionComposite(
  outCtx: CanvasRenderingContext2D,
  outgoingCanvas: HTMLCanvasElement,
  incomingCanvas: HTMLCanvasElement,
  clip: TimelineClip,
  progress: number // 0..1
): void {
  const tr = clip.transitionIn;
  if (!tr) return;
  const preset = TRANSITIONS_CATALOG.find((p) => p.id === tr.presetId);
  const renderType = preset?.renderType || 'dissolve';
  const w = outCtx.canvas.width;
  const h = outCtx.canvas.height;
  const p = Math.max(0, Math.min(1, progress));
  const dir = tr.direction;

  outCtx.clearRect(0, 0, w, h);

  switch (renderType) {
    case 'dipBlack':
    case 'dipWhite': {
      outCtx.fillStyle = renderType === 'dipWhite' ? '#FFFFFF' : '#000000';
      outCtx.fillRect(0, 0, w, h);
      if (p < 0.5) {
        outCtx.globalAlpha = 1 - p * 2;
        outCtx.drawImage(outgoingCanvas, 0, 0);
      } else {
        outCtx.globalAlpha = (p - 0.5) * 2;
        outCtx.drawImage(incomingCanvas, 0, 0);
      }
      outCtx.globalAlpha = 1;
      break;
    }
    case 'wipe': {
      outCtx.drawImage(outgoingCanvas, 0, 0);
      outCtx.save();
      outCtx.beginPath();
      if (dir === 'right') outCtx.rect(0, 0, w * p, h);
      else if (dir === 'up') outCtx.rect(0, h * (1 - p), w, h * p);
      else if (dir === 'down') outCtx.rect(0, 0, w, h * p);
      else outCtx.rect(w * (1 - p), 0, w * p, h);
      outCtx.clip();
      outCtx.drawImage(incomingCanvas, 0, 0);
      outCtx.restore();
      break;
    }
    case 'slide':
    case 'push':
    case 'pull': {
      const signX = dir === 'right' ? 1 : dir === 'left' ? -1 : 0;
      const signY = dir === 'down' ? 1 : dir === 'up' ? -1 : 0;
      if (renderType === 'push') {
        outCtx.drawImage(outgoingCanvas, signX * w * p, signY * h * p);
        outCtx.drawImage(incomingCanvas, signX * w * (p - 1), signY * h * (p - 1));
      } else if (renderType === 'pull') {
        outCtx.drawImage(incomingCanvas, 0, 0);
        outCtx.drawImage(outgoingCanvas, signX * w * p, signY * h * p);
      } else {
        outCtx.drawImage(outgoingCanvas, 0, 0);
        outCtx.drawImage(incomingCanvas, signX * w * (p - 1), signY * h * (p - 1));
      }
      break;
    }
    case 'zoomIn':
    case 'zoomOut':
    case 'zoomThrough': {
      outCtx.drawImage(outgoingCanvas, 0, 0);
      outCtx.save();
      const s =
        renderType === 'zoomOut'
          ? 1.8 - 0.8 * p
          : renderType === 'zoomThrough'
            ? 0.4 + p * 0.6
            : 0.65 + p * 0.35;
      outCtx.globalAlpha = p;
      outCtx.translate(w / 2, h / 2);
      outCtx.scale(s, s);
      outCtx.drawImage(incomingCanvas, -w / 2, -h / 2);
      outCtx.restore();
      break;
    }
    case 'spin': {
      outCtx.drawImage(outgoingCanvas, 0, 0);
      outCtx.save();
      outCtx.globalAlpha = p;
      outCtx.translate(w / 2, h / 2);
      outCtx.rotate(((dir === 'left' ? -1 : 1) * (1 - p) * Math.PI));
      outCtx.scale(0.5 + p * 0.5, 0.5 + p * 0.5);
      outCtx.drawImage(incomingCanvas, -w / 2, -h / 2);
      outCtx.restore();
      break;
    }
    case 'iris': {
      outCtx.drawImage(outgoingCanvas, 0, 0);
      outCtx.save();
      outCtx.beginPath();
      outCtx.arc(w / 2, h / 2, Math.hypot(w, h) * 0.55 * p, 0, Math.PI * 2);
      outCtx.clip();
      outCtx.drawImage(incomingCanvas, 0, 0);
      outCtx.restore();
      break;
    }
    case 'curtain': {
      outCtx.drawImage(outgoingCanvas, 0, 0);
      outCtx.save();
      outCtx.beginPath();
      const half = (w / 2) * p;
      outCtx.rect(w / 2 - half, 0, half * 2, h);
      outCtx.clip();
      outCtx.drawImage(incomingCanvas, 0, 0);
      outCtx.restore();
      break;
    }
    case 'blinds': {
      outCtx.drawImage(outgoingCanvas, 0, 0);
      const bands = 8;
      const bw = w / bands;
      outCtx.save();
      outCtx.beginPath();
      for (let i = 0; i < bands; i++) {
        outCtx.rect(i * bw, 0, bw * p, h);
      }
      outCtx.clip();
      outCtx.drawImage(incomingCanvas, 0, 0);
      outCtx.restore();
      break;
    }
    case 'flash':
    case 'lightLeak':
    case 'filmBurn': {
      outCtx.drawImage(p < 0.5 ? outgoingCanvas : incomingCanvas, 0, 0);
      const peak = Math.sin(p * Math.PI);
      outCtx.save();
      outCtx.globalCompositeOperation = 'screen';
      outCtx.globalAlpha = peak * 0.9;
      outCtx.fillStyle = renderType === 'flash' ? '#FFFFFF' : renderType === 'lightLeak' ? '#F59E0B' : '#EA580C';
      outCtx.fillRect(0, 0, w, h);
      outCtx.restore();
      break;
    }
    case 'blur':
    case 'motionBlur':
    case 'radialBlur':
    case 'whipPan': {
      const blurStrength = Math.sin(p * Math.PI) * 18;
      outCtx.save();
      outCtx.filter = `blur(${blurStrength}px)`;
      outCtx.drawImage(outgoingCanvas, 0, 0);
      outCtx.globalAlpha = p;
      outCtx.drawImage(incomingCanvas, 0, 0);
      outCtx.restore();
      break;
    }
    case 'glitch':
    case 'rgbSplit':
    case 'shake':
    case 'wave':
    case 'ripple':
    case 'liquid':
    case 'shatter':
    case 'pixelDissolve':
    case 'mosaic':
    case 'swirl': {
      outCtx.drawImage(outgoingCanvas, 0, 0);
      outCtx.save();
      outCtx.globalAlpha = p;
      const jitter = Math.sin(p * Math.PI * 6) * 24 * (1 - p);
      outCtx.drawImage(incomingCanvas, jitter, 0);
      outCtx.restore();
      break;
    }
    case 'fade':
    case 'dissolve':
    default: {
      outCtx.drawImage(outgoingCanvas, 0, 0);
      outCtx.save();
      outCtx.globalAlpha = p;
      outCtx.drawImage(incomingCanvas, 0, 0);
      outCtx.restore();
      break;
    }
  }
}

export interface MediaSourceElementMap {
  get: (mediaId: string) => HTMLImageElement | HTMLVideoElement | null;
}

/**
 * Renders one full composite frame of the multitrack timeline at `timeSec` onto `outCanvas`.
 */
export function renderProjectFrame(
  outCanvas: HTMLCanvasElement,
  project: ProjectData,
  timeSec: number,
  sources: MediaSourceElementMap,
  overlay3DCanvas?: HTMLCanvasElement | null
): void {
  const ctx = outCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;

  const w = outCanvas.width;
  const h = outCanvas.height;
  ctx.fillStyle = '#090B10';
  ctx.fillRect(0, 0, w, h);

  const scratchA = document.createElement('canvas');
  scratchA.width = w;
  scratchA.height = h;
  const scratchB = document.createElement('canvas');
  scratchB.width = w;
  scratchB.height = h;
  const layerCanvas = document.createElement('canvas');
  layerCanvas.width = w;
  layerCanvas.height = h;
  const outBuf = document.createElement('canvas');
  outBuf.width = w;
  outBuf.height = h;

  const visibleTracks = [...project.tracks]
    .filter((t) => t.visible)
    .sort((a, b) => a.order - b.order);

  // Bottom-most video track first, overlays on top
  const visualTracks = visibleTracks.filter(
    (t) => t.type === 'video' || t.type === 'image' || t.type === 'sticker'
  );

  for (const track of visualTracks) {
    const activeClip = project.clips.find(
      (c) => c.trackId === track.id && timeSec >= c.startTime && timeSec <= c.startTime + c.duration
    );
    if (!activeClip) continue;

    const lCtx = layerCanvas.getContext('2d');
    if (!lCtx) continue;
    lCtx.clearRect(0, 0, w, h);
    renderClipToCanvas(lCtx, activeClip, timeSec, sources.get(activeClip.mediaId), scratchA, scratchB);

    // Check transitionIn
    if (activeClip.transitionIn && timeSec - activeClip.startTime <= activeClip.transitionIn.duration) {
      const progress = (timeSec - activeClip.startTime) / Math.max(0.05, activeClip.transitionIn.duration);
      const prevClip = project.clips
        .filter((c) => c.trackId === track.id && c.id !== activeClip.id && c.startTime + c.duration <= activeClip.startTime + 0.15)
        .sort((a, b) => b.startTime - a.startTime)[0];

      const oCtx = outBuf.getContext('2d');
      if (oCtx) {
        oCtx.clearRect(0, 0, w, h);
        if (prevClip) {
          renderClipToCanvas(oCtx, prevClip, prevClip.startTime + prevClip.duration - 0.01, sources.get(prevClip.mediaId), scratchA, scratchB);
        }
        drawTransitionComposite(ctx, outBuf, layerCanvas, activeClip, progress);
        continue;
      }
    }

    ctx.drawImage(layerCanvas, 0, 0);
  }

  // Composite 3D WebGL scene overlay if enabled
  if (project.scene3d?.enabled && overlay3DCanvas) {
    const threeTrack = project.tracks.find((t) => t.type === 'threejs');
    if (!threeTrack || threeTrack.visible) {
      ctx.drawImage(overlay3DCanvas, 0, 0, w, h);
    }
  }

  // Render Text & Subtitle layers
  const textTrackVisibleMap = new Map<string, boolean>(project.tracks.map((t: Track) => [t.id, t.visible]));
  for (const layer of project.textLayers) {
    if (textTrackVisibleMap.get(layer.trackId) === false) continue;
    drawTextLayer(ctx, layer, timeSec);
  }
}

/**
 * Exports the entire multitrack project timeline with real effects, transitions, keyframes, text, 3D, and mixed audio
 * into MP4 (WebCodecs + mp4-muxer), WebM (WebCodecs + webm-muxer or MediaRecorder), or animated GIF.
 */
export async function exportProjectVideo(
  project: ProjectData,
  mediaList: MediaAssetItem[],
  sources: MediaSourceElementMap,
  settings: ExportSettings,
  onProgress: (pct: number, statusText: string) => void,
  signal: AbortSignal,
  overlay3DCanvas?: HTMLCanvasElement | null
): Promise<{ blob: Blob; filename: string; mimeType: string; encoderUsed: string }> {
  // Resolve output dimensions preserving aspect ratio
  const targetH =
    settings.resolution === 'source'
      ? project.height
      : settings.resolution === '2160p'
        ? 2160
        : settings.resolution === '1440p'
          ? 1440
          : settings.resolution === '1080p'
            ? 1080
            : settings.resolution === '720p'
              ? 720
              : 480;

  let outW = Math.round((targetH * project.width) / Math.max(1, project.height));
  let outH = targetH;
  if (outW % 2 !== 0) outW += 1;
  if (outH % 2 !== 0) outH += 1;

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;

  const fps = settings.fps || 30;
  const totalFrames = Math.max(1, Math.ceil(project.duration * fps));
  const mediaMap = new Map(mediaList.map((m) => [m.id, m]));

  // Pre-seek helper for video assets during frame-by-frame offline render
  const seekVideoTo = async (el: HTMLVideoElement, t: number) => {
    if (Math.abs(el.currentTime - t) < 0.02) return;
    await new Promise<void>((resolve) => {
      const done = () => {
        el.removeEventListener('seeked', done);
        resolve();
      };
      el.addEventListener('seeked', done, { once: true });
      el.currentTime = Math.max(0, Math.min(el.duration || t, t));
      setTimeout(done, 150);
    });
  };

  // GIF Export (real frame sequence encoded into valid GIF89a)
  if (settings.format === 'gif') {
    onProgress(5, 'Rendering GIF frames...');
    const gifW = Math.min(480, outW);
    const gifH = Math.round((gifW * outH) / outW);
    canvas.width = gifW;
    canvas.height = gifH;
    const gifFps = 10;
    const gifFrames = Math.max(1, Math.min(120, Math.ceil(project.duration * gifFps)));
    const framesData: Uint8ClampedArray[] = [];
    for (let i = 0; i < gifFrames; i++) {
      if (signal.aborted) throw new Error('Export cancelled');
      const t = i / gifFps;
      renderProjectFrame(canvas, project, t, sources, overlay3DCanvas);
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
      framesData.push(ctx.getImageData(0, 0, gifW, gifH).data);
      onProgress(10 + Math.round((i / gifFrames) * 80), `Encoding GIF frame ${i + 1}/${gifFrames}`);
      await new Promise((r) => setTimeout(r, 0));
    }
    const gifBlob = encodeSimpleGif(framesData, gifW, gifH, Math.round(100 / gifFps));
    onProgress(100, 'GIF export complete');
    return {
      blob: gifBlob,
      filename: `${settings.filename || 'capcutplus-export'}.gif`,
      mimeType: 'image/gif',
      encoderUsed: 'Pure-TS GIF89a',
    };
  }

  onProgress(4, 'Mixing multitrack audio...');
  const mixedAudio = await renderProjectAudioMix(
    project.clips,
    project.tracks,
    mediaMap,
    project.duration,
    settings.sampleRate,
    settings.channels
  );

  // Try WebCodecs hardware/software VideoEncoder + mp4-muxer / webm-muxer
  const supportsWebCodecs = typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined';

  if (supportsWebCodecs && (settings.format === 'mp4' || settings.format === 'webm')) {
    try {
      const codecStr = settings.format === 'mp4' ? 'avc1.42001f' : 'vp8';
      const check = await VideoEncoder.isConfigSupported({
        codec: codecStr,
        width: outW,
        height: outH,
        bitrate: settings.bitrateKbps * 1000,
        framerate: fps,
      });

      if (check.supported) {
        const isMp4 = settings.format === 'mp4';
        const mp4Target = new Mp4ArrayBufferTarget();
        const webmTarget = new WebmArrayBufferTarget();

        const hasAudioEncoder = typeof AudioEncoder !== 'undefined' && mixedAudio !== null;
        let audioSupported = false;
        if (hasAudioEncoder && mixedAudio) {
          const ac = await AudioEncoder.isConfigSupported({
            codec: isMp4 ? 'mp4a.40.2' : 'opus',
            numberOfChannels: mixedAudio.numberOfChannels,
            sampleRate: mixedAudio.sampleRate,
            bitrate: settings.audioBitrateKbps * 1000,
          });
          audioSupported = Boolean(ac.supported);
        }

        const mp4Muxer = isMp4
          ? new Mp4Muxer({
              target: mp4Target,
              video: { codec: 'avc', width: outW, height: outH },
              audio: audioSupported && mixedAudio
                ? { codec: 'aac', numberOfChannels: mixedAudio.numberOfChannels, sampleRate: mixedAudio.sampleRate }
                : undefined,
              fastStart: 'in-memory',
            })
          : null;

        const webmMuxer = !isMp4
          ? new WebmMuxer({
              target: webmTarget,
              video: { codec: 'V_VP8', width: outW, height: outH },
              audio: audioSupported && mixedAudio
                ? { codec: 'A_OPUS', numberOfChannels: mixedAudio.numberOfChannels, sampleRate: mixedAudio.sampleRate }
                : undefined,
            })
          : null;

        const videoEncoder = new VideoEncoder({
          output: (chunk, meta) => {
            mp4Muxer?.addVideoChunk(chunk, meta);
            webmMuxer?.addVideoChunk(chunk, meta);
          },
          error: (e) => console.error('VideoEncoder error', e),
        });

        videoEncoder.configure({
          codec: codecStr,
          width: outW,
          height: outH,
          bitrate: settings.bitrateKbps * 1000,
          framerate: fps,
        });

        // Encode audio if supported
        if (audioSupported && mixedAudio && typeof AudioData !== 'undefined') {
          const audioEncoder = new AudioEncoder({
            output: (chunk, meta) => {
              mp4Muxer?.addAudioChunk(chunk, meta);
              webmMuxer?.addAudioChunk(chunk, meta);
            },
            error: (e) => console.error('AudioEncoder error', e),
          });
          audioEncoder.configure({
            codec: isMp4 ? 'mp4a.40.2' : 'opus',
            numberOfChannels: mixedAudio.numberOfChannels,
            sampleRate: mixedAudio.sampleRate,
            bitrate: settings.audioBitrateKbps * 1000,
          });

          const chCount = mixedAudio.numberOfChannels;
          const chunkFrames = 1024;
          for (let offset = 0; offset < mixedAudio.length; offset += chunkFrames) {
            const frames = Math.min(chunkFrames, mixedAudio.length - offset);
            const planar = new Float32Array(frames * chCount);
            for (let c = 0; c < chCount; c++) {
              planar.set(mixedAudio.getChannelData(c).subarray(offset, offset + frames), c * frames);
            }
            const ad = new AudioData({
              format: 'f32-planar',
              sampleRate: mixedAudio.sampleRate,
              numberOfFrames: frames,
              numberOfChannels: chCount,
              timestamp: Math.round((offset / mixedAudio.sampleRate) * 1_000_000),
              data: planar,
            });
            audioEncoder.encode(ad);
            ad.close();
          }
          await audioEncoder.flush();
          audioEncoder.close();
        }

        for (let f = 0; f < totalFrames; f++) {
          if (signal.aborted) {
            videoEncoder.close();
            throw new Error('Export cancelled');
          }
          const t = f / fps;
          // Seek active video clips
          for (const clip of project.clips) {
            if (clip.type === 'video' && t >= clip.startTime && t <= clip.startTime + clip.duration) {
              const el = sources.get(clip.mediaId);
              if (el instanceof HTMLVideoElement) {
                const srcT = clip.freezeFrame
                  ? clip.sourceStart
                  : clip.sourceStart + (t - clip.startTime) * clip.speed;
                await seekVideoTo(el, srcT);
              }
            }
          }

          renderProjectFrame(canvas, project, t, sources, overlay3DCanvas);
          const frame = new VideoFrame(canvas, {
            timestamp: Math.round(t * 1_000_000),
            duration: Math.round((1 / fps) * 1_000_000),
          });
          videoEncoder.encode(frame, { keyFrame: f % (fps * 2) === 0 });
          frame.close();

          if (f % 4 === 0 || f === totalFrames - 1) {
            onProgress(10 + Math.round((f / totalFrames) * 85), `Rendering frame ${f + 1}/${totalFrames}`);
            await new Promise((r) => setTimeout(r, 0));
          }
        }

        await videoEncoder.flush();
        videoEncoder.close();
        mp4Muxer?.finalize();
        webmMuxer?.finalize();

        const buf = isMp4 ? mp4Target.buffer : webmTarget.buffer;
        const mimeType = isMp4 ? 'video/mp4' : 'video/webm';
        const ext = isMp4 ? 'mp4' : 'webm';
        onProgress(100, 'Export complete');
        return {
          blob: new Blob([buf], { type: mimeType }),
          filename: `${settings.filename || 'capcutplus-export'}.${ext}`,
          mimeType,
          encoderUsed: `WebCodecs + ${ext.toUpperCase()} Muxer`,
        };
      }
    } catch (err) {
      if (err instanceof Error && err.message === 'Export cancelled') throw err;
      // Fall through cleanly to MediaRecorder fallback
      console.warn('WebCodecs unavailable or rejected codec, using MediaRecorder fallback:', err);
    }
  }

  // Fallback: Real-time MediaRecorder (supports video/mp4 in Safari/Chrome or video/webm)
  const candidates =
    settings.format === 'mp4'
      ? ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm']
      : ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  const mimeType = candidates.find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) || 'video/webm';
  const actualExt = mimeType.includes('mp4') ? 'mp4' : 'webm';

  const stream = canvas.captureStream(fps);
  let audioCtx: AudioContext | null = null;
  if (mixedAudio) {
    try {
      audioCtx = new AudioContext();
      const dest = audioCtx.createMediaStreamDestination();
      const src = audioCtx.createBufferSource();
      src.buffer = mixedAudio;
      src.connect(dest);
      src.start(0);
      dest.stream.getAudioTracks().forEach((tr) => stream.addTrack(tr));
    } catch {
      // Proceed video-only if AudioContext fails
    }
  }

  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: settings.bitrateKbps * 1000,
  });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  const stopped = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
    recorder.onerror = () => reject(new Error('MediaRecorder export failed'));
  });

  recorder.start(250);
  const startWall = performance.now();

  for (let f = 0; f < totalFrames; f++) {
    if (signal.aborted) {
      recorder.stop();
      if (audioCtx) await audioCtx.close();
      throw new Error('Export cancelled');
    }
    const t = f / fps;
    renderProjectFrame(canvas, project, t, sources, overlay3DCanvas);
    onProgress(10 + Math.round((f / totalFrames) * 85), `Recording frame ${f + 1}/${totalFrames}`);
    const targetWall = startWall + (t * 1000);
    const delay = Math.max(0, targetWall - performance.now());
    await new Promise((r) => setTimeout(r, delay));
  }

  recorder.stop();
  const blob = await stopped;
  if (audioCtx) await audioCtx.close();
  onProgress(100, 'Export complete');
  return {
    blob,
    filename: `${settings.filename || 'capcutplus-export'}.${actualExt}`,
    mimeType,
    encoderUsed: `MediaRecorder (${mimeType})`,
  };
}

/**
 * Minimal pure-TS uncompressed GIF89a encoder with 6-bit 256-color RGB332 palette so GIF exports work offline with zero dependencies.
 */
function encodeSimpleGif(frames: Uint8ClampedArray[], width: number, height: number, delayCs: number): Blob {
  const bytes: number[] = [];
  const pushStr = (s: string) => {
    for (let i = 0; i < s.length; i++) bytes.push(s.charCodeAt(i));
  };
  const push16 = (v: number) => {
    bytes.push(v & 0xff, (v >> 8) & 0xff);
  };

  pushStr('GIF89a');
  push16(width);
  push16(height);
  bytes.push(0xf7, 0x00, 0x00); // Global 256 color table

  // 256-color 3-3-2 palette
  for (let i = 0; i < 256; i++) {
    const r = ((i >> 5) & 7) * 36;
    const g = ((i >> 2) & 7) * 36;
    const b = (i & 3) * 85;
    bytes.push(r, g, b);
  }

  // Netscape loop extension
  bytes.push(0x21, 0xff, 0x0b);
  pushStr('NETSCAPE2.0');
  bytes.push(0x03, 0x01, 0x00, 0x00, 0x00);

  for (const rgba of frames) {
    bytes.push(0x21, 0xf9, 0x04, 0x00);
    push16(delayCs);
    bytes.push(0x00, 0x00);

    bytes.push(0x2c);
    push16(0);
    push16(0);
    push16(width);
    push16(height);
    bytes.push(0x00);

    // Uncompressed LZW blocks (clear code = 256, 8-bit min code size = 8 -> clear=256, eoi=257)
    bytes.push(8);
    // Write indexed pixels in chunks of 120 using 9-bit codes with clear codes to keep LZW trivial & valid
    const bitStream: number[] = [];
    let bitBuf = 0;
    let bitCount = 0;
    const writeBits = (code: number, size: number) => {
      bitBuf |= code << bitCount;
      bitCount += size;
      while (bitCount >= 8) {
        bitStream.push(bitBuf & 0xff);
        bitBuf >>= 8;
        bitCount -= 8;
      }
    };

    writeBits(256, 9);
    let countSinceClear = 0;
    for (let p = 0; p < rgba.length; p += 4) {
      const r = rgba[p] >> 5;
      const g = rgba[p + 1] >> 5;
      const b = rgba[p + 2] >> 6;
      const idx = (r << 5) | (g << 2) | b;
      writeBits(idx, 9);
      countSinceClear++;
      if (countSinceClear >= 120) {
        writeBits(256, 9);
        countSinceClear = 0;
      }
    }
    writeBits(257, 9);
    if (bitCount > 0) bitStream.push(bitBuf & 0xff);

    for (let pos = 0; pos < bitStream.length; pos += 255) {
      const chunk = bitStream.slice(pos, pos + 255);
      bytes.push(chunk.length, ...chunk);
    }
    bytes.push(0x00);
  }

  bytes.push(0x3b);
  return new Blob([new Uint8Array(bytes)], { type: 'image/gif' });
}
