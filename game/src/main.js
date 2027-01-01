// Main Game Entrypoint & Real-Time Loop ("SWEEP A RIVER"):
// Connects river-meltwater physics, curling rules, AI skip, procedural audio,
// keyboard+mouse input, top-down sheet + HUD renderers, and deterministic ?shot= staging.

import {
  computeViewportLayout,
  GAME_LAW_LINE,
  PHYSICS_CONFIG,
  SHEET,
  TEAMS,
} from './config.js';
import { createRng } from './rng.js';
import { CAMPAIGN } from './campaign.js';
import { resetRiverIdCounter } from './river.js';
import {
  areAnyStonesMoving,
  getStoneSpeed,
  launchStoneFromHack,
  predictTrajectory,
  resetStoneIdCounter,
  solveOpenIceWeight,
  stepPhysics,
} from './physics.js';
import {
  createMatchState,
  finalizeThrow,
  otherTeam,
  registerThrowLaunch,
  startNextEnd,
} from './rules.js';
import { chooseAiShot, decideAiSweep, generateDecisionCards } from './ai-skip.js';
import { createAudioEngine } from './audio.js';
import { createInputController } from './input.js';
import { createSheetRenderer } from './render-sheet.js';
import { createHudRenderer } from './render-hud.js';
import { buildStagedShot } from './shots.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const ctx = canvas.getContext('2d');

const sheetRenderer = createSheetRenderer();
const hudRenderer = createHudRenderer();
const audio = createAudioEngine();

const params = new URLSearchParams(window.location.search);
const shotMode = params.get('shot');
const urlSeed = Number(params.get('seed') || 1) || 1;

const appState = {
  match: null,
  rng: createRng(urlSeed * 9973 + 17),
  layout: null,
  timeSec: 0,
  cheerPulse: 0,

  aimState: {
    angle: -0.02,
    weight: 0.45,
    turn: 1,
  },
  preview: null,
  sweptPreview: null,
  dryPreview: null,
  previewDirty: true,

  shooter: null,
  sweeping: false,
  sweepPhase: 0,
  slideTimer: 0,
  aiDelayTimer: 0,
  aiPlan: null,

  throwCollisionSummary: {
    maxImpulse: 0,
    removedOppCount: 0,
    carvedNewRiver: false,
  },

  effects: {
    impacts: [],
    splashes: [],
    motionArrows: [],
    calipers: null,
    dryReferencePath: null,
  },

  cards: [],
  selectedCard: 1,
  drawerOpen: false,
  completedRinks: new Set(),
  isShotMode: Boolean(shotMode),
};

function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

function resizeCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(480, window.innerWidth);
  const h = Math.max(360, window.innerHeight);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  appState.layout = computeViewportLayout(w, h);
  if (appState.isShotMode) {
    renderFrame();
  }
}

function refreshPreview() {
  const match = appState.match;
  if (!match || match.phase !== 'aiming' || match.currentTeam !== TEAMS.PLAYER) {
    appState.preview = null;
    appState.sweptPreview = null;
    appState.dryPreview = null;
    appState.previewDirty = false;
    return;
  }

  appState.preview = predictTrajectory({
    existingStones: match.stones,
    riverChannels: match.riverChannels,
    team: TEAMS.PLAYER,
    throwIndex: match.throwsCompleted,
    aimAngle: appState.aimState.angle,
    weight: appState.aimState.weight,
    turn: appState.aimState.turn,
    iceParams: match.iceParams,
    sweeping: false,
    maxPoints: 86,
  });

  appState.sweptPreview = predictTrajectory({
    existingStones: match.stones,
    riverChannels: match.riverChannels,
    team: TEAMS.PLAYER,
    throwIndex: match.throwsCompleted,
    aimAngle: appState.aimState.angle,
    weight: appState.aimState.weight,
    turn: appState.aimState.turn,
    iceParams: match.iceParams,
    sweeping: true,
    maxPoints: 72,
  });

  // Also keep dry-ice reference path when the aim enters an active river channel!
  appState.dryPreview =
    appState.preview.everEnteredRiver && appState.preview.dryPath.length > 2
      ? appState.preview.dryPath
      : null;

  appState.previewDirty = false;
}

function refreshPlayerTurnSetup() {
  const match = appState.match;
  if (!match) return;
  if (match.phase === 'aiming' && match.currentTeam === TEAMS.PLAYER) {
    appState.cards = generateDecisionCards(match);
    appState.selectedCard = 1;
    if (appState.cards.length > 0) {
      const topCard = appState.cards[0];
      appState.aimState.angle = topCard.aimAngle;
      appState.aimState.weight = topCard.weight;
      appState.aimState.turn = topCard.turn;
    } else {
      appState.aimState.weight = solveOpenIceWeight(SHEET.TEE_X, match.iceParams, false, []);
    }
    appState.previewDirty = true;
  } else if (match.phase === 'aiming' && match.currentTeam === TEAMS.RIVAL) {
    appState.aiDelayTimer = 0.60;
    appState.aiPlan = null;
    appState.preview = null;
    appState.sweptPreview = null;
    appState.dryPreview = null;
  }
}

function startRinkMatch(rinkIndex, seedOffset = 0) {
  resetStoneIdCounter(1);
  resetRiverIdCounter(1);
  appState.rng = createRng((rinkIndex + 1) * 4099 + urlSeed * 131 + seedOffset);
  appState.match = createMatchState(rinkIndex);
  appState.shooter = null;
  appState.sweeping = false;
  appState.sweepPhase = 0;
  appState.slideTimer = 0;
  appState.aiDelayTimer = 0;
  appState.aiPlan = null;
  appState.effects = {
    impacts: [],
    splashes: [],
    motionArrows: [],
    calipers: null,
    dryReferencePath: null,
  };
  appState.drawerOpen = false;
  refreshPlayerTurnSetup();
  announce(`Started ${appState.match.rink.name}, End 1.`);
}

function restartCurrentEnd() {
  const match = appState.match;
  if (!match) return;
  if (match.phase === 'match_over') {
    startRinkMatch(match.rinkIndex, Math.floor(appState.timeSec * 100));
    return;
  }
  match.throwsCompleted = 0;
  match.stonesRemaining[TEAMS.PLAYER] = 8;
  match.stonesRemaining[TEAMS.RIVAL] = 8;
  match.currentTeam = otherTeam(match.hammerTeam);
  match.stones = [];
  match.riverChannels = [];
  match.brushTrails = [];
  match.fgzSnapshot = null;
  match.lastEndResult = null;
  match.phase = 'aiming';
  match.banner = {
    text: `END ${match.endNumber} RESTARTED — FRESH PEBBLED ICE`,
    subtext: 'Hold Space while sliding to carve a new meltwater river',
    tone: 'river',
    timer: 3.0,
  };
  appState.shooter = null;
  appState.sweeping = false;
  appState.effects = {
    impacts: [],
    splashes: [],
    motionArrows: [],
    calipers: null,
    dryReferencePath: null,
  };
  refreshPlayerTurnSetup();
  announce(`Restarted End ${match.endNumber}.`);
}

function launchActiveThrow(aimAngle, weight, turn) {
  const match = appState.match;
  if (!match || match.phase !== 'aiming') return;

  const bendEntry =
    match.endProfile && match.endProfile.riverBends[match.throwsCompleted]
      ? match.endProfile.riverBends[match.throwsCompleted]
      : null;

  const shooter = launchStoneFromHack({
    team: match.currentTeam,
    throwIndex: match.throwsCompleted,
    aimAngle,
    weight,
    turn,
    grainSeed: bendEntry ? bendEntry.grainSeed : null,
  });

  registerThrowLaunch(match, shooter);
  appState.shooter = shooter;
  appState.slideTimer = 0;
  appState.sweeping = false;
  appState.preview = null;
  appState.sweptPreview = null;
  appState.dryPreview = null;
  appState.effects.dryReferencePath = null;
  appState.throwCollisionSummary = {
    maxImpulse: 0,
    removedOppCount: 0,
    carvedNewRiver: false,
  };
  input.resetSweep();
}

function spawnImpactFx(collision) {
  appState.effects.impacts.push({
    x: collision.x,
    y: collision.y,
    radius: 0.35,
    alpha: 0.88,
    color: collision.inRiver ? 'rgba(92, 206, 255, 0.92)' : 'rgba(235, 248, 255, 0.9)',
  });

  const count = collision.inRiver ? 18 : 11;
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2 + appState.rng.range(-0.25, 0.25);
    const spd = appState.rng.range(2.2, collision.inRiver ? 7.6 : 5.4);
    appState.effects.splashes.push({
      x: collision.x,
      y: collision.y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      size: appState.rng.range(0.11, 0.24),
      rot: ang,
      alpha: 0.95,
      color: collision.inRiver ? (i % 2 === 0 ? '#dff6ff' : '#35b4f5') : '#eef8ff',
    });
  }
}

function updateFx(dt) {
  const impacts = appState.effects.impacts;
  for (let i = impacts.length - 1; i >= 0; i--) {
    const imp = impacts[i];
    imp.radius += dt * 4.6;
    imp.alpha -= dt * 2.4;
    if (imp.alpha <= 0.01) impacts.splice(i, 1);
  }

  const splashes = appState.effects.splashes;
  for (let i = splashes.length - 1; i >= 0; i--) {
    const sp = splashes[i];
    sp.x += sp.vx * dt;
    sp.y += sp.vy * dt;
    sp.vx *= Math.max(0, 1 - dt * 3.1);
    sp.vy *= Math.max(0, 1 - dt * 3.1);
    sp.rot += dt * 4.5;
    sp.alpha -= dt * 1.9;
    if (sp.alpha <= 0.01) splashes.splice(i, 1);
  }

  if (appState.cheerPulse > 0) {
    appState.cheerPulse = Math.max(0, appState.cheerPulse - dt * 0.65);
  }
}

function updateSimulation(dt) {
  const match = appState.match;
  if (!match) return;

  appState.timeSec += dt;
  updateFx(dt);

  if (match.banner && match.banner.timer < 50 && match.banner.timer > 0) {
    match.banner.timer = Math.max(0, match.banner.timer - dt);
  }

  // Phase 1: AI Rival Skip aiming delay & execution.
  if (match.phase === 'aiming' && match.currentTeam === TEAMS.RIVAL) {
    appState.aiDelayTimer -= dt;
    if (appState.aiDelayTimer <= 0) {
      const plan = chooseAiShot(match, appState.rng);
      appState.aiPlan = plan;
      match.banner = {
        text: `${match.rink.skip.name.toUpperCase()} CALLS: ${plan.label}`,
        subtext: `Rival throws stone #${match.throwsCompleted + 1} · ${plan.turn > 0 ? 'In-Turn ↻' : 'Out-Turn ↺'}`,
        tone: 'normal',
        timer: 2.6,
      };
      launchActiveThrow(plan.aimAngle, plan.weight, plan.turn);
    }
    audio.updateContinuous(0, false, dt, 0);
    return;
  }

  // Phase 2: Sliding physics, active river carving, and meltwater pull!
  if (match.phase === 'sliding') {
    const shooter = appState.shooter;
    const isPlayerThrow = match.currentTeam === TEAMS.PLAYER;
    const isSweepingNow = isPlayerThrow
      ? input.isSweepingHeld() && Boolean(shooter && shooter.inPlay && shooter.x >= SHEET.NEAR_HOG_X * 0.72)
      : decideAiSweep(match, shooter, appState.aiPlan);

    appState.sweeping = isSweepingNow;
    if (isSweepingNow) {
      appState.sweepPhase += dt * 1.4;
    }

    const bendEntry =
      match.endProfile && match.endProfile.riverBends[match.throwsCompleted]
        ? match.endProfile.riverBends[match.throwsCompleted]
        : null;
    const prevChannelCount = match.riverChannels.length;

    const fixedDt = PHYSICS_CONFIG.FIXED_DT;
    let remaining = Math.min(0.05, dt);
    let maxSpeed = 0;

    while (remaining > 1e-6) {
      const stepDt = Math.min(fixedDt, remaining);
      const res = stepPhysics(match.stones, stepDt, {
        sweeping: isSweepingNow,
        shooterId: shooter ? shooter.id : null,
        iceParams: match.iceParams,
        riverChannels: match.riverChannels,
        brushTrails: match.brushTrails,
        recordTrail: true,
        carveRiver: true,
        endNumber: match.endNumber,
        bendBias: bendEntry ? bendEntry.bendBias : 0,
        sweepPhase: appState.sweepPhase * 12,
      });

      for (let i = 0; i < res.collisions.length; i++) {
        const col = res.collisions[i];
        audio.playCollision(col.impulse, col.inRiver);
        spawnImpactFx(col);
        if (col.impulse > appState.throwCollisionSummary.maxImpulse) {
          appState.throwCollisionSummary.maxImpulse = col.impulse;
        }
      }

      for (let i = 0; i < res.removed.length; i++) {
        const rem = res.removed[i];
        if (rem.stone.team !== match.currentTeam) {
          appState.throwCollisionSummary.removedOppCount++;
        }
      }

      remaining -= stepDt;
    }

    if (match.riverChannels.length > prevChannelCount) {
      appState.throwCollisionSummary.carvedNewRiver = true;
    }

    for (let i = 0; i < match.stones.length; i++) {
      const s = match.stones[i];
      if (!s.inPlay) continue;
      const sp = getStoneSpeed(s);
      if (sp > maxSpeed) maxSpeed = sp;
    }

    const activeImm = shooter && shooter.inPlay ? shooter.riverImmersion : 0;
    audio.updateContinuous(maxSpeed, isSweepingNow, dt, activeImm);
    appState.slideTimer += dt;

    if (!areAnyStonesMoving(match.stones) || appState.slideTimer >= PHYSICS_CONFIG.MAX_SLIDE_TIME_SEC) {
      for (let i = 0; i < match.stones.length; i++) {
        match.stones[i].vx = 0;
        match.stones[i].vy = 0;
      }
      appState.sweeping = false;
      audio.updateContinuous(0, false, dt, 0);

      const outcome = finalizeThrow(match, appState.shooter, appState.throwCollisionSummary);
      appState.shooter = null;

      if (appState.throwCollisionSummary.removedOppCount >= 2) {
        audio.playCrowdSwell(0.9);
        appState.cheerPulse = 1.0;
      }

      if (outcome.endFinished) {
        audio.playCrowdSwell(outcome.endResult.points > 0 ? 0.85 : 0.4);
        appState.cheerPulse = 1.0;
        appState.effects.calipers = {
          ranked: outcome.endResult.ranked,
          points: outcome.endResult.points,
        };
        if (match.phase === 'match_over' && match.matchWinner === TEAMS.PLAYER) {
          appState.completedRinks.add(match.rinkIndex);
        }
        announce(match.banner ? match.banner.text : 'End scored.');
      } else {
        refreshPlayerTurnSetup();
      }
    }
    return;
  }

  // Phase 3: Aiming.
  if (match.phase === 'aiming' && appState.previewDirty) {
    refreshPreview();
  }
  audio.updateContinuous(0, false, dt, 0);
}

function renderFrame() {
  if (!appState.layout || !appState.match) return;
  const layout = appState.layout;

  ctx.clearRect(0, 0, layout.width, layout.height);

  sheetRenderer.render({
    ctx,
    layout,
    match: appState.match,
    aimState: appState.aimState,
    preview: appState.preview,
    sweptPreview: appState.sweptPreview,
    dryPreview: appState.dryPreview,
    shooter: appState.shooter,
    sweeping: appState.sweeping,
    sweepPhase: appState.sweepPhase,
    effects: appState.effects,
    timeSec: appState.timeSec,
    cheerPulse: appState.cheerPulse,
  });

  hudRenderer.render(
    ctx,
    layout,
    {
      match: appState.match,
      aimState: appState.aimState,
      shooter: appState.shooter,
      preview: appState.preview,
      cards: appState.cards,
      selectedCard: appState.selectedCard,
      sweeping: appState.sweeping,
      drawerOpen: appState.drawerOpen,
      completedRinks: appState.completedRinks,
      audioMuted: audio.isMuted(),
    },
    input ? input.getHoveredTarget() : null
  );
}

const input = createInputController(canvas, {
  getLayout: () => appState.layout,
  getInteractiveRegions: () => hudRenderer.getInteractiveRegions(),
  isDrawerOpen: () => appState.drawerOpen,
  canAim: () =>
    !appState.isShotMode &&
    Boolean(appState.match && appState.match.phase === 'aiming' && appState.match.currentTeam === TEAMS.PLAYER),
  canSweep: () =>
    !appState.isShotMode &&
    Boolean(
      appState.match &&
        appState.match.phase === 'sliding' &&
        appState.match.currentTeam === TEAMS.PLAYER
    ),
  canAdvancePhase: () =>
    !appState.isShotMode &&
    Boolean(
      appState.match &&
        (appState.match.phase === 'end_scored' || appState.match.phase === 'match_over')
    ),
  onFirstInteraction: () => {
    audio.unlock();
  },
  onAimChange: (angle) => {
    appState.aimState.angle = angle;
    appState.previewDirty = true;
  },
  onAimDelta: (delta) => {
    if (!appState.match || appState.match.phase !== 'aiming') return;
    appState.aimState.angle = Math.max(
      SHEET.MIN_AIM_ANGLE,
      Math.min(SHEET.MAX_AIM_ANGLE, appState.aimState.angle + delta)
    );
    appState.previewDirty = true;
  },
  onWeightSet: (w) => {
    appState.aimState.weight = Math.max(0.05, Math.min(1.0, w));
    appState.previewDirty = true;
  },
  onWeightDelta: (delta) => {
    appState.aimState.weight = Math.max(0.05, Math.min(1.0, appState.aimState.weight + delta));
    appState.previewDirty = true;
  },
  onTurnSet: (turn) => {
    if (appState.aimState.turn !== turn) {
      appState.aimState.turn = turn;
      appState.previewDirty = true;
      audio.playUiTick(turn > 0 ? 520 : 440);
    }
  },
  onSelectCard: (slot) => {
    if (appState.isShotMode) return;
    const match = appState.match;
    if (!match) return;
    if (match.phase === 'end_scored' && slot === 1) {
      handleConfirmAdvance();
      return;
    }
    if (match.phase !== 'aiming' || match.currentTeam !== TEAMS.PLAYER) return;
    const card = appState.cards[slot - 1];
    if (!card) return;
    appState.selectedCard = slot;
    appState.aimState.angle = card.aimAngle;
    appState.aimState.weight = card.weight;
    appState.aimState.turn = card.turn;
    appState.previewDirty = true;
    audio.playUiTick(580);
    announce(`Selected Skip Call ${slot}: ${card.title}`);
  },
  onThrow: () => {
    if (appState.isShotMode) return;
    audio.playUiTick(380);
    launchActiveThrow(appState.aimState.angle, appState.aimState.weight, appState.aimState.turn);
  },
  onToggleRinks: () => {
    if (appState.isShotMode) return;
    appState.drawerOpen = !appState.drawerOpen;
    audio.playUiTick(480);
  },
  onCloseRinks: () => {
    appState.drawerOpen = false;
  },
  onSelectRink: (rinkIndex) => {
    if (appState.isShotMode) return;
    audio.playUiTick(600);
    startRinkMatch(rinkIndex);
  },
  onToggleMute: () => {
    audio.toggleMute();
  },
  onRestart: (fullMatch) => {
    if (appState.isShotMode) return;
    audio.playUiTick(420);
    if (fullMatch) {
      startRinkMatch(appState.match ? appState.match.rinkIndex : 0, Math.floor(appState.timeSec * 100));
    } else {
      restartCurrentEnd();
    }
  },
  onConfirmAdvance: handleConfirmAdvance,
});

function handleConfirmAdvance() {
  const match = appState.match;
  if (!match) return;
  audio.playUiTick(540);
  if (match.phase === 'end_scored') {
    appState.effects.calipers = null;
    startNextEnd(match);
    refreshPlayerTurnSetup();
  } else if (match.phase === 'match_over') {
    const nextRink =
      match.matchWinner === TEAMS.PLAYER
        ? (match.rinkIndex + 1) % CAMPAIGN.rinks.length
        : match.rinkIndex;
    startRinkMatch(nextRink, Math.floor(appState.timeSec * 100));
  }
}

window.addEventListener('resize', resizeCanvas);
document.title = GAME_LAW_LINE;

if (shotMode) {
  const staged = buildStagedShot(shotMode, urlSeed);
  appState.match = staged.match;
  appState.shooter = staged.shooter;
  appState.sweeping = staged.sweeping;
  appState.sweepPhase = staged.sweepPhase;
  appState.aimState = staged.aimState;
  appState.preview = staged.preview;
  appState.sweptPreview = staged.sweptPreview || null;
  appState.dryPreview = staged.dryPreview || null;
  appState.effects = staged.effects;
  appState.cards = staged.cards;
  appState.selectedCard = staged.selectedCard;
  appState.previewDirty = false;
  resizeCanvas();
  renderFrame();
} else {
  resizeCanvas();
  startRinkMatch(0);
  let lastTs = performance.now();
  function tick(ts) {
    const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
    lastTs = ts;
    updateSimulation(dt);
    renderFrame();
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}
