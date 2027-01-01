// Core constants, sheet geometry, river-meltwater physics tuning, weight zones, palette & HUD layout.
// Pure data module with zero DOM dependencies so headless simulations share exact constants.

export const GAME_TITLE = 'SWEEP A RIVER';
export const GAME_LAW_LINE =
  'SWEEP A RIVER — your brooms carve meltwater that pulls the stone home · 12 rinks · 96 ends · 1,536 river bends';

export const TEAMS = {
  PLAYER: 'scarlet',
  RIVAL: 'gold',
};

export const TEAM_META = {
  scarlet: {
    id: 'scarlet',
    name: 'SCARLET',
    shortName: 'YOU',
    handleMain: '#dc2626',
    handleHighlight: '#ff6b6b',
    handleShadow: '#7f1218',
    collar: '#d12332',
    accent: '#f45b69',
    jersey: '#cc2432',
    jerseyTrim: '#f9f0dc',
    badgeBg: '#5e131b',
    badgeText: '#ffd7da',
    riverTint: 'rgba(244, 91, 105, 0.34)',
  },
  gold: {
    id: 'gold',
    name: 'GOLD',
    shortName: 'RIVAL',
    handleMain: '#e5a410',
    handleHighlight: '#ffe074',
    handleShadow: '#855805',
    collar: '#d89b10',
    accent: '#f5c542',
    jersey: '#d49510',
    jerseyTrim: '#0f2333',
    badgeBg: '#5c4106',
    badgeText: '#fff0bd',
    riverTint: 'rgba(245, 197, 66, 0.34)',
  },
};

// Top-down broadcast sheet coordinates (hack on left, house on right).
// Compressed delivery/mid-sheet keeps the house prominent on the right and fills the left half
// with the hack thrower, spare stone racks, meltwater spring art, and river headwaters.
export const SHEET = {
  LENGTH: 39.0,
  WIDTH: 16.0,
  HALF_WIDTH: 8.0,

  HACK_X: 3.4,
  NEAR_HOG_X: 8.2,
  FAR_HOG_X: 17.4,
  TEE_X: 31.0,
  BACK_LINE_X: 37.6,
  CENTER_Y: 0.0,

  HOUSE_12FT_R: 6.5,
  HOUSE_8FT_R: 4.35,
  HOUSE_4FT_R: 2.2,
  BUTTON_R: 0.85,
  PIN_R: 0.16,

  // Authentic normal curling stone size (~1.15x readability scale, fixed mass — no growth!).
  BASE_STONE_R: 0.98,
  MIN_AIM_ANGLE: -0.38,
  MAX_AIM_ANGLE: 0.38,

  // Physical readout scale: 0.50 m per world unit for river lateral pull meters.
  METERS_PER_UNIT: 0.50,
};

export const RIVER_CONFIG = {
  // Channel geometry in world units (~85-108px wide on 1280x800 for unmistakable river ribbon).
  BASE_WIDTH: 2.75,
  MAX_WIDTH: 3.45,
  SEGMENT_SPACING: 0.65,
  AHEAD_EXTENSION: 1.85,
  MAX_CHANNELS_PER_END: 18,

  // Persistence: full strength all end, fades slowly between ends so prior rivers echo faintly.
  BETWEEN_END_DECAY: 0.42,
  MIN_ACTIVE_STRENGTH: 0.16,

  // Meltwater physics field:
  // Dry pebbled ice has higher drag and weaker curl; inside a carved river drag plunges and
  // the channel centerline + current tangents visibly steer and curl the stone around S-bends!
  DRY_FRICTION_MULT: 1.20,
  RIVER_FRICTION_MULT: 0.44,
  DRY_CURL_MULT: 0.58,
  RIVER_CURL_MULT: 1.65,

  // Active sweeping melts fresh water right under/ahead of the brooms.
  SWEEP_EXTRA_FRICTION_MULT: 0.78,
  SWEEP_AHEAD_BIAS: 0.24,

  // Lateral steering forces inside a river channel (world units / s^2).
  CENTER_PULL_ACCEL: 6.8,
  FLOW_STEER_ACCEL: 12.5,
  BANK_DAMPING: 2.8,

  // Minimum immersion to register active river pull in telemetry/UI.
  PULL_UI_MIN_IMMERSION: 0.12,
  PULL_UI_MIN_METERS: 0.25,
};

export const RULES_CONFIG = {
  ENDS_PER_MATCH: 8,
  MAX_EXTRA_ENDS: 1,
  STONES_PER_TEAM: 8,
  THROWS_PER_END: 16,
  FGZ_PROTECTED_THROWS: 5,
};

export const PHYSICS_CONFIG = {
  FIXED_DT: 1 / 120,
  MAX_SUBSTEPS: 8,
  STOP_SPEED: 0.09,
  MIN_LAUNCH_SPEED: 7.6,
  MAX_LAUNCH_SPEED: 20.2,

  // Calibrated pebbled-ice baseline deceleration before dry/river & rink multipliers.
  BASE_FRICTION: 2.28,
  LOW_SPEED_BITE: 0.36,
  LOW_SPEED_REF: 2.3,

  // Curl lateral acceleration baseline (peaks smoothly during late slow-down).
  BASE_CURL_ACCEL: 0.16,
  LATE_CURL_BOOST: 0.44,
  LATE_CURL_SPEED_REF: 4.0,

  // Elastic granite-on-granite collision parameters (all stones equal standard 1.0 mass).
  RESTITUTION: 0.88,
  TANGENTIAL_TRANSFER: 0.11,
  SPIN_BASE_OMEGA: 2.6,

  // Safety cap for headless & browser simulation loops.
  MAX_SLIDE_TIME_SEC: 16.0,
};

// Weight gauge 0..1 subdivided into authentic curling shot weights.
export const WEIGHT_ZONES = [
  {
    id: 'guard',
    label: 'GUARD',
    short: 'GRD',
    min: 0.0,
    max: 0.34,
    defaultWeight: 0.24,
    color: '#2c7da8',
    desc: 'Rests in front of the house to guard or carve an approach river',
  },
  {
    id: 'draw',
    label: 'DRAW',
    short: 'DRW',
    min: 0.34,
    max: 0.56,
    defaultWeight: 0.45,
    color: '#249477',
    desc: 'Glides smoothly into the rings — rides meltwater rivers to the pin',
  },
  {
    id: 'freeze',
    label: 'FREEZE',
    short: 'FRZ',
    min: 0.56,
    max: 0.69,
    defaultWeight: 0.61,
    color: '#d99a26',
    desc: 'Dies gently onto a rival stone face using river glide control',
  },
  {
    id: 'hit',
    label: 'HIT',
    short: 'HIT',
    min: 0.69,
    max: 0.85,
    defaultWeight: 0.77,
    color: '#d95d39',
    desc: 'Firm takeout weight — follow a river bend into a wicked hit',
  },
  {
    id: 'peel',
    label: 'PEEL',
    short: 'PEL',
    min: 0.85,
    max: 1.0,
    defaultWeight: 0.94,
    color: '#c43140',
    desc: 'Full power blast to clear guards or smash double takeouts',
  },
];

export const PALETTE = {
  // Deep navy broadcast arena aesthetic (rich, saturated, high contrast, zero garish neon).
  bgOuter: '#071422',
  hudBg: '#0a1b2b',
  hudPanel: '#10273b',
  hudPanelHover: '#173752',
  hudPanelActive: '#1c4666',
  hudBorder: '#265070',
  hudBorderBright: '#4982ab',
  goldTrim: '#e0ab43',
  creamText: '#f5f1e6',
  mutedText: '#9db8ca',
  dimText: '#6f8ea4',

  // Bright crisp pebbled ice & regulation rings.
  iceBase: '#ecf3f7',
  iceWarm: '#f3f5f4',
  iceCool: '#dfecf3',
  house12: '#1f5482',
  house8: '#f4f7f8',
  house4: '#bd3342',
  houseButton: '#ffffff',
  lineHog: '#b02e3d',
  lineTee: '#1b354a',
  lineCenter: '#25445c',
  lineBack: '#1b354a',

  // Vivid meltwater river spectrum (unmistakable sapphire-cerulean ribbon against bright ice!).
  riverOuterGlow: 'rgba(20, 128, 214, 0.24)',
  riverBankFrost: '#d8f3ff',
  riverEdgeDeep: '#0c5da6',
  riverMidBlue: '#158be0',
  riverCoreCyan: '#35b4f5',
  riverFoam: '#e8f9ff',

  // Granite stone materials.
  graniteDark: '#363d44',
  graniteMid: '#5a646e',
  graniteLight: '#8e9aa4',

  // Banner colours.
  bannerBg: 'rgba(8, 22, 36, 0.94)',
  bannerAccent: '#35b4f5',
  bannerAlert: '#d63646',
};

export const HUD_LAYOUT = {
  TOP_BAR_H: 84,
  BOTTOM_BAR_H: 116,
  STANDS_H: 24,
  SHEET_MARGIN_X: 20,
};

export function weightToLaunchSpeed(weight) {
  const w = Math.max(0, Math.min(1, weight));
  const curved = 0.64 * w + 0.36 * w * w * w;
  return (
    PHYSICS_CONFIG.MIN_LAUNCH_SPEED +
    curved * (PHYSICS_CONFIG.MAX_LAUNCH_SPEED - PHYSICS_CONFIG.MIN_LAUNCH_SPEED)
  );
}

export function launchSpeedToWeight(speed) {
  const span = PHYSICS_CONFIG.MAX_LAUNCH_SPEED - PHYSICS_CONFIG.MIN_LAUNCH_SPEED;
  const target = Math.max(0, Math.min(1, (speed - PHYSICS_CONFIG.MIN_LAUNCH_SPEED) / span));
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 16; i++) {
    const mid = (lo + hi) * 0.5;
    const val = 0.64 * mid + 0.36 * mid * mid * mid;
    if (val < target) lo = mid;
    else hi = mid;
  }
  return (lo + hi) * 0.5;
}

export function getWeightZone(weight) {
  const w = Math.max(0, Math.min(1, weight));
  for (let i = 0; i < WEIGHT_ZONES.length; i++) {
    const z = WEIGHT_ZONES[i];
    if (w >= z.min && (w < z.max || i === WEIGHT_ZONES.length - 1)) {
      return z;
    }
  }
  return WEIGHT_ZONES[1];
}

// Compute screen mapping from current canvas width/height, preserving 1:1 world aspect ratio.
export function computeViewportLayout(width, height) {
  const topBarH = Math.round(Math.max(72, Math.min(92, height * 0.11)));
  const bottomBarH = Math.round(Math.max(102, Math.min(124, height * 0.152)));
  const arenaTop = topBarH;
  const arenaBottom = height - bottomBarH;
  const arenaH = Math.max(240, arenaBottom - arenaTop);

  const standsH = Math.round(Math.max(22, Math.min(34, arenaH * 0.056)));
  const availSheetH = Math.max(180, arenaH - standsH * 2);
  const availSheetW = Math.max(400, width - HUD_LAYOUT.SHEET_MARGIN_X * 2);

  const scale = Math.min(availSheetW / SHEET.LENGTH, availSheetH / SHEET.WIDTH);
  const sheetW = SHEET.LENGTH * scale;
  const sheetH = SHEET.WIDTH * scale;
  const sheetX = (width - sheetW) * 0.5;
  const sheetY = arenaTop + (arenaH - sheetH) * 0.5;

  return {
    width,
    height,
    topBarH,
    bottomBarH,
    arenaTop,
    arenaBottom,
    arenaH,
    standsH,
    scale,
    sheetX,
    sheetY,
    sheetW,
    sheetH,
    worldToScreenX(wx) {
      return sheetX + wx * scale;
    },
    worldToScreenY(wy) {
      return sheetY + (wy + SHEET.HALF_WIDTH) * scale;
    },
    screenToWorldX(sx) {
      return (sx - sheetX) / scale;
    },
    screenToWorldY(sy) {
      return (sy - sheetY) / scale - SHEET.HALF_WIDTH;
    },
  };
}
