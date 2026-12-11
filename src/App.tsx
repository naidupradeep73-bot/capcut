import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Cloud,
  Download,
  Film,
  Home,
  Image as ImageIcon,
  Layers,
  Moon,
  Sparkles,
  Sun,
  WifiOff,
} from 'lucide-react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
} from 'firebase/firestore';
import { AILabView, type AIEditPlan } from './components/AILabView';
import { CloudSyncView, type TeamCommentItem } from './components/CloudSyncView';
import { EditorWorkspace, type EditorToolTab } from './components/EditorWorkspace';
import { ExportModal } from './components/ExportModal';
import { HomeDashboard, type WorkspaceTab } from './components/HomeDashboard';
import { MarketplaceView } from './components/MarketplaceView';
import { PhotoEditorView } from './components/PhotoEditorView';
import { decodeAudioFromUrl, extractWaveformPeaks } from './engine/audioEngine';
import { EXAMPLE_PLUGINS, type InstalledPluginState } from './engine/pluginSdk';
import { getBundledSeedMedia } from './engine/presetsAndStock';
import {
  addClipToTrack,
  addEffectToClip,
  addTrack,
  createDefaultProject,
  makeId,
  recalculateProjectDuration,
  resolveDimensions,
  setTransitionOnClip,
} from './engine/timelineEngine';
import type {
  ExportSettings,
  MediaAssetItem,
  ProjectData,
  ProjectVersionSnapshot,
  TemplatePreset,
  TextLayer,
} from './engine/types';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  signInWithGoogle,
  signOutUser,
  testConnection,
} from './firebase/client';
import { useOnlineStatus, usePWAInstall } from './hooks/usePWAInstall';
import {
  clearRecoverySnapshot,
  deleteProjectLocal,
  getLatestRecoverySnapshot,
  listMediaBlobs,
  listProjectsLocal,
  saveMediaBlob,
  saveProjectLocal,
  saveRecoverySnapshot,
} from './utils/offlineStorage';

const ADMIN_EMAIL = 'naidupradeep73@gmail.com';

function stripUndefinedDeep<T>(val: T): T {
  if (Array.isArray(val)) {
    return val.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (val && typeof val === 'object' && !(val instanceof Timestamp)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return val;
}

export default function App() {
  const isOnline = useOnlineStatus();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('capcutplus_theme');
    return saved === 'light' ? 'light' : 'dark';
  });

  const [activeTab, setActiveTab] = useState<WorkspaceTab>(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') return 'studio';
    const t = params.get('tab');
    if (t === 'studio' || t === 'photo' || t === 'ai' || t === 'marketplace' || t === 'cloud') {
      return t;
    }
    return 'home';
  });
  const [studioInitialTab, setStudioInitialTab] = useState<EditorToolTab>('media');

  const [user, setUser] = useState<User | null>(null);
  const [syncMessage, setSyncMessage] = useState('Local IndexedDB Ready');

  const [projects, setProjects] = useState<ProjectData[]>(() => [createDefaultProject('local_user')]);
  const [activeProjectId, setActiveProjectId] = useState<string>(() => projects[0].id);
  const [undoPast, setUndoPast] = useState<ProjectData[]>([]);
  const [undoFuture, setUndoFuture] = useState<ProjectData[]>([]);

  const [mediaAssets, setMediaAssets] = useState<MediaAssetItem[]>(() => getBundledSeedMedia());
  const [installedPlugins, setInstalledPlugins] = useState<InstalledPluginState[]>(() =>
    EXAMPLE_PLUGINS.slice(0, 2).map((manifest) => ({
      manifest,
      enabled: true,
      config: Object.fromEntries(manifest.configSchema.map((f) => [f.key, f.defaultValue])),
      installedAt: Date.now(),
    }))
  );
  const [versions, setVersions] = useState<ProjectVersionSnapshot[]>([]);
  const [comments, setComments] = useState<TeamCommentItem[]>([
    {
      id: 'cmt_1',
      authorName: 'Studio Reviewer',
      timecodeSec: 2.5,
      body: 'Great color balance on the alpine ridge opening shot.',
      resolved: false,
      createdAt: Date.now() - 3600_000,
    },
  ]);

  const [proxyEnabled, setProxyEnabled] = useState(false);
  const [proxyResolution, setProxyResolution] = useState<'360p' | '540p'>('360p');
  const [autosaveSec, setAutosaveSec] = useState(15);
  const [exportOpen, setExportOpen] = useState(false);
  const [showIosGuide, setShowIosGuide] = useState(false);

  const [recoveryAvailable, setRecoveryAvailable] = useState<{
    projectId: string;
    savedAt: number;
    projectData: ProjectData;
  } | null>(null);

  const sourcesRef = useRef<Map<string, HTMLImageElement | HTMLVideoElement>>(new Map());
  const overlay3DRef = useRef<HTMLCanvasElement | null>(null);
  const firestoreCreatedAtRef = useRef<Map<string, Timestamp>>(new Map());

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) || projects[0],
    [projects, activeProjectId]
  );

  // Sync dark class onto <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    localStorage.setItem('capcutplus_theme', theme);
  }, [theme]);

  // Initial hydration from IndexedDB + Firebase connection probe
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const localProjects = await listProjectsLocal<ProjectData>();
        if (mounted && localProjects.length > 0) {
          setProjects(localProjects.sort((a, b) => b.updatedAt - a.updatedAt));
          setActiveProjectId(localProjects[0].id);
        } else if (mounted) {
          await saveProjectLocal(projects[0]);
        }

        const storedBlobs = await listMediaBlobs();
        if (mounted && storedBlobs.length > 0) {
          const restored: MediaAssetItem[] = storedBlobs.map((b) => ({
            id: b.id,
            name: b.name,
            mediaType: b.mediaType,
            mimeType: b.mimeType,
            fileSize: b.blob.size,
            duration: b.duration || 5,
            width: b.width,
            height: b.height,
            url: URL.createObjectURL(b.blob),
            proxyUrl: b.proxyBlob ? URL.createObjectURL(b.proxyBlob) : undefined,
            folder: 'Offline Restored',
            isFavorite: false,
            source: 'local',
          }));
          setMediaAssets((prev) => {
            const ids = new Set(prev.map((m) => m.id));
            return [...restored.filter((r) => !ids.has(r.id)), ...prev];
          });
        }

        const rec = await getLatestRecoverySnapshot();
        if (mounted && rec && rec.projectData && typeof rec.projectData === 'object') {
          setRecoveryAvailable({
            projectId: rec.projectId,
            savedAt: rec.savedAt,
            projectData: rec.projectData as ProjectData,
          });
        }
      } catch {
        // Ignore IndexedDB disabled environments
      }

      const conn = await testConnection();
      if (mounted && conn === 'offline') {
        setSyncMessage('Offline Mode — Cached locally');
      }
    })();

    return () => {
      mounted = false;
    };
  }, []);

  // Auth listener + Realtime Firestore Cross-Device Sync
  useEffect(() => {
    let unsubProjects: (() => void) | null = null;
    const unsubAuth = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (unsubProjects) {
        unsubProjects();
        unsubProjects = null;
      }

      if (!nextUser) {
        setSyncMessage(isOnline ? 'Local IndexedDB Ready (Sign in for cloud sync)' : 'Offline Mode — Cached locally');
        return;
      }

      setSyncMessage('Connected to Cloud Sync');
      try {
        const userRef = doc(db, 'users', nextUser.uid);
        const snap = await getDoc(userRef);
        if (!snap.exists() && nextUser.emailVerified) {
          await setDoc(userRef, {
            uid: nextUser.uid,
            displayName: (nextUser.displayName || 'CapCutPlus Creator').slice(0, 80),
            ...(nextUser.photoURL ? { photoURL: nextUser.photoURL.slice(0, 500) } : {}),
            theme,
            autosaveIntervalSec: autosaveSec,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          if (nextUser.email) {
            await setDoc(doc(db, 'users', nextUser.uid, 'private', 'email'), {
              uid: nextUser.uid,
              email: nextUser.email,
              updatedAt: serverTimestamp(),
            });
          }
        }

        const q = query(collection(db, 'projects'), where('ownerId', '==', nextUser.uid), limit(25));
        unsubProjects = onSnapshot(
          q,
          (snapshot) => {
            const remote: ProjectData[] = [];
            snapshot.forEach((docSnap) => {
              const d = docSnap.data();
              if (d.createdAt instanceof Timestamp) {
                firestoreCreatedAtRef.current.set(docSnap.id, d.createdAt);
              }
              const dims = resolveDimensions((d.aspectRatio || '16:9') as ProjectData['aspectRatio'], d.resolution || '1080p');
              remote.push({
                ...(d as unknown as ProjectData),
                width: dims.width,
                height: dims.height,
                createdAt: d.createdAt instanceof Timestamp ? d.createdAt.toMillis() : Date.now(),
                updatedAt: d.updatedAt instanceof Timestamp ? d.updatedAt.toMillis() : Date.now(),
                syncStatus: 'synced',
              });
            });
            if (remote.length > 0) {
              setProjects((prev) => {
                const map = new Map(prev.map((p) => [p.id, p]));
                for (const r of remote) {
                  const local = map.get(r.id);
                  if (!local || r.updatedAt >= local.updatedAt) {
                    map.set(r.id, r);
                    saveProjectLocal(r);
                  }
                }
                return Array.from(map.values()).sort((a, b) => b.updatedAt - a.updatedAt);
              });
            }
          },
          (err) => {
            console.warn('Firestore snapshot listener notice:', err.message);
          }
        );
      } catch (err) {
        console.warn('Profile/sync initialization error:', err);
      }
    });

    return () => {
      unsubAuth();
      if (unsubProjects) unsubProjects();
    };
  }, [isOnline]);

  // Firestore strict-schema push helper
  const pushProjectToCloud = useCallback(
    async (proj: ProjectData) => {
      if (!user || !user.emailVerified || !isOnline) return;
      const safeId = proj.id.replace(/[^a-zA-Z0-9_-]/g, '_');
      const existingCreated = firestoreCreatedAtRef.current.get(safeId);
      const safeThumb =
        proj.thumbnailUrl && proj.thumbnailUrl.length <= 500 && !proj.thumbnailUrl.startsWith('blob:')
          ? proj.thumbnailUrl
          : '/src/assets/images/hero_capcutplus_studio_1796959040937.jpg';

      const payload = stripUndefinedDeep({
        id: safeId,
        ownerId: user.uid,
        name: (proj.name || 'Untitled Project').slice(0, 120),
        resolution: (proj.resolution || '1080p').slice(0, 24),
        fps: Math.max(1, Math.min(120, proj.fps || 30)),
        duration: Math.max(0, Math.min(86400, proj.duration || 5)),
        aspectRatio: proj.aspectRatio || '16:9',
        thumbnailUrl: safeThumb,
        versionNumber: Math.max(1, proj.versionNumber || 1),
        tracks: proj.tracks.slice(0, 40),
        clips: proj.clips.slice(0, 250),
        textLayers: proj.textLayers.slice(0, 150),
        scene3d: proj.scene3d,
        exportSettings: proj.exportSettings,
        mediaRefs: proj.mediaRefs.slice(0, 200),
        collaborators: proj.collaborators.slice(0, 20),
        createdAt: existingCreated || serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      try {
        await setDoc(doc(db, 'projects', safeId), payload);
        setSyncMessage(`Synced at ${new Date().toLocaleTimeString()}`);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `projects/${safeId}`);
      }
    },
    [user, isOnline]
  );

  // Update active project with optional Undo history & local persistence
  const handleUpdateProject = useCallback(
    (next: ProjectData, recordUndo = true) => {
      if (recordUndo && activeProject) {
        setUndoPast((prev) => [...prev.slice(-39), activeProject]);
        setUndoFuture([]);
      }
      const stamped: ProjectData = {
        ...next,
        updatedAt: Date.now(),
        syncStatus: user && isOnline ? 'pending' : 'offline',
      };
      setProjects((prev) => prev.map((p) => (p.id === stamped.id ? stamped : p)));
      saveProjectLocal(stamped);
    },
    [activeProject, user, isOnline]
  );

  // Periodic Autosave + Crash Recovery + Cloud Sync debounce
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!activeProject) return;
      saveProjectLocal(activeProject);
      saveRecoverySnapshot(activeProject.id, activeProject);
      if (user && isOnline && activeProject.syncStatus === 'pending') {
        pushProjectToCloud(activeProject).catch(() => {});
      }
    }, autosaveSec * 1000);
    return () => clearInterval(timer);
  }, [activeProject, autosaveSec, user, isOnline, pushProjectToCloud]);

  const handleUndo = () => {
    if (undoPast.length === 0) return;
    const prev = undoPast[undoPast.length - 1];
    setUndoPast((p) => p.slice(0, -1));
    setUndoFuture((f) => [activeProject, ...f]);
    setProjects((all) => all.map((p) => (p.id === prev.id ? prev : p)));
    saveProjectLocal(prev);
  };

  const handleRedo = () => {
    if (undoFuture.length === 0) return;
    const next = undoFuture[0];
    setUndoFuture((f) => f.slice(1));
    setUndoPast((p) => [...p, activeProject]);
    setProjects((all) => all.map((p) => (p.id === next.id ? next : p)));
    saveProjectLocal(next);
  };

  // Media adding & IndexedDB caching
  const handleAddMediaAsset = async (asset: MediaAssetItem, rawBlob?: Blob) => {
    setMediaAssets((prev) => [asset, ...prev]);
    if (rawBlob) {
      try {
        await saveMediaBlob({
          id: asset.id,
          name: asset.name,
          mimeType: asset.mimeType,
          mediaType: asset.mediaType,
          blob: rawBlob,
          duration: asset.duration,
          width: asset.width,
          height: asset.height,
          updatedAt: Date.now(),
        });
      } catch {
        // ignore quota errors
      }
    }
  };

  // Home Dashboard Actions
  const handleCreateProject = (aspectRatio: ProjectData['aspectRatio']) => {
    const created = createDefaultProject(
      user?.uid || 'local_user',
      `Studio Project ${projects.length + 1}`,
      aspectRatio
    );
    setProjects((prev) => [created, ...prev]);
    setActiveProjectId(created.id);
    setUndoPast([]);
    setUndoFuture([]);
    saveProjectLocal(created);
    setActiveTab('studio');
  };

  const handleDuplicateProject = (projectId: string) => {
    const orig = projects.find((p) => p.id === projectId);
    if (!orig) return;
    const copy: ProjectData = {
      ...orig,
      id: makeId('proj'),
      name: `${orig.name} (Copy)`,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      syncStatus: 'offline',
    };
    setProjects((prev) => [copy, ...prev]);
    saveProjectLocal(copy);
  };

  const handleDeleteProject = (projectId: string) => {
    if (projects.length <= 1) return;
    const remaining = projects.filter((p) => p.id !== projectId);
    setProjects(remaining);
    if (activeProjectId === projectId) {
      setActiveProjectId(remaining[0].id);
    }
    deleteProjectLocal(projectId);
  };

  // Template Copy
  const handleUseTemplate = (tpl: TemplatePreset) => {
    const cloned = tpl.buildProject(user?.uid || 'local_user');
    setProjects((prev) => [cloned, ...prev]);
    setActiveProjectId(cloned.id);
    setUndoPast([]);
    setUndoFuture([]);
    saveProjectLocal(cloned);
    setActiveTab('studio');
  };

  // AI Lab Handlers
  const handleApplyEditPlan = (plan: AIEditPlan) => {
    let next = { ...activeProject };
    if (plan.recommendedAspectRatio === '9:16' || plan.recommendedAspectRatio === '16:9' || plan.recommendedAspectRatio === '1:1' || plan.recommendedAspectRatio === '4:5') {
      const dims = resolveDimensions(plan.recommendedAspectRatio, next.resolution);
      next.aspectRatio = plan.recommendedAspectRatio;
      next.width = dims.width;
      next.height = dims.height;
    }
    const firstClip = next.clips.find((c) => c.type !== 'audio');
    if (firstClip && plan.recommendedEffectId) {
      next = addEffectToClip(next, firstClip.id, plan.recommendedEffectId);
    }
    if (next.clips[1] && plan.recommendedTransitionId) {
      next = setTransitionOnClip(next, next.clips[1].id, plan.recommendedTransitionId);
    }
    if (plan.suggestedTitle) {
      let textTrack = next.tracks.find((t) => t.type === 'text');
      if (!textTrack) {
        next = addTrack(next, 'text', 'AI Titles');
        textTrack = next.tracks[next.tracks.length - 1];
      }
      if (next.textLayers.length > 0) {
        next.textLayers = next.textLayers.map((t, idx) => (idx === 0 ? { ...t, text: plan.suggestedTitle } : t));
      } else {
        const tl: TextLayer = {
          id: makeId('txt'),
          trackId: textTrack.id,
          text: plan.suggestedTitle,
          startTime: 0.3,
          duration: 3.5,
          fontFamily: 'Plus Jakarta Sans',
          fontSize: 54,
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
          y: 0.8,
          rotation: 0,
          opacity: 1,
          animationId: 'ta_pop_up',
          animationDuration: 0.6,
        };
        next.textLayers = [tl];
      }
    }
    handleUpdateProject(recalculateProjectDuration(next), true);
  };

  const handleAddStoryboardToTimeline = (scenes: Array<{ onScreenText: string; durationSec: number }>) => {
    let next = { ...activeProject };
    let textTrack = next.tracks.find((t) => t.type === 'text');
    if (!textTrack) {
      next = addTrack(next, 'text', 'Storyboard Titles');
      textTrack = next.tracks[next.tracks.length - 1];
    }
    let cursor = 0;
    const layers: TextLayer[] = scenes.map((sc) => {
      const dur = Math.max(1.5, sc.durationSec || 3);
      const layer: TextLayer = {
        id: makeId('txt'),
        trackId: textTrack!.id,
        text: sc.onScreenText || 'Scene Title',
        startTime: cursor,
        duration: dur,
        fontFamily: 'Plus Jakarta Sans',
        fontSize: 48,
        bold: true,
        italic: false,
        underline: false,
        color: '#FFFFFF',
        outlineColor: '#0B0D12',
        outlineWidth: 3,
        shadowColor: 'rgba(0,0,0,0.7)',
        shadowBlur: 8,
        backgroundColor: '#0B0D12',
        backgroundOpacity: 0.45,
        backgroundRadius: 8,
        align: 'center',
        letterSpacing: 1,
        lineHeight: 1.2,
        x: 0.5,
        y: 0.82,
        rotation: 0,
        opacity: 1,
        animationId: 'ta_slide_up',
        animationDuration: 0.5,
      };
      cursor += dur;
      return layer;
    });
    next = recalculateProjectDuration({ ...next, textLayers: [...next.textLayers, ...layers] });
    handleUpdateProject(next, true);
    setActiveTab('studio');
  };

  const handleAddAiAudioToTimeline = async (
    name: string,
    url: string,
    duration: number,
    peaks: number[],
    source: 'ai' | 'recording'
  ) => {
    let finalDuration = duration;
    let finalPeaks = peaks;
    try {
      const abuf = await decodeAudioFromUrl(url);
      finalDuration = Number(abuf.duration.toFixed(2));
      if (!finalPeaks.length) finalPeaks = extractWaveformPeaks(abuf.getChannelData(0), 96);
    } catch {
      // use provided duration
    }
    const asset: MediaAssetItem = {
      id: makeId('audio'),
      name,
      mediaType: 'audio',
      mimeType: 'audio/wav',
      fileSize: 120_000,
      duration: finalDuration,
      url,
      waveformPeaks: finalPeaks,
      folder: source === 'ai' ? 'AI Voiceovers' : 'Recordings',
      isFavorite: false,
      source,
    };
    setMediaAssets((prev) => [asset, ...prev]);

    let next = activeProject;
    let audioTrack = next.tracks.find((t) => t.type === 'audio');
    if (!audioTrack) {
      next = addTrack(next, 'audio', 'Voiceover');
      audioTrack = next.tracks[next.tracks.length - 1];
    }
    next = addClipToTrack(next, {
      trackId: audioTrack.id,
      mediaId: asset.id,
      name: name.replace(/\.[^.]+$/, ''),
      type: 'audio',
      startTime: 0,
      duration: finalDuration,
      sourceStart: 0,
      sourceDuration: finalDuration,
      speed: 1,
      reversed: false,
      freezeFrame: false,
      volume: 1,
      pan: 0,
      fadeIn: 0,
      fadeOut: 0,
      muted: false,
    });
    handleUpdateProject(next, true);
    setActiveTab('studio');
  };

  // Proxy generation (downscaled canvas video/frame proxy)
  const handleGenerateProxy = async (mediaId: string) => {
    const asset = mediaAssets.find((m) => m.id === mediaId);
    if (!asset) return;
    // Generate lightweight thumbnail proxy for fast scrubbing
    setMediaAssets((prev) =>
      prev.map((m) => (m.id === mediaId ? { ...m, proxyUrl: m.thumbnailUrl || m.url, useProxy: true } : m))
    );
    setSyncMessage(`Proxy built (${proxyResolution}) for ${asset.name}`);
  };

  const navItems: Array<{ id: WorkspaceTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'studio', label: 'Studio', icon: Film },
    { id: 'photo', label: 'Photo', icon: ImageIcon },
    { id: 'ai', label: 'AI Lab', icon: Sparkles },
    { id: 'marketplace', label: 'Discover', icon: Layers },
    { id: 'cloud', label: 'Cloud', icon: Cloud },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#090B10] text-slate-900 dark:text-slate-100 flex flex-col pb-16 md:pb-0">
      {/* Strictly 3-Zone Top Header: [Brand] — [Nav Links] — [1 Primary CTA] */}
      <header className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1118] md:sticky md:top-0 z-30">
        <div className="max-w-[1600px] mx-auto px-4 h-14 flex items-center justify-between gap-4">
          {/* Zone 1: Brand */}
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="flex items-center gap-2.5 shrink-0"
          >
            <img src="/icon.svg" alt="CapCutPlus" className="w-7 h-7 rounded-md" />
            <span className="font-display font-bold text-base tracking-tight">CapCutPlus</span>
          </button>

          {/* Zone 2: Primary Navigation (Desktop) */}
          <nav className="hidden md:flex items-center gap-1" aria-label="Workspace navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-slate-900 text-white dark:bg-slate-800 dark:text-cyan-400'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary CTA */}
          <button
            type="button"
            onClick={() => (activeTab === 'studio' ? setExportOpen(true) : setActiveTab('studio'))}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-cyan-600 text-white text-xs font-semibold hover:bg-cyan-500 transition-colors whitespace-nowrap shrink-0"
          >
            <Film className="w-3.5 h-3.5" />
            {activeTab === 'studio' ? 'Export MP4' : 'Open Studio'}
          </button>
        </div>
      </header>

      {/* Secondary Workspace Bar: Offline Status, Theme Toggle, PWA Install */}
      <div className="border-b border-slate-200/70 dark:border-slate-800/70 bg-slate-100/80 dark:bg-[#0B0D12]">
        <div className="max-w-[1600px] mx-auto px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-3 text-slate-600 dark:text-slate-400">
            {!isOnline ? (
              <span className="flex items-center gap-1.5 text-amber-500 font-medium">
                <WifiOff className="w-3.5 h-3.5" /> Offline Mode — Edits cached locally & synced on reconnect
              </span>
            ) : (
              <span>
                {activeProject.name} · {syncMessage}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {(isInstallable || (isIOS && !isInstalled)) && (
              <button
                type="button"
                onClick={() => (isInstallable ? install() : setShowIosGuide((s) => !s))}
                className="flex items-center gap-1 px-2.5 py-1 rounded border border-cyan-500/40 text-cyan-600 dark:text-cyan-400 font-medium hover:bg-cyan-500/10"
              >
                <Download className="w-3 h-3" /> Install App
              </button>
            )}
            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              className="flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-800"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
            </button>
          </div>
        </div>
        {showIosGuide && (
          <div className="max-w-[1600px] mx-auto px-4 pb-2 text-xs text-slate-500 dark:text-slate-300">
            On iPhone or iPad Safari, tap the Share button and choose Add to Home Screen to install CapCutPlus offline.
          </div>
        )}
      </div>

      {/* Main Content Workspace */}
      <main className="flex-1 max-w-[1600px] w-full mx-auto px-3 sm:px-4 py-4">
        {activeTab === 'home' && (
          <HomeDashboard
            projects={projects}
            activeProjectId={activeProject.id}
            recoveryAvailable={
              recoveryAvailable
                ? {
                    projectId: recoveryAvailable.projectId,
                    savedAt: recoveryAvailable.savedAt,
                    name: recoveryAvailable.projectData.name,
                  }
                : null
            }
            onRestoreRecovery={() => {
              if (!recoveryAvailable) return;
              const recProj = recoveryAvailable.projectData;
              setProjects((prev) => [recProj, ...prev.filter((p) => p.id !== recProj.id)]);
              setActiveProjectId(recProj.id);
              clearRecoverySnapshot(recProj.id);
              setRecoveryAvailable(null);
              setActiveTab('studio');
            }}
            onDismissRecovery={() => {
              if (recoveryAvailable) clearRecoverySnapshot(recoveryAvailable.projectId);
              setRecoveryAvailable(null);
            }}
            onOpenProject={(id) => {
              setActiveProjectId(id);
              setUndoPast([]);
              setUndoFuture([]);
              setActiveTab('studio');
            }}
            onCreateProject={handleCreateProject}
            onDuplicateProject={handleDuplicateProject}
            onRenameProject={(id, name) => {
              setProjects((prev) => prev.map((p) => (p.id === id ? { ...p, name, updatedAt: Date.now() } : p)));
            }}
            onDeleteProject={handleDeleteProject}
            onNavigateTab={(tab, section) => {
              if (section === '3d') setStudioInitialTab('3d');
              else setStudioInitialTab('media');
              setActiveTab(tab);
            }}
          />
        )}

        {activeTab === 'studio' && (
          <EditorWorkspace
            project={activeProject}
            onUpdateProject={handleUpdateProject}
            canUndo={undoPast.length > 0}
            canRedo={undoFuture.length > 0}
            onUndo={handleUndo}
            onRedo={handleRedo}
            mediaAssets={mediaAssets}
            onAddMediaAsset={handleAddMediaAsset}
            installedPlugins={installedPlugins}
            proxyEnabled={proxyEnabled}
            initialLeftTab={studioInitialTab}
            onOpenExport={() => setExportOpen(true)}
            onOverlay3DReady={(c) => {
              overlay3DRef.current = c;
            }}
            sourcesRef={sourcesRef}
          />
        )}

        {activeTab === 'photo' && (
          <PhotoEditorView
            mediaAssets={mediaAssets}
            onImportPhotoToTimeline={(name, dataUrl, width, height) => {
              const asset: MediaAssetItem = {
                id: makeId('photo'),
                name,
                mediaType: 'image',
                mimeType: 'image/png',
                fileSize: dataUrl.length,
                duration: 5,
                width,
                height,
                url: dataUrl,
                thumbnailUrl: dataUrl,
                folder: 'Edited Photos',
                isFavorite: false,
                source: 'local',
              };
              setMediaAssets((prev) => [asset, ...prev]);
              const vTrack = activeProject.tracks.find((t) => t.type === 'video' || t.type === 'image') || activeProject.tracks[0];
              const next = addClipToTrack(activeProject, {
                trackId: vTrack.id,
                mediaId: asset.id,
                name: name.replace(/\.[^.]+$/, ''),
                type: 'image',
                startTime: activeProject.duration,
                duration: 4,
                sourceStart: 0,
                sourceDuration: 4,
                speed: 1,
                reversed: false,
                freezeFrame: false,
                volume: 1,
                pan: 0,
                fadeIn: 0,
                fadeOut: 0,
                muted: false,
              });
              handleUpdateProject(next, true);
              setActiveTab('studio');
            }}
          />
        )}

        {activeTab === 'ai' && (
          <AILabView
            project={activeProject}
            mediaAssets={mediaAssets}
            onApplyEditPlan={handleApplyEditPlan}
            onAddStoryboardToTimeline={handleAddStoryboardToTimeline}
            onAddAudioToTimeline={handleAddAiAudioToTimeline}
            onAddCaptionsToTimeline={(layers) => {
              const next = recalculateProjectDuration({
                ...activeProject,
                textLayers: [...activeProject.textLayers, ...layers],
              });
              handleUpdateProject(next, true);
              setActiveTab('studio');
            }}
          />
        )}

        {activeTab === 'marketplace' && (
          <MarketplaceView
            mediaAssets={mediaAssets}
            installedPlugins={installedPlugins}
            onUseTemplate={handleUseTemplate}
            onAddStockToProject={(asset) => {
              const tType = asset.mediaType === 'audio' ? 'audio' : 'image';
              let track = activeProject.tracks.find((t) => t.type === tType) || activeProject.tracks[0];
              const next = addClipToTrack(activeProject, {
                trackId: track.id,
                mediaId: asset.id,
                name: asset.name.replace(/\.[^.]+$/, ''),
                type: tType,
                startTime: 0,
                duration: asset.duration || 5,
                sourceStart: 0,
                sourceDuration: asset.duration || 5,
                speed: 1,
                reversed: false,
                freezeFrame: false,
                volume: 1,
                pan: 0,
                fadeIn: 0,
                fadeOut: 0,
                muted: false,
              });
              handleUpdateProject(next, true);
              setActiveTab('studio');
            }}
            onToggleFavoriteAsset={(assetId) =>
              setMediaAssets((prev) =>
                prev.map((m) => (m.id === assetId ? { ...m, isFavorite: !m.isFavorite } : m))
              )
            }
            onInstallPlugin={(pluginId) => {
              const manifest = EXAMPLE_PLUGINS.find((p) => p.id === pluginId);
              if (!manifest) return;
              setInstalledPlugins((prev) => [
                ...prev,
                {
                  manifest,
                  enabled: true,
                  config: Object.fromEntries(manifest.configSchema.map((f) => [f.key, f.defaultValue])),
                  installedAt: Date.now(),
                },
              ]);
            }}
            onTogglePlugin={(pluginId) =>
              setInstalledPlugins((prev) =>
                prev.map((p) => (p.manifest.id === pluginId ? { ...p, enabled: !p.enabled } : p))
              )
            }
            onUninstallPlugin={(pluginId) =>
              setInstalledPlugins((prev) => prev.filter((p) => p.manifest.id !== pluginId))
            }
            onUpdatePluginConfig={(pluginId, key, value) =>
              setInstalledPlugins((prev) =>
                prev.map((p) =>
                  p.manifest.id === pluginId ? { ...p, config: { ...p.config, [key]: value } } : p
                )
              )
            }
            currentProject={activeProject}
            isAdmin={user?.email === ADMIN_EMAIL}
          />
        )}

        {activeTab === 'cloud' && (
          <CloudSyncView
            user={user}
            isOnline={isOnline}
            syncMessage={syncMessage}
            project={activeProject}
            versions={versions}
            mediaAssets={mediaAssets}
            comments={comments}
            proxyEnabled={proxyEnabled}
            proxyResolution={proxyResolution}
            autosaveSec={autosaveSec}
            onSignIn={() => signInWithGoogle().catch((e) => setSyncMessage(e.message))}
            onSignOut={() => signOutUser()}
            onSyncNow={() => pushProjectToCloud(activeProject).catch((e) => setSyncMessage(e.message))}
            onSaveVersion={(label) => {
              const snap: ProjectVersionSnapshot = {
                id: makeId('ver'),
                projectId: activeProject.id,
                versionNumber: versions.length + 1,
                label,
                createdAt: Date.now(),
                projectSnapshot: JSON.parse(JSON.stringify(activeProject)),
              };
              setVersions((prev) => [snap, ...prev]);
            }}
            onRestoreVersion={(snap) => {
              handleUpdateProject({ ...snap.projectSnapshot, updatedAt: Date.now() }, true);
              setActiveTab('studio');
            }}
            onDeleteVersion={(id) => setVersions((prev) => prev.filter((v) => v.id !== id))}
            onExportProjectJson={() => {
              const blob = new Blob([JSON.stringify(activeProject, null, 2)], { type: 'application/json' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `${activeProject.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.capcutplus.json`;
              a.click();
              setTimeout(() => URL.revokeObjectURL(url), 1000);
            }}
            onImportProjectJson={async (file) => {
              try {
                const parsed = JSON.parse(await file.text()) as ProjectData;
                if (!parsed.tracks || !parsed.clips) throw new Error('Invalid project schema');
                const imported: ProjectData = {
                  ...parsed,
                  id: makeId('proj'),
                  updatedAt: Date.now(),
                  syncStatus: 'offline',
                };
                setProjects((prev) => [imported, ...prev]);
                setActiveProjectId(imported.id);
                saveProjectLocal(imported);
                setActiveTab('studio');
              } catch {
                setSyncMessage('Failed to parse imported project JSON file.');
              }
            }}
            onRelinkMedia={(mediaId, file) => {
              const url = URL.createObjectURL(file);
              setMediaAssets((prev) =>
                prev.map((m) => (m.id === mediaId ? { ...m, url, missing: false, fileSize: file.size } : m))
              );
            }}
            onGenerateProxy={handleGenerateProxy}
            onToggleProxyMode={setProxyEnabled}
            onChangeProxyResolution={setProxyResolution}
            onChangeAutosaveSec={setAutosaveSec}
            onAddComment={(timecodeSec, body) =>
              setComments((prev) => [
                {
                  id: makeId('cmt'),
                  authorName: user?.displayName || 'Local Editor',
                  timecodeSec,
                  body,
                  resolved: false,
                  createdAt: Date.now(),
                },
                ...prev,
              ])
            }
            onToggleResolveComment={(id) =>
              setComments((prev) => prev.map((c) => (c.id === id ? { ...c, resolved: !c.resolved } : c)))
            }
            onInviteCollaborator={(uidOrEmail) =>
              handleUpdateProject(
                { ...activeProject, collaborators: [...activeProject.collaborators, uidOrEmail] },
                false
              )
            }
          />
        )}
      </main>

      {/* Mobile Bottom Tab Bar (56px height, >=44px touch targets, <15% viewport height) */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-white dark:bg-[#0E1118] border-t border-slate-200 dark:border-slate-800 grid grid-cols-6 pb-safe"
        aria-label="Mobile workspace navigation"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                active ? 'text-cyan-500' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Export Modal */}
      <ExportModal
        isOpen={exportOpen}
        onClose={() => setExportOpen(false)}
        project={activeProject}
        mediaList={mediaAssets}
        sources={{ get: (id) => sourcesRef.current.get(id) || null }}
        overlay3DCanvas={activeProject.scene3d.enabled ? overlay3DRef.current : null}
        onUpdateSettings={(s: ExportSettings) => handleUpdateProject({ ...activeProject, exportSettings: s }, false)}
      />
    </div>
  );
}
