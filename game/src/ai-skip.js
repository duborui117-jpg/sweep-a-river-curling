// Rival skip shot selection, live AI sweeping, and player tactical cards.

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

function clamp(val, lo, hi) {
  return val < lo ? lo : val > hi ? hi : val;
}

function solveAimAngle(targetX, targetY, turn, weight, iceParams) {
  const forward = Math.max(4, targetX - SHEET.HACK_X);
  const direct = Math.atan2(targetY - SHEET.CENTER_Y, forward);
  const curlOffset = (1.08 - Math.min(0.95, weight)) * 0.095 * iceParams.curlScale;
  return clamp(direct - turn * curlOffset, SHEET.MIN_AIM_ANGLE, SHEET.MAX_AIM_ANGLE);
}

function signedHousePoints(house, team, opponent) {
  if (house.winner === team) return house.points;
  if (house.winner === opponent) return -house.points;
  return 0;
}

function checkLegalityPenalty(beforeStones, afterById, pred, opponent, fgzActive) {
  if (pred.hogged) return -180;
  if (fgzActive) {
    for (const prev of beforeStones) {
      if (prev.inPlay && prev.team === opponent && isInFreeGuardZone(prev)) {
        const curr = afterById.get(prev.id);
        if (!curr || !curr.inPlay) return -260;
      }
    }
  }
  return 0;
}

function scoreBoardPosition(beforeStones, pred, team, opponent, match) {
  const beforePts = signedHousePoints(scoreHouse(beforeStones), team, opponent);
  const afterHouse = scoreHouse(pred.finalStones);
  const afterPts = signedHousePoints(afterHouse, team, opponent);

  let total = (afterPts - beforePts) * 58 + afterPts * 24;

  const ownBest = afterHouse.closestByTeam[team];
  const oppBest = afterHouse.closestByTeam[opponent];
  if (ownBest < Infinity) {
    total += Math.max(0, 9.5 - ownBest) * 5.6;
    if (ownBest < SHEET.HOUSE_4FT_R) total += 16;
    if (ownBest < SHEET.BUTTON_R * 1.45) total += 16;
  }
  if (oppBest < Infinity) {
    total -= Math.max(0, 8.5 - oppBest) * 3.8;
  }

  if (match.throwsCompleted >= RULES_CONFIG.THROWS_PER_END - 1) {
    if (afterPts > 0) total += 95 + afterPts * 40;
    else if (afterPts < 0) total -= 90;
  }

  return total;
}

function scoreShooterPlacement(pred, opponent, match, guardBias, oppRemoved) {
  const shooter = pred.shooter;
  if (!shooter.inPlay) {
    return oppRemoved === 0 ? -48 : -5;
  }

  let bonus = 0;

  if (isInFreeGuardZone(shooter)) {
    const laneScore = Math.max(0, 3.6 - Math.abs(shooter.y)) * 5;
    const depthScore = shooter.x >= 19.5 && shooter.x <= 24.5 ? 11 : 4;
    const hammerWeight = match.hammerTeam === shooter.team ? 0.55 : 1.35;
    const phaseWeight = match.throwsCompleted < 6
      ? 1.42
      : match.throwsCompleted >= 10 ? 0.25 : 0.8;
    bonus += (14 + laneScore + depthScore) * hammerWeight * phaseWeight * (0.65 + guardBias);
  }

  if (isBitingHouse(shooter)) {
    const hasCover = pred.finalStones.some((g) => (
      g.inPlay && g.id !== shooter.id
      && g.x < shooter.x - 1.8
      && Math.abs(g.y - shooter.y) < g.radius * 1.45
    ));
    if (hasCover) bonus += 16;

    const isFrozen = pred.finalStones.some((o) => (
      o.inPlay && o.team === opponent && isBitingHouse(o)
      && Math.hypot(o.x - shooter.x, o.y - shooter.y) <= o.radius + shooter.radius + 0.45
    ));
    if (isFrozen) bonus += 17;
  }

  return bonus;
}

function rateSimulatedShot({ beforeStones, pred, team, match, personality, shotIntent }) {
  const opponent = otherTeam(team);
  const fgzActive = match.throwsCompleted < RULES_CONFIG.FGZ_PROTECTED_THROWS;
  const afterById = new Map(pred.finalStones.map((s) => [s.id, s]));

  const penalty = checkLegalityPenalty(beforeStones, afterById, pred, opponent, fgzActive);
  if (penalty < 0) return penalty;

  let score = scoreBoardPosition(beforeStones, pred, team, opponent, match);

  let oppRemoved = 0;
  let ownRemoved = 0;
  for (const prev of beforeStones) {
    if (!prev.inPlay) continue;
    const curr = afterById.get(prev.id);
    if (curr && curr.inPlay) continue;
    if (prev.team === opponent) oppRemoved += 1;
    else ownRemoved += 1;
  }

  const aggression = personality?.aggression ?? 0.55;
  const guardBias = personality?.guardBias ?? 0.55;
  score += oppRemoved * (28 + aggression * 26) - ownRemoved * 26;

  if (pred.everEnteredRiver && pred.riverPullMeters >= 0.45 && pred.shooter.inPlay) {
    score += Math.min(18, pred.riverPullMeters * 8);
  }

  score += scoreShooterPlacement(pred, opponent, match, guardBias, oppRemoved);

  if (shotIntent === 'river_ride' && pred.everEnteredRiver) score += 12;
  if (shotIntent === 'peel' && oppRemoved > 0) score += 10;
  if (shotIntent === 'guard' && pred.shooter.inPlay && isInFreeGuardZone(pred.shooter)) {
    score += 10;
  }

  return score;
}

function makeCandidate(iceParams, intent, label, desc, tx, ty, weight, turn, shouldSweep = false) {
  return {
    intent,
    label,
    desc,
    tx,
    ty,
    weight,
    turn,
    aimAngle: solveAimAngle(tx, ty, turn, weight, iceParams),
    shouldSweep,
  };
}

function collectRiverCandidates(out, rivers, team, drawDry, iceParams) {
  const corridors = findRiverCorridors(rivers).slice(0, 2);
  for (const lane of corridors) {
    const isOwn = lane.team === team;
    const title = isOwn ? 'RIDE RIVER' : 'HIJACK RIVER';
    const turn = lane.exitY >= lane.entryY ? 1 : -1;
    const feedWeight = Math.max(0.24, drawDry - 0.13);

    out.push(makeCandidate(
      iceParams,
      'river_ride',
      title,
      isOwn
        ? 'Feed into your blue channel and let the current pull it home.'
        : 'Steal the rival river bend to curve straight into the rings.',
      lane.entryX,
      lane.entryY,
      feedWeight,
      turn,
    ));
    out.push(makeCandidate(
      iceParams,
      'river_ride',
      title,
      'Lighter feed into the meltwater current for a button stop.',
      lane.entryX,
      lane.entryY,
      Math.max(0.2, feedWeight - 0.06),
      turn,
    ));
    out.push(makeCandidate(
      iceParams,
      'takeout',
      'RIVER HIT',
      'Ride the meltwater bend at takeout weight into the house.',
      lane.entryX,
      lane.entryY,
      0.74,
      turn,
    ));
  }
}

function collectDrawAndGuardCandidates(out, match, team, rivers, drawDry, drawSwept, guardWeight) {
  const { iceParams } = match;
  const carveTitle = rivers.length === 0 ? 'CARVE RIVER' : 'DRAW BUTTON';

  out.push(makeCandidate(
    iceParams,
    'draw',
    carveTitle,
    rivers.length === 0
      ? 'Hold sweep while sliding to melt your first channel to the pin.'
      : 'Smooth draw curving onto the button pin.',
    SHEET.TEE_X,
    0,
    drawSwept,
    1,
    true,
  ));
  out.push(makeCandidate(
    iceParams,
    'draw',
    carveTitle,
    'Out-turn draw sweeping a wide meltwater arc to the button.',
    SHEET.TEE_X,
    0,
    drawSwept,
    -1,
    true,
  ));
  out.push(makeCandidate(
    iceParams,
    'draw',
    'DRAW BUTTON',
    'Dry-ice draw settling inside the four-foot.',
    SHEET.TEE_X,
    -0.8,
    drawDry,
    1,
  ));
  out.push(makeCandidate(
    iceParams,
    'draw',
    'DRAW BUTTON',
    'Dry-ice draw settling inside the four-foot.',
    SHEET.TEE_X,
    0.8,
    drawDry,
    -1,
  ));

  const hasHammer = match.hammerTeam === team;
  const guardY = hasHammer ? (match.throwsCompleted % 2 === 0 ? -3 : 3) : 0;
  out.push(makeCandidate(
    iceParams,
    'guard',
    hasHammer ? 'CORNER GUARD' : 'CENTER GUARD',
    hasHammer
      ? 'Drop a corner guard to protect your future river lane.'
      : 'Block the center lane while sweeping a feeder channel.',
    22,
    guardY,
    guardWeight,
    guardY >= 0 ? -1 : 1,
    true,
  ));
}

function collectAttackCandidates(out, match, opponent, fgzActive) {
  const { stones, iceParams } = match;
  const oppInHouse = stones
    .filter((s) => s.inPlay && s.team === opponent && isBitingHouse(s))
    .sort((a, b) => distanceToButton(a) - distanceToButton(b));

  if (oppInHouse.length > 0) {
    const lead = oppInHouse[0];
    const freezeX = lead.x - lead.radius * 2.05;
    const freezeWeight = solveOpenIceWeight(Math.max(22.5, freezeX + 0.4), iceParams, false, []);
    out.push(makeCandidate(
      iceParams,
      'freeze',
      'FREEZE PIN',
      'Nestle softly onto the rival stone so they cannot clear you.',
      freezeX,
      lead.y,
      freezeWeight,
      lead.y >= 0 ? 1 : -1,
    ));
  }

  for (const target of oppInHouse.slice(0, 2)) {
    const side = target.y >= 0 ? 1 : -1;
    out.push(makeCandidate(
      iceParams,
      'takeout',
      'TAKEOUT',
      'Firm takeout weight to blast rival shot rock out of the house.',
      target.x,
      target.y,
      0.8,
      -side,
    ));
    out.push(makeCandidate(
      iceParams,
      'takeout',
      'ANGLE HIT',
      'Off-center strike to remove rival rock and roll toward the pin.',
      target.x,
      target.y - side * 0.45,
      0.84,
      side,
    ));
  }

  if (!fgzActive) {
    const oppGuards = stones.filter((s) => s.inPlay && s.team === opponent && s.isGuard);
    for (const guard of oppGuards.slice(0, 2)) {
      out.push(makeCandidate(
        iceParams,
        'peel',
        'PEEL GUARD',
        'Full power peel to open the approach to the house.',
        guard.x,
        guard.y,
        0.94,
        guard.y >= 0 ? -1 : 1,
      ));
    }
  }
}

function buildShotMenu(match, team) {
  const rivers = match.riverChannels || [];
  const opponent = otherTeam(team);
  const fgzActive = match.throwsCompleted < RULES_CONFIG.FGZ_PROTECTED_THROWS;

  const drawDry = solveOpenIceWeight(SHEET.TEE_X, match.iceParams, false, []);
  const drawSwept = solveOpenIceWeight(SHEET.TEE_X, match.iceParams, true, []);
  const guardWeight = solveOpenIceWeight(22, match.iceParams, false, []);

  const menu = [];
  collectRiverCandidates(menu, rivers, team, drawDry, match.iceParams);
  collectDrawAndGuardCandidates(menu, match, team, rivers, drawDry, drawSwept, guardWeight);
  collectAttackCandidates(menu, match, opponent, fgzActive);
  return menu;
}

function evaluateMenu(match, team, personality, maxPoints) {
  const menu = buildShotMenu(match, team);
  const evaluated = [];

  for (const shot of menu) {
    const pred = predictTrajectory({
      existingStones: match.stones,
      riverChannels: match.riverChannels,
      team,
      throwIndex: match.throwsCompleted,
      aimAngle: shot.aimAngle,
      weight: shot.weight,
      turn: shot.turn,
      iceParams: match.iceParams,
      sweeping: Boolean(shot.shouldSweep),
      maxPoints,
    });
    const score = rateSimulatedShot({
      beforeStones: match.stones,
      pred,
      team,
      match,
      personality,
      shotIntent: shot.intent,
    });
    evaluated.push({ ...shot, pred, score });
  }

  return evaluated;
}

/** Select the rival skip's shot and apply accuracy-scaled execution jitter. */
export function chooseAiShot(match, rng) {
  const team = match.currentTeam;
  const skip = match.rink.skip;
  const evaluated = evaluateMenu(match, team, skip, 24);

  let chosen = null;
  for (const item of evaluated) {
    const jittered = item.score + (rng ? rng.range(-2.5, 2.5) : 0);
    if (!chosen || jittered > chosen.evalScore) {
      chosen = { ...item, evalScore: jittered };
    }
  }

  if (!chosen) {
    const fallbackWeight = solveOpenIceWeight(SHEET.TEE_X, match.iceParams, true, []);
    chosen = {
      ...makeCandidate(
        match.iceParams,
        'draw',
        'CARVE RIVER',
        'Draw to the button carving a meltwater river',
        SHEET.TEE_X,
        0,
        fallbackWeight,
        1,
        true,
      ),
      evalScore: 0,
    };
  }

  const accuracy = clamp(skip.accuracy, 0.45, 0.98);
  const spread = (1.02 - accuracy) * 0.92;
  const aimNoise = rng ? rng.gaussian(0, 0.024 * spread) : 0;
  const weightNoise = rng ? rng.gaussian(0, 0.05 * spread) : 0;

  return {
    aimAngle: clamp(chosen.aimAngle + aimNoise, SHEET.MIN_AIM_ANGLE, SHEET.MAX_AIM_ANGLE),
    weight: clamp(chosen.weight + weightNoise, 0.14, 0.99),
    turn: chosen.turn,
    intent: chosen.intent,
    label: chosen.label,
    targetX: chosen.tx,
    targetY: chosen.ty,
    shouldCarveRiver: Boolean(chosen.shouldSweep) || match.riverChannels.length < 2,
    evalScore: chosen.evalScore,
  };
}

/** Decide per frame whether the AI sweepers should brush ahead of their sliding stone. */
export function decideAiSweep(match, shooter, aiPlan) {
  if (!shooter || !shooter.inPlay || !aiPlan) return false;
  if (shooter.x < SHEET.NEAR_HOG_X * 0.85 || shooter.x > SHEET.TEE_X + 2.8) return false;

  const speed = Math.hypot(shooter.vx, shooter.vy);
  if (speed < 0.65 || speed > 14.5) return false;

  const dragFactor = shooter.riverImmersion > 0.2 ? 0.65 : 1.15;
  const decel = 2.4 * match.iceParams.frictionScale * dragFactor;
  const stopX = shooter.x + (shooter.vx / speed) * ((speed * speed) / (2 * decel));

  if (!shooter.hitInPlay && stopX < SHEET.FAR_HOG_X + 1.8) return true;

  if (
    aiPlan.shouldCarveRiver
    && shooter.x >= SHEET.NEAR_HOG_X + 0.8
    && shooter.x <= SHEET.TEE_X - 2
    && stopX < SHEET.BACK_LINE_X - 2.5
  ) {
    return true;
  }

  const desiredX = aiPlan.targetX ?? SHEET.TEE_X;
  return desiredX - stopX > 1.2 - match.rink.skip.sweepSkill * 0.65;
}

const INTENT_TAG = {
  river_ride: 'RIVER',
  peel: 'HIT',
  takeout: 'HIT',
  guard: 'GUARD',
  freeze: 'FREEZE',
};

const INTENT_BUCKET = {
  river_ride: 'river',
  draw: 'draw',
  takeout: 'hit',
  peel: 'hit',
  guard: 'guard',
};

/** Generate up to three distinct tactical shot cards for the player. */
export function generateDecisionCards(match) {
  const ranked = evaluateMenu(
    match,
    TEAMS.PLAYER,
    { aggression: 0.62, guardBias: 0.56 },
    20,
  ).sort((a, b) => b.score - a.score);

  const selected = [];
  const seenBuckets = new Set();

  for (const candidate of ranked) {
    if (selected.length >= 3) break;
    const bucket = INTENT_BUCKET[candidate.intent] ?? 'freeze';
    if (seenBuckets.has(bucket)) continue;
    seenBuckets.add(bucket);
    selected.push(candidate);
  }

  for (const candidate of ranked) {
    if (selected.length >= 3) break;
    if (!selected.includes(candidate)) selected.push(candidate);
  }

  return selected.slice(0, 3).map((item, i) => ({
    slot: i + 1,
    intent: item.intent,
    title: item.label,
    desc: item.desc,
    aimAngle: item.aimAngle,
    weight: item.weight,
    turn: item.turn,
    tag: INTENT_TAG[item.intent] ?? 'DRAW',
  }));
}
