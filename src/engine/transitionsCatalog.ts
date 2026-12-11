import type { TransitionPreset, TransitionRenderType } from './types';

function makeTransition(
  id: string,
  name: string,
  category: string,
  renderType: TransitionRenderType,
  defaultDuration = 0.75,
  supportsDirection = false,
  defaultDirection: 'left' | 'right' | 'up' | 'down' = 'left',
  intensity = 80,
  description = ''
): TransitionPreset {
  return {
    id,
    name,
    category,
    renderType,
    defaultDuration,
    supportsDirection,
    defaultDirection,
    intensity,
    description: description || `${name} transition between adjacent clips.`,
  };
}

export const TRANSITION_CATEGORIES = [
  'All',
  'Basic',
  'Slide & Push',
  'Zoom',
  'Blur',
  'Creative',
] as const;

export const TRANSITIONS_CATALOG: TransitionPreset[] = [
  // Basic (8)
  makeTransition('tr_cross_dissolve', 'Cross Dissolve', 'Basic', 'dissolve', 0.8, false, 'left', 100, 'Smooth linear blend from outgoing clip to incoming clip.'),
  makeTransition('tr_fade_in', 'Fade In', 'Basic', 'fade', 0.6, false, 'left', 100, 'Clean opacity fade into the incoming clip.'),
  makeTransition('tr_fade_out', 'Fade Out', 'Basic', 'fade', 0.6, false, 'left', 90, 'Smooth opacity fade out across the cut.'),
  makeTransition('tr_dip_black', 'Dip to Black', 'Basic', 'dipBlack', 0.9, false, 'left', 100, 'Out to pure black then fade back in.'),
  makeTransition('tr_dip_white', 'Dip to White', 'Basic', 'dipWhite', 0.9, false, 'left', 100, 'Out to clean white frame then back in.'),
  makeTransition('tr_iris_circle', 'Iris Reveal', 'Basic', 'iris', 0.85, false, 'left', 100, 'Circular iris opening from center.'),
  makeTransition('tr_curtain_open', 'Curtain Split', 'Basic', 'curtain', 0.85, false, 'left', 100, 'Center split parting horizontally.'),
  makeTransition('tr_venetian_blinds', 'Venetian Blinds', 'Basic', 'blinds', 0.8, true, 'left', 85, 'Segmented slatted blind reveal.'),

  // Slide & Push (14)
  makeTransition('tr_wipe_left', 'Wipe Left', 'Slide & Push', 'wipe', 0.7, true, 'left', 100),
  makeTransition('tr_wipe_right', 'Wipe Right', 'Slide & Push', 'wipe', 0.7, true, 'right', 100),
  makeTransition('tr_wipe_up', 'Wipe Up', 'Slide & Push', 'wipe', 0.7, true, 'up', 100),
  makeTransition('tr_wipe_down', 'Wipe Down', 'Slide & Push', 'wipe', 0.7, true, 'down', 100),
  makeTransition('tr_slide_left', 'Slide Left', 'Slide & Push', 'slide', 0.65, true, 'left', 100),
  makeTransition('tr_slide_right', 'Slide Right', 'Slide & Push', 'slide', 0.65, true, 'right', 100),
  makeTransition('tr_slide_up', 'Slide Up', 'Slide & Push', 'slide', 0.65, true, 'up', 100),
  makeTransition('tr_slide_down', 'Slide Down', 'Slide & Push', 'slide', 0.65, true, 'down', 100),
  makeTransition('tr_push_left', 'Push Left', 'Slide & Push', 'push', 0.65, true, 'left', 100),
  makeTransition('tr_push_right', 'Push Right', 'Slide & Push', 'push', 0.65, true, 'right', 100),
  makeTransition('tr_push_up', 'Push Up', 'Slide & Push', 'push', 0.65, true, 'up', 100),
  makeTransition('tr_push_down', 'Push Down', 'Slide & Push', 'push', 0.65, true, 'down', 100),
  makeTransition('tr_pull_left', 'Pull Reveal Left', 'Slide & Push', 'pull', 0.7, true, 'left', 100),
  makeTransition('tr_pull_right', 'Pull Reveal Right', 'Slide & Push', 'pull', 0.7, true, 'right', 100),

  // Zoom (8)
  makeTransition('tr_zoom_in', 'Zoom In', 'Zoom', 'zoomIn', 0.65, false, 'left', 85),
  makeTransition('tr_zoom_out', 'Zoom Out', 'Zoom', 'zoomOut', 0.65, false, 'left', 85),
  makeTransition('tr_zoom_through', 'Zoom Through', 'Zoom', 'zoomThrough', 0.75, false, 'left', 100),
  makeTransition('tr_smooth_zoom_in', 'Smooth Zoom In', 'Zoom', 'zoomIn', 1.1, false, 'left', 60),
  makeTransition('tr_dynamic_zoom', 'Dynamic Punch Zoom', 'Zoom', 'zoomThrough', 0.45, false, 'left', 100),
  makeTransition('tr_crash_zoom', 'Crash Zoom', 'Zoom', 'zoomIn', 0.35, false, 'left', 100),
  makeTransition('tr_pull_back_zoom', 'Pull Back Zoom', 'Zoom', 'zoomOut', 0.95, false, 'left', 75),
  makeTransition('tr_elastic_zoom', 'Elastic Zoom', 'Zoom', 'zoomThrough', 0.85, false, 'left', 80),

  // Blur (8)
  makeTransition('tr_gaussian_blur', 'Gaussian Blur', 'Blur', 'blur', 0.8, false, 'left', 80),
  makeTransition('tr_motion_blur_l', 'Motion Blur Left', 'Blur', 'motionBlur', 0.55, true, 'left', 90),
  makeTransition('tr_motion_blur_r', 'Motion Blur Right', 'Blur', 'motionBlur', 0.55, true, 'right', 90),
  makeTransition('tr_radial_blur', 'Radial Spin Blur', 'Blur', 'radialBlur', 0.75, false, 'left', 90),
  makeTransition('tr_directional_blur', 'Directional Blur', 'Blur', 'motionBlur', 0.65, true, 'up', 85),
  makeTransition('tr_focus_rack', 'Focus Rack Blur', 'Blur', 'blur', 1.0, false, 'left', 95),
  makeTransition('tr_soft_dream_blur', 'Dream Mist Blur', 'Blur', 'blur', 1.1, false, 'left', 65),
  makeTransition('tr_whip_blur', 'Whip Blur', 'Blur', 'whipPan', 0.45, true, 'right', 95),

  // Creative (16)
  makeTransition('tr_glitch_cut', 'Digital Glitch', 'Creative', 'glitch', 0.5, false, 'left', 90),
  makeTransition('tr_rgb_split', 'RGB Split Cut', 'Creative', 'rgbSplit', 0.55, false, 'left', 90),
  makeTransition('tr_flash_white', 'Camera Flash', 'Creative', 'flash', 0.45, false, 'left', 100),
  makeTransition('tr_spin_cw', 'Spin Clockwise', 'Creative', 'spin', 0.7, true, 'right', 90),
  makeTransition('tr_spin_ccw', 'Spin Counter-CW', 'Creative', 'spin', 0.7, true, 'left', 90),
  makeTransition('tr_whip_pan_l', 'Whip Pan Left', 'Creative', 'whipPan', 0.4, true, 'left', 100),
  makeTransition('tr_shake_impact', 'Impact Shake', 'Creative', 'shake', 0.5, false, 'left', 90),
  makeTransition('tr_light_leak', 'Amber Light Leak', 'Creative', 'lightLeak', 0.9, false, 'left', 85),
  makeTransition('tr_film_burn', 'Film Burn', 'Creative', 'filmBurn', 0.95, false, 'left', 90),
  makeTransition('tr_pixel_dissolve', 'Pixel Dissolve', 'Creative', 'pixelDissolve', 0.85, false, 'left', 85),
  makeTransition('tr_mosaic_morph', 'Mosaic Grid', 'Creative', 'mosaic', 0.8, false, 'left', 85),
  makeTransition('tr_wave_warp', 'Wave Warp', 'Creative', 'wave', 0.8, true, 'left', 80),
  makeTransition('tr_water_ripple', 'Water Ripple', 'Creative', 'ripple', 0.9, false, 'left', 85),
  makeTransition('tr_liquid_flow', 'Liquid Morph', 'Creative', 'liquid', 0.85, false, 'left', 85),
  makeTransition('tr_glass_shatter', 'Glass Shatter', 'Creative', 'shatter', 0.8, false, 'left', 90),
  makeTransition('tr_swirl_vortex', 'Vortex Swirl', 'Creative', 'swirl', 0.85, false, 'left', 85),
];
