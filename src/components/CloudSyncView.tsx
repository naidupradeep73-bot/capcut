import React, { useRef, useState } from 'react';
import {
  Cloud,
  CloudOff,
  Download,
  FileUp,
  History,
  Link2,
  LogIn,
  LogOut,
  MessageSquare,
  RefreshCw,
  Trash2,
  Users,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { MediaAssetItem, ProjectData, ProjectVersionSnapshot } from '../engine/types';

export interface TeamCommentItem {
  id: string;
  authorName: string;
  timecodeSec: number;
  body: string;
  resolved: boolean;
  createdAt: number;
}

interface CloudSyncViewProps {
  user: User | null;
  isOnline: boolean;
  syncMessage: string;
  project: ProjectData;
  versions: ProjectVersionSnapshot[];
  mediaAssets: MediaAssetItem[];
  comments: TeamCommentItem[];
  proxyEnabled: boolean;
  proxyResolution: '360p' | '540p';
  autosaveSec: number;
  onSignIn: () => void;
  onSignOut: () => void;
  onSyncNow: () => void;
  onSaveVersion: (label: string) => void;
  onRestoreVersion: (snapshot: ProjectVersionSnapshot) => void;
  onDeleteVersion: (versionId: string) => void;
  onExportProjectJson: () => void;
  onImportProjectJson: (file: File) => void;
  onRelinkMedia: (mediaId: string, file: File) => void;
  onGenerateProxy: (mediaId: string) => void;
  onToggleProxyMode: (enabled: boolean) => void;
  onChangeProxyResolution: (res: '360p' | '540p') => void;
  onChangeAutosaveSec: (sec: number) => void;
  onAddComment: (timecodeSec: number, body: string) => void;
  onToggleResolveComment: (commentId: string) => void;
  onInviteCollaborator: (uidOrEmail: string) => void;
}

export const CloudSyncView: React.FC<CloudSyncViewProps> = ({
  user,
  isOnline,
  syncMessage,
  project,
  versions,
  mediaAssets,
  comments,
  proxyEnabled,
  proxyResolution,
  autosaveSec,
  onSignIn,
  onSignOut,
  onSyncNow,
  onSaveVersion,
  onRestoreVersion,
  onDeleteVersion,
  onExportProjectJson,
  onImportProjectJson,
  onRelinkMedia,
  onGenerateProxy,
  onToggleProxyMode,
  onChangeProxyResolution,
  onChangeAutosaveSec,
  onAddComment,
  onToggleResolveComment,
  onInviteCollaborator,
}) => {
  const [versionLabel, setVersionLabel] = useState('');
  const [commentBody, setCommentBody] = useState('');
  const [commentTime, setCommentTime] = useState(0);
  const [collabInput, setCollabInput] = useState('');
  const importInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <div className="space-y-4">
      {/* Account & Cross-Device Offline Sync Status */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161F] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">Cross-Device Cloud Account</h2>
            {isOnline ? (
              <Cloud className="w-5 h-5 text-emerald-500" />
            ) : (
              <CloudOff className="w-5 h-5 text-amber-500" />
            )}
          </div>
          {user ? (
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <img
                  src={user.photoURL || '/src/assets/images/creator_avatar_default_1796959040968.jpg'}
                  alt={user.displayName || 'Account avatar'}
                  referrerPolicy="no-referrer"
                  className="w-10 h-10 rounded-full object-cover"
                />
                <div className="min-w-0">
                  <div className="text-sm font-medium truncate">{user.displayName || 'Signed In Editor'}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">{user.email}</div>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={onSyncNow}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-cyan-600 text-white text-xs font-semibold hover:bg-cyan-500"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Sync Now
                </button>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs"
                >
                  <LogOut className="w-3.5 h-3.5" /> Sign Out
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Sign in with Google to sync projects seamlessly between your laptop and phone. All edits are cached offline in IndexedDB and Firestore local cache automatically.
              </p>
              <button
                type="button"
                onClick={onSignIn}
                className="flex items-center gap-2 px-4 py-2 rounded-lg bg-cyan-600 text-white text-xs font-semibold hover:bg-cyan-500"
              >
                <LogIn className="w-4 h-4" /> Sign In for Cross-Device Sync
              </button>
            </div>
          )}
          <div className="text-xs text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-200 dark:border-slate-800">
            Status: <span className="font-medium text-slate-800 dark:text-slate-200">{syncMessage}</span>
          </div>
        </div>

        {/* Project Backup, Import/Export & Autosave */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161F] p-5 space-y-3">
          <h2 className="text-base font-semibold">Project Portability & Recovery</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Export timeline metadata as portable `.capcutplus.json` files or configure offline autosave intervals.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onExportProjectJson}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-slate-800 text-white text-xs font-medium"
            >
              <Download className="w-3.5 h-3.5" /> Export Project File
            </button>
            <input
              ref={importInputRef}
              type="file"
              accept=".json"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onImportProjectJson(f);
              }}
              className="hidden"
              aria-label="Import project JSON file"
            />
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium"
            >
              <FileUp className="w-3.5 h-3.5" /> Import Project File
            </button>
          </div>
          <div className="pt-2">
            <label htmlFor="autosave-sec" className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
              Autosave & Crash Recovery Interval ({autosaveSec}s)
            </label>
            <input
              id="autosave-sec"
              type="range"
              min={5}
              max={60}
              step={5}
              value={autosaveSec}
              onChange={(e) => onChangeAutosaveSec(Number(e.target.value))}
              className="w-full accent-cyan-500"
            />
          </div>
        </div>

        {/* Proxy Editing Controls */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161F] p-5 space-y-3">
          <h2 className="text-base font-semibold">Proxy Editing Performance</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Generate lightweight preview proxies for large videos on mobile/laptop. Final export always relinks original media.
          </p>
          <label className="flex items-center justify-between text-xs font-medium p-2.5 rounded-lg bg-slate-50 dark:bg-[#0B0D12]">
            <span>Use Proxy Playback in Timeline</span>
            <input
              type="checkbox"
              checked={proxyEnabled}
              onChange={(e) => onToggleProxyMode(e.target.checked)}
            />
          </label>
          <div>
            <label htmlFor="proxy-res" className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
              Proxy Target Resolution
            </label>
            <select
              id="proxy-res"
              value={proxyResolution}
              onChange={(e) => onChangeProxyResolution(e.target.value as '360p' | '540p')}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D12] text-xs"
            >
              <option value="360p">360p (Ultra-light mobile proxy)</option>
              <option value="540p">540p (Balanced laptop proxy)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Version History & Team Collaboration */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161F] p-5 space-y-3">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-cyan-500" />
            <h3 className="text-sm font-semibold">Project Version History</h3>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={versionLabel}
              onChange={(e) => setVersionLabel(e.target.value)}
              placeholder="Milestone label (e.g. Color Pass v2)..."
              aria-label="Version label"
              className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D12] text-xs"
            />
            <button
              type="button"
              onClick={() => {
                onSaveVersion(versionLabel.trim() || `Version ${versions.length + 1}`);
                setVersionLabel('');
              }}
              className="px-3.5 py-1.5 rounded-lg bg-cyan-600 text-white text-xs font-semibold"
            >
              Save Snapshot
            </button>
          </div>
          <div className="space-y-2 max-h-56 overflow-y-auto">
            {versions.length === 0 ? (
              <p className="text-xs text-slate-400">No saved version snapshots yet.</p>
            ) : (
              versions.map((v) => (
                <div
                  key={v.id}
                  className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="font-medium">{v.label}</div>
                    <div className="text-slate-400 font-mono">
                      v{v.versionNumber} · {new Date(v.createdAt).toLocaleString()}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onRestoreVersion(v)}
                      className="px-2.5 py-1 rounded bg-slate-900 dark:bg-slate-800 text-white"
                    >
                      Restore
                    </button>
                    {versions.length > 1 && (
                      <button
                        type="button"
                        aria-label={`Delete ${v.label}`}
                        onClick={() => onDeleteVersion(v.id)}
                        className="p-1 text-rose-500 hover:bg-rose-500/10 rounded"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Team Collaboration & Timecoded Comments */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161F] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-cyan-500" />
              <h3 className="text-sm font-semibold">Team Collaboration & Timecoded Notes</h3>
            </div>
            <span className="text-xs text-slate-400">{project.collaborators.length} Collaborators</span>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={collabInput}
              onChange={(e) => setCollabInput(e.target.value)}
              placeholder="Collaborator UID..."
              aria-label="Collaborator UID"
              className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D12] text-xs"
            />
            <button
              type="button"
              onClick={() => {
                if (collabInput.trim()) {
                  onInviteCollaborator(collabInput.trim());
                  setCollabInput('');
                }
              }}
              className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-800 text-white text-xs"
            >
              Add Editor
            </button>
          </div>

          <div className="flex gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <input
              type="number"
              min={0}
              step={0.5}
              value={commentTime}
              onChange={(e) => setCommentTime(Number(e.target.value))}
              aria-label="Comment timecode seconds"
              className="w-20 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D12] font-mono text-xs"
            />
            <input
              type="text"
              value={commentBody}
              onChange={(e) => setCommentBody(e.target.value)}
              placeholder="Add timecoded review comment..."
              aria-label="Review comment text"
              className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D12] text-xs"
            />
            <button
              type="button"
              onClick={() => {
                if (commentBody.trim()) {
                  onAddComment(commentTime, commentBody.trim());
                  setCommentBody('');
                }
              }}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-cyan-600 text-white text-xs"
            >
              <MessageSquare className="w-3.5 h-3.5" /> Post
            </button>
          </div>
          <div className="space-y-2 max-h-40 overflow-y-auto">
            {comments.map((c) => (
              <div
                key={c.id}
                className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#0B0D12] flex items-center justify-between gap-2 text-xs"
              >
                <div>
                  <span className="font-mono text-cyan-500 mr-2">{c.timecodeSec.toFixed(1)}s</span>
                  <span className={c.resolved ? 'line-through text-slate-400' : ''}>{c.body}</span>
                </div>
                <button
                  type="button"
                  onClick={() => onToggleResolveComment(c.id)}
                  className="text-[11px] px-2 py-1 rounded border border-slate-300 dark:border-slate-700"
                >
                  {c.resolved ? 'Reopen' : 'Resolve'}
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Media Library & Relink Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161F] p-5 space-y-3">
        <h3 className="text-sm font-semibold">Media Library, Proxy Status & Relinking</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <tr>
                <th className="py-2 pr-4">Asset</th>
                <th className="py-2 pr-4">Type</th>
                <th className="py-2 pr-4">Size</th>
                <th className="py-2 pr-4">Proxy</th>
                <th className="py-2">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {mediaAssets.map((m) => (
                <tr key={m.id}>
                  <td className="py-2 pr-4 font-medium">{m.name}</td>
                  <td className="py-2 pr-4 capitalize text-slate-500">{m.mediaType}</td>
                  <td className="py-2 pr-4 font-mono tabular-nums">{(m.fileSize / 1024).toFixed(0)} KB</td>
                  <td className="py-2 pr-4">
                    {m.proxyUrl ? 'Proxy Ready' : m.mediaType === 'video' ? 'Original Only' : 'N/A'}
                  </td>
                  <td className="py-2 flex items-center gap-2">
                    {m.mediaType === 'video' && (
                      <button
                        type="button"
                        onClick={() => onGenerateProxy(m.id)}
                        className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        Build Proxy
                      </button>
                    )}
                    <label className="flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800">
                      <Link2 className="w-3 h-3" /> Relink
                      <input
                        type="file"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) onRelinkMedia(m.id, f);
                        }}
                      />
                    </label>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
