// Rival skip brain and player decision cards.
//
// Both the AI opponent and the 1-3 tactical cards offered to the
// player come from the same machinery: generate a menu of candidate
// shots (ride a river, carve a new one, guard, freeze, takeout, peel),
// simulate each with the real physics, and score the resulting board.
// The AI picks its best candidate and then applies execution error
// scaled by the rink skip's accuracy; the cards surface the player's
// three best distinct ideas. Because candidates are simulated, the
// river channels already on the ice genuinely shape every choice.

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

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/**
 * Aim angle that lands a stone near (tx, ty): point at the target,
 * then back off against the turn to leave room for curl. Lighter
 * weight curls more, hence the weight-dependent bias.
 */
function aimForTarget(tx, ty, turn, weight, iceParams) {
  const run = Math.max(4, tx - SHEET.HACK_X);
  const straight = Math.atan2(ty - SHEET.CENTER_Y, run);
  const curlBias = (1.08 - Math.min(0.95, weight)) * 0.095 * iceParams.curlScale;
  return clamp(straight - turn * curlBias, SHEET.MIN_AIM_ANGLE, SHEET.MAX_AIM_ANGLE);
}

/** Signed house score from one team's perspective (+2, 0, -1, …). */
function scoreDiffFor(house, team, opp) {
  if (house.winner === team) return house.points;
  if (house.winner === opp) return -house.points;
  return 0;
}

/**
 * Value of a simulated shot. Hard rule violations (hogged stone,
 * knocking out a protected guard) return large negatives so they are
 * never chosen while any legal candidate exists. Everything else is
 * a weighted blend of score swing, proximity, removals, guard value,
 * river usage, and end-game urgency, tilted by skip personality.
 */
function evaluateShot({ beforeStones, pred, team, match, personality, shotIntent }) {
  const opp = otherTeam(team);
  const fgzActive = match.throwsCompleted < RULES_CONFIG.FGZ_PROTECTED_THROWS;
  const afterById = new Map(pred.finalStones.map((s) => [s.id, s]));

  if (pred.hogged) return -180;
  if (fgzActive) {
    const brokeProtection = beforeStones.some((b) => (
      b.inPlay && b.team === opp && isInFreeGuardZone(b)
      && !afterById.get(b.id)?.inPlay
    ));
    if (brokeProtection) return -260;
  }

  const beforeDiff = scoreDiffFor(scoreHouse(beforeStones), team, opp);
  const afterHouse = scoreHouse(pred.finalStones);
  const afterDiff = scoreDiffFor(afterHouse, team, opp);
  let value = (afterDiff - beforeDiff) * 58 + afterDiff * 24;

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
  for (const before of beforeStones) {
    if (!before.inPlay || afterById.get(before.id)?.inPlay) continue;
    if (before.team === opp) oppRemoved += 1;
    else ownRemoved += 1;
  }
  const aggression = personality?.aggression ?? 0.55;
  const guardBias = personality?.guardBias ?? 0.55;
  value += oppRemoved * (28 + aggression * 26);
  value -= ownRemoved * 26;

  // Riding a carved river home is the house style: reward it.
  if (pred.everEnteredRiver && pred.riverPullMeters >= 0.45 && pred.shooter.inPlay) {
    value += Math.min(18, pred.riverPullMeters * 8);
  }

  const shooter = pred.shooter;
  if (shooter.inPlay) {
    if (isInFreeGuardZone(shooter)) {
      const centerBonus = Math.max(0, 3.6 - Math.abs(shooter.y)) * 5;
      const depthBonus = shooter.x >= 19.5 && shooter.x <= 24.5 ? 11 : 4;
      // Guards matter most early and without hammer.
      const hammerFactor = match.hammerTeam === team ? 0.55 : 1.35;
      const timingFactor = match.throwsCompleted < 6
        ? 1.42
        : match.throwsCompleted >= 10 ? 0.25 : 0.8;
      value += (14 + centerBonus + depthBonus)
        * hammerFactor * timingFactor * (0.65 + guardBias);
    }
    if (isBitingHouse(shooter)) {
      const covered = pred.finalStones.some((g) => (
        g.inPlay && g.id !== shooter.id
        && g.x < shooter.x - 1.8
        && Math.abs(g.y - shooter.y) < g.radius * 1.45
      ));
      if (covered) value += 16;
      const frozen = pred.finalStones.some((o) => (
        o.inPlay && o.team === opp && isBitingHouse(o)
        && Math.hypot(o.x - shooter.x, o.y - shooter.y)
          <= o.radius + shooter.radius + 0.45
      ));
      if (frozen) value += 17;
    }
  } else {
    // Rolling out is only forgivable when it took something with it.
    value -= oppRemoved === 0 ? 48 : 5;
  }

  // Last stone of the end: the scoreboard is all that matters.
  if (match.throwsCompleted >= RULES_CONFIG.THROWS_PER_END - 1) {
    if (afterDiff > 0) value += 95 + afterDiff * 40;
    else if (afterDiff < 0) value -= 90;
  }

  // Small intent bonuses keep chosen shots true to their label.
  if (shotIntent === 'river_ride' && pred.everEnteredRiver) value += 12;
  if (shotIntent === 'peel' && oppRemoved > 0) value += 10;
  if (shotIntent === 'guard' && shooter.inPlay && isInFreeGuardZone(shooter)) {
    value += 10;
  }
  return value;
}

/**
 * The candidate menu for whoever is throwing. Order matters only for
 * tie-breaking; evaluation decides. River shots come first because
 * existing channels are the strongest resource on the sheet.
 */
function candidateShots(match, team) {
  const { stones, iceParams } = match;
  const rivers = match.riverChannels || [];
  const opp = otherTeam(team);
  const hasHammer = match.hammerTeam === team;
  const fgzActive = match.throwsCompleted < RULES_CONFIG.FGZ_PROTECTED_THROWS;

  const drawDry = solveOpenIceWeight(SHEET.TEE_X, iceParams, false, []);
  const drawSwept = solveOpenIceWeight(SHEET.TEE_X, iceParams, true, []);
  const guardWeight = solveOpenIceWeight(22, iceParams, false, []);

  const candidates = [];
  const add = (intent, label, desc, tx, ty, weight, turn, shouldSweep = false) => {
    candidates.push({
      intent,
      label,
      desc,
      tx,
      ty,
      weight,
      turn,
      aimAngle: aimForTarget(tx, ty, turn, weight, iceParams),
      shouldSweep,
    });
  };

  // 1. Ride a channel already carved — ours, or hijack the rival's.
  for (const corridor of findRiverCorridors(rivers).slice(0, 2)) {
    const own = corridor.team === team;
    const label = own ? 'RIDE RIVER' : 'HIJACK RIVER';
    const turn = corridor.exitY >= corridor.entryY ? 1 : -1;
    const riverWeight = Math.max(0.24, drawDry - 0.13);
    add('river_ride', label,
      own
        ? 'Feed into your blue channel and let the current pull it home.'
        : 'Steal the rival river bend to curve straight into the rings.',
      corridor.entryX, corridor.entryY, riverWeight, turn);
    add('river_ride', label,
      'Lighter feed into the meltwater current for a button stop.',
      corridor.entryX, corridor.entryY, Math.max(0.2, riverWeight - 0.06), turn);
    add('takeout', 'RIVER HIT',
      'Ride the meltwater bend at takeout weight into the house.',
      corridor.entryX, corridor.entryY, 0.74, turn);
  }

  // 2. Draws to the button; the swept pair carves a fresh channel.
  const carveLabel = rivers.length === 0 ? 'CARVE RIVER' : 'DRAW BUTTON';
  add('draw', carveLabel,
    rivers.length === 0
      ? 'Hold sweep while sliding to melt your first channel to the pin.'
      : 'Smooth draw curving onto the button pin.',
    SHEET.TEE_X, 0, drawSwept, 1, true);
  add('draw', carveLabel,
    'Out-turn draw sweeping a wide meltwater arc to the button.',
    SHEET.TEE_X, 0, drawSwept, -1, true);
  add('draw', 'DRAW BUTTON', 'Dry-ice draw settling inside the four-foot.',
    SHEET.TEE_X, -0.8, drawDry, 1);
  add('draw', 'DRAW BUTTON', 'Dry-ice draw settling inside the four-foot.',
    SHEET.TEE_X, 0.8, drawDry, -1);

  // 3. Guard: centre without hammer, corner with it.
  const guardY = hasHammer ? (match.throwsCompleted % 2 === 0 ? -3 : 3) : 0;
  add('guard', hasHammer ? 'CORNER GUARD' : 'CENTER GUARD',
    hasHammer
      ? 'Drop a corner guard to protect your future river lane.'
      : 'Block the center lane while sweeping a feeder channel.',
    22, guardY, guardWeight, guardY >= 0 ? -1 : 1, true);

  // 4/5. Freeze onto, or take out, the opponent's best house stones.
  const oppHouse = stones
    .filter((s) => s.inPlay && s.team === opp && isBitingHouse(s))
    .sort((a, b) => distanceToButton(a) - distanceToButton(b));
  if (oppHouse.length > 0) {
    const target = oppHouse[0];
    const freezeX = target.x - target.radius * 2.05;
    add('freeze', 'FREEZE PIN',
      'Nestle softly onto the rival stone so they cannot clear you.',
      freezeX, target.y,
      solveOpenIceWeight(Math.max(22.5, freezeX + 0.4), iceParams, false, []),
      target.y >= 0 ? 1 : -1);
  }
  for (const target of oppHouse.slice(0, 2)) {
    const side = target.y >= 0 ? 1 : -1;
    add('takeout', 'TAKEOUT',
      'Firm takeout weight to blast rival shot rock out of the house.',
      target.x, target.y, 0.8, -side);
    add('takeout', 'ANGLE HIT',
      'Off-center strike to remove rival rock and roll toward the pin.',
      target.x, target.y - side * 0.45, 0.84, side);
  }

  // 6. Peel guards once the five-rock protection expires.
  if (!fgzActive) {
    const oppGuards = stones.filter((s) => s.inPlay && s.team === opp && s.isGuard);
    for (const guard of oppGuards.slice(0, 2)) {
      add('peel', 'PEEL GUARD',
        'Full power peel to open the approach to the house.',
        guard.x, guard.y, 0.94, guard.y >= 0 ? -1 : 1);
    }
  }
  return candidates;
}

/** Simulate and score every candidate for a team. */
function scoredCandidates(match, team, personality, maxPoints) {
  return candidateShots(match, team).map((candidate) => {
    const pred = predictTrajectory({
      existingStones: match.stones,
      riverChannels: match.riverChannels,
      team,
      throwIndex: match.throwsCompleted,
      aimAngle: candidate.aimAngle,
      weight: candidate.weight,
      turn: candidate.turn,
      iceParams: match.iceParams,
      sweeping: Boolean(candidate.shouldSweep),
      maxPoints,
    });
    const score = evaluateShot({
      beforeStones: match.stones,
      pred,
      team,
      match,
      personality,
      shotIntent: candidate.intent,
    });
    return { ...candidate, pred, score };
  });
}

/**
 * Choose the rival skip's shot. A whisper of seeded noise breaks ties
 * between near-equal candidates; execution error then scales with
 * (1 - accuracy), so late-tour skips are visibly sharper.
 */
export function chooseAiShot(match, rng) {
  const team = match.currentTeam;
  const skip = match.rink.skip;
  const scored = scoredCandidates(match, team, skip, 24);

  let best = null;
  for (const entry of scored) {
    const score = entry.score + (rng ? rng.range(-2.5, 2.5) : 0);
    if (!best || score > best.evalScore) best = { ...entry, evalScore: score };
  }
  if (!best) {
    // Defensive fallback: candidate generation always yields draws,
    // but a plain swept draw is a sane shot on any sheet.
    const weight = solveOpenIceWeight(SHEET.TEE_X, match.iceParams, true, []);
    best = {
      intent: 'draw',
      label: 'CARVE RIVER',
      desc: 'Draw to the button carving a meltwater river',
      tx: SHEET.TEE_X,
      ty: 0,
      weight,
      turn: 1,
      aimAngle: aimForTarget(SHEET.TEE_X, 0, 1, weight, match.iceParams),
      shouldSweep: true,
      evalScore: 0,
    };
  }

  const accuracy = clamp(skip.accuracy, 0.45, 0.98);
  const errorScale = (1.02 - accuracy) * 0.92;
  const angleError = rng ? rng.gaussian(0, 0.024 * errorScale) : 0;
  const weightError = rng ? rng.gaussian(0, 0.05 * errorScale) : 0;

  return {
    aimAngle: clamp(
      best.aimAngle + angleError,
      SHEET.MIN_AIM_ANGLE,
      SHEET.MAX_AIM_ANGLE,
    ),
    weight: clamp(best.weight + weightError, 0.14, 0.99),
    turn: best.turn,
    intent: best.intent,
    label: best.label,
    targetX: best.tx,
    targetY: best.ty,
    // Keep carving until the sheet has a couple of channels to ride.
    shouldCarveRiver: Boolean(best.shouldSweep) || match.riverChannels.length < 2,
    evalScore: best.evalScore,
  };
}

/**
 * Live sweeping decision while the AI stone slides: rescue anything
 * projected short of the hog line, sweep through the middle when the
 * plan is to carve, and top up stones projected short of target —
 * better skips judge the shortfall more finely.
 */
export function decideAiSweep(match, shooter, aiPlan) {
  if (!shooter?.inPlay || !aiPlan) return false;
  if (shooter.x < SHEET.NEAR_HOG_X * 0.85 || shooter.x > SHEET.TEE_X + 2.8) {
    return false;
  }
  const speed = Math.hypot(shooter.vx, shooter.vy);
  if (speed < 0.65 || speed > 14.5) return false;

  // Project the stopping point from current speed and surface drag;
  // inside a river the stone keeps its pace far longer.
  const decel = 2.4 * match.iceParams.frictionScale
    * (shooter.riverImmersion > 0.2 ? 0.65 : 1.15);
  const projectedStopX = shooter.x + (shooter.vx / speed) * ((speed * speed) / (2 * decel));

  if (!shooter.hitInPlay && projectedStopX < SHEET.FAR_HOG_X + 1.8) return true;

  if (
    aiPlan.shouldCarveRiver
    && shooter.x >= SHEET.NEAR_HOG_X + 0.8
    && shooter.x <= SHEET.TEE_X - 2
    && projectedStopX < SHEET.BACK_LINE_X - 2.5
  ) {
    return true;
  }

  const targetX = aiPlan.targetX ?? SHEET.TEE_X;
  return targetX - projectedStopX > 1.2 - match.rink.skip.sweepSkill * 0.65;
}

const CARD_TAGS = {
  river_ride: 'RIVER',
  peel: 'HIT',
  takeout: 'HIT',
  guard: 'GUARD',
  freeze: 'FREEZE',
};

// Cards should offer genuinely different plans, so near-duplicate
// intents share a group and only the best of each group is dealt.
const CARD_GROUPS = {
  river_ride: 'river',
  draw: 'draw',
  takeout: 'hit',
  peel: 'hit',
  guard: 'guard',
};

/** Three distinct tactical calls for the player, best first. */
export function generateDecisionCards(match) {
  const scored = scoredCandidates(
    match,
    TEAMS.PLAYER,
    { aggression: 0.62, guardBias: 0.56 },
    20,
  ).sort((a, b) => b.score - a.score);

  const chosen = [];
  const usedGroups = new Set();
  for (const entry of scored) {
    if (chosen.length >= 3) break;
    const group = CARD_GROUPS[entry.intent] ?? 'freeze';
    if (usedGroups.has(group)) continue;
    usedGroups.add(group);
    chosen.push(entry);
  }
  // Thin menus (empty sheet) backfill with the next best regardless.
  for (const entry of scored) {
    if (chosen.length >= 3) break;
    if (!chosen.includes(entry)) chosen.push(entry);
  }

  return chosen.slice(0, 3).map((entry, idx) => ({
    slot: idx + 1,
    intent: entry.intent,
    title: entry.label,
    desc: entry.desc,
    aimAngle: entry.aimAngle,
    weight: entry.weight,
    turn: entry.turn,
    tag: CARD_TAGS[entry.intent] ?? 'DRAW',
  }));
}
