import React, { useEffect, useRef, useState } from 'react';
import { Download, FlipHorizontal, FlipVertical, RotateCw, Sparkles, Upload, Undo2 } from 'lucide-react';
import { EFFECTS_CATALOG, EFFECT_CATEGORIES } from '../engine/effectsCatalog';
import { applyEffectsToCanvas, mergeEffectParams } from '../engine/renderer';
import type { EffectParams, MediaAssetItem } from '../engine/types';

interface PhotoEditorViewProps {
  mediaAssets: MediaAssetItem[];
  onImportPhotoToTimeline: (name: string, dataUrl: string, width: number, height: number) => void;
}

export const PhotoEditorView: React.FC<PhotoEditorViewProps> = ({
  mediaAssets,
  onImportPhotoToTimeline,
}) => {
  const imageAssets = mediaAssets.filter((m) => m.mediaType === 'image');
  const [selectedUrl, setSelectedUrl] = useState<string>(
    imageAssets[0]?.url || '/src/assets/images/hero_capcutplus_studio_1796959040937.jpg'
  );
  const [photoName, setPhotoName] = useState<string>(imageAssets[0]?.name || 'Studio Photo');

  const [brightness, setBrightness] = useState(0);
  const [contrast, setContrast] = useState(0);
  const [saturation, setSaturation] = useState(0);
  const [temperature, setTemperature] = useState(0);
  const [blur, setBlur] = useState(0);
  const [sharpen, setSharpen] = useState(0);
  const [vignette, setVignette] = useState(0);
  const [rotation, setRotation] = useState(0);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [cropAspect, setCropAspect] = useState<'original' | '1:1' | '16:9' | '4:5'>('original');
  const [overlayText, setOverlayText] = useState('');
  const [selectedPresetId, setSelectedPresetId] = useState<string>('');
  const [presetIntensity, setPresetIntensity] = useState(80);
  const [category, setCategory] = useState<string>('All');
  const [search, setSearch] = useState('');
  const [showBefore, setShowBefore] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const loadedImgRef = useRef<HTMLImageElement | null>(null);

  const renderPhoto = () => {
    const img = loadedImgRef.current;
    const canvas = canvasRef.current;
    if (!img || !canvas) return;

    const baseW = img.naturalWidth || 1280;
    const baseH = img.naturalHeight || 720;

    // Crop aspect calculation
    let srcX = 0, srcY = 0, srcW = baseW, srcH = baseH;
    if (cropAspect !== 'original') {
      const targetRatio = cropAspect === '1:1' ? 1 : cropAspect === '16:9' ? 16 / 9 : 4 / 5;
      const curRatio = baseW / baseH;
      if (curRatio > targetRatio) {
        srcW = Math.round(baseH * targetRatio);
        srcX = Math.round((baseW - srcW) / 2);
      } else {
        srcH = Math.round(baseW / targetRatio);
        srcY = Math.round((baseH - srcH) / 2);
      }
    }

    const scale = Math.min(1, 1080 / Math.max(srcW, srcH));
    const outW = Math.max(200, Math.round(srcW * scale));
    const outH = Math.max(200, Math.round(srcH * scale));
    const swapped = rotation % 180 !== 0;
    canvas.width = swapped ? outH : outW;
    canvas.height = swapped ? outW : outH;

    const scratch = document.createElement('canvas');
    scratch.width = canvas.width;
    scratch.height = canvas.height;
    const sCtx = scratch.getContext('2d')!;
    sCtx.save();
    sCtx.translate(canvas.width / 2, canvas.height / 2);
    sCtx.rotate((rotation * Math.PI) / 180);
    sCtx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
    sCtx.drawImage(img, srcX, srcY, srcW, srcH, -outW / 2, -outH / 2, outW, outH);
    sCtx.restore();

    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    if (showBefore) {
      ctx.drawImage(scratch, 0, 0);
      return;
    }

    const manualParams: EffectParams = {
      brightness,
      contrast,
      saturation,
      temperature,
      blur,
      sharpen,
      vignette,
    };

    const merged = selectedPresetId
      ? mergeEffectParams(
          [{ id: 'p', presetId: selectedPresetId, name: 'Look', intensity: presetIntensity, enabled: true }],
          manualParams
        )
      : manualParams;

    applyEffectsToCanvas(ctx, scratch, merged, 0);

    if (overlayText.trim()) {
      ctx.save();
      ctx.font = `700 ${Math.round(canvas.height * 0.065)}px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#0B0D12';
      ctx.lineWidth = 5;
      ctx.strokeText(overlayText, canvas.width / 2, canvas.height * 0.88);
      ctx.fillText(overlayText, canvas.width / 2, canvas.height * 0.88);
      ctx.restore();
    }
  };

  useEffect(() => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      loadedImgRef.current = img;
      renderPhoto();
    };
    img.src = selectedUrl;
  }, [selectedUrl]);

  useEffect(() => {
    renderPhoto();
  }, [
    brightness,
    contrast,
    saturation,
    temperature,
    blur,
    sharpen,
    vignette,
    rotation,
    flipH,
    flipV,
    cropAspect,
    overlayText,
    selectedPresetId,
    presetIntensity,
    showBefore,
  ]);

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    setSelectedUrl(url);
    setPhotoName(file.name);
  };

  const resetAll = () => {
    setBrightness(0);
    setContrast(0);
    setSaturation(0);
    setTemperature(0);
    setBlur(0);
    setSharpen(0);
    setVignette(0);
    setRotation(0);
    setFlipH(false);
    setFlipV(false);
    setCropAspect('original');
    setSelectedPresetId('');
    setOverlayText('');
  };

  const filteredPresets = EFFECTS_CATALOG.filter((fx) => {
    const catOk = category === 'All' || fx.category === category;
    const qOk = !search || fx.name.toLowerCase().includes(search.toLowerCase());
    return catOk && qOk;
  });

  const handleDownload = () => {
    if (!canvasRef.current) return;
    const url = canvasRef.current.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `${photoName.replace(/\.[^.]+$/, '')}-edited.png`;
    a.click();
  };

  const handleSendToTimeline = () => {
    if (!canvasRef.current) return;
    const url = canvasRef.current.toDataURL('image/png');
    onImportPhotoToTimeline(
      `${photoName.replace(/\.[^.]+$/, '')}-photo.png`,
      url,
      canvasRef.current.width,
      canvasRef.current.height
    );
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 h-full">
      {/* Left: Photo Looks (130+ real filters) */}
      <div className="lg:col-span-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161F] p-4 flex flex-col max-h-[75vh]">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold">Photo Looks ({EFFECTS_CATALOG.length})</h2>
          {selectedPresetId && (
            <button
              type="button"
              onClick={() => setSelectedPresetId('')}
              className="text-xs text-cyan-500 hover:underline"
            >
              Clear Look
            </button>
          )}
        </div>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search 130+ photo looks..."
          aria-label="Search photo looks"
          className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D12] text-xs mb-2"
        />
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          aria-label="Filter photo look category"
          className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D12] text-xs mb-3"
        >
          {EFFECT_CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>

        {selectedPresetId && (
          <div className="mb-3 p-2 rounded-lg bg-slate-100 dark:bg-[#0B0D12]">
            <label htmlFor="photo-preset-int" className="flex justify-between text-xs mb-1">
              <span>Look Intensity</span>
              <span className="font-mono">{presetIntensity}%</span>
            </label>
            <input
              id="photo-preset-int"
              type="range"
              min={0}
              max={100}
              value={presetIntensity}
              onChange={(e) => setPresetIntensity(Number(e.target.value))}
              className="w-full accent-cyan-500"
            />
          </div>
        )}

        <div className="overflow-y-auto space-y-1.5 flex-1 pr-1">
          {filteredPresets.map((fx) => (
            <button
              key={fx.id}
              type="button"
              onClick={() => setSelectedPresetId(fx.id)}
              className={`w-full text-left px-3 py-2 rounded-lg text-xs transition-colors border ${
                selectedPresetId === fx.id
                  ? 'border-cyan-500 bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 font-medium'
                  : 'border-transparent hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <div className="flex items-center justify-between">
                <span>{fx.name}</span>
                <span className="text-[11px] text-slate-400">{fx.category}</span>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Center: Photo Canvas + Geometry Controls */}
      <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161F] p-4 flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleUpload}
              className="hidden"
              aria-label="Import photo"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-medium hover:bg-slate-200 dark:hover:bg-slate-700"
            >
              <Upload className="w-3.5 h-3.5" /> Import Photo
            </button>
            <button
              type="button"
              onClick={() => setShowBefore((v) => !v)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
                showBefore
                  ? 'border-amber-500 bg-amber-500/15 text-amber-500'
                  : 'border-slate-200 dark:border-slate-700'
              }`}
            >
              {showBefore ? 'Viewing Original' : 'Before / After'}
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSendToTimeline}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-xs font-medium hover:opacity-90"
            >
              <Sparkles className="w-3.5 h-3.5" /> Add to Video Timeline
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-600 text-white text-xs font-medium hover:bg-cyan-500"
            >
              <Download className="w-3.5 h-3.5" /> Save PNG
            </button>
          </div>
        </div>

        <div className="flex-1 flex items-center justify-center bg-slate-950/90 rounded-lg my-3 p-3 min-h-[300px] overflow-hidden">
          <canvas
            ref={canvasRef}
            data-testid="photo-editor-canvas"
            className="max-w-full max-h-[460px] object-contain rounded"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-2">
          <button
            type="button"
            onClick={() => setRotation((r) => (r + 90) % 360)}
            className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs"
          >
            <RotateCw className="w-3.5 h-3.5" /> Rotate 90°
          </button>
          <button
            type="button"
            onClick={() => setFlipH((v) => !v)}
            className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs"
          >
            <FlipHorizontal className="w-3.5 h-3.5" /> Flip H
          </button>
          <button
            type="button"
            onClick={() => setFlipV((v) => !v)}
            className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs"
          >
            <FlipVertical className="w-3.5 h-3.5" /> Flip V
          </button>
          <select
            value={cropAspect}
            onChange={(e) => setCropAspect(e.target.value as typeof cropAspect)}
            aria-label="Crop aspect ratio"
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D12] text-xs"
          >
            <option value="original">Crop: Original</option>
            <option value="1:1">Crop: 1:1 Square</option>
            <option value="16:9">Crop: 16:9 Wide</option>
            <option value="4:5">Crop: 4:5 Portrait</option>
          </select>
          <button
            type="button"
            onClick={resetAll}
            className="ml-auto flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white"
          >
            <Undo2 className="w-3.5 h-3.5" /> Reset All
          </button>
        </div>
      </div>

      {/* Right: Fine Color & Text Adjustments */}
      <div className="lg:col-span-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161F] p-4 space-y-3">
        <h2 className="text-sm font-semibold">Color & Retouch</h2>
        {[
          { label: 'Brightness', val: brightness, set: setBrightness, min: -60, max: 60 },
          { label: 'Contrast', val: contrast, set: setContrast, min: -60, max: 80 },
          { label: 'Saturation', val: saturation, set: setSaturation, min: -100, max: 100 },
          { label: 'Temperature', val: temperature, set: setTemperature, min: -80, max: 80 },
          { label: 'Sharpen', val: sharpen, set: setSharpen, min: 0, max: 1, step: 0.05 },
          { label: 'Blur', val: blur, set: setBlur, min: 0, max: 16, step: 0.5 },
          { label: 'Vignette', val: vignette, set: setVignette, min: 0, max: 1, step: 0.05 },
        ].map((ctrl) => (
          <div key={ctrl.label}>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-slate-500 dark:text-slate-400">{ctrl.label}</span>
              <span className="font-mono">{ctrl.val}</span>
            </div>
            <input
              type="range"
              min={ctrl.min}
              max={ctrl.max}
              step={ctrl.step || 1}
              value={ctrl.val}
              aria-label={ctrl.label}
              onChange={(e) => ctrl.set(Number(e.target.value))}
              className="w-full accent-cyan-500"
            />
          </div>
        ))}

        <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
          <label htmlFor="photo-text-overlay" className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
            Typography Overlay
          </label>
          <input
            id="photo-text-overlay"
            type="text"
            value={overlayText}
            onChange={(e) => setOverlayText(e.target.value)}
            placeholder="Add poster title..."
            className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D12] text-xs"
          />
        </div>

        <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
            Library Photos
          </div>
          <div className="grid grid-cols-2 gap-2">
            {imageAssets.slice(0, 4).map((img) => (
              <button
                key={img.id}
                type="button"
                onClick={() => {
                  setSelectedUrl(img.url);
                  setPhotoName(img.name);
                }}
                className="rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 hover:border-cyan-500 transition-colors"
              >
                <img
                  src={img.thumbnailUrl || img.url}
                  alt={img.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-14 object-cover"
                />
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
