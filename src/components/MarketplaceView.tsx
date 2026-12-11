import React, { useState } from 'react';
import { Check, Download, Heart, Play, Plus, Puzzle, Search, ShieldCheck } from 'lucide-react';
import { EXAMPLE_PLUGINS, STUDIO_SDK_VERSION, type InstalledPluginState, validatePluginManifest } from '../engine/pluginSdk';
import { MARKETPLACE_TEMPLATES } from '../engine/presetsAndStock';
import type { MediaAssetItem, ProjectData, TemplatePreset } from '../engine/types';

interface MarketplaceViewProps {
  mediaAssets: MediaAssetItem[];
  installedPlugins: InstalledPluginState[];
  onUseTemplate: (template: TemplatePreset) => void;
  onAddStockToProject: (asset: MediaAssetItem) => void;
  onToggleFavoriteAsset: (assetId: string) => void;
  onInstallPlugin: (pluginId: string) => void;
  onTogglePlugin: (pluginId: string) => void;
  onUninstallPlugin: (pluginId: string) => void;
  onUpdatePluginConfig: (pluginId: string, key: string, value: number | boolean | string) => void;
  currentProject: ProjectData;
  isAdmin: boolean;
}

export const MarketplaceView: React.FC<MarketplaceViewProps> = ({
  mediaAssets,
  installedPlugins,
  onUseTemplate,
  onAddStockToProject,
  onToggleFavoriteAsset,
  onInstallPlugin,
  onTogglePlugin,
  onUninstallPlugin,
  onUpdatePluginConfig,
  currentProject,
  isAdmin,
}) => {
  const [section, setSection] = useState<'templates' | 'stock' | 'plugins' | 'creator'>('templates');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [previewAudioUrl, setPreviewAudioUrl] = useState('');
  const [customTemplates, setCustomTemplates] = useState<TemplatePreset[]>([]);
  const [subTitle, setSubTitle] = useState('');
  const [subCategory, setSubCategory] = useState('YouTube Videos');
  const [subDesc, setSubDesc] = useState('');
  const [subMsg, setSubMsg] = useState('');

  const allTemplates = [...MARKETPLACE_TEMPLATES, ...customTemplates];
  const templateCategories = ['All', 'Travel Videos', 'Instagram Reels', 'Product Advertisements', 'YouTube Videos'];

  const filteredTemplates = allTemplates.filter((t) => {
    const catOk = categoryFilter === 'All' || t.category === categoryFilter;
    const qOk = !search || t.title.toLowerCase().includes(search.toLowerCase()) || t.description.toLowerCase().includes(search.toLowerCase());
    return catOk && qOk && (t.status === 'approved' || isAdmin);
  });

  const stockAssets = mediaAssets.filter((m) => {
    if (m.source !== 'stock') return false;
    return !search || m.name.toLowerCase().includes(search.toLowerCase()) || m.folder.toLowerCase().includes(search.toLowerCase());
  });

  const handleSubmitTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subTitle.trim()) return;
    const nextTpl: TemplatePreset = {
      id: `tpl_user_${Date.now().toString(36)}`,
      title: subTitle.trim(),
      description: subDesc.trim() || 'Creator-submitted multitrack template.',
      category: subCategory,
      aspectRatio: currentProject.aspectRatio,
      duration: currentProject.duration,
      thumbnailUrl: currentProject.thumbnailUrl,
      creatorName: 'You (Creator)',
      isFree: true,
      licenseName: 'CC-BY 4.0 · Creator Marketplace License',
      usageCount: 0,
      status: isAdmin ? 'approved' : 'pending',
      buildProject: (ownerId) => ({
        ...currentProject,
        id: `proj_${Date.now().toString(36)}`,
        ownerId,
        name: `${subTitle.trim()} Copy`,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      }),
    };
    setCustomTemplates((prev) => [nextTpl, ...prev]);
    setSubTitle('');
    setSubDesc('');
    setSubMsg(isAdmin ? 'Template published & approved.' : 'Template submitted for admin review.');
  };

  const approveTemplate = (id: string) => {
    setCustomTemplates((prev) => prev.map((t) => (t.id === id ? { ...t, status: 'approved' } : t)));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161F]">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'templates', label: 'Templates' },
            { id: 'stock', label: 'Stock Media & Audio' },
            { id: 'plugins', label: 'Plugin Marketplace & SDK' },
            { id: 'creator', label: 'Creator & Review' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id as typeof section)}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                section === tab.id
                  ? 'bg-cyan-600 text-white'
                  : 'bg-slate-100 dark:bg-[#0B0D12] text-slate-600 dark:text-slate-300'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search templates, stock, plugins..."
            aria-label="Search marketplace"
            className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D12] text-xs"
          />
        </div>
      </div>

      {/* Templates */}
      {section === 'templates' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {templateCategories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                  categoryFilter === cat
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'bg-white dark:bg-[#13161F] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {filteredTemplates.map((tpl) => (
              <div
                key={tpl.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161F] overflow-hidden flex flex-col"
              >
                <div className="relative aspect-video bg-slate-900">
                  <img
                    src={tpl.thumbnailUrl}
                    alt={tpl.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                  <div>
                    <h3 className="text-sm font-semibold">{tpl.title}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">{tpl.description}</p>
                    <div className="mt-2 text-xs text-slate-400">
                      {tpl.category} · {tpl.aspectRatio} · {tpl.duration}s · {tpl.isFree ? 'Free' : 'Paid'}
                    </div>
                    <div className="mt-1 text-[11px] text-slate-400">{tpl.licenseName}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onUseTemplate(tpl)}
                    className="w-full py-2 rounded-lg bg-cyan-600 text-white text-xs font-semibold hover:bg-cyan-500 transition-colors"
                  >
                    Use Template
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Stock Media */}
      {section === 'stock' && (
        <div className="space-y-4">
          {previewAudioUrl && (
            <div className="p-3 rounded-xl border border-cyan-500/30 bg-white dark:bg-[#13161F] flex items-center gap-3">
              <span className="text-xs font-medium">Audio Preview:</span>
              <audio controls autoPlay src={previewAudioUrl} className="h-8 flex-1" />
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {stockAssets.map((asset) => (
              <div
                key={asset.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161F] p-4 flex flex-col justify-between space-y-3"
              >
                <div className="flex items-start gap-3">
                  {asset.mediaType === 'image' ? (
                    <img
                      src={asset.thumbnailUrl || asset.url}
                      alt={asset.name}
                      referrerPolicy="no-referrer"
                      className="w-20 h-14 rounded-lg object-cover shrink-0 bg-slate-900"
                    />
                  ) : (
                    <div className="w-20 h-14 rounded-lg bg-slate-900 flex items-center justify-center shrink-0">
                      <button
                        type="button"
                        aria-label={`Preview ${asset.name}`}
                        onClick={() => setPreviewAudioUrl(asset.url)}
                        className="p-2 rounded-full bg-cyan-600 text-white"
                      >
                        <Play className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium truncate">{asset.name}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {asset.folder} · {asset.duration}s
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">{asset.licenseInfo}</div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onAddStockToProject(asset)}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg bg-slate-900 dark:bg-cyan-600 text-white text-xs font-medium hover:opacity-90"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add to Timeline
                  </button>
                  <button
                    type="button"
                    aria-label={`Favorite ${asset.name}`}
                    onClick={() => onToggleFavoriteAsset(asset.id)}
                    className={`p-2 rounded-lg border ${
                      asset.isFavorite
                        ? 'border-rose-500 text-rose-500 bg-rose-500/10'
                        : 'border-slate-200 dark:border-slate-700 text-slate-400'
                    }`}
                  >
                    <Heart className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Plugins & SDK */}
      {section === 'plugins' && (
        <div className="space-y-4">
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161F] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold">Sandboxed Plugin Ecosystem (SDK v{STUDIO_SDK_VERSION})</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Plugins declare strict manifest permissions and execute isolated from account credentials and private API keys.
              </p>
            </div>
            <span className="text-xs font-mono text-cyan-500">{installedPlugins.length} Installed</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {EXAMPLE_PLUGINS.filter(
              (p) => !search || p.name.toLowerCase().includes(search.toLowerCase()) || p.category.toLowerCase().includes(search.toLowerCase())
            ).map((plugin) => {
              const installed = installedPlugins.find((i) => i.manifest.id === plugin.id);
              const validation = validatePluginManifest(plugin);
              return (
                <div
                  key={plugin.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161F] p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <Puzzle className="w-4 h-4 text-cyan-500 shrink-0" />
                        <h3 className="text-sm font-semibold">{plugin.name}</h3>
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        v{plugin.version} · {plugin.author} · {plugin.category} · {plugin.license}
                      </div>
                    </div>
                    {validation.valid && (
                      <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" aria-label="Manifest verified" />
                    )}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">{plugin.description}</p>
                  <div className="text-[11px] text-slate-400">
                    Permissions: {plugin.permissions.join(', ')}
                  </div>

                  {installed && (
                    <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#0B0D12] space-y-2">
                      {plugin.configSchema.map((field) => (
                        <div key={field.key} className="flex items-center justify-between gap-2 text-xs">
                          <span>{field.label}</span>
                          {field.type === 'slider' && (
                            <input
                              type="range"
                              min={field.min ?? 0}
                              max={field.max ?? 100}
                              value={Number(installed.config[field.key] ?? field.defaultValue)}
                              onChange={(e) => onUpdatePluginConfig(plugin.id, field.key, Number(e.target.value))}
                              className="w-32 accent-cyan-500"
                            />
                          )}
                          {field.type === 'toggle' && (
                            <input
                              type="checkbox"
                              checked={Boolean(installed.config[field.key] ?? field.defaultValue)}
                              onChange={(e) => onUpdatePluginConfig(plugin.id, field.key, e.target.checked)}
                            />
                          )}
                          {field.type === 'color' && (
                            <input
                              type="color"
                              value={String(installed.config[field.key] ?? field.defaultValue)}
                              onChange={(e) => onUpdatePluginConfig(plugin.id, field.key, e.target.value)}
                            />
                          )}
                          {field.type === 'select' && (
                            <select
                              value={String(installed.config[field.key] ?? field.defaultValue)}
                              onChange={(e) => onUpdatePluginConfig(plugin.id, field.key, e.target.value)}
                              className="px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-700 text-xs"
                            >
                              {(field.options || []).map((opt) => (
                                <option key={opt} value={opt}>{opt}</option>
                              ))}
                            </select>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center gap-2 pt-1">
                    {!installed ? (
                      <button
                        type="button"
                        onClick={() => onInstallPlugin(plugin.id)}
                        className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-cyan-600 text-white text-xs font-medium hover:bg-cyan-500"
                      >
                        <Download className="w-3.5 h-3.5" /> Install Plugin
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => onTogglePlugin(plugin.id)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                            installed.enabled
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {installed.enabled ? 'Enabled' : 'Disabled'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onUninstallPlugin(plugin.id)}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs text-rose-500"
                        >
                          Uninstall
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Creator Submission & Admin Review */}
      {section === 'creator' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <form
            onSubmit={handleSubmitTemplate}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161F] p-5 space-y-3"
          >
            <h2 className="text-base font-semibold">Publish Current Project as Template</h2>
            <input
              type="text"
              required
              value={subTitle}
              onChange={(e) => setSubTitle(e.target.value)}
              placeholder="Template title..."
              aria-label="Template title"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D12] text-sm"
            />
            <select
              value={subCategory}
              onChange={(e) => setSubCategory(e.target.value)}
              aria-label="Template category"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D12] text-sm"
            >
              {templateCategories.filter((c) => c !== 'All').map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <textarea
              rows={3}
              value={subDesc}
              onChange={(e) => setSubDesc(e.target.value)}
              placeholder="Describe required media slots and style..."
              aria-label="Template description"
              className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D12] text-xs"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-cyan-600 text-white text-xs font-semibold hover:bg-cyan-500"
            >
              Submit Template for Review
            </button>
            {subMsg && <p className="text-xs text-emerald-500">{subMsg}</p>}
          </form>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161F] p-5 space-y-3">
            <h2 className="text-base font-semibold">Submission Queue</h2>
            {customTemplates.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No creator template submissions in queue yet.
              </p>
            ) : (
              customTemplates.map((t) => (
                <div key={t.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-medium">{t.title}</div>
                    <div className="text-xs text-slate-400">{t.category} · Status: {t.status}</div>
                  </div>
                  {isAdmin && t.status === 'pending' && (
                    <button
                      type="button"
                      onClick={() => approveTemplate(t.id)}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs"
                    >
                      <Check className="w-3.5 h-3.5" /> Approve
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
