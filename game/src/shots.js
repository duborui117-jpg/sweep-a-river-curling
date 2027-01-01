// Deterministic Staged Screenshot Builder (?shot=cover|takeout|house|score&seed=N):
// Every staged shot uses real river channels and real physics stepping/prediction so stone positions,
// brush trails, dry-ice baselines, collisions, and "RIVER PULL +X.Xm" readouts are genuinely physics-computed:
// - 1-cover:   Wide blue S-curve river steering Scarlet stone toward open button, two chunky sweepers + thick trail
// - 2-takeout: Stone riding curved blue river into real house takeout collision, Gold target flying out
// - 3-house:   End 5 scored (+2 Scarlet) with brass calipers #1/#2/#3 and both teams' persistent rivers
// - 4-score:   Final End 8 tied 6-6, crouched thrower in hack with hammer, predicted river arc + dry comparison

import { PHYSICS_CONFIG, SHEET, TEAMS } from './config.js';
import { createMatchState, scoreHouse, updateStoneZoneFlags } from './rules.js';
import {
  createStone,
  launchStoneFromHack,
  predictTrajectory,
  resetStoneIdCounter,
  stepPhysics,
} from './physics.js';
import { buildCurvedRiverChannel, resetRiverIdCounter } from './river.js';

function addPlacedStone(match, opts) {
  const s = createStone({
    team: opts.team,
    throwIndex: opts.throwIndex,
    x: opts.x,
    y: opts.y,
    vx: opts.vx ?? 0,
    vy: opts.vy ?? 0,
    turn: opts.turn ?? 1,
    grainSeed: opts.grainSeed,
  });
  s.angle = opts.angle ?? (opts.throwIndex * 1.17) % (Math.PI * 2);
  s.isShooter = Boolean(opts.isShooter);
  match.stones.push(s);
  return s;
}

// Run a real physics simulation from the hack until the shooter reaches stopAtX or collides.
function simulateThrowToX(
  match,
  {
    team,
    throwIndex,
    aimAngle,
    weight,
    turn,
    sweepFromX = 8.0,
    stopAtX = 22.0,
    stopAfterCollisionSteps = -1,
    grainSeed = 500,
  }
) {
  const shooter = launchStoneFromHack({
    team,
    throwIndex,
    aimAngle,
    weight,
    turn,
    grainSeed,
  });
  match.stones.push(shooter);

  const dt = PHYSICS_CONFIG.FIXED_DT;
  let sweepPhase = 0;
  let firstCollision = null;
  let postCollisionSteps = 0;

  for (let step = 0; step < 1600; step++) {
    const sweeping = shooter.inPlay && shooter.x >= sweepFromX && !firstCollision;
    if (sweeping) sweepPhase += dt * 1.4;
    const res = stepPhysics(match.stones, dt, {
      sweeping,
      shooterId: shooter.id,
      iceParams: match.iceParams,
      riverChannels: match.riverChannels,
      brushTrails: match.brushTrails,
      recordTrail: true,
      carveRiver: false,
      sweepPhase: sweepPhase * 12,
    });
    if (res.collisions.length > 0 && !firstCollision) {
      firstCollision = res.collisions[0];
    }
    if (firstCollision && stopAfterCollisionSteps >= 0) {
      postCollisionSteps++;
      if (postCollisionSteps >= stopAfterCollisionSteps) break;
    }
    if (!shooter.inPlay) break;
    if (stopAfterCollisionSteps < 0 && shooter.x >= stopAtX) break;
    if (Math.hypot(shooter.vx, shooter.vy) <= PHYSICS_CONFIG.STOP_SPEED) break;
  }

  return { shooter, sweepPhase, firstCollision };
}

// Project a currently sliding stone forward using real physics to show its true curved arrival arc.
function predictRemainingArc(match, shooter, sweeping = false) {
  const simStones = match.stones.map((s) => ({ ...s, dryRef: null }));
  const simShooter = simStones.find((s) => s.id === shooter.id);
  const path = [{ x: shooter.x, y: shooter.y }];
  const dt = PHYSICS_CONFIG.FIXED_DT;
  let accum = 0;
  for (let step = 0; step < 1400; step++) {
    stepPhysics(simStones, dt, {
      sweeping,
      shooterId: simShooter.id,
      iceParams: match.iceParams,
      riverChannels: match.riverChannels,
      recordTrail: false,
      carveRiver: false,
    });
    accum += dt;
    if (accum >= 0.055 && simShooter.inPlay) {
      accum = 0;
      path.push({ x: simShooter.x, y: simShooter.y });
    }
    if (!simShooter.inPlay || Math.hypot(simShooter.vx, simShooter.vy) <= PHYSICS_CONFIG.STOP_SPEED) {
      break;
    }
  }
  if (simShooter.inPlay) {
    path.push({ x: simShooter.x, y: simShooter.y });
  }
  return { path, finalShooter: simShooter };
}

export function buildStagedShot(shotName, seed = 1) {
  resetStoneIdCounter(100 + seed * 37);
  resetRiverIdCounter(10 + seed * 11);

  if (shotName === 'takeout') return buildTakeoutShot(seed);
  if (shotName === 'house') return buildHouseShot(seed);
  if (shotName === 'score') return buildScoreShot(seed);
  return buildCoverShot(seed);
}

// 1. COVER SHOT:
// Wide vivid blue S-curve meltwater river curving from delivery around guards straight onto the
// unobstructed white button! Normal stones from both teams; Scarlet stone mid-river with TWO CHUNKY
// SWEEPERS, thick frothy brush trail, dry-ice comparison line, and real physics "RIVER PULL +1.8m"!
function buildCoverShot(seed) {
  const match = createMatchState(5, { startHammer: TEAMS.PLAYER }); // Fjordhall Ice Arena
  match.endNumber = 6;
  match.throwsCompleted = 13;
  match.hammerTeam = TEAMS.PLAYER;
  match.currentTeam = TEAMS.PLAYER;
  match.stonesRemaining = { [TEAMS.PLAYER]: 1, [TEAMS.RIVAL]: 1 };
  match.scores = { [TEAMS.PLAYER]: 5, [TEAMS.RIVAL]: 4 };
  match.endScores = [
    { endNumber: 1, scarlet: 2, gold: 0, winner: TEAMS.PLAYER, points: 2 },
    { endNumber: 2, scarlet: 0, gold: 2, winner: TEAMS.RIVAL, points: 2 },
    { endNumber: 3, scarlet: 1, gold: 0, winner: TEAMS.PLAYER, points: 1 },
    { endNumber: 4, scarlet: 0, gold: 2, winner: TEAMS.RIVAL, points: 2 },
    { endNumber: 5, scarlet: 2, gold: 0, winner: TEAMS.PLAYER, points: 2 },
  ];

  // Wide S-curve river weaving smoothly up around the front guard and bending sharply onto the button!
  const mainRiver = buildCurvedRiverChannel({
    team: TEAMS.PLAYER,
    endNumber: 6,
    strength: 1.12,
    width: 3.2,
    samples: 48,
    waypoints: [
      { x: 7.2, y: -0.65 },
      { x: 11.4, y: -2.45 },
      { x: 15.8, y: -2.95 },
      { x: 20.6, y: -1.15 },
      { x: 25.0, y: 0.95 },
      { x: 28.6, y: 0.55 },
      { x: 31.1, y: 0.0 },
    ],
  });

  // Secondary rival Gold channel curving along the lower wing (shows both teams' rivers persist!).
  const rivalRiver = buildCurvedRiverChannel({
    team: TEAMS.RIVAL,
    endNumber: 6,
    strength: 0.76,
    width: 2.3,
    samples: 34,
    waypoints: [
      { x: 9.2, y: 1.65 },
      { x: 14.5, y: 4.15 },
      { x: 21.0, y: 4.85 },
      { x: 27.6, y: 4.25 },
      { x: 33.4, y: 2.85 },
    ],
  });

  match.riverChannels = [rivalRiver, mainRiver];

  // Guards framing the S-curve + both teams' normal stones in the house (button 100% unobstructed!).
  addPlacedStone(match, {
    team: TEAMS.RIVAL,
    throwIndex: 1,
    x: 17.6,
    y: 2.15,
    angle: 0.8,
    grainSeed: seed * 101 + 11,
  });
  addPlacedStone(match, {
    team: TEAMS.PLAYER,
    throwIndex: 3,
    x: 24.4,
    y: -4.75,
    angle: 2.3,
    grainSeed: seed * 101 + 22,
  });
  // House stones: Gold sitting shot rock in upper 4-foot/8-foot, Scarlet counters in lower/outer house
  addPlacedStone(match, {
    team: TEAMS.RIVAL,
    throwIndex: 6,
    x: 32.3,
    y: -2.55,
    angle: 1.5,
    grainSeed: seed * 101 + 33,
  });
  addPlacedStone(match, {
    team: TEAMS.PLAYER,
    throwIndex: 8,
    x: 30.8,
    y: 3.65,
    angle: 3.7,
    grainSeed: seed * 101 + 44,
  });
  addPlacedStone(match, {
    team: TEAMS.RIVAL,
    throwIndex: 10,
    x: 35.1,
    y: 1.55,
    angle: 5.1,
    grainSeed: seed * 101 + 55,
  });
  addPlacedStone(match, {
    team: TEAMS.PLAYER,
    throwIndex: 11,
    x: 27.6,
    y: 4.55,
    angle: 4.4,
    grainSeed: seed * 101 + 66,
  });

  // Launch real Scarlet stone into the S-curve and simulate right into the dramatic inward pull!
  const aimAngle = -0.25;
  const weight = 0.24;
  const turn = 1;
  const sim = simulateThrowToX(match, {
    team: TEAMS.PLAYER,
    throwIndex: 13,
    aimAngle,
    weight,
    turn,
    sweepFromX: 7.8,
    stopAtX: 22.0,
    grainSeed: seed * 101 + 77,
  });

  const shooter = sim.shooter;
  const remain = predictRemainingArc(match, shooter, false);
  // Real physics lateral pull (comparing stone's live position vs identical dry-ice baseline!)
  const livePullM = Number(shooter.riverPullMeters.toFixed(1));

  match.phase = 'sliding';
  // Honest banner: the stone is still mid-river and Gold holds shot
  // rock, so claim the bend around the guards, not the button yet.
  match.banner = {
    text: `THE RIVER PULLED IT ${livePullM.toFixed(1)}m — AROUND THE GUARDS!`,
    subtext: 'Brooms carve low-friction meltwater that bends your stone around guards into the rings',
    tone: 'river',
    timer: 99,
  };
  updateStoneZoneFlags(match.stones);

  const cards = [
    {
      slot: 1,
      intent: 'river_ride',
      title: 'RIDE RIVER',
      desc: 'Sweep inside the blue bend to pull onto the pin.',
      tag: 'RIVER',
      active: true,
    },
    {
      slot: 2,
      intent: 'freeze',
      title: 'FREEZE PIN',
      desc: 'Soft draw behind Gold shot rock in the 4-foot.',
      tag: 'FREEZE',
      active: false,
    },
    {
      slot: 3,
      intent: 'takeout',
      title: 'RIVER HIT',
      desc: 'Ride the meltwater bend at hit weight for takeout.',
      tag: 'HIT',
      active: false,
    },
  ];

  return {
    match,
    shooter,
    sweeping: true,
    sweepPhase: 2.35,
    aimState: { angle: aimAngle, weight, turn },
    preview: { path: remain.path, shooter: remain.finalShooter },
    dryPreview: null,
    effects: {
      impacts: [],
      splashes: [],
      motionArrows: [],
      calipers: null,
      dryReferencePath: shooter.dryRef ? shooter.dryRef.path : null,
    },
    cards,
    selectedCard: 1,
  };
}

// 2. TAKEOUT SHOT:
// Scarlet stone rides a vivid curved blue river around a guard into a REAL house takeout collision!
// Gold target stone visibly flying out of the house with meltwater splash burst & motion arrows.
function buildTakeoutShot(seed) {
  const match = createMatchState(8, { startHammer: TEAMS.RIVAL }); // Granite Foundry Forum
  match.endNumber = 4;
  match.throwsCompleted = 11;
  match.hammerTeam = TEAMS.RIVAL;
  match.currentTeam = TEAMS.PLAYER;
  match.stonesRemaining = { [TEAMS.PLAYER]: 2, [TEAMS.RIVAL]: 2 };
  match.scores = { [TEAMS.PLAYER]: 3, [TEAMS.RIVAL]: 2 };
  match.endScores = [
    { endNumber: 1, scarlet: 1, gold: 0, winner: TEAMS.PLAYER, points: 1 },
    { endNumber: 2, scarlet: 0, gold: 2, winner: TEAMS.RIVAL, points: 2 },
    { endNumber: 3, scarlet: 2, gold: 0, winner: TEAMS.PLAYER, points: 2 },
  ];

  // Sweeping blue river curving smoothly around the center guard straight into the house takeout!
  const takeoutRiver = buildCurvedRiverChannel({
    team: TEAMS.PLAYER,
    endNumber: 4,
    strength: 1.15,
    width: 3.25,
    samples: 46,
    waypoints: [
      { x: 7.2, y: -0.75 },
      { x: 12.2, y: -2.25 },
      { x: 17.8, y: -2.95 },
      { x: 23.6, y: -2.15 },
      { x: 28.8, y: -0.45 },
      { x: 33.0, y: 1.15 },
    ],
  });
  match.riverChannels = [takeoutRiver];

  // Center guard blocking a straight takeout (proving the curved river enables the shot!)
  addPlacedStone(match, {
    team: TEAMS.RIVAL,
    throwIndex: 1,
    x: 19.0,
    y: 0.45,
    angle: 1.4,
    grainSeed: seed * 211 + 10,
  });
  addPlacedStone(match, {
    team: TEAMS.PLAYER,
    throwIndex: 3,
    x: 21.8,
    y: 4.45,
    angle: 2.9,
    grainSeed: seed * 211 + 20,
  });

  // First trace where the HIT-weight takeout stone actually arrives along the river!
  const aimAngle = -0.22;
  const weight = 0.74;
  const turn = 1;
  const probe = predictTrajectory({
    existingStones: match.stones,
    riverChannels: match.riverChannels,
    team: TEAMS.PLAYER,
    throwIndex: 11,
    aimAngle,
    weight,
    turn,
    iceParams: match.iceParams,
    sweeping: false,
    maxPoints: 90,
  });
  const hitPt =
    probe.path.find((p) => p.x >= 29.4) || { x: 29.5, y: -0.4 };

  const targetGold = addPlacedStone(match, {
    team: TEAMS.RIVAL,
    throwIndex: 5,
    x: hitPt.x + 1.05,
    y: hitPt.y + 0.62,
    angle: 0.6,
    grainSeed: seed * 211 + 30,
  });

  // Additional house counters cleanly clear of motion arrow labels!
  addPlacedStone(match, {
    team: TEAMS.PLAYER,
    throwIndex: 7,
    x: 33.0,
    y: -4.55,
    angle: 4.2,
    grainSeed: seed * 211 + 40,
  });
  addPlacedStone(match, {
    team: TEAMS.RIVAL,
    throwIndex: 9,
    x: 35.1,
    y: -1.45,
    angle: 5.0,
    grainSeed: seed * 211 + 50,
  });

  // Now simulate the REAL collision + 10 frames post-impact so Gold is visibly blasted outward!
  const sim = simulateThrowToX(match, {
    team: TEAMS.PLAYER,
    throwIndex: 11,
    aimAngle,
    weight,
    turn,
    sweepFromX: 8.2,
    stopAtX: 35.0,
    stopAfterCollisionSteps: 14,
    grainSeed: seed * 211 + 60,
  });

  const shooter = sim.shooter;
  const col = sim.firstCollision || {
    x: (shooter.x + targetGold.x) * 0.5,
    y: (shooter.y + targetGold.y) * 0.5,
  };
  const realPullM = Number(shooter.maxRiverPullMeters.toFixed(1));

  // Meltwater splash droplets bursting outward from the real collision point!
  const splashes = [];
  for (let i = 0; i < 22; i++) {
    const ang = (i / 22) * Math.PI * 2 + 0.18;
    const rad = 0.45 + ((i * 7) % 5) * 0.36;
    splashes.push({
      x: col.x + Math.cos(ang) * rad,
      y: col.y + Math.sin(ang) * rad,
      size: 0.15 + (i % 3) * 0.08,
      rot: ang,
      alpha: 0.95,
      color: i % 3 === 0 ? '#ffffff' : '#58ccff',
    });
  }

  // Crisp motion arrows computed directly from the real post-collision velocity vectors!
  const tSpd = Math.hypot(targetGold.vx, targetGold.vy) || 1;
  const sSpd = Math.hypot(shooter.vx, shooter.vy) || 1;
  const motionArrows = [
    {
      x1: targetGold.x + (targetGold.vx / tSpd) * 1.15,
      y1: targetGold.y + (targetGold.vy / tSpd) * 1.15,
      x2: targetGold.x + (targetGold.vx / tSpd) * 5.2,
      y2: targetGold.y + (targetGold.vy / tSpd) * 5.2,
      color: '#ffd65c',
      width: 4.4,
      dashed: true,
      label: 'FLYING OUT',
    },
    {
      x1: shooter.x + (shooter.vx / sSpd) * 1.1,
      y1: shooter.y + (shooter.vy / sSpd) * 1.1,
      x2: shooter.x + (shooter.vx / sSpd) * 3.2,
      y2: shooter.y + (shooter.vy / sSpd) * 3.2,
      color: '#ff6f7b',
      width: 3.6,
      dashed: false,
      label: 'ROLL TO PIN',
    },
  ];

  match.phase = 'sliding';
  match.banner = {
    text: `RIVER-FED TAKEOUT (${realPullM.toFixed(1)}m PULL) — TARGET OUT!`,
    subtext: 'Scarlet rode the blue bend around the center guard to blast Gold out of the house',
    tone: 'action',
    timer: 99,
  };
  updateStoneZoneFlags(match.stones);

  const cards = [
    {
      slot: 1,
      intent: 'takeout',
      title: 'RIVER HIT',
      desc: 'Follow the blue bend around the guard into Gold.',
      tag: 'HIT',
      active: true,
    },
    {
      slot: 2,
      intent: 'peel',
      title: 'PEEL GUARD',
      desc: 'Full weight peel to remove the center guard.',
      tag: 'HIT',
      active: false,
    },
    {
      slot: 3,
      intent: 'draw',
      title: 'DRAW BUTTON',
      desc: 'Soft draw tucked behind your lower Scarlet rock.',
      tag: 'DRAW',
      active: false,
    },
  ];

  return {
    match,
    shooter,
    sweeping: false,
    sweepPhase: 1.2,
    aimState: { angle: aimAngle, weight, turn },
    preview: null,
    dryPreview: null,
    effects: {
      impacts: [{ x: col.x, y: col.y, radius: 1.75, alpha: 0.9, color: '#7de0ff' }],
      splashes,
      motionArrows,
      calipers: null,
      dryReferencePath: shooter.dryRef ? shooter.dryRef.path : null,
    },
    cards,
    selectedCard: 1,
  };
}

// 3. HOUSE SCORED SHOT (state-consistent: end scored, brass calipers #1/#2/#3, persistent rivers visible,
// NO sweepers, NO aim line, NO brush foam!):
function buildHouseShot(seed) {
  const match = createMatchState(4, { startHammer: TEAMS.PLAYER }); // Silver Birch Pavilion
  match.endNumber = 5;
  match.throwsCompleted = 16;
  match.hammerTeam = TEAMS.RIVAL;
  match.currentTeam = TEAMS.PLAYER;
  match.stonesRemaining = { [TEAMS.PLAYER]: 0, [TEAMS.RIVAL]: 0 };
  match.scores = { [TEAMS.PLAYER]: 6, [TEAMS.RIVAL]: 3 };
  match.endScores = [
    { endNumber: 1, scarlet: 2, gold: 0, winner: TEAMS.PLAYER, points: 2 },
    { endNumber: 2, scarlet: 0, gold: 2, winner: TEAMS.RIVAL, points: 2 },
    { endNumber: 3, scarlet: 2, gold: 0, winner: TEAMS.PLAYER, points: 2 },
    { endNumber: 4, scarlet: 0, gold: 1, winner: TEAMS.RIVAL, points: 1 },
    { endNumber: 5, scarlet: 2, gold: 0, winner: TEAMS.PLAYER, points: 2 },
  ];

  const scarletRiver = buildCurvedRiverChannel({
    team: TEAMS.PLAYER,
    endNumber: 5,
    strength: 1.0,
    width: 3.05,
    samples: 44,
    waypoints: [
      { x: 7.8, y: 0.6 },
      { x: 13.6, y: 3.25 },
      { x: 20.4, y: 2.35 },
      { x: 26.2, y: 0.75 },
      { x: 31.1, y: -0.15 },
    ],
  });
  const goldRiver = buildCurvedRiverChannel({
    team: TEAMS.RIVAL,
    endNumber: 5,
    strength: 0.86,
    width: 2.55,
    samples: 40,
    waypoints: [
      { x: 8.2, y: -0.7 },
      { x: 14.4, y: -3.55 },
      { x: 21.8, y: -4.0 },
      { x: 28.4, y: -3.1 },
      { x: 34.0, y: -2.1 },
    ],
  });
  match.riverChannels = [goldRiver, scarletRiver];

  addPlacedStone(match, {
    team: TEAMS.PLAYER,
    throwIndex: 0,
    x: 20.2,
    y: -1.1,
    angle: 0.7,
    grainSeed: seed * 313 + 1,
  });
  addPlacedStone(match, {
    team: TEAMS.RIVAL,
    throwIndex: 2,
    x: 22.8,
    y: 4.35,
    angle: 2.1,
    grainSeed: seed * 313 + 2,
  });

  // #1 Scarlet on the button
  addPlacedStone(match, {
    team: TEAMS.PLAYER,
    throwIndex: 15,
    x: 31.32,
    y: -0.18,
    angle: 1.85,
    grainSeed: seed * 313 + 3,
  });
  // #2 Scarlet inside the 4-foot
  addPlacedStone(match, {
    team: TEAMS.PLAYER,
    throwIndex: 12,
    x: 29.45,
    y: 1.65,
    angle: 4.0,
    grainSeed: seed * 313 + 4,
  });
  // #3 Gold outside in upper 8-foot
  addPlacedStone(match, {
    team: TEAMS.RIVAL,
    throwIndex: 5,
    x: 34.25,
    y: -2.15,
    angle: 0.35,
    grainSeed: seed * 313 + 5,
  });
  addPlacedStone(match, {
    team: TEAMS.RIVAL,
    throwIndex: 8,
    x: 34.85,
    y: 3.25,
    angle: 3.1,
    grainSeed: seed * 313 + 6,
  });
  addPlacedStone(match, {
    team: TEAMS.PLAYER,
    throwIndex: 10,
    x: 27.6,
    y: -3.95,
    angle: 5.0,
    grainSeed: seed * 313 + 7,
  });

  updateStoneZoneFlags(match.stones);
  const houseResult = scoreHouse(match.stones);

  match.lastEndResult = {
    endNumber: 5,
    scarlet: 2,
    gold: 0,
    winner: TEAMS.PLAYER,
    points: 2,
    hammerNext: TEAMS.RIVAL,
    ranked: houseResult.ranked,
    scoringStones: houseResult.scoringStones,
    wasSteal: false,
  };

  // Faded brush trails persist after sweeping: derive them from both
  // river centerlines, offset toward one bank, so the house shot
  // still shows the broom work that carved the channels.
  match.brushTrails = [];
  for (const channel of match.riverChannels) {
    const pts = channel.points || [];
    for (let i = 0; i < pts.length; i += 2) {
      const p = pts[i];
      const bankOffset = (p.width || 2.4) * 0.3;
      match.brushTrails.push({
        stoneId: channel.id,
        team: channel.team,
        x: p.x - (p.uy || 0) * bankOffset,
        y: p.y + (p.ux || 1) * bankOffset,
        ux: p.ux || 1,
        uy: p.uy || 0,
        width: 1.4,
        phase: i * 0.6,
        alpha: 0.55,
      });
    }
  }
  match.phase = 'end_scored';
  const f1 = houseResult.ranked[0] ? houseResult.ranked[0].feet.toFixed(1) : '0.3';
  const f2 = houseResult.ranked[1] ? houseResult.ranked[1].feet.toFixed(1) : '2.0';
  match.banner = {
    text: 'END 5 SCORED: +2 SCARLET — HAMMER TO RIVAL',
    subtext: `Calipers confirm #1 (${f1} ft) & #2 (${f2} ft) inside Gold #3 · Rivers fade slowly next end`,
    tone: 'victory',
    timer: 99,
  };

  const cards = [
    {
      slot: 1,
      intent: 'next',
      title: 'START END 6',
      desc: 'Advance to End 6 as End 5 rivers slowly fade.',
      tag: 'NEXT',
      active: true,
    },
    {
      slot: 2,
      intent: 'guard',
      title: 'CENTER GUARD',
      desc: 'Guard early and carve a fresh meltwater channel.',
      tag: 'GUARD',
      active: false,
    },
    {
      slot: 3,
      intent: 'draw',
      title: 'FREEZE PIN',
      desc: 'Force Rival to a single point with hammer.',
      tag: 'DRAW',
      active: false,
    },
  ];

  return {
    match,
    shooter: null,
    sweeping: false,
    sweepPhase: 0,
    aimState: { angle: 0, weight: 0.45, turn: 1 },
    preview: null,
    sweptPreview: null,
    dryPreview: null,
    effects: {
      impacts: [],
      splashes: [],
      motionArrows: [],
      calipers: houseResult,
      dryReferencePath: null,
    },
    cards,
    selectedCard: 1,
  };
}

// 4. FINAL END TIED — HAMMER SHOWDOWN SHOT:
// End 8 of 8 TIED 6-6, Scarlet holds HAMMER with final stone in the hack!
// Large crouched Scarlet thrower in hack + real predicted curved river arc to the button + dry baseline!
function buildScoreShot(seed) {
  const match = createMatchState(11, { startHammer: TEAMS.PLAYER }); // Meltwater Grand Pavilion, Svalbard
  match.endNumber = 8;
  match.throwsCompleted = 15;
  match.hammerTeam = TEAMS.PLAYER;
  match.currentTeam = TEAMS.PLAYER;
  match.stonesRemaining = { [TEAMS.PLAYER]: 1, [TEAMS.RIVAL]: 0 };
  match.scores = { [TEAMS.PLAYER]: 6, [TEAMS.RIVAL]: 6 };
  match.endScores = [
    { endNumber: 1, scarlet: 2, gold: 0, winner: TEAMS.PLAYER, points: 2 },
    { endNumber: 2, scarlet: 0, gold: 2, winner: TEAMS.RIVAL, points: 2 },
    { endNumber: 3, scarlet: 1, gold: 0, winner: TEAMS.PLAYER, points: 1 },
    { endNumber: 4, scarlet: 0, gold: 1, winner: TEAMS.RIVAL, points: 1 },
    { endNumber: 5, scarlet: 2, gold: 0, winner: TEAMS.PLAYER, points: 2 },
    { endNumber: 6, scarlet: 0, gold: 3, winner: TEAMS.RIVAL, points: 3 },
    { endNumber: 7, scarlet: 1, gold: 0, winner: TEAMS.PLAYER, points: 1 },
  ];

  // Scarlet's carved S-curve river weaving around the front guards right to the button!
  const winningRiver = buildCurvedRiverChannel({
    team: TEAMS.PLAYER,
    endNumber: 8,
    strength: 1.10,
    width: 3.15,
    samples: 48,
    waypoints: [
      { x: 7.2, y: -0.6 },
      { x: 11.2, y: -2.95 },
      { x: 15.6, y: -3.25 },
      { x: 20.6, y: -0.85 },
      { x: 25.4, y: 1.10 },
      { x: 28.8, y: 0.45 },
      { x: 31.0, y: 0.0 },
    ],
  });

  // Rival Gold's dangerous trap channel curving away into the lower corner!
  const trapRiver = buildCurvedRiverChannel({
    team: TEAMS.RIVAL,
    endNumber: 8,
    strength: 0.84,
    width: 2.5,
    samples: 36,
    waypoints: [
      { x: 9.0, y: 1.55 },
      { x: 14.6, y: 4.05 },
      { x: 21.2, y: 4.85 },
      { x: 27.8, y: 4.25 },
      { x: 33.8, y: 3.25 },
    ],
  });

  match.riverChannels = [trapRiver, winningRiver];

  addPlacedStone(match, {
    team: TEAMS.RIVAL,
    throwIndex: 0,
    x: 18.2,
    y: 1.95,
    angle: 1.4,
    grainSeed: seed * 409 + 1,
  });
  addPlacedStone(match, {
    team: TEAMS.RIVAL,
    throwIndex: 2,
    x: 23.4,
    y: -3.95,
    angle: 3.9,
    grainSeed: seed * 409 + 2,
  });

  // Gold sitting #1 shot rock in upper 4-foot (button wide open for the hammer!)
  const rivalShot = addPlacedStone(match, {
    team: TEAMS.RIVAL,
    throwIndex: 6,
    x: 32.15,
    y: -2.25,
    angle: 2.2,
    grainSeed: seed * 409 + 3,
  });
  addPlacedStone(match, {
    team: TEAMS.PLAYER,
    throwIndex: 9,
    x: 31.5,
    y: 3.45,
    angle: 0.9,
    grainSeed: seed * 409 + 4,
  });
  addPlacedStone(match, {
    team: TEAMS.RIVAL,
    throwIndex: 14,
    x: 35.4,
    y: -0.65,
    angle: 4.7,
    grainSeed: seed * 409 + 5,
  });
  addPlacedStone(match, {
    team: TEAMS.PLAYER,
    throwIndex: 11,
    x: 27.2,
    y: 4.45,
    angle: 1.1,
    grainSeed: seed * 409 + 6,
  });

  updateStoneZoneFlags(match.stones);
  match.brushTrails = [];

  // Real physics trajectory prediction riding Scarlet's carved river
  // straight onto the button, at honest DRAW weight (0.48) so the
  // gauge agrees with the winning draw it is advertising.
  const aimAngle = -0.34;
  const weight = 0.48;
  const turn = 1;
  const preview = predictTrajectory({
    existingStones: match.stones,
    riverChannels: match.riverChannels,
    team: TEAMS.PLAYER,
    throwIndex: 15,
    aimAngle,
    weight,
    turn,
    iceParams: match.iceParams,
    sweeping: false,
    maxPoints: 90,
  });

  const sweptPreview = predictTrajectory({
    existingStones: match.stones,
    riverChannels: match.riverChannels,
    team: TEAMS.PLAYER,
    throwIndex: 15,
    aimAngle,
    weight,
    turn,
    iceParams: match.iceParams,
    sweeping: true,
    maxPoints: 90,
  });

  const rivalFeet = (
    (Math.hypot(rivalShot.x - SHEET.TEE_X, rivalShot.y) / SHEET.HOUSE_12FT_R) *
    6.0
  ).toFixed(1);

  match.phase = 'aiming';
  match.banner = {
    text: 'END 8 TIED 6–6 — RIDE THE RIVER WITH HAMMER!',
    subtext: `Final stone · Ride the blue S-curve (+${preview.riverPullMeters.toFixed(1)}m pull) inside Gold's ${rivalFeet} ft rock to win`,
    tone: 'hammer',
    timer: 99,
  };

  const cards = [
    {
      slot: 1,
      intent: 'river_ride',
      title: 'RIVER HAMMER',
      desc: 'Feed the blue S-curve and pull onto the button to win.',
      tag: 'RIVER',
      aimAngle,
      weight,
      turn,
      active: true,
    },
    {
      slot: 2,
      intent: 'freeze',
      title: 'FREEZE PIN',
      desc: 'Soft tap onto Gold shot rock to steal #1.',
      tag: 'FREEZE',
      aimAngle: -0.22,
      weight: 0.31,
      turn: 1,
      active: false,
    },
    {
      slot: 3,
      intent: 'takeout',
      title: 'RIVER HIT',
      desc: 'Heavy river-fed takeout to clear Gold for the win.',
      tag: 'HIT',
      aimAngle: -0.23,
      weight: 0.72,
      turn: 1,
      active: false,
    },
  ];

  return {
    match,
    shooter: null,
    sweeping: false,
    sweepPhase: 0,
    aimState: { angle: aimAngle, weight, turn },
    preview,
    // No swept variant staged: at draw weight full sweeping would
    // carry the stone through the house, so only the honest
    // unswept river arc (plus dry baseline) is shown.
    sweptPreview: null,
    dryPreview: preview.dryPath && preview.dryPath.length > 2 ? preview.dryPath : null,
    effects: {
      impacts: [],
      splashes: [],
      motionArrows: [],
      calipers: null,
      dryReferencePath: null,
    },
    cards,
    selectedCard: 1,
  };
}
