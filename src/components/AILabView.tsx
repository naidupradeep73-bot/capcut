import React, { useEffect, useRef, useState } from 'react';
import { Mic, Pause, Play, Square, Sparkles, Volume2, Wand2, FileText, Subtitles, AlertCircle, Check } from 'lucide-react';
import { extractWaveformPeaks } from '../engine/audioEngine';
import { buildTextLayerFromCue, parseSubtitles } from '../engine/subtitles';
import type { MediaAssetItem, ProjectData, TextLayer } from '../engine/types';

export interface AIEditPlan {
  summary: string;
  recommendedAspectRatio: string;
  recommendedEffectId: string;
  recommendedTransitionId: string;
  suggestedTitle: string;
  exportPreset: string;
  steps: string[];
}

interface AILabViewProps {
  project: ProjectData;
  mediaAssets: MediaAssetItem[];
  onApplyEditPlan: (plan: AIEditPlan) => void;
  onAddStoryboardToTimeline: (scenes: Array<{ onScreenText: string; durationSec: number }>) => void;
  onAddAudioToTimeline: (name: string, url: string, duration: number, peaks: number[], source: 'ai' | 'recording') => void;
  onAddCaptionsToTimeline: (layers: TextLayer[]) => void;
}

export const AILabView: React.FC<AILabViewProps> = ({
  project,
  mediaAssets,
  onApplyEditPlan,
  onAddStoryboardToTimeline,
  onAddAudioToTimeline,
  onAddCaptionsToTimeline,
}) => {
  const [activeTab, setActiveTab] = useState<'assistant' | 'script' | 'voice' | 'captions'>('assistant');

  // 1. AI Assistant Edit Plan
  const [command, setCommand] = useState('Make this project punchy for YouTube Shorts with smooth transitions and a bold title.');
  const [planLoading, setPlanLoading] = useState(false);
  const [planError, setPlanError] = useState('');
  const [pendingPlan, setPendingPlan] = useState<AIEditPlan | null>(null);
  const [planApplied, setPlanApplied] = useState(false);

  // 2. Script & Storyboard
  const [topic, setTopic] = useState('Sunrise hike through misty alpine ridges');
  const [scriptStyle, setScriptStyle] = useState('Cinematic');
  const [scriptLoading, setScriptLoading] = useState(false);
  const [scriptError, setScriptError] = useState('');
  const [storyboard, setStoryboard] = useState<{
    videoTitle?: string;
    socialDescription?: string;
    hashtags?: string[];
    narrationScript?: string;
    scenes?: Array<{
      sceneNumber: number;
      durationSec: number;
      visualPrompt: string;
      shotType: string;
      onScreenText: string;
      voiceoverLine: string;
    }>;
  } | null>(null);

  // 3. AI Voice Studio (TTS + Mic Recorder)
  const [ttsText, setTtsText] = useState('Welcome to CapCutPlus Studio. Edit seamlessly across laptop and mobile.');
  const [ttsVoice, setTtsVoice] = useState('Kore');
  const [ttsStyle, setTtsStyle] = useState('Clear, confident documentary narrator');
  const [ttsLoading, setTtsLoading] = useState(false);
  const [ttsError, setTtsError] = useState('');
  const [ttsAudioUrl, setTtsAudioUrl] = useState('');
  const [consentChecked, setConsentChecked] = useState(false);

  // Mic Recorder
  const [recState, setRecState] = useState<'idle' | 'recording' | 'paused'>('idle');
  const [recSeconds, setRecSeconds] = useState(0);
  const [recError, setRecError] = useState('');
  const [recordedUrl, setRecordedUrl] = useState('');
  const [recordedName, setRecordedName] = useState('Voiceover Take 1');
  const [recordedPeaks, setRecordedPeaks] = useState<number[]>([]);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const recChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  // 4. Auto Captions & Translation
  const [selectedAudioId, setSelectedAudioId] = useState<string>(
    mediaAssets.find((m) => m.mediaType === 'audio')?.id || ''
  );
  const [captionLoading, setCaptionLoading] = useState(false);
  const [captionError, setCaptionError] = useState('');
  const [transcriptText, setTranscriptText] = useState('');
  const [translateLang, setTranslateLang] = useState('Spanish');

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const handleGeneratePlan = async () => {
    if (!command.trim()) {
      setPlanError('Enter an editing instruction first.');
      return;
    }
    setPlanLoading(true);
    setPlanError('');
    setPlanApplied(false);
    try {
      const res = await fetch('/api/ai/edit-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          command,
          projectSummary: {
            name: project.name,
            duration: project.duration,
            aspectRatio: project.aspectRatio,
            clipCount: project.clips.length,
            textCount: project.textLayers.length,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate edit plan.');
      setPendingPlan(data.plan);
    } catch (err) {
      setPlanError(err instanceof Error ? err.message : 'AI assistant error');
    } finally {
      setPlanLoading(false);
    }
  };

  const handleGenerateScript = async () => {
    if (!topic.trim()) {
      setScriptError('Enter a video topic first.');
      return;
    }
    setScriptLoading(true);
    setScriptError('');
    try {
      const res = await fetch('/api/ai/script-storyboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic, style: scriptStyle, durationSec: 20 }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate storyboard.');
      setStoryboard(data.storyboard);
    } catch (err) {
      setScriptError(err instanceof Error ? err.message : 'Storyboard request failed');
    } finally {
      setScriptLoading(false);
    }
  };

  const handleGenerateTTS = async () => {
    if (!ttsText.trim()) {
      setTtsError('Enter narration text first.');
      return;
    }
    setTtsLoading(true);
    setTtsError('');
    try {
      const res = await fetch('/api/ai/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: ttsText, voiceName: ttsVoice, style: ttsStyle }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'TTS failed.');
      setTtsAudioUrl(data.audioDataUrl);
    } catch (err) {
      setTtsError(err instanceof Error ? err.message : 'Voice generation error');
    } finally {
      setTtsLoading(false);
    }
  };

  const startRecording = async () => {
    setRecError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setRecError('Microphone recording is not supported in this browser context.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      recChunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) recChunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(recChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        const url = URL.createObjectURL(blob);
        setRecordedUrl(url);
        try {
          const ctx = new AudioContext();
          const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
          setRecordedPeaks(extractWaveformPeaks(buf.getChannelData(0), 80));
          await ctx.close();
        } catch {
          setRecordedPeaks([]);
        }
      };
      recorder.start(200);
      mediaRecRef.current = recorder;
      setRecSeconds(0);
      setRecState('recording');
      timerRef.current = window.setInterval(() => setRecSeconds((s) => s + 1), 1000);
    } catch (err) {
      setRecError(
        err instanceof Error
          ? `Microphone permission denied or unavailable: ${err.message}`
          : 'Microphone access denied.'
      );
    }
  };

  const stopRecording = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    mediaRecRef.current?.stop();
    setRecState('idle');
  };

  const togglePauseRecording = () => {
    const rec = mediaRecRef.current;
    if (!rec) return;
    if (recState === 'recording') {
      rec.pause();
      if (timerRef.current) clearInterval(timerRef.current);
      setRecState('paused');
    } else if (recState === 'paused') {
      rec.resume();
      timerRef.current = window.setInterval(() => setRecSeconds((s) => s + 1), 1000);
      setRecState('recording');
    }
  };

  const handleTranscribeAudio = async () => {
    const asset = mediaAssets.find((m) => m.id === selectedAudioId);
    if (!asset?.url) {
      setCaptionError('Select an audio clip from your library first.');
      return;
    }
    setCaptionLoading(true);
    setCaptionError('');
    try {
      const blob = await (await fetch(asset.url)).blob();
      const base64Audio = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result || '');
          resolve(result.split(',')[1] || '');
        };
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
      });

      const res = await fetch('/api/ai/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          base64Audio,
          mimeType: asset.mimeType || 'audio/wav',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Transcription failed.');
      setTranscriptText(data.transcript);
    } catch (err) {
      setCaptionError(err instanceof Error ? err.message : 'Transcription error');
    } finally {
      setCaptionLoading(false);
    }
  };

  const handlePushTranscriptToTimeline = () => {
    if (!transcriptText.trim()) return;
    const cues = parseSubtitles(transcriptText);
    const trackId = project.tracks.find((t) => t.type === 'text')?.id || project.tracks[0].id;
    if (cues.length > 0) {
      onAddCaptionsToTimeline(cues.map((c) => buildTextLayerFromCue(c, trackId)));
    } else {
      const lines = transcriptText.split(/[.!?]+/).map((s) => s.trim()).filter(Boolean);
      const layers = lines.map((line, idx) =>
        buildTextLayerFromCue(
          { id: `cap_${idx}`, startTime: idx * 2.5, endTime: (idx + 1) * 2.5, text: line },
          trackId
        )
      );
      onAddCaptionsToTimeline(layers);
    }
  };

  const handleTranslateTranscript = async () => {
    if (!transcriptText.trim()) return;
    setCaptionLoading(true);
    setCaptionError('');
    try {
      const lines = transcriptText.split('\n').filter((l) => l.trim() && !l.includes('-->') && !/^\d+$/.test(l.trim()));
      const res = await fetch('/api/ai/translate-subtitles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lines, targetLanguage: translateLang }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Translation failed');
      setTranscriptText((data.translated || []).join('\n'));
    } catch (err) {
      setCaptionError(err instanceof Error ? err.message : 'Translation failed');
    } finally {
      setCaptionLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Sub-studio switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161F]">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'assistant', label: 'AI Edit Assistant', icon: Wand2 },
            { id: 'script', label: 'Script & Storyboard', icon: FileText },
            { id: 'voice', label: 'AI Voice & Recorder', icon: Volume2 },
            { id: 'captions', label: 'Auto Captions & Translate', icon: Subtitles },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as typeof activeTab)}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === tab.id
                    ? 'bg-cyan-600 text-white'
                    : 'bg-slate-100 dark:bg-[#0B0D12] text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
        <span className="text-xs text-slate-500 dark:text-slate-400">
          Server-side Gemini API · Generative Video/4K Image models require a billed API key
        </span>
      </div>

      {/* 1. AI Edit Assistant */}
      {activeTab === 'assistant' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161F] p-5 space-y-4">
            <div>
              <h2 className="text-base font-semibold">Natural Language Editing Plan</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Describe how you want to transform "{project.name}". Review the generated plan before applying—every change is undoable.
              </p>
            </div>
            <textarea
              rows={4}
              value={command}
              onChange={(e) => setCommand(e.target.value)}
              aria-label="Natural language editing command"
              className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D12] text-sm"
            />
            <div className="flex flex-wrap gap-2">
              {[
                'Make this suitable for YouTube Shorts (9:16)',
                'Apply cinematic Teal & Orange look with dissolve cuts',
                'Create an energetic Cyberpunk night reel',
              ].map((presetCmd) => (
                <button
                  key={presetCmd}
                  type="button"
                  onClick={() => setCommand(presetCmd)}
                  className="px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  {presetCmd}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={planLoading}
              onClick={handleGeneratePlan}
              className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-cyan-600 text-white text-sm font-medium hover:bg-cyan-500 disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" />
              {planLoading ? 'Analyzing Timeline...' : 'Generate Edit Plan'}
            </button>
            {planError && (
              <div className="flex items-start gap-2 p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-500">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{planError}</span>
              </div>
            )}
          </div>

          <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161F] p-5">
            <h3 className="text-sm font-semibold mb-3">Proposed Timeline Plan</h3>
            {!pendingPlan ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Submit a natural-language command to inspect proposed aspect ratio, color grade, transition, title, and export recommendations before modifying your timeline.
              </p>
            ) : (
              <div className="space-y-3">
                <p className="text-sm">{pendingPlan.summary}</p>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#0B0D12]">
                    <span className="text-slate-400 block">Aspect Ratio</span>
                    <span className="font-mono font-semibold">{pendingPlan.recommendedAspectRatio}</span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#0B0D12]">
                    <span className="text-slate-400 block">Effect Preset</span>
                    <span className="font-mono font-semibold">{pendingPlan.recommendedEffectId}</span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#0B0D12]">
                    <span className="text-slate-400 block">Transition</span>
                    <span className="font-mono font-semibold">{pendingPlan.recommendedTransitionId}</span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#0B0D12]">
                    <span className="text-slate-400 block">Suggested Title</span>
                    <span className="font-semibold">{pendingPlan.suggestedTitle}</span>
                  </div>
                </div>
                <ul className="list-disc pl-5 text-xs space-y-1 text-slate-600 dark:text-slate-300">
                  {(pendingPlan.steps || []).map((st, idx) => (
                    <li key={idx}>{st}</li>
                  ))}
                </ul>
                <div className="flex items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      onApplyEditPlan(pendingPlan);
                      setPlanApplied(true);
                    }}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-500"
                  >
                    <Check className="w-4 h-4" />
                    {planApplied ? 'Applied to Timeline' : 'Approve & Apply Plan'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingPlan(null)}
                    className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs"
                  >
                    Discard
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. AI Script & Storyboard */}
      {activeTab === 'script' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161F] p-5 space-y-3">
            <h2 className="text-base font-semibold">AI Script & Storyboard Builder</h2>
            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              aria-label="Video topic"
              placeholder="Video topic or campaign brief..."
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D12] text-sm"
            />
            <select
              value={scriptStyle}
              onChange={(e) => setScriptStyle(e.target.value)}
              aria-label="Video style"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D12] text-sm"
            >
              {['Cinematic', 'Documentary', 'Product Advertisement', 'Travel', 'Social Media', 'Educational'].map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            <button
              type="button"
              disabled={scriptLoading}
              onClick={handleGenerateScript}
              className="w-full py-2.5 rounded-lg bg-cyan-600 text-white text-sm font-medium hover:bg-cyan-500 disabled:opacity-50"
            >
              {scriptLoading ? 'Drafting Storyboard...' : 'Generate Script & Storyboard'}
            </button>
            {scriptError && <p className="text-xs text-rose-500">{scriptError}</p>}
          </div>

          <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161F] p-5 space-y-3">
            {!storyboard ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Generated title, hashtags, narration script, and scene breakdown will appear here so you can send scenes directly onto your timeline.
              </p>
            ) : (
              <>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold">{storyboard.videoTitle}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{storyboard.socialDescription}</p>
                  </div>
                  {storyboard.scenes && storyboard.scenes.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onAddStoryboardToTimeline(storyboard.scenes!)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-medium shrink-0"
                    >
                      Send Scenes to Timeline
                    </button>
                  )}
                </div>
                {storyboard.narrationScript && (
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#0B0D12] text-xs leading-relaxed">
                    <span className="font-semibold block mb-1">Narration Script:</span>
                    {storyboard.narrationScript}
                  </div>
                )}
                <div className="space-y-2 max-h-[260px] overflow-y-auto">
                  {(storyboard.scenes || []).map((sc) => (
                    <div key={sc.sceneNumber} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs space-y-1">
                      <div className="flex justify-between font-semibold">
                        <span>Scene {sc.sceneNumber} · {sc.shotType}</span>
                        <span className="font-mono">{sc.durationSec}s</span>
                      </div>
                      <p className="text-slate-500 dark:text-slate-400">{sc.visualPrompt}</p>
                      <p>Title overlay: <strong>{sc.onScreenText}</strong></p>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* 3. AI Voice Studio & Microphone Recorder */}
      {activeTab === 'voice' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161F] p-5 space-y-3">
            <h2 className="text-base font-semibold">AI Text-to-Speech Narration</h2>
            <textarea
              rows={3}
              value={ttsText}
              onChange={(e) => setTtsText(e.target.value)}
              aria-label="Narration script for text to speech"
              className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D12] text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={ttsVoice}
                onChange={(e) => setTtsVoice(e.target.value)}
                aria-label="Voice speaker"
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D12] text-xs"
              >
                <option value="Kore">Kore (Warm Narrator)</option>
                <option value="Puck">Puck (Bright Host)</option>
                <option value="Charon">Charon (Deep Cinema)</option>
                <option value="Fenrir">Fenrir (Bold Trailer)</option>
                <option value="Zephyr">Zephyr (Calm Explainer)</option>
              </select>
              <input
                type="text"
                value={ttsStyle}
                onChange={(e) => setTtsStyle(e.target.value)}
                aria-label="Speaking style"
                placeholder="Speaking style..."
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D12] text-xs"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <input
                type="checkbox"
                checked={consentChecked}
                onChange={(e) => setConsentChecked(e.target.checked)}
              />
              I confirm any custom voice sample or script complies with authorized consent rules.
            </label>
            <button
              type="button"
              disabled={ttsLoading}
              onClick={handleGenerateTTS}
              className="px-4 py-2 rounded-lg bg-cyan-600 text-white text-xs font-semibold hover:bg-cyan-500 disabled:opacity-50"
            >
              {ttsLoading ? 'Synthesizing WAV...' : 'Generate AI Voiceover'}
            </button>
            {ttsError && <p className="text-xs text-rose-500">{ttsError}</p>}
            {ttsAudioUrl && (
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#0B0D12] space-y-2">
                <audio controls src={ttsAudioUrl} className="w-full h-9" />
                <button
                  type="button"
                  onClick={() => onAddAudioToTimeline(`AI Voice (${ttsVoice}).wav`, ttsAudioUrl, 5, [], 'ai')}
                  className="px-3 py-1.5 rounded-md bg-emerald-600 text-white text-xs font-medium"
                >
                  Add Voiceover to Audio Track
                </button>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161F] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">Microphone Recording Studio</h2>
              <span className="font-mono text-sm tabular-nums text-cyan-500">
                {String(Math.floor(recSeconds / 60)).padStart(2, '0')}:{String(recSeconds % 60).padStart(2, '0')}
              </span>
            </div>
            <input
              type="text"
              value={recordedName}
              onChange={(e) => setRecordedName(e.target.value)}
              aria-label="Recording name"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D12] text-xs"
            />
            <div className="flex flex-wrap gap-2">
              {recState === 'idle' ? (
                <button
                  type="button"
                  onClick={startRecording}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-500"
                >
                  <Mic className="w-4 h-4" /> Start Recording
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={togglePauseRecording}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-600 text-white text-xs font-semibold"
                  >
                    {recState === 'paused' ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                    {recState === 'paused' ? 'Resume' : 'Pause'}
                  </button>
                  <button
                    type="button"
                    onClick={stopRecording}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-800 text-white text-xs font-semibold"
                  >
                    <Square className="w-4 h-4" /> Stop
                  </button>
                </>
              )}
            </div>
            {recError && <p className="text-xs text-rose-500">{recError}</p>}
            {recordedUrl && (
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#0B0D12] space-y-2">
                <audio controls src={recordedUrl} className="w-full h-9" />
                {recordedPeaks.length > 0 && (
                  <div className="flex items-end gap-0.5 h-8">
                    {recordedPeaks.map((pk, idx) => (
                      <div
                        key={idx}
                        className="flex-1 bg-cyan-500/80 rounded-t"
                        style={{ height: `${Math.max(10, pk * 100)}%` }}
                      />
                    ))}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() =>
                    onAddAudioToTimeline(
                      `${recordedName || 'Recording'}.webm`,
                      recordedUrl,
                      Math.max(2, recSeconds),
                      recordedPeaks,
                      'recording'
                    )
                  }
                  className="px-3 py-1.5 rounded-md bg-emerald-600 text-white text-xs font-medium"
                >
                  Save & Add Recording to Timeline
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4. Auto Captions & Subtitle Translation */}
      {activeTab === 'captions' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161F] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold">Auto Captions & Subtitle Translator</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Uses Gemini Speech Transcription on real audio tracks and translates subtitle cues into multiple languages.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={selectedAudioId}
                onChange={(e) => setSelectedAudioId(e.target.value)}
                aria-label="Select audio source for captions"
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D12] text-xs"
              >
                {mediaAssets
                  .filter((m) => m.mediaType === 'audio' || m.mediaType === 'video')
                  .map((m) => (
                    <option key={m.id} value={m.id}>{m.name}</option>
                  ))}
              </select>
              <button
                type="button"
                disabled={captionLoading}
                onClick={handleTranscribeAudio}
                className="px-4 py-2 rounded-lg bg-cyan-600 text-white text-xs font-semibold hover:bg-cyan-500 disabled:opacity-50"
              >
                {captionLoading ? 'Transcribing...' : 'Generate Captions'}
              </button>
            </div>
          </div>

          {captionError && <p className="text-xs text-rose-500">{captionError}</p>}

          <textarea
            rows={5}
            value={transcriptText}
            onChange={(e) => setTranscriptText(e.target.value)}
            placeholder="Generated SRT cues or transcript text will appear here (you can also paste SRT text directly)..."
            aria-label="Transcript or SRT caption text"
            className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D12] font-mono text-xs"
          />

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!transcriptText.trim()}
              onClick={handlePushTranscriptToTimeline}
              className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold disabled:opacity-40"
            >
              Add Captions to Text Track
            </button>
            <select
              value={translateLang}
              onChange={(e) => setTranslateLang(e.target.value)}
              aria-label="Translation target language"
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D12] text-xs"
            >
              {['Spanish', 'French', 'German', 'Japanese', 'Hindi', 'Portuguese'].map((l) => (
                <option key={l} value={l}>{l}</option>
              ))}
            </select>
            <button
              type="button"
              disabled={!transcriptText.trim() || captionLoading}
              onClick={handleTranslateTranscript}
              className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium disabled:opacity-40"
            >
              Translate Captions
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
