import type { EasingType, Keyframe, KeyframeProperty, TimelineClip } from './types';

function cubicBezierY(t: number, p1x: number, p1y: number, p2x: number, p2y: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  // Newton-Raphson solve for x(u) = clamped, then evaluate y(u)
  let u = clamped;
  for (let i = 0; i < 6; i++) {
    const inv = 1 - u;
    const x = 3 * inv * inv * u * p1x + 3 * inv * u * u * p2x + u * u * u;
    const dx = 3 * inv * inv * p1x + 6 * inv * u * (p2x - p1x) + 3 * u * u * (1 - p2x);
    if (Math.abs(dx) < 1e-5) break;
    u = Math.max(0, Math.min(1, u - (x - clamped) / dx));
  }
  const inv = 1 - u;
  return 3 * inv * inv * u * p1y + 3 * inv * u * u * p2y + u * u * u;
}

export function applyEasing(
  t: number,
  easing: EasingType,
  bezier: [number, number, number, number] = [0.42, 0, 0.58, 1]
): number {
  const x = Math.max(0, Math.min(1, t));
  switch (easing) {
    case 'easeIn':
      return x * x * x;
    case 'easeOut': {
      const inv = 1 - x;
      return 1 - inv * inv * inv;
    }
    case 'easeInOut':
      return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    case 'cubicBezier':
      return cubicBezierY(x, bezier[0], bezier[1], bezier[2], bezier[3]);
    case 'linear':
    default:
      return x;
  }
}

export function evaluateKeyframes(
  keyframes: Keyframe[],
  property: KeyframeProperty,
  timeOffset: number,
  fallbackValue: number
): number {
  const filtered = keyframes
    .filter((k) => k.property === property)
    .sort((a, b) => a.timeOffset - b.timeOffset);

  if (filtered.length === 0) return fallbackValue;
  if (timeOffset <= filtered[0].timeOffset) return filtered[0].value;
  if (timeOffset >= filtered[filtered.length - 1].timeOffset) {
    return filtered[filtered.length - 1].value;
  }

  for (let i = 0; i < filtered.length - 1; i++) {
    const a = filtered[i];
    const b = filtered[i + 1];
    if (timeOffset >= a.timeOffset && timeOffset <= b.timeOffset) {
      const span = b.timeOffset - a.timeOffset;
      if (span <= 0.0001) return b.value;
      const rawT = (timeOffset - a.timeOffset) / span;
      const easedT = applyEasing(rawT, b.easing, b.bezier);
      return a.value + (b.value - a.value) * easedT;
    }
  }
  return fallbackValue;
}

export interface MotionPresetDef {
  id: string;
  name: string;
  description: string;
  buildKeyframes: (clip: TimelineClip) => Keyframe[];
}

function kf(
  property: KeyframeProperty,
  timeOffset: number,
  value: number,
  easing: EasingType = 'easeInOut'
): Keyframe {
  return {
    id: `kf_${property}_${Math.round(timeOffset * 1000)}_${Math.random().toString(36).slice(2, 7)}`,
    property,
    timeOffset: Number(timeOffset.toFixed(3)),
    value,
    easing,
  };
}

export const MOTION_PRESETS: MotionPresetDef[] = [
  {
    id: 'mp_fade_in',
    name: 'Fade In',
    description: 'Smooth opacity ramp from 0 to 100%.',
    buildKeyframes: (clip) => [
      kf('opacity', 0, 0, 'linear'),
      kf('opacity', Math.min(0.8, clip.duration * 0.4), 1, 'easeOut'),
    ],
  },
  {
    id: 'mp_fade_out',
    name: 'Fade Out',
    description: 'Smooth opacity fade out at clip end.',
    buildKeyframes: (clip) => [
      kf('opacity', Math.max(0, clip.duration - 0.8), 1, 'linear'),
      kf('opacity', clip.duration, 0, 'easeIn'),
    ],
  },
  {
    id: 'mp_zoom_in',
    name: 'Slow Zoom In',
    description: 'Cinematic Ken Burns push-in across clip duration.',
    buildKeyframes: (clip) => [
      kf('scaleX', 0, 1, 'linear'),
      kf('scaleY', 0, 1, 'linear'),
      kf('scaleX', clip.duration, 1.24, 'easeInOut'),
      kf('scaleY', clip.duration, 1.24, 'easeInOut'),
    ],
  },
  {
    id: 'mp_zoom_out',
    name: 'Slow Zoom Out',
    description: 'Smooth pull-back reveal.',
    buildKeyframes: (clip) => [
      kf('scaleX', 0, 1.25, 'linear'),
      kf('scaleY', 0, 1.25, 'linear'),
      kf('scaleX', clip.duration, 1, 'easeOut'),
      kf('scaleY', clip.duration, 1, 'easeOut'),
    ],
  },
  {
    id: 'mp_slide_in',
    name: 'Slide In Left',
    description: 'Enters smoothly from left frame edge.',
    buildKeyframes: (clip) => [
      kf('x', 0, -0.8, 'linear'),
      kf('x', Math.min(0.7, clip.duration * 0.45), 0, 'easeOut'),
    ],
  },
  {
    id: 'mp_slide_out',
    name: 'Slide Out Right',
    description: 'Exits smoothly to right frame edge.',
    buildKeyframes: (clip) => [
      kf('x', Math.max(0, clip.duration - 0.7), 0, 'linear'),
      kf('x', clip.duration, 0.85, 'easeIn'),
    ],
  },
  {
    id: 'mp_pop_up',
    name: 'Pop Up',
    description: 'Crisp scale spring entrance.',
    buildKeyframes: (clip) => [
      kf('scaleX', 0, 0.5, 'linear'),
      kf('scaleY', 0, 0.5, 'linear'),
      kf('scaleX', Math.min(0.3, clip.duration * 0.2), 1.08, 'easeOut'),
      kf('scaleY', Math.min(0.3, clip.duration * 0.2), 1.08, 'easeOut'),
      kf('scaleX', Math.min(0.55, clip.duration * 0.4), 1, 'easeInOut'),
      kf('scaleY', Math.min(0.55, clip.duration * 0.4), 1, 'easeInOut'),
    ],
  },
  {
    id: 'mp_bounce',
    name: 'Bounce Drift',
    description: 'Vertical bounce settle animation.',
    buildKeyframes: (clip) => [
      kf('y', 0, -0.35, 'linear'),
      kf('y', Math.min(0.35, clip.duration * 0.25), 0.06, 'easeIn'),
      kf('y', Math.min(0.65, clip.duration * 0.5), -0.03, 'easeOut'),
      kf('y', Math.min(0.95, clip.duration * 0.75), 0, 'easeInOut'),
    ],
  },
  {
    id: 'mp_shake',
    name: 'Impact Shake',
    description: 'High-energy camera micro-shake burst.',
    buildKeyframes: (clip) => {
      const d = Math.min(0.6, clip.duration);
      return [
        kf('x', 0, 0, 'linear'),
        kf('x', d * 0.2, -0.04, 'linear'),
        kf('x', d * 0.4, 0.04, 'linear'),
        kf('x', d * 0.6, -0.03, 'linear'),
        kf('x', d * 0.8, 0.02, 'linear'),
        kf('x', d, 0, 'easeOut'),
      ];
    },
  },
  {
    id: 'mp_rotate',
    name: 'Smooth Spin',
    description: '360-degree continuous clockwise rotation.',
    buildKeyframes: (clip) => [
      kf('rotation', 0, 0, 'linear'),
      kf('rotation', clip.duration, 360, 'easeInOut'),
    ],
  },
  {
    id: 'mp_pulse',
    name: 'Heartbeat Pulse',
    description: 'Rhythmic mid-clip scale pulse.',
    buildKeyframes: (clip) => [
      kf('scaleX', 0, 1, 'linear'),
      kf('scaleY', 0, 1, 'linear'),
      kf('scaleX', clip.duration * 0.5, 1.12, 'easeInOut'),
      kf('scaleY', clip.duration * 0.5, 1.12, 'easeInOut'),
      kf('scaleX', clip.duration, 1, 'easeInOut'),
      kf('scaleY', clip.duration, 1, 'easeInOut'),
    ],
  },
  {
    id: 'mp_cinematic_drift',
    name: 'Cinematic Pan & Zoom',
    description: 'Subtle horizontal camera drift with mild zoom.',
    buildKeyframes: (clip) => [
      kf('x', 0, -0.06, 'linear'),
      kf('scaleX', 0, 1.08, 'linear'),
      kf('scaleY', 0, 1.08, 'linear'),
      kf('x', clip.duration, 0.06, 'easeInOut'),
      kf('scaleX', clip.duration, 1.16, 'easeInOut'),
      kf('scaleY', clip.duration, 1.16, 'easeInOut'),
    ],
  },
];
