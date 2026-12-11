import { makeId } from './timelineEngine';
import type { TextLayer, TextWordTiming } from './types';

export interface ParsedSubtitleCue {
  id: string;
  startTime: number;
  endTime: number;
  text: string;
  words?: TextWordTiming[];
}

function parseTimestamp(raw: string): number {
  const normalized = raw.trim().replace(',', '.');
  const parts = normalized.split(':');
  if (parts.length === 3) {
    const h = parseFloat(parts[0]) || 0;
    const m = parseFloat(parts[1]) || 0;
    const s = parseFloat(parts[2]) || 0;
    return h * 3600 + m * 60 + s;
  }
  if (parts.length === 2) {
    const m = parseFloat(parts[0]) || 0;
    const s = parseFloat(parts[1]) || 0;
    return m * 60 + s;
  }
  return parseFloat(normalized) || 0;
}

export function formatSrtTimestamp(sec: number): string {
  const clamped = Math.max(0, sec);
  const h = Math.floor(clamped / 3600);
  const m = Math.floor((clamped % 3600) / 60);
  const s = Math.floor(clamped % 60);
  const ms = Math.round((clamped - Math.floor(clamped)) * 1000);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

export function formatVttTimestamp(sec: number): string {
  return formatSrtTimestamp(sec).replace(',', '.');
}

export function parseSubtitles(content: string): ParsedSubtitleCue[] {
  const cleaned = content.replace(/\r\n/g, '\n').replace(/^WEBVTT.*\n+/i, '').trim();
  if (!cleaned) return [];
  const blocks = cleaned.split(/\n{2,}/);
  const cues: ParsedSubtitleCue[] = [];

  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) continue;
    const timeLineIdx = lines.findIndex((l) => l.includes('-->'));
    if (timeLineIdx < 0) continue;

    const [startRaw, endRaw] = lines[timeLineIdx].split('-->').map((s) => s.trim().split(' ')[0]);
    const startTime = parseTimestamp(startRaw);
    const endTime = Math.max(startTime + 0.2, parseTimestamp(endRaw));
    const text = lines.slice(timeLineIdx + 1).join('\n').trim();
    if (!text) continue;

    cues.push({
      id: makeId('sub'),
      startTime: Number(startTime.toFixed(3)),
      endTime: Number(endTime.toFixed(3)),
      text,
    });
  }
  return cues;
}

export function exportToSrt(layers: TextLayer[]): string {
  const sorted = [...layers].sort((a, b) => a.startTime - b.startTime);
  return sorted
    .map((layer, index) => {
      const start = formatSrtTimestamp(layer.startTime);
      const end = formatSrtTimestamp(layer.startTime + layer.duration);
      return `${index + 1}\n${start} --> ${end}\n${layer.text}`;
    })
    .join('\n\n');
}

export function exportToVtt(layers: TextLayer[]): string {
  const sorted = [...layers].sort((a, b) => a.startTime - b.startTime);
  const body = sorted
    .map((layer) => {
      const start = formatVttTimestamp(layer.startTime);
      const end = formatVttTimestamp(layer.startTime + layer.duration);
      return `${start} --> ${end}\n${layer.text}`;
    })
    .join('\n\n');
  return `WEBVTT\n\n${body}`;
}

export function buildTextLayerFromCue(cue: ParsedSubtitleCue, trackId: string): TextLayer {
  const duration = Math.max(0.3, Number((cue.endTime - cue.startTime).toFixed(3)));
  return {
    id: cue.id || makeId('txt'),
    trackId,
    text: cue.text,
    startTime: cue.startTime,
    duration,
    fontFamily: 'Plus Jakarta Sans',
    fontSize: 38,
    bold: true,
    italic: false,
    underline: false,
    color: '#FFFFFF',
    outlineColor: '#000000',
    outlineWidth: 3,
    shadowColor: 'rgba(0,0,0,0.75)',
    shadowBlur: 8,
    backgroundColor: '#0B0D12',
    backgroundOpacity: 0.55,
    backgroundRadius: 8,
    align: 'center',
    letterSpacing: 0.5,
    lineHeight: 1.25,
    x: 0.5,
    y: 0.85,
    rotation: 0,
    opacity: 1,
    animationId: cue.words?.length ? 'ta_karaoke_fill' : 'ta_fade_in',
    animationDuration: 0.4,
    karaokeHighlightColor: '#06B6D4',
    words: cue.words,
    isSubtitle: true,
  };
}
