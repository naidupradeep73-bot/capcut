import type { TextAnimationPreset } from './types';

function makeAnim(
  id: string,
  name: string,
  category: TextAnimationPreset['category'],
  mode: string,
  defaultDuration = 0.75,
  description = ''
): TextAnimationPreset {
  return {
    id,
    name,
    category,
    mode,
    defaultDuration,
    description: description || `${name} ${category.toLowerCase()} typography animation.`,
  };
}

export const TEXT_ANIMATIONS_CATALOG: TextAnimationPreset[] = [
  // Entrance (15)
  makeAnim('ta_none', 'None (Static)', 'Entrance', 'none', 0.5),
  makeAnim('ta_fade_in', 'Fade In', 'Entrance', 'fadeIn', 0.6),
  makeAnim('ta_slide_left', 'Slide In Left', 'Entrance', 'slideInLeft', 0.65),
  makeAnim('ta_slide_right', 'Slide In Right', 'Entrance', 'slideInRight', 0.65),
  makeAnim('ta_slide_up', 'Rise Up', 'Entrance', 'slideInUp', 0.65),
  makeAnim('ta_slide_down', 'Drop Down', 'Entrance', 'slideInDown', 0.65),
  makeAnim('ta_zoom_in', 'Zoom In', 'Entrance', 'zoomIn', 0.6),
  makeAnim('ta_pop_up', 'Pop Up', 'Entrance', 'popUp', 0.5),
  makeAnim('ta_bounce_in', 'Bounce In', 'Entrance', 'bounceIn', 0.8),
  makeAnim('ta_rotate_in', 'Rotate In', 'Entrance', 'rotateIn', 0.7),
  makeAnim('ta_reveal_wipe', 'Reveal Wipe', 'Entrance', 'revealWipe', 0.75),
  makeAnim('ta_elastic_in', 'Elastic Spring', 'Entrance', 'elasticIn', 0.85),
  makeAnim('ta_blur_in', 'Focus Blur In', 'Entrance', 'blurIn', 0.7),
  makeAnim('ta_flip_in', '3D Flip In', 'Entrance', 'flipIn', 0.7),
  makeAnim('ta_expand_tracking', 'Letter Expand', 'Entrance', 'trackingExpand', 0.8),

  // Exit (12)
  makeAnim('ta_fade_out', 'Fade Out', 'Exit', 'fadeOut', 0.6),
  makeAnim('ta_slide_out_l', 'Slide Out Left', 'Exit', 'slideOutLeft', 0.6),
  makeAnim('ta_slide_out_r', 'Slide Out Right', 'Exit', 'slideOutRight', 0.6),
  makeAnim('ta_slide_out_u', 'Float Up Out', 'Exit', 'slideOutUp', 0.6),
  makeAnim('ta_drop_out', 'Drop Out', 'Exit', 'dropOut', 0.6),
  makeAnim('ta_zoom_out', 'Zoom Out', 'Exit', 'zoomOut', 0.6),
  makeAnim('ta_shrink_out', 'Shrink Away', 'Exit', 'shrinkOut', 0.55),
  makeAnim('ta_rotate_out', 'Spin Out', 'Exit', 'rotateOut', 0.65),
  makeAnim('ta_blur_out', 'Blur Dissolve', 'Exit', 'blurOut', 0.7),
  makeAnim('ta_dissolve_out', 'Pixel Dissolve Out', 'Exit', 'dissolveOut', 0.7),
  makeAnim('ta_collapse_tracking', 'Letter Collapse', 'Exit', 'trackingCollapse', 0.7),
  makeAnim('ta_flip_out', '3D Flip Out', 'Exit', 'flipOut', 0.65),

  // Loop (15)
  makeAnim('ta_pulse_loop', 'Pulse', 'Loop', 'pulse', 1.2),
  makeAnim('ta_float_loop', 'Floating', 'Loop', 'float', 2.0),
  makeAnim('ta_bounce_loop', 'Bounce Loop', 'Loop', 'bounceLoop', 1.0),
  makeAnim('ta_shake_loop', 'Impact Shake', 'Loop', 'shake', 0.5),
  makeAnim('ta_swing_loop', 'Pendulum Swing', 'Loop', 'swing', 1.6),
  makeAnim('ta_glow_loop', 'Neon Glow', 'Loop', 'glowPulse', 1.5),
  makeAnim('ta_flicker_loop', 'Sign Flicker', 'Loop', 'flicker', 0.8),
  makeAnim('ta_wave_loop', 'Sine Wave', 'Loop', 'wave', 1.4),
  makeAnim('ta_breathe_loop', 'Breathing Scale', 'Loop', 'breathe', 2.4),
  makeAnim('ta_jitter_loop', 'Glitch Jitter', 'Loop', 'glitchJitter', 0.4),
  makeAnim('ta_orbit_loop', 'Subtle Orbit', 'Loop', 'orbit', 2.2),
  makeAnim('ta_heartbeat_loop', 'Heartbeat', 'Loop', 'heartbeat', 1.1),
  makeAnim('ta_tilt_rock', 'Tilt Rock', 'Loop', 'tiltRock', 1.5),
  makeAnim('ta_shimmer_loop', 'Opacity Shimmer', 'Loop', 'shimmer', 1.3),
  makeAnim('ta_vibrate_loop', 'Micro Vibrate', 'Loop', 'vibrate', 0.3),

  // Word & Character (14)
  makeAnim('ta_typewriter', 'Typewriter', 'Word & Character', 'typewriter', 1.5),
  makeAnim('ta_typewriter_cursor', 'Typewriter + Cursor', 'Word & Character', 'typewriterCursor', 1.6),
  makeAnim('ta_word_by_word', 'Word by Word', 'Word & Character', 'wordByWord', 1.4),
  makeAnim('ta_char_by_char', 'Character Cascade', 'Word & Character', 'charByChar', 1.4),
  makeAnim('ta_karaoke_fill', 'Karaoke Highlight', 'Word & Character', 'karaoke', 2.0),
  makeAnim('ta_word_pop', 'Word Pop', 'Word & Character', 'wordPop', 1.5),
  makeAnim('ta_word_slide_up', 'Word Slide Up', 'Word & Character', 'wordSlideUp', 1.5),
  makeAnim('ta_word_fade', 'Word Soft Fade', 'Word & Character', 'wordFade', 1.6),
  makeAnim('ta_char_bounce', 'Char Bounce', 'Word & Character', 'charBounce', 1.5),
  makeAnim('ta_char_wave', 'Char Wave', 'Word & Character', 'charWave', 1.8),
  makeAnim('ta_highlight_box', 'Active Word Pill', 'Word & Character', 'wordHighlightBox', 2.0),
  makeAnim('ta_caption_punch', 'Social Caption Pop', 'Word & Character', 'captionPunch', 1.8),
  makeAnim('ta_stagger_reveal', 'Stagger Reveal', 'Word & Character', 'staggerReveal', 1.5),
  makeAnim('ta_type_fast', 'Rapid Terminal Type', 'Word & Character', 'typeFast', 0.9),
];
