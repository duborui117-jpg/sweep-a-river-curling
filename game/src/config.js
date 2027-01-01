// Game configuration, sheet coordinates, physics/meltwater tuning, color theme, and viewport helpers.
// Intentionally free of browser/DOM APIs so both client rendering and headless simulations share one source of truth.

// ---------------------------------------------------------------------------
// Internal Math Helpers
// ---------------------------------------------------------------------------

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const clampUnit = (value) => clamp(value, 0, 1);

// Non-linear launch response: linear low-end precision with cubic top-end punch.
const evaluateWeightCurve = (w) => 0.64 * w + 0.36 * w * w * w;

// ---------------------------------------------------------------------------
// Branding & Match Rules
// ---------------------------------------------------------------------------

export const GAME_TITLE = 'SWEEP A RIVER';

export const GAME_LAW_LINE =
  'SWEEP A RIVER — your brooms carve meltwater that pulls the stone home · 12 rinks · 96 ends · 1,536 river bends';

export const RULES_CONFIG = {
  ENDS_PER_MATCH: 8,
  MAX_EXTRA_ENDS: 1,
  STONES_PER_TEAM: 8,
  THROWS_PER_END: 16,
  FGZ_PROTECTED_THROWS: 5,
};

// ---------------------------------------------------------------------------
// Teams & Visual Identity
// ---------------------------------------------------------------------------

export const TEAMS = {
  PLAYER: 'scarlet',
  RIVAL: 'gold',
};

export const TEAM_META = {
  [TEAMS.PLAYER]: {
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
  [TEAMS.RIVAL]: {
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

// ---------------------------------------------------------------------------
// Sheet Geometry (Horizontal Broadcast Orientation: Hack Left -> House Right)
// ---------------------------------------------------------------------------

export const SHEET = {
  // Overall playable ice surface in world units.
  LENGTH: 39.0,
  WIDTH: 16.0,
  HALF_WIDTH: 8.0,
  CENTER_Y: 0.0,

  // Key longitudinal lines along the X axis.
  HACK_X: 3.4,
  NEAR_HOG_X: 8.2,
  FAR_HOG_X: 17.4,
  TEE_X: 31.0,
  BACK_LINE_X: 37.6,

  // Concentric house ring radii.
  HOUSE_12FT_R: 6.5,
  HOUSE_8FT_R: 4.35,
  HOUSE_4FT_R: 2.2,
  BUTTON_R: 0.85,
  PIN_R: 0.16,

  // Stone dimensions, delivery aim limits, and metric conversion for UI readouts.
  BASE_STONE_R: 0.98,
  MIN_AIM_ANGLE: -0.38,
  MAX_AIM_ANGLE: 0.38,
  METERS_PER_UNIT: 0.5,
};

// ---------------------------------------------------------------------------
// Rigid-Body & Ice Physics
// ---------------------------------------------------------------------------

export const PHYSICS_CONFIG = {
  // Integrator stepping & termination bounds.
  FIXED_DT: 1 / 120,
  MAX_SUBSTEPS: 8,
  STOP_SPEED: 0.09,
  MAX_SLIDE_TIME_SEC: 16.0,

  // Delivery velocity envelope.
  MIN_LAUNCH_SPEED: 7.6,
  MAX_LAUNCH_SPEED: 20.2,

  // Deceleration & low-speed ice grip.
  BASE_FRICTION: 2.28,
  LOW_SPEED_BITE: 0.36,
  LOW_SPEED_REF: 2.3,

  // Lateral curl profile.
  BASE_CURL_ACCEL: 0.16,
  LATE_CURL_BOOST: 0.44,
  LATE_CURL_SPEED_REF: 4.0,

  // Stone-to-stone collision & angular spin parameters.
  RESTITUTION: 0.88,
  TANGENTIAL_TRANSFER: 0.11,
  SPIN_BASE_OMEGA: 2.6,
};

// ---------------------------------------------------------------------------
// Meltwater River Mechanics
// ---------------------------------------------------------------------------

export const RIVER_CONFIG = {
  // Ribbon width, sampling resolution, and channel cap per end.
  BASE_WIDTH: 2.75,
  MAX_WIDTH: 3.45,
  SEGMENT_SPACING: 0.65,
  AHEAD_EXTENSION: 1.85,
  MAX_CHANNELS_PER_END: 18,

  // Cross-end retention and fade threshold.
  BETWEEN_END_DECAY: 0.42,
  MIN_ACTIVE_STRENGTH: 0.16,

  // Surface friction & curl modifiers (dry ice vs. wet river channel).
  DRY_FRICTION_MULT: 1.2,
  RIVER_FRICTION_MULT: 0.44,
  DRY_CURL_MULT: 0.58,
  RIVER_CURL_MULT: 1.65,

  // Active broom sweeping modifiers.
  SWEEP_EXTRA_FRICTION_MULT: 0.78,
  SWEEP_AHEAD_BIAS: 0.24,

  // Channel guidance forces (centering pull, tangent steering, bank damping).
  CENTER_PULL_ACCEL: 6.8,
  FLOW_STEER_ACCEL: 12.5,
  BANK_DAMPING: 2.8,

  // Telemetry display thresholds.
  PULL_UI_MIN_IMMERSION: 0.12,
  PULL_UI_MIN_METERS: 0.25,
};

// ---------------------------------------------------------------------------
// Shot Weight Classification
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// Color Palette & HUD Chrome Defaults
// ---------------------------------------------------------------------------

export const PALETTE = {
  // Arena surround & HUD surfaces.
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

  // Ice sheet surface, house rings, and regulation markings.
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

  // Meltwater river shading.
  riverOuterGlow: 'rgba(20, 128, 214, 0.24)',
  riverBankFrost: '#d8f3ff',
  riverEdgeDeep: '#0c5da6',
  riverMidBlue: '#158be0',
  riverCoreCyan: '#35b4f5',
  riverFoam: '#e8f9ff',

  // Stone granite tones.
  graniteDark: '#363d44',
  graniteMid: '#5a646e',
  graniteLight: '#8e9aa4',

  // Consequence & alert banners.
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

// ---------------------------------------------------------------------------
// Weight & Viewport Conversion Functions
// ---------------------------------------------------------------------------

export function weightToLaunchSpeed(weight) {
  const normalized = clampUnit(weight);
  const response = evaluateWeightCurve(normalized);
  const speedRange = PHYSICS_CONFIG.MAX_LAUNCH_SPEED - PHYSICS_CONFIG.MIN_LAUNCH_SPEED;
  return PHYSICS_CONFIG.MIN_LAUNCH_SPEED + response * speedRange;
}

export function launchSpeedToWeight(speed) {
  const speedRange = PHYSICS_CONFIG.MAX_LAUNCH_SPEED - PHYSICS_CONFIG.MIN_LAUNCH_SPEED;
  const targetResponse = clampUnit((speed - PHYSICS_CONFIG.MIN_LAUNCH_SPEED) / speedRange);

  let low = 0;
  let high = 1;
  for (let step = 0; step < 16; step++) {
    const mid = (low + high) * 0.5;
    if (evaluateWeightCurve(mid) < targetResponse) {
      low = mid;
    } else {
      high = mid;
    }
  }
  return (low + high) * 0.5;
}

export function getWeightZone(weight) {
  const normalized = clampUnit(weight);
  const lastIndex = WEIGHT_ZONES.length - 1;
  for (let idx = 0; idx <= lastIndex; idx++) {
    const zone = WEIGHT_ZONES[idx];
    if (normalized >= zone.min && (normalized < zone.max || idx === lastIndex)) {
      return zone;
    }
  }
  return WEIGHT_ZONES[1];
}

// Computes responsive canvas geometry and bidirectional world <-> screen coordinate transforms.
export function computeViewportLayout(width, height) {
  const topBarH = Math.round(clamp(height * 0.11, 72, 92));
  const bottomBarH = Math.round(clamp(height * 0.152, 102, 124));
  const arenaTop = topBarH;
  const arenaBottom = height - bottomBarH;
  const arenaH = Math.max(240, arenaBottom - arenaTop);

  const standsH = Math.round(clamp(arenaH * 0.056, 22, 34));
  const usableHeight = Math.max(180, arenaH - standsH * 2);
  const usableWidth = Math.max(400, width - HUD_LAYOUT.SHEET_MARGIN_X * 2);

  const scale = Math.min(usableWidth / SHEET.LENGTH, usableHeight / SHEET.WIDTH);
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
