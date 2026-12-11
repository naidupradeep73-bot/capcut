import React, { useEffect, useRef, useState } from 'react';
import { Download, Film, RefreshCw, X, AlertCircle, CheckCircle2 } from 'lucide-react';
import { exportProjectVideo, type MediaSourceElementMap } from '../engine/renderer';
import type { ExportSettings, MediaAssetItem, ProjectData } from '../engine/types';

export interface ExportJob {
  id: string;
  filename: string;
  format: ExportSettings['format'];
  resolution: ExportSettings['resolution'];
  status: 'queued' | 'rendering' | 'completed' | 'failed' | 'cancelled';
  progress: number;
  statusText: string;
  downloadUrl?: string;
  fileSizeBytes?: number;
  encoderUsed?: string;
  error?: string;
  settings: ExportSettings;
}

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  project: ProjectData;
  mediaList: MediaAssetItem[];
  sources: MediaSourceElementMap;
  overlay3DCanvas?: HTMLCanvasElement | null;
  onUpdateSettings: (settings: ExportSettings) => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  onClose,
  project,
  mediaList,
  sources,
  overlay3DCanvas,
  onUpdateSettings,
}) => {
  const [settings, setSettings] = useState<ExportSettings>(project.exportSettings);
  const [jobs, setJobs] = useState<ExportJob[]>([]);
  const abortMapRef = useRef<Map<string, AbortController>>(new Map());
  const processingRef = useRef(false);

  useEffect(() => {
    setSettings(project.exportSettings);
  }, [project.id]);

  // Cleanup object URLs on unmount
  useEffect(() => {
    return () => {
      jobs.forEach((j) => {
        if (j.downloadUrl) URL.revokeObjectURL(j.downloadUrl);
      });
    };
  }, []);

  const applyQualityPreset = (q: ExportSettings['quality']) => {
    const bitrateKbps = q === 'high' ? 12000 : q === 'balanced' ? 6000 : 2500;
    const next = { ...settings, quality: q, bitrateKbps };
    setSettings(next);
    onUpdateSettings(next);
  };

  const updateField = <K extends keyof ExportSettings>(key: K, val: ExportSettings[K]) => {
    const next = { ...settings, [key]: val };
    setSettings(next);
    onUpdateSettings(next);
  };

  const estimatedSizeMb = Number(
    (((settings.bitrateKbps + settings.audioBitrateKbps) * project.duration) / 8 / 1024).toFixed(2)
  );

  const enqueueExport = () => {
    const job: ExportJob = {
      id: `exp_${Date.now().toString(36)}`,
      filename: settings.filename || project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      format: settings.format,
      resolution: settings.resolution,
      status: 'queued',
      progress: 0,
      statusText: 'Waiting in render queue...',
      settings: { ...settings },
    };
    setJobs((prev) => [job, ...prev]);
  };

  // Process queue sequentially
  useEffect(() => {
    if (processingRef.current) return;
    const nextJob = jobs.find((j) => j.status === 'queued');
    if (!nextJob) return;

    processingRef.current = true;
    const controller = new AbortController();
    abortMapRef.current.set(nextJob.id, controller);

    setJobs((prev) =>
      prev.map((j) => (j.id === nextJob.id ? { ...j, status: 'rendering', statusText: 'Starting encoder...' } : j))
    );

    exportProjectVideo(
      project,
      mediaList,
      sources,
      nextJob.settings,
      (pct, statusText) => {
        setJobs((prev) =>
          prev.map((j) => (j.id === nextJob.id ? { ...j, progress: pct, statusText } : j))
        );
      },
      controller.signal,
      overlay3DCanvas
    )
      .then((res) => {
        const url = URL.createObjectURL(res.blob);
        setJobs((prev) =>
          prev.map((j) =>
            j.id === nextJob.id
              ? {
                  ...j,
                  status: 'completed',
                  progress: 100,
                  statusText: 'Ready for download',
                  downloadUrl: url,
                  filename: res.filename,
                  fileSizeBytes: res.blob.size,
                  encoderUsed: res.encoderUsed,
                }
              : j
          )
        );
      })
      .catch((err) => {
        const msg = err instanceof Error ? err.message : String(err);
        setJobs((prev) =>
          prev.map((j) =>
            j.id === nextJob.id
              ? {
                  ...j,
                  status: msg === 'Export cancelled' ? 'cancelled' : 'failed',
                  statusText: msg === 'Export cancelled' ? 'Cancelled by user' : 'Render error',
                  error: msg,
                }
              : j
          )
        );
      })
      .finally(() => {
        abortMapRef.current.delete(nextJob.id);
        processingRef.current = false;
      });
  }, [jobs, project, mediaList, sources, overlay3DCanvas]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
    >
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161F] text-slate-900 dark:text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 id="export-modal-title" className="text-lg font-semibold">
              Export Project Video
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {project.name} · {project.duration.toFixed(1)}s · {project.aspectRatio}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export modal"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="exp-filename" className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Output Filename
              </label>
              <input
                id="exp-filename"
                type="text"
                value={settings.filename}
                onChange={(e) => updateField('filename', e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D12] text-sm"
              />
            </div>

            <div>
              <label htmlFor="exp-format" className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Container Format
              </label>
              <select
                id="exp-format"
                value={settings.format}
                onChange={(e) => updateField('format', e.target.value as ExportSettings['format'])}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D12] text-sm"
              >
                <option value="mp4">MP4 (H.264 + AAC / Muxer)</option>
                <option value="webm">WebM (VP8/VP9 + Opus)</option>
                <option value="gif">Animated GIF (Looping)</option>
              </select>
            </div>

            <div>
              <label htmlFor="exp-res" className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Output Resolution
              </label>
              <select
                id="exp-res"
                value={settings.resolution}
                onChange={(e) => updateField('resolution', e.target.value as ExportSettings['resolution'])}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D12] text-sm"
              >
                <option value="source">Source ({project.width}x{project.height})</option>
                <option value="480p">480p (SD)</option>
                <option value="720p">720p (HD)</option>
                <option value="1080p">1080p (Full HD)</option>
                <option value="1440p">1440p (QHD)</option>
                <option value="2160p">2160p (4K Canvas Scale)</option>
              </select>
            </div>

            <div>
              <label htmlFor="exp-fps" className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Frame Rate
              </label>
              <select
                id="exp-fps"
                value={settings.fps}
                onChange={(e) => updateField('fps', Number(e.target.value) as 24 | 30 | 60)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D12] text-sm"
              >
                <option value={24}>24 fps (Cinema)</option>
                <option value={30}>30 fps (Standard)</option>
                <option value={60}>60 fps (Smooth)</option>
              </select>
            </div>
          </div>

          {settings.resolution === '2160p' && (
            <p className="text-xs text-amber-600 dark:text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2">
              Note: Exporting lower-resolution clips at 2160p scales the output canvas cleanly but does not synthesize genuine 4K camera sensor detail.
            </p>
          )}

          <div>
            <span className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
              Quality & Bitrate Profile
            </span>
            <div className="grid grid-cols-3 gap-2">
              {(['high', 'balanced', 'small'] as const).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => applyQualityPreset(q)}
                  className={`py-2 px-3 rounded-lg border text-xs font-medium capitalize transition-colors ${
                    settings.quality === q
                      ? 'border-cyan-500 bg-cyan-500/15 text-cyan-600 dark:text-cyan-300'
                      : 'border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {q === 'small' ? 'Smaller File' : `${q} Quality`}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="exp-bitrate" className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Video Bitrate ({settings.bitrateKbps} kbps)
              </label>
              <input
                id="exp-bitrate"
                type="range"
                min={1000}
                max={25000}
                step={500}
                value={settings.bitrateKbps}
                onChange={(e) => updateField('bitrateKbps', Number(e.target.value))}
                className="w-full accent-cyan-500"
              />
            </div>

            <div>
              <label htmlFor="exp-sr" className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Audio Sample Rate
              </label>
              <select
                id="exp-sr"
                value={settings.sampleRate}
                onChange={(e) => updateField('sampleRate', Number(e.target.value) as 44100 | 48000)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D12] text-sm"
              >
                <option value={48000}>48 kHz (Video Standard)</option>
                <option value={44100}>44.1 kHz</option>
              </select>
            </div>

            <div>
              <label htmlFor="exp-ch" className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Audio Channels
              </label>
              <select
                id="exp-ch"
                value={settings.channels}
                onChange={(e) => updateField('channels', e.target.value as 'stereo' | 'mono')}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D12] text-sm"
              >
                <option value="stereo">Stereo (2ch)</option>
                <option value="mono">Mono (1ch)</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              Estimated size: ~{estimatedSizeMb} MB · Audio: {settings.audioBitrateKbps} kbps
            </div>
            <button
              type="button"
              onClick={enqueueExport}
              className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-cyan-600 text-white text-sm font-semibold hover:bg-cyan-500 transition-colors whitespace-nowrap shrink-0"
            >
              <Film className="w-4 h-4" />
              Add to Render Queue
            </button>
          </div>

          {/* Render Queue & History */}
          {jobs.length > 0 && (
            <div className="space-y-3 pt-3 border-t border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-semibold">Render Queue & Export History</h3>
              <div className="space-y-2">
                {jobs.map((job) => (
                  <div
                    key={job.id}
                    className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0D12] space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-medium truncate">{job.filename}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {job.format.toUpperCase()} · {job.resolution} · {job.statusText}
                          {job.encoderUsed ? ` · ${job.encoderUsed}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {(job.status === 'rendering' || job.status === 'queued') && (
                          <button
                            type="button"
                            onClick={() => abortMapRef.current.get(job.id)?.abort()}
                            className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-xs hover:bg-slate-200 dark:hover:bg-slate-800"
                          >
                            Cancel
                          </button>
                        )}
                        {job.status === 'failed' && (
                          <button
                            type="button"
                            onClick={() =>
                              setJobs((prev) =>
                                prev.map((x) =>
                                  x.id === job.id
                                    ? { ...x, status: 'queued', progress: 0, error: undefined, statusText: 'Retrying...' }
                                    : x
                                )
                              )
                            }
                            className="flex items-center gap-1 px-3 py-1.5 rounded-md bg-slate-800 text-white text-xs"
                          >
                            <RefreshCw className="w-3.5 h-3.5" /> Retry
                          </button>
                        )}
                        {job.status === 'completed' && job.downloadUrl && (
                          <a
                            href={job.downloadUrl}
                            download={job.filename}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-500"
                          >
                            <Download className="w-3.5 h-3.5" />
                            Download ({((job.fileSizeBytes || 0) / 1024).toFixed(0)} KB)
                          </a>
                        )}
                      </div>
                    </div>

                    {job.status === 'rendering' && (
                      <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-cyan-500 transition-all duration-150"
                          style={{ width: `${job.progress}%` }}
                        />
                      </div>
                    )}

                    {job.status === 'failed' && job.error && (
                      <div className="flex items-center gap-1.5 text-xs text-rose-500">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{job.error}</span>
                      </div>
                    )}
                    {job.status === 'completed' && (
                      <div className="flex items-center gap-1.5 text-xs text-emerald-500">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>Exported with all timeline effects, transitions, keyframes, and mixed audio.</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
