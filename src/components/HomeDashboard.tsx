import React, { useState } from 'react';
import {
  Box,
  Check,
  Cloud,
  Copy,
  Edit3,
  Film,
  FolderPlus,
  Image as ImageIcon,
  Layers,
  Play,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { ProjectData } from '../engine/types';

export type WorkspaceTab = 'home' | 'studio' | 'photo' | 'ai' | 'marketplace' | 'cloud';

interface HomeDashboardProps {
  projects: ProjectData[];
  activeProjectId: string;
  recoveryAvailable: { projectId: string; savedAt: number; name?: string } | null;
  onRestoreRecovery: () => void;
  onDismissRecovery: () => void;
  onOpenProject: (projectId: string) => void;
  onCreateProject: (aspectRatio: ProjectData['aspectRatio']) => void;
  onDuplicateProject: (projectId: string) => void;
  onRenameProject: (projectId: string, name: string) => void;
  onDeleteProject: (projectId: string) => void;
  onNavigateTab: (tab: WorkspaceTab, studioSection?: '3d') => void;
}

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  projects,
  activeProjectId,
  recoveryAvailable,
  onRestoreRecovery,
  onDismissRecovery,
  onOpenProject,
  onCreateProject,
  onDuplicateProject,
  onRenameProject,
  onDeleteProject,
  onNavigateTab,
}) => {
  const [search, setSearch] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filteredProjects = projects.filter(
    (p) => !search.trim() || p.name.toLowerCase().includes(search.toLowerCase())
  );

  const quickTools = [
    {
      id: 'studio',
      title: 'Multitrack Video Editor',
      desc: '130+ real effects, 54 transitions, keyframes & WebCodecs MP4 export.',
      icon: Film,
      action: () => onNavigateTab('studio'),
    },
    {
      id: 'photo',
      title: 'Photo Retouch Studio',
      desc: 'Color grading, crop, flip, rotate, before/after & timeline send.',
      icon: ImageIcon,
      action: () => onNavigateTab('photo'),
    },
    {
      id: '3d',
      title: '3D Text & Motion',
      desc: 'Extruded PBR titles, GLB/GLTF import & studio rim lighting.',
      icon: Box,
      action: () => onNavigateTab('studio', '3d'),
    },
    {
      id: 'ai',
      title: 'AI Lab & Voiceover',
      desc: 'Natural language edit plans, TTS voices, captions & mic studio.',
      icon: Sparkles,
      action: () => onNavigateTab('ai'),
    },
    {
      id: 'marketplace',
      title: 'Templates & Plugins',
      desc: 'Editable templates, stock audio waveforms & sandboxed SDK.',
      icon: Layers,
      action: () => onNavigateTab('marketplace'),
    },
    {
      id: 'cloud',
      title: 'Offline Sync & Versions',
      desc: 'Cross-device Firestore sync, proxies, comments & snapshots.',
      icon: Cloud,
      action: () => onNavigateTab('cloud'),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Crash Recovery Banner */}
      {recoveryAvailable && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <RotateCcw className="w-5 h-5 text-amber-500 shrink-0" />
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Unsaved Studio Snapshot Available
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-300">
                {recoveryAvailable.name || 'Recent project'} · Saved {new Date(recoveryAvailable.savedAt).toLocaleTimeString()}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRestoreRecovery}
              className="px-3.5 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 transition-colors"
            >
              Restore Snapshot
            </button>
            <button
              type="button"
              onClick={onDismissRecovery}
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Editorial Hero Workspace Banner */}
      <section className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-[#0B0D12] min-h-[260px] flex items-end">
        <img
          src="/src/assets/images/hero_capcutplus_studio_1796959040937.jpg"
          alt="CapCutPlus creative editing workstation"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-50"
        />
        <div className="relative z-10 w-full bg-gradient-to-r from-[#090B10]/95 via-[#090B10]/80 to-transparent p-5 sm:p-8">
          <div className="max-w-2xl space-y-3">
            <div className="text-xs font-mono uppercase tracking-wider text-cyan-400">
              Cross-Device Offline + Cloud NLE Studio
            </div>
            <h1 className="text-xl sm:text-3xl font-bold tracking-tight text-white">
              Edit video, multitrack audio, 3D titles, and photos anywhere.
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Every effect, keyframe, transition, and audio filter renders identically in live preview and final MP4 export—online or offline across mobile and desktop.
            </p>
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => onNavigateTab('studio')}
                className="flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-lg bg-cyan-600 text-white text-xs sm:text-sm font-semibold hover:bg-cyan-500 transition-colors whitespace-nowrap shrink-0"
              >
                <Play className="w-4 h-4" /> Open Studio Editor
              </button>
              <button
                type="button"
                onClick={() => onCreateProject('16:9')}
                className="flex items-center gap-2 px-3.5 py-2.5 rounded-lg bg-white/10 border border-white/20 text-white text-xs sm:text-sm font-medium hover:bg-white/20 transition-colors whitespace-nowrap shrink-0"
              >
                <FolderPlus className="w-4 h-4" /> New 16:9 Project
              </button>
              <button
                type="button"
                onClick={() => onCreateProject('9:16')}
                className="flex items-center gap-2 px-3.5 py-2.5 rounded-lg bg-white/10 border border-white/20 text-white text-xs sm:text-sm font-medium hover:bg-white/20 transition-colors whitespace-nowrap shrink-0"
              >
                <FolderPlus className="w-4 h-4" /> New 9:16 Reel
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Studio Modules Grid */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold tracking-tight">Studio Capabilities</h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Desktop & mobile touch responsive
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {quickTools.map((tool) => {
            const Icon = tool.icon;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={tool.action}
                className="text-left p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161F] hover:border-cyan-500/60 transition-colors flex items-start gap-3.5"
              >
                <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-[#0B0D12] border border-slate-200 dark:border-slate-800 flex items-center justify-center shrink-0 text-cyan-600 dark:text-cyan-400">
                  <Icon className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold">{tool.title}</div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                    {tool.desc}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* My Projects Library */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold tracking-tight">My Projects ({projects.length})</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Saved automatically to IndexedDB offline storage and synced to Firestore when signed in.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter projects..."
                aria-label="Filter projects"
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#13161F] text-xs"
              />
            </div>
            {(['16:9', '9:16', '1:1', '4:5'] as const).map((ar) => (
              <button
                key={ar}
                type="button"
                onClick={() => onCreateProject(ar)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#13161F] text-xs font-mono hover:border-cyan-500 transition-colors"
              >
                + {ar}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredProjects.map((proj) => {
            const isActive = proj.id === activeProjectId;
            return (
              <div
                key={proj.id}
                className={`rounded-xl border overflow-hidden bg-white dark:bg-[#13161F] flex flex-col justify-between transition-colors ${
                  isActive
                    ? 'border-cyan-500'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div>
                  <button
                    type="button"
                    onClick={() => onOpenProject(proj.id)}
                    className="w-full relative aspect-video bg-slate-950 block overflow-hidden group"
                  >
                    <img
                      src={proj.thumbnailUrl || '/src/assets/images/hero_capcutplus_studio_1796959040937.jpg'}
                      alt={proj.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/75 text-white font-mono text-[11px] tabular-nums">
                      {proj.duration.toFixed(1)}s · {proj.aspectRatio}
                    </div>
                  </button>

                  <div className="p-4 space-y-1.5">
                    {renamingId === proj.id ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={renameValue}
                          onChange={(e) => setRenameValue(e.target.value)}
                          aria-label="New project name"
                          className="flex-1 px-2.5 py-1 rounded border border-cyan-500 bg-slate-50 dark:bg-[#0B0D12] text-sm"
                          autoFocus
                        />
                        <button
                          type="button"
                          aria-label="Save project name"
                          onClick={() => {
                            if (renameValue.trim()) onRenameProject(proj.id, renameValue.trim());
                            setRenamingId(null);
                          }}
                          className="p-1.5 rounded bg-cyan-600 text-white"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label="Cancel rename"
                          onClick={() => setRenamingId(null)}
                          className="p-1.5 rounded border border-slate-300 dark:border-slate-700"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold truncate">{proj.name}</h3>
                        {isActive && (
                          <span className="text-[11px] font-mono text-cyan-500 shrink-0">Active</span>
                        )}
                      </div>
                    )}
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {proj.tracks.length} tracks · {proj.clips.length} clips · {proj.syncStatus === 'synced' ? 'Cloud Synced' : 'Saved Offline'}
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono">
                      Updated {new Date(proj.updatedAt).toLocaleString()}
                    </div>
                  </div>
                </div>

                <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800/70 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenProject(proj.id)}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-cyan-600 text-white text-xs font-medium hover:opacity-90"
                  >
                    Open in Studio
                  </button>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label={`Rename ${proj.name}`}
                      onClick={() => {
                        setRenamingId(proj.id);
                        setRenameValue(proj.name);
                      }}
                      className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Duplicate ${proj.name}`}
                      onClick={() => onDuplicateProject(proj.id)}
                      className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    {projects.length > 1 && (
                      confirmDeleteId === proj.id ? (
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteProject(proj.id);
                            setConfirmDeleteId(null);
                          }}
                          className="px-2 py-1 rounded bg-rose-600 text-white text-[11px] font-medium"
                        >
                          Confirm
                        </button>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Delete ${proj.name}`}
                          onClick={() => setConfirmDeleteId(proj.id)}
                          className="p-2 rounded-lg text-rose-500 hover:bg-rose-500/10"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
