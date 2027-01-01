// 2D Top-Down Curling Physics Engine with Meltwater River Pull Field:
// Dry pebbled-ice drag vs low-friction meltwater river glide, centerline & current steering,
// enhanced meltwater curl, real-time river carving while sweeping, equal-mass elastic granite
// collisions, real shadow dry-ice telemetry ("RIVER PULL +X.Xm"), and deterministic prediction.
// Pure logic module (no DOM).

import { PHYSICS_CONFIG, RIVER_CONFIG, SHEET, weightToLaunchSpeed } from './config.js';
import {
  carveRiverFromSweep,
  cloneRiverChannels,
  sampleRiverPullField,
} from './river.js';

let nextStoneIdCounter = 1;

export function resetStoneIdCounter(start = 1) {
  nextStoneIdCounter = start;
}

export function createStone({
  id = null,
  team,
  throwIndex = 0,
  x = SHEET.HACK_X,
  y = SHEET.CENTER_Y,
  vx = 0,
  vy = 0,
  turn = 1,
  grainSeed = null,
}) {
  const assignedId = id ?? nextStoneIdCounter++;
  const seed = grainSeed ?? assignedId * 7919 + throwIndex * 313;
  return {
    id: assignedId,
    team,
    throwIndex,
    x,
    y,
    vx,
    vy,
    angle: 0,
    omega: turn * PHYSICS_CONFIG.SPIN_BASE_OMEGA,
    turn: turn >= 0 ? 1 : -1,
    radius: SHEET.BASE_STONE_R,
    mass: 1.0,
    grainSeed: seed,
    inPlay: true,
    isShooter: false,
    hitInPlay: false,
    removedReason: null,
    isGuard: false,
    bitingHouse: false,

    // Real-time meltwater river physics telemetry (computed from actual physics, never faked!).
    riverImmersion: 0,
    riverPullAx: 0,
    riverPullAy: 0,
    riverTeam: null,
    riverPullMeters: 0,
    riverLateralUnits: 0,
    riverReachMeters: 0,
    maxRiverPullMeters: 0,
    everEnteredRiver: false,
    dryRef: null,
  };
}

export function launchStoneFromHack({
  team,
  throwIndex,
  aimAngle,
  weight,
  turn,
  grainSeed = null,
}) {
  const clampedAngle = Math.max(SHEET.MIN_AIM_ANGLE, Math.min(SHEET.MAX_AIM_ANGLE, aimAngle));
  const speed = weightToLaunchSpeed(weight);
  const vx = Math.cos(clampedAngle) * speed;
  const vy = Math.sin(clampedAngle) * speed;
  const stone = createStone({
    team,
    throwIndex,
    x: SHEET.HACK_X,
    y: SHEET.CENTER_Y,
    vx,
    vy,
    turn,
    grainSeed,
  });
  stone.isShooter = true;
  stone.angle = clampedAngle;
  // Shadow dry-ice reference particle launched with identical initial state to measure true river pull!
  stone.dryRef = {
    x: SHEET.HACK_X,
    y: SHEET.CENTER_Y,
    vx,
    vy,
    turn: stone.turn,
    active: true,
    path: [{ x: SHEET.HACK_X, y: SHEET.CENTER_Y }],
    sampleAccum: 0,
  };
  return stone;
}

export function getStoneSpeed(stone) {
  return Math.hypot(stone.vx, stone.vy);
}

export function areAnyStonesMoving(stones) {
  for (let i = 0; i < stones.length; i++) {
    const s = stones[i];
    if (!s.inPlay) continue;
    if (s.vx * s.vx + s.vy * s.vy > PHYSICS_CONFIG.STOP_SPEED * PHYSICS_CONFIG.STOP_SPEED) {
      return true;
    }
  }
  return false;
}

export function getEffectiveIceParams(rink, endProfile = null) {
  const wear = endProfile ? endProfile.pebbleWear : 1.0;
  const cShift = endProfile ? endProfile.curlShift : 1.0;
  const mHum = endProfile ? endProfile.meltHumidity : 1.0;
  return {
    frictionScale: (rink ? rink.iceSpeed : 1.0) * wear,
    curlScale: (rink ? rink.curlStrength : 1.0) * cShift,
    meltRate: (rink ? rink.meltRate : 1.0) * mHum,
    riverPullScale: rink ? rink.riverPullScale : 1.0,
  };
}

// Step the shadow dry-ice reference stone (zero river, zero sweep) so live RIVER PULL +X.Xm
// measures the exact real-time physical deviation between river-guided stone and dry-ice baseline.
function stepDryReference(ref, dt, iceParams) {
  if (!ref || !ref.active) return;
  const speed = Math.hypot(ref.vx, ref.vy);
  if (speed <= PHYSICS_CONFIG.STOP_SPEED) {
    ref.vx = 0;
    ref.vy = 0;
    return;
  }
  const ux = ref.vx / speed;
  const uy = ref.vy / speed;
  const lowSpeedFactor =
    1 + PHYSICS_CONFIG.LOW_SPEED_BITE / (1 + speed / PHYSICS_CONFIG.LOW_SPEED_REF);
  const decel =
    PHYSICS_CONFIG.BASE_FRICTION *
    iceParams.frictionScale *
    lowSpeedFactor *
    RIVER_CONFIG.DRY_FRICTION_MULT;
  const newSpeed = Math.max(0, speed - decel * dt);

  const lateFactor =
    PHYSICS_CONFIG.BASE_CURL_ACCEL +
    PHYSICS_CONFIG.LATE_CURL_BOOST / (1 + speed / PHYSICS_CONFIG.LATE_CURL_SPEED_REF);
  const curlAccel = lateFactor * iceParams.curlScale * RIVER_CONFIG.DRY_CURL_MULT * ref.turn;
  const nx = -uy;
  const ny = ux;

  let vxNext = ux * newSpeed + nx * curlAccel * dt;
  let vyNext = uy * newSpeed + ny * curlAccel * dt;
  const postSpeed = Math.hypot(vxNext, vyNext);
  if (postSpeed > newSpeed && postSpeed > 1e-6) {
    const r = newSpeed / postSpeed;
    vxNext *= r;
    vyNext *= r;
  }

  ref.vx = vxNext;
  ref.vy = vyNext;
  ref.x += ref.vx * dt;
  ref.y += ref.vy * dt;

  ref.sampleAccum += dt;
  if (ref.sampleAccum >= 0.08 && ref.path.length < 70) {
    ref.sampleAccum = 0;
    ref.path.push({ x: ref.x, y: ref.y });
  }
}

// Single fixed-dt physics step over all active stones + meltwater river channels.
export function stepPhysics(stones, dt, options = {}) {
  const {
    sweeping = false,
    shooterId = null,
    iceParams = { frictionScale: 1.0, curlScale: 1.0, meltRate: 1.0, riverPullScale: 1.0 },
    riverChannels = null,
    brushTrails = null,
    recordTrail = false,
    carveRiver = false,
    endNumber = 1,
    bendBias = 0,
    sweepPhase = 0,
  } = options;

  const collisions = [];
  const removed = [];
  const active = [];

  for (let i = 0; i < stones.length; i++) {
    if (stones[i].inPlay) active.push(stones[i]);
  }

  // 1. Integrate velocity, dry-vs-river friction, meltwater steering pull, curl & rotation.
  for (let i = 0; i < active.length; i++) {
    const s = active[i];
    const speed = Math.hypot(s.vx, s.vy);
    if (speed <= PHYSICS_CONFIG.STOP_SPEED) {
      s.vx = 0;
      s.vy = 0;
      s.omega *= 0.85;
      s.riverImmersion *= 0.92;
      continue;
    }

    const ux = s.vx / speed;
    const uy = s.vy / speed;

    const isSweptStone =
      sweeping &&
      s.id === shooterId &&
      s.x >= SHEET.NEAR_HOG_X * 0.72 &&
      speed > PHYSICS_CONFIG.STOP_SPEED * 1.4;

    // Sweeping dynamically carves & extends the meltwater river ahead of the stone!
    if (isSweptStone && carveRiver && riverChannels) {
      carveRiverFromSweep(riverChannels, s, {
        endNumber,
        meltRate: iceParams.meltRate ?? 1.0,
        bendBias,
        sweepPhase,
      });
    }

    // Sample meltwater river field at the stone's position (both teams' rivers apply!).
    const field = sampleRiverPullField(
      riverChannels,
      s.x,
      s.y,
      s.vx,
      s.vy,
      s.radius,
      iceParams.riverPullScale ?? 1.0
    );

    s.riverImmersion = field.immersion;
    s.riverPullAx = field.pullAx;
    s.riverPullAy = field.pullAy;
    s.riverTeam = field.channelTeam;
    if (field.immersion >= RIVER_CONFIG.PULL_UI_MIN_IMMERSION) {
      s.everEnteredRiver = true;
    }

    // Nonlinear pebbled-ice friction modulated strongly by meltwater immersion!
    const lowSpeedFactor =
      1 + PHYSICS_CONFIG.LOW_SPEED_BITE / (1 + speed / PHYSICS_CONFIG.LOW_SPEED_REF);
    let decel =
      PHYSICS_CONFIG.BASE_FRICTION *
      iceParams.frictionScale *
      lowSpeedFactor *
      field.frictionMult;

    if (isSweptStone) {
      decel *= RIVER_CONFIG.SWEEP_EXTRA_FRICTION_MULT;
    }

    const newSpeed = Math.max(0, speed - decel * dt);

    // Curl lateral acceleration: weaker on dry pebbled ice, stronger in slick meltwater!
    const lateFactor =
      PHYSICS_CONFIG.BASE_CURL_ACCEL +
      PHYSICS_CONFIG.LATE_CURL_BOOST / (1 + speed / PHYSICS_CONFIG.LATE_CURL_SPEED_REF);
    let curlAccel = lateFactor * iceParams.curlScale * field.curlMult * s.turn;
    if (isSweptStone) {
      // Sweeping gives gentle control over the line while melting a wider steering bend.
      curlAccel *= 0.88;
    }

    const nx = -uy;
    const ny = ux;

    let vxNext = ux * newSpeed + (nx * curlAccel + field.pullAx) * dt;
    let vyNext = uy * newSpeed + (ny * curlAccel + field.pullAy) * dt;

    // Preserve kinetic energy bound: river pull & curl redirect momentum without inventing energy.
    const postSpeed = Math.hypot(vxNext, vyNext);
    if (postSpeed > newSpeed && postSpeed > 1e-6) {
      const clampRatio = newSpeed / postSpeed;
      vxNext *= clampRatio;
      vyNext *= clampRatio;
    }

    s.vx = vxNext;
    s.vy = vyNext;
    s.x += s.vx * dt;
    s.y += s.vy * dt;

    // Advance shadow dry-ice reference & compute exact live lateral river pull in meters!
    if (s.dryRef && s.dryRef.active && !s.hitInPlay) {
      stepDryReference(s.dryRef, dt, iceParams);
      const latDelta = Math.abs(s.y - s.dryRef.y);
      s.riverLateralUnits = latDelta;
      // Pure lateral river steering deviation (how many meters sideways the meltwater pulled the stone).
      const pullM = latDelta * SHEET.METERS_PER_UNIT;
      s.riverPullMeters = pullM;
      s.riverReachMeters = Math.max(0, (s.x - s.dryRef.x) * SHEET.METERS_PER_UNIT);
      if (pullM > s.maxRiverPullMeters) s.maxRiverPullMeters = pullM;
    }

    // Handle rotation tracks turn direction.
    s.omega = s.turn * PHYSICS_CONFIG.SPIN_BASE_OMEGA * Math.min(1.15, 0.28 + speed * 0.12);
    s.angle += s.omega * dt;

    // Record thick frothy brush trail inside the meltwater behind the brooms!
    if (recordTrail && brushTrails && isSweptStone) {
      const last = brushTrails[brushTrails.length - 1];
      const leadX = s.x + ux * (s.radius * 0.85);
      const leadY = s.y + uy * (s.radius * 0.85);
      if (
        !last ||
        last.stoneId !== s.id ||
        Math.hypot(leadX - last.x, leadY - last.y) >= 0.26
      ) {
        brushTrails.push({
          stoneId: s.id,
          team: s.team,
          x: leadX,
          y: leadY,
          ux,
          uy,
          width: s.radius * 1.85,
          phase: sweepPhase,
          alpha: 0.96,
        });
      }
    }
  }

  // 2. Pairwise elastic granite-on-granite collisions (normal equal-mass curling stones!).
  for (let i = 0; i < active.length; i++) {
    const a = active[i];
    if (!a.inPlay) continue;
    for (let j = i + 1; j < active.length; j++) {
      const b = active[j];
      if (!b.inPlay) continue;

      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const minDist = a.radius + b.radius;
      const distSq = dx * dx + dy * dy;
      if (distSq >= minDist * minDist) continue;

      let dist = Math.sqrt(distSq);
      let nx = 1;
      let ny = 0;
      if (dist > 1e-6) {
        nx = dx / dist;
        ny = dy / dist;
      } else {
        dist = 1e-6;
      }

      const invMassA = 1 / Math.max(0.25, a.mass);
      const invMassB = 1 / Math.max(0.25, b.mass);
      const invMassSum = invMassA + invMassB;
      const penetration = minDist - dist;
      if (penetration > 0) {
        const sep = penetration * 1.005;
        a.x -= nx * sep * (invMassA / invMassSum);
        a.y -= ny * sep * (invMassA / invMassSum);
        b.x += nx * sep * (invMassB / invMassSum);
        b.y += ny * sep * (invMassB / invMassSum);
      }

      const rvx = b.vx - a.vx;
      const rvy = b.vy - a.vy;
      const velAlongNormal = rvx * nx + rvy * ny;

      if (velAlongNormal < 0) {
        const e = PHYSICS_CONFIG.RESTITUTION;
        const jImpulse = (-(1 + e) * velAlongNormal) / invMassSum;

        const ix = jImpulse * nx;
        const iy = jImpulse * ny;
        a.vx -= ix * invMassA;
        a.vy -= iy * invMassA;
        b.vx += ix * invMassB;
        b.vy += iy * invMassB;

        const tx = -ny;
        const ty = nx;
        const velAlongTangent = rvx * tx + rvy * ty;
        const jt = (-velAlongTangent * PHYSICS_CONFIG.TANGENTIAL_TRANSFER) / invMassSum;
        a.vx -= jt * tx * invMassA;
        a.vy -= jt * ty * invMassA;
        b.vx += jt * tx * invMassB;
        b.vy += jt * ty * invMassB;

        if (a.isShooter && !b.isShooter) {
          a.hitInPlay = true;
          if (a.dryRef) a.dryRef.active = false;
        }
        if (b.isShooter && !a.isShooter) {
          b.hitInPlay = true;
          if (b.dryRef) b.dryRef.active = false;
        }

        const impactX = a.x + nx * a.radius;
        const impactY = a.y + ny * a.radius;
        collisions.push({
          x: impactX,
          y: impactY,
          nx,
          ny,
          impulse: Math.abs(jImpulse),
          relSpeed: Math.abs(velAlongNormal),
          stoneA: a.id,
          stoneB: b.id,
          inRiver: a.riverImmersion > 0.15 || b.riverImmersion > 0.15,
        });
      }
    }
  }

  // 3. Sideline & back-line out-of-play enforcement.
  for (let i = 0; i < active.length; i++) {
    const s = active[i];
    if (!s.inPlay) continue;

    const touchedSide =
      s.y - s.radius <= -SHEET.HALF_WIDTH + 0.02 || s.y + s.radius >= SHEET.HALF_WIDTH - 0.02;
    const clearedBack = s.x - s.radius > SHEET.BACK_LINE_X;

    if (touchedSide || clearedBack) {
      s.inPlay = false;
      s.vx = 0;
      s.vy = 0;
      s.removedReason = clearedBack ? 'back_line' : 'side_wall';
      removed.push({ stone: s, reason: s.removedReason });
    }
  }

  return { collisions, removed };
}

export function cloneStonesForSim(stones) {
  const out = new Array(stones.length);
  for (let i = 0; i < stones.length; i++) {
    const s = stones[i];
    out[i] = {
      id: s.id,
      team: s.team,
      throwIndex: s.throwIndex,
      x: s.x,
      y: s.y,
      vx: s.vx,
      vy: s.vy,
      angle: s.angle,
      omega: s.omega,
      turn: s.turn,
      radius: s.radius,
      mass: s.mass,
      grainSeed: s.grainSeed,
      inPlay: s.inPlay,
      isShooter: false,
      hitInPlay: false,
      removedReason: s.removedReason,
      riverImmersion: 0,
      riverPullAx: 0,
      riverPullAy: 0,
      riverTeam: null,
      riverPullMeters: 0,
      riverLateralUnits: 0,
      riverReachMeters: 0,
      maxRiverPullMeters: 0,
      everEnteredRiver: false,
      dryRef: null,
    };
  }
  return out;
}

// Exact physics lookahead for aiming preview AND AI shot evaluation (includes active rivers!).
export function predictTrajectory({
  existingStones,
  riverChannels = [],
  team,
  throwIndex = 0,
  aimAngle,
  weight,
  turn,
  iceParams,
  sweeping = false,
  sweepStartX = SHEET.NEAR_HOG_X,
  sweepEndX = SHEET.BACK_LINE_X,
  maxPoints = 96,
}) {
  const simStones = cloneStonesForSim(existingStones);
  const simRivers = sweeping ? cloneRiverChannels(riverChannels) : riverChannels;
  const shooter = launchStoneFromHack({
    team,
    throwIndex,
    aimAngle,
    weight,
    turn,
  });
  shooter.id = -9999;
  simStones.push(shooter);

  const dt = PHYSICS_CONFIG.FIXED_DT;
  const maxSteps = Math.ceil(PHYSICS_CONFIG.MAX_SLIDE_TIME_SEC / dt);
  const path = [{ x: shooter.x, y: shooter.y, speed: getStoneSpeed(shooter), inRiver: false }];
  const allCollisions = [];
  let firstCollision = null;
  let elapsed = 0;
  let sampleAccum = 0;

  for (let step = 0; step < maxSteps; step++) {
    const activeSweep =
      sweeping && shooter.inPlay && shooter.x >= sweepStartX && shooter.x <= sweepEndX;
    const res = stepPhysics(simStones, dt, {
      sweeping: activeSweep,
      shooterId: shooter.id,
      iceParams,
      riverChannels: simRivers,
      recordTrail: false,
      carveRiver: activeSweep,
    });
    elapsed += dt;
    sampleAccum += dt;

    if (res.collisions.length > 0) {
      for (let c = 0; c < res.collisions.length; c++) {
        allCollisions.push(res.collisions[c]);
        if (!firstCollision) firstCollision = res.collisions[c];
      }
    }

    if (sampleAccum >= 0.055 && path.length < maxPoints && shooter.inPlay) {
      sampleAccum = 0;
      path.push({
        x: shooter.x,
        y: shooter.y,
        speed: getStoneSpeed(shooter),
        inRiver: shooter.riverImmersion >= RIVER_CONFIG.PULL_UI_MIN_IMMERSION,
      });
    }

    if (!areAnyStonesMoving(simStones)) break;
  }

  if (shooter.inPlay) {
    path.push({
      x: shooter.x,
      y: shooter.y,
      speed: 0,
      inRiver: shooter.riverImmersion >= RIVER_CONFIG.PULL_UI_MIN_IMMERSION,
    });
  }

  const hogged =
    shooter.inPlay && !shooter.hitInPlay && shooter.x - shooter.radius <= SHEET.FAR_HOG_X;
  if (hogged) {
    shooter.inPlay = false;
    shooter.removedReason = 'hog_line';
  }

  return {
    path,
    dryPath: shooter.dryRef ? shooter.dryRef.path : [],
    shooter,
    finalStones: simStones,
    collisions: allCollisions,
    firstCollision,
    hogged,
    outOfPlay: !shooter.inPlay,
    riverPullMeters: shooter.maxRiverPullMeters,
    everEnteredRiver: shooter.everEnteredRiver,
    elapsed,
  };
}

// Compute the exact open-ice draw weight needed to stop at targetX on dry ice (or with sweep/rivers).
export function solveOpenIceWeight(targetX, iceParams, sweeping = false, riverChannels = []) {
  let lo = 0.05;
  let hi = 0.90;
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) * 0.5;
    const pred = predictTrajectory({
      existingStones: [],
      riverChannels,
      team: 'scarlet',
      aimAngle: 0,
      weight: mid,
      turn: 1,
      iceParams,
      sweeping,
      maxPoints: 8,
    });
    const finalX = pred.shooter.inPlay ? pred.shooter.x : SHEET.BACK_LINE_X + 4;
    if (finalX < targetX) lo = mid;
    else hi = mid;
  }
  return (lo + hi) * 0.5;
}
