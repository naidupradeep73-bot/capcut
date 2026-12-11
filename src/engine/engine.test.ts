import test from 'node:test';
import assert from 'node:assert/strict';
import { EFFECTS_CATALOG } from './effectsCatalog';
import { TRANSITIONS_CATALOG } from './transitionsCatalog';
import { TEXT_ANIMATIONS_CATALOG } from './textAnimationsCatalog';
import { applyEasing, evaluateKeyframes, MOTION_PRESETS } from './keyframes';
import {
  addClipToTrack,
  addEffectToClip,
  createDefaultProject,
  deleteClip,
  moveClip,
  setTransitionOnClip,
  splitClipAtTime,
  trimClipEnd,
  trimClipStart,
} from './timelineEngine';
import { exportToSrt, exportToVtt, parseSubtitles } from './subtitles';
import { detectBeats, detectSilenceRegions, extractWaveformPeaks } from './audioEngine';
import { EXAMPLE_PLUGINS, validatePluginManifest } from './pluginSdk';

test('Effects catalog has >= 120 distinct presets with unique parameter fingerprints', () => {
  assert.ok(EFFECTS_CATALOG.length >= 120, `Expected >= 120 effects, got ${EFFECTS_CATALOG.length}`);
  const seenIds = new Set<string>();
  const seenParams = new Set<string>();
  for (const fx of EFFECTS_CATALOG) {
    assert.ok(!seenIds.has(fx.id), `Duplicate effect id: ${fx.id}`);
    seenIds.add(fx.id);
    const sig = JSON.stringify(
      Object.entries(fx.params).sort(([a], [b]) => a.localeCompare(b))
    );
    assert.ok(!seenParams.has(sig), `Duplicate effect params on ${fx.name}: ${sig}`);
    seenParams.add(sig);
  }
});

test('Transitions and Text Animations catalogs exceed 50 distinct presets each', () => {
  assert.ok(TRANSITIONS_CATALOG.length >= 50, `Expected >= 50 transitions, got ${TRANSITIONS_CATALOG.length}`);
  assert.ok(TEXT_ANIMATIONS_CATALOG.length >= 50, `Expected >= 50 text animations, got ${TEXT_ANIMATIONS_CATALOG.length}`);
  assert.equal(new Set(TRANSITIONS_CATALOG.map((t) => t.id)).size, TRANSITIONS_CATALOG.length);
  assert.equal(new Set(TEXT_ANIMATIONS_CATALOG.map((a) => a.id)).size, TEXT_ANIMATIONS_CATALOG.length);
});

test('Keyframe interpolation and Motion Presets evaluate accurately', () => {
  assert.equal(applyEasing(0.5, 'linear'), 0.5);
  assert.ok(applyEasing(0.5, 'easeIn') < 0.5);
  assert.ok(applyEasing(0.5, 'easeOut') > 0.5);
  assert.equal(applyEasing(0.5, 'cubicBezier', [0.42, 0, 0.58, 1]), 0.5);

  const proj = createDefaultProject();
  const clip = proj.clips[0];
  const valMid = evaluateKeyframes(clip.keyframes, 'scaleX', 2.5, 1);
  assert.ok(valMid > 1 && valMid < 1.12, `Expected interpolated scale between 1 and 1.12, got ${valMid}`);

  const preset = MOTION_PRESETS.find((p) => p.id === 'mp_rotate')!;
  const kfs = preset.buildKeyframes(clip);
  assert.equal(kfs.length, 2);
  assert.equal(kfs[1].value, 360);
});

test('Multitrack timeline operations: add, split, trim, move, ripple delete, effects, transitions', () => {
  let proj = createDefaultProject();
  const initialCount = proj.clips.length;

  proj = addClipToTrack(proj, {
    trackId: 'trk_v2',
    mediaId: 'sample_urban',
    name: 'Urban Rain',
    type: 'image',
    startTime: 2,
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
  assert.equal(proj.clips.length, initialCount + 1);

  const addedId = proj.clips[proj.clips.length - 1].id;
  proj = splitClipAtTime(proj, addedId, 4);
  assert.equal(proj.clips.length, initialCount + 2);

  proj = trimClipStart(proj, addedId, 2.5);
  const trimmed = proj.clips.find((c) => c.id === addedId)!;
  assert.equal(trimmed.startTime, 2.5);
  assert.equal(trimmed.duration, 1.5);

  proj = trimClipEnd(proj, addedId, 5.0);
  assert.equal(proj.clips.find((c) => c.id === addedId)!.duration, 2.5);

  proj = addEffectToClip(proj, addedId, 'neo_cyberpunk');
  assert.equal(proj.clips.find((c) => c.id === addedId)!.effects[0].presetId, 'neo_cyberpunk');

  proj = setTransitionOnClip(proj, addedId, 'tr_wipe_right', 0.6);
  assert.equal(proj.clips.find((c) => c.id === addedId)!.transitionIn?.presetId, 'tr_wipe_right');

  proj = moveClip(proj, addedId, 1.0, undefined, false);
  assert.equal(proj.clips.find((c) => c.id === addedId)!.startTime, 1.0);

  proj = deleteClip(proj, addedId, true);
  assert.equal(proj.clips.length, initialCount + 1);
});

test('SRT and VTT subtitle parsing and export round-trip cleanly', () => {
  const srtSample = `1\n00:00:01,000 --> 00:00:03,500\nWelcome to CapCutPlus\n\n2\n00:00:04,000 --> 00:00:06,250\nSeamless offline sync`;
  const parsed = parseSubtitles(srtSample);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].text, 'Welcome to CapCutPlus');
  assert.equal(parsed[1].startTime, 4);

  const proj = createDefaultProject();
  const srtOut = exportToSrt(proj.textLayers);
  assert.match(srtOut, /00:00:00,400 --> 00:00:04,200/);
  const vttOut = exportToVtt(proj.textLayers);
  assert.match(vttOut, /^WEBVTT/);
});

test('Real audio analysis: waveform peaks, silence detection, and beat detection', () => {
  const sr = 1000;
  const buf = new Float32Array(3000);
  // 0..1s: loud burst, 1..2s: silence, 2..3s: loud burst
  for (let i = 0; i < 1000; i++) buf[i] = Math.sin(i * 0.2) * 0.8;
  for (let i = 2000; i < 3000; i++) buf[i] = Math.sin(i * 0.2) * 0.9;

  const peaks = extractWaveformPeaks(buf, 30);
  assert.equal(peaks.length, 30);
  assert.ok(peaks[2] > 0.5);
  assert.equal(peaks[15], 0);

  const silences = detectSilenceRegions(buf, sr, 0.02, 0.5);
  assert.equal(silences.length, 1);
  assert.ok(silences[0].start >= 0.9 && silences[0].end <= 2.1);

  const beats = detectBeats(buf, sr, 0.2);
  assert.ok(beats.length >= 1);
});

test('Plugin SDK validates example plugins and rejects incompatible versions', () => {
  assert.equal(EXAMPLE_PLUGINS.length, 10);
  for (const plug of EXAMPLE_PLUGINS) {
    assert.equal(validatePluginManifest(plug).valid, true);
  }
  const bad = { ...EXAMPLE_PLUGINS[0], minStudioVersion: '99.0.0' };
  const res = validatePluginManifest(bad);
  assert.equal(res.valid, false);
  assert.ok(res.errors[0].includes('Requires CapCutPlus SDK'));
});
