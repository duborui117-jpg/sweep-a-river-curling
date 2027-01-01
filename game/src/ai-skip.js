// AI Rival Skip & River-Tactical Decision Card Advisor ("SWEEP A RIVER"):
// Evaluates stones AND persistent meltwater river channels, rides favorable currents,
// carves new river bends by actively sweeping during AI throws, respects 5-rock FGZ,
// and generates 3 crisp, context-aware player Decision Cards (1-3).
// Pure logic module (no DOM).

import { RULES_CONFIG, SHEET, TEAMS } from './config.js';
import {
  distanceToButton,
  isBitingHouse,
  isInFreeGuardZone,
  otherTeam,
  scoreHouse,
} from './rules.js';
import { findRiverCorridors } from './river.js';
import { predictTrajectory, solveOpenIceWeight } from './physics.js';

function estimateAimForTarget(tx, ty, turn, weight, iceParams) {
  const dx = Math.max(4, tx - SHEET.HACK_X);
  const baseAngle = Math.atan2(ty - SHEET.CENTER_Y, dx);
  const curlBias = (1.08 - Math.min(0.95, weight)) * 0.095 * iceParams.curlScale;
  const angle = baseAngle - turn * curlBias;
  return Math.max(SHEET.MIN_AIM_ANGLE, Math.min(SHEET.MAX_AIM_ANGLE, angle));
}

function evaluateBoardAfterShot({
  beforeStones,
  pred,
  team,
  match,
  personality,
  shotIntent,
}) {
  const opp = otherTeam(team);
  const fgzActive = match.throwsCompleted < RULES_CONFIG.FGZ_PROTECTED_THROWS;

  if (pred.hogged) return -180;

  if (fgzActive) {
    for (let i = 0; i < beforeStones.length; i++) {
      const b = beforeStones[i];
      if (b.inPlay && b.team === opp && isInFreeGuardZone(b)) {
        const after = pred.finalStones.find((s) => s.id === b.id);
        if (!after || !after.inPlay) {
          return -260;
        }
      }
    }
  }

  const beforeHouse = scoreHouse(beforeStones);
  const afterHouse = scoreHouse(pred.finalStones);

  const beforeScoreDiff =
    beforeHouse.winner === team
      ? beforeHouse.points
      : beforeHouse.winner === opp
        ? -beforeHouse.points
        : 0;
  const afterScoreDiff =
    afterHouse.winner === team
      ? afterHouse.points
      : afterHouse.winner === opp
        ? -afterHouse.points
        : 0;

  let value = (afterScoreDiff - beforeScoreDiff) * 58 + afterScoreDiff * 24;

  const myClosest = afterHouse.closestByTeam[team];
  const oppClosest = afterHouse.closestByTeam[opp];
  if (myClosest < Infinity) {
    value += Math.max(0, 9.5 - myClosest) * 5.6;
    if (myClosest < SHEET.HOUSE_4FT_R) value += 16;
    if (myClosest < SHEET.BUTTON_R * 1.45) value += 16;
  }
  if (oppClosest < Infinity) {
    value -= Math.max(0, 8.5 - oppClosest) * 3.8;
  }

  let oppRemoved = 0;
  let ownRemoved = 0;
  for (let i = 0; i < beforeStones.length; i++) {
    const b = beforeStones[i];
    if (!b.inPlay) continue;
    const after = pred.finalStones.find((s) => s.id === b.id);
    if (!after || !after.inPlay) {
      if (b.team === opp) oppRemoved++;
      else ownRemoved++;
    }
  }

  const aggro = personality ? personality.aggression : 0.55;
  const guardBias = personality ? personality.guardBias : 0.55;
  const hasHammer = match.hammerTeam === team;
  const earlyEnd = match.throwsCompleted < 6;
  const lateEnd = match.throwsCompleted >= 10;

  value += oppRemoved * (28 + aggro * 26);
  value -= ownRemoved * 26;

  // Reward utilizing carved meltwater rivers cleanly!
  if (pred.everEnteredRiver && pred.riverPullMeters >= 0.45 && pred.shooter.inPlay) {
    value += Math.min(18, pred.riverPullMeters * 8);
  }

  const shooter = pred.shooter;
  if (shooter.inPlay) {
    const inGuardZone = isInFreeGuardZone(shooter);
    const inHouse = isBitingHouse(shooter);

    if (inGuardZone) {
      const centerBonus = Math.max(0, 3.6 - Math.abs(shooter.y)) * 5.0;
      const depthBonus = shooter.x >= 19.5 && shooter.x <= 24.5 ? 11 : 4;
      const hammerFactor = hasHammer ? 0.55 : 1.35;
      const timingFactor = earlyEnd ? 1.42 : lateEnd ? 0.25 : 0.80;
      value += (14 + centerBonus + depthBonus) * hammerFactor * timingFactor * (0.65 + guardBias);
    }

    if (inHouse) {
      const coveredByGuard = pred.finalStones.some(
        (g) =>
          g.inPlay &&
          g.id !== shooter.id &&
          g.x < shooter.x - 1.8 &&
          Math.abs(g.y - shooter.y) < g.radius * 1.45
      );
      if (coveredByGuard) value += 16;

      const frozenToOpp = pred.finalStones.some(
        (o) =>
          o.inPlay &&
          o.team === opp &&
          isBitingHouse(o) &&
          Math.hypot(o.x - shooter.x, o.y - shooter.y) <= o.radius + shooter.radius + 0.45
      );
      if (frozenToOpp) value += 17;
    }
  } else {
    if (oppRemoved === 0) value -= 48;
    else value -= 5;
  }

  if (match.throwsCompleted >= RULES_CONFIG.THROWS_PER_END - 1) {
    if (afterScoreDiff > 0) value += 95 + afterScoreDiff * 40;
    else if (afterScoreDiff < 0) value -= 90;
  }

  if (shotIntent === 'river_ride' && pred.everEnteredRiver) value += 12;
  if (shotIntent === 'peel' && oppRemoved > 0) value += 10;
  if (shotIntent === 'guard' && shooter.inPlay && isInFreeGuardZone(shooter)) value += 10;

  return value;
}

function generateCandidateShots(match, team) {
  const stones = match.stones;
  const rivers = match.riverChannels || [];
  const opp = otherTeam(team);
  const iceParams = match.iceParams;
  const hasHammer = match.hammerTeam === team;
  const fgzActive = match.throwsCompleted < RULES_CONFIG.FGZ_PROTECTED_THROWS;

  const drawDryWeight = solveOpenIceWeight(SHEET.TEE_X, iceParams, false, []);
  const drawSweptWeight = solveOpenIceWeight(SHEET.TEE_X, iceParams, true, []);
  const guardWeight = solveOpenIceWeight(22.0, iceParams, false, []);

  const candidates = [];
  const addCand = (intent, label, desc, tx, ty, weight, turn, shouldSweep = false) => {
    const aimAngle = estimateAimForTarget(tx, ty, turn, weight, iceParams);
    candidates.push({ intent, label, desc, tx, ty, weight, turn, aimAngle, shouldSweep });
  };

  // 1. Ride existing carved river channels (either own river or hijacking rival's channel!).
  const corridors = findRiverCorridors(rivers);
  for (let i = 0; i < Math.min(2, corridors.length); i++) {
    const cor = corridors[i];
    const riverW = Math.max(0.24, drawDryWeight - 0.13);
    const turnDir = cor.exitY >= cor.entryY ? 1 : -1;
    const isOwn = cor.team === team;
    addCand(
      'river_ride',
      isOwn ? 'RIDE RIVER' : 'HIJACK RIVER',
      isOwn
        ? 'Feed into your blue channel and let the current pull it home.'
        : 'Steal the rival river bend to curve straight into the rings.',
      cor.entryX,
      cor.entryY,
      riverW,
      turnDir,
      false
    );
    addCand(
      'river_ride',
      isOwn ? 'RIDE RIVER' : 'HIJACK RIVER',
      'Lighter feed into the meltwater current for a button stop.',
      cor.entryX,
      cor.entryY,
      Math.max(0.20, riverW - 0.06),
      turnDir,
      false
    );
    // River-fed takeout along the channel!
    addCand(
      'takeout',
      'RIVER HIT',
      'Ride the meltwater bend at takeout weight into the house.',
      cor.entryX,
      cor.entryY,
      0.74,
      turnDir,
      false
    );
  }

  // 2. Carve a new S-curve river draw to the button (with sweeping planned!).
  addCand(
    'draw',
    rivers.length === 0 ? 'CARVE RIVER' : 'DRAW BUTTON',
    rivers.length === 0
      ? 'Hold sweep while sliding to melt your first channel to the pin.'
      : 'Smooth draw curving onto the button pin.',
    SHEET.TEE_X,
    0.0,
    drawSweptWeight,
    1,
    true
  );
  addCand(
    'draw',
    rivers.length === 0 ? 'CARVE RIVER' : 'DRAW BUTTON',
    'Out-turn draw sweeping a wide meltwater arc to the button.',
    SHEET.TEE_X,
    0.0,
    drawSweptWeight,
    -1,
    true
  );
  addCand('draw', 'DRAW BUTTON', 'Dry-ice draw settling inside the four-foot.', SHEET.TEE_X, -0.8, drawDryWeight, 1, false);
  addCand('draw', 'DRAW BUTTON', 'Dry-ice draw settling inside the four-foot.', SHEET.TEE_X, 0.8, drawDryWeight, -1, false);

  // 3. Guards (center guard without hammer; corner guard with hammer).
  const guardY = hasHammer ? (match.throwsCompleted % 2 === 0 ? -3.0 : 3.0) : 0.0;
  addCand(
    'guard',
    hasHammer ? 'CORNER GUARD' : 'CENTER GUARD',
    hasHammer
      ? 'Drop a corner guard to protect your future river lane.'
      : 'Block the center lane while sweeping a feeder channel.',
    22.0,
    guardY,
    guardWeight,
    guardY >= 0 ? -1 : 1,
    true
  );

  // 4. Freeze onto closest opponent stone in house.
  const oppHouse = stones
    .filter((s) => s.inPlay && s.team === opp && isBitingHouse(s))
    .sort((a, b) => distanceToButton(a) - distanceToButton(b));

  if (oppHouse.length > 0) {
    const target = oppHouse[0];
    const freezeX = target.x - target.radius * 2.05;
    const freezeW = solveOpenIceWeight(Math.max(22.5, freezeX + 0.4), iceParams, false, []);
    const freezeTurn = target.y >= 0 ? 1 : -1;
    addCand(
      'freeze',
      'FREEZE PIN',
      'Nestle softly onto the rival stone so they cannot clear you.',
      freezeX,
      target.y,
      freezeW,
      freezeTurn,
      false
    );
  }

  // 5. Takeouts on opponent house stones.
  for (let i = 0; i < Math.min(2, oppHouse.length); i++) {
    const t = oppHouse[i];
    addCand(
      'takeout',
      'TAKEOUT',
      'Firm takeout weight to blast rival shot rock out of the house.',
      t.x,
      t.y,
      0.80,
      t.y >= 0 ? -1 : 1,
      false
    );
    addCand(
      'takeout',
      'ANGLE HIT',
      'Off-center strike to remove rival rock and roll toward the pin.',
      t.x,
      t.y + (t.y >= 0 ? -0.45 : 0.45),
      0.84,
      t.y >= 0 ? 1 : -1,
      false
    );
  }

  // 6. Peel opponent guards after 5-rock FGZ ends.
  if (!fgzActive) {
    const oppGuards = stones.filter((s) => s.inPlay && s.team === opp && s.isGuard);
    for (let i = 0; i < Math.min(2, oppGuards.length); i++) {
      const g = oppGuards[i];
      addCand(
        'peel',
        'PEEL GUARD',
        'Full power peel to open the approach to the house.',
        g.x,
        g.y,
        0.94,
        g.y >= 0 ? -1 : 1,
        false
      );
    }
  }

  return candidates;
}

// Choose AI Rival Skip's shot (including river-riding & river-carving strategy!).
export function chooseAiShot(match, rng) {
  const team = match.currentTeam;
  const skip = match.rink.skip;
  const candidates = generateCandidateShots(match, team);

  let best = null;
  let bestScore = -Infinity;

  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    const pred = predictTrajectory({
      existingStones: match.stones,
      riverChannels: match.riverChannels,
      team,
      throwIndex: match.throwsCompleted,
      aimAngle: c.aimAngle,
      weight: c.weight,
      turn: c.turn,
      iceParams: match.iceParams,
      sweeping: Boolean(c.shouldSweep),
      maxPoints: 24,
    });

    let score = evaluateBoardAfterShot({
      beforeStones: match.stones,
      pred,
      team,
      match,
      personality: skip,
      shotIntent: c.intent,
    });

    if (rng) score += rng.range(-2.5, 2.5);
    if (score > bestScore) {
      bestScore = score;
      best = { ...c, pred, evalScore: score };
    }
  }

  if (!best) {
    const fallbackWeight = solveOpenIceWeight(SHEET.TEE_X, match.iceParams, true, []);
    best = {
      intent: 'draw',
      label: 'CARVE RIVER',
      desc: 'Draw to the button carving a meltwater river',
      tx: SHEET.TEE_X,
      ty: 0,
      weight: fallbackWeight,
      turn: 1,
      aimAngle: estimateAimForTarget(SHEET.TEE_X, 0, 1, fallbackWeight, match.iceParams),
      shouldSweep: true,
      evalScore: 0,
    };
  }

  const acc = Math.max(0.45, Math.min(0.98, skip.accuracy));
  const errScale = (1.02 - acc) * 0.92;
  const angleErr = rng ? rng.gaussian(0, 0.024 * errScale) : 0;
  const weightErr = rng ? rng.gaussian(0, 0.050 * errScale) : 0;

  return {
    aimAngle: Math.max(
      SHEET.MIN_AIM_ANGLE,
      Math.min(SHEET.MAX_AIM_ANGLE, best.aimAngle + angleErr)
    ),
    weight: Math.max(0.14, Math.min(0.99, best.weight + weightErr)),
    turn: best.turn,
    intent: best.intent,
    label: best.label,
    targetX: best.tx,
    targetY: best.ty,
    shouldCarveRiver: Boolean(best.shouldSweep) || match.riverChannels.length < 2,
    evalScore: best.evalScore,
  };
}

// Real-time AI sweeping decision: sweeps to carve new meltwater rivers AND save short stones!
export function decideAiSweep(match, shooter, aiPlan) {
  if (!shooter || !shooter.inPlay || !aiPlan) return false;
  if (shooter.x < SHEET.NEAR_HOG_X * 0.85 || shooter.x > SHEET.TEE_X + 2.8) return false;
  const speed = Math.hypot(shooter.vx, shooter.vy);
  if (speed < 0.65 || speed > 14.5) return false;

  const sweepSkill = match.rink.skip.sweepSkill;
  const decel = 2.4 * match.iceParams.frictionScale * (shooter.riverImmersion > 0.2 ? 0.65 : 1.15);
  const projectedRun = (speed * speed) / (2 * decel);
  const projectedStopX = shooter.x + (shooter.vx / speed) * projectedRun;

  // Always sweep if risking a hog-line violation!
  if (!shooter.hitInPlay && projectedStopX < SHEET.FAR_HOG_X + 1.8) return true;

  const targetX = aiPlan.targetX ?? SHEET.TEE_X;
  const shortfall = targetX - projectedStopX;

  // Actively sweep through the middle of the sheet when carving a river channel!
  if (
    aiPlan.shouldCarveRiver &&
    shooter.x >= SHEET.NEAR_HOG_X + 0.8 &&
    shooter.x <= SHEET.TEE_X - 2.0 &&
    projectedStopX < SHEET.BACK_LINE_X - 2.5
  ) {
    return true;
  }

  if (shortfall > 1.2 - sweepSkill * 0.65) return true;
  return false;
}

// Generate 3 distinct tactical Decision Cards (1-3) for the human player.
export function generateDecisionCards(match) {
  const team = TEAMS.PLAYER;
  const candidates = generateCandidateShots(match, team);
  const scored = [];

  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    const pred = predictTrajectory({
      existingStones: match.stones,
      riverChannels: match.riverChannels,
      team,
      throwIndex: match.throwsCompleted,
      aimAngle: c.aimAngle,
      weight: c.weight,
      turn: c.turn,
      iceParams: match.iceParams,
      sweeping: Boolean(c.shouldSweep),
      maxPoints: 20,
    });
    const score = evaluateBoardAfterShot({
      beforeStones: match.stones,
      pred,
      team,
      match,
      personality: { aggression: 0.62, guardBias: 0.56 },
      shotIntent: c.intent,
    });
    scored.push({ ...c, score, pred });
  }

  scored.sort((a, b) => b.score - a.score);

  const chosen = [];
  const usedGroups = new Set();
  const groupOf = (intent) => {
    if (intent === 'river_ride') return 'river';
    if (intent === 'draw') return 'draw';
    if (intent === 'takeout' || intent === 'peel') return 'hit';
    if (intent === 'guard') return 'guard';
    return 'freeze';
  };

  for (let i = 0; i < scored.length && chosen.length < 3; i++) {
    const item = scored[i];
    const grp = groupOf(item.intent);
    if (!usedGroups.has(grp)) {
      usedGroups.add(grp);
      chosen.push(item);
    }
  }

  for (let i = 0; i < scored.length && chosen.length < 3; i++) {
    if (!chosen.includes(scored[i])) {
      chosen.push(scored[i]);
    }
  }

  return chosen.slice(0, 3).map((c, idx) => ({
    slot: idx + 1,
    intent: c.intent,
    title: c.label,
    desc: c.desc,
    aimAngle: c.aimAngle,
    weight: c.weight,
    turn: c.turn,
    tag:
      c.intent === 'river_ride'
        ? 'RIVER'
        : c.intent === 'peel' || c.intent === 'takeout'
          ? 'HIT'
          : c.intent === 'guard'
            ? 'GUARD'
            : c.intent === 'freeze'
              ? 'FREEZE'
              : 'DRAW',
  }));
}
