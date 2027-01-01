// Curling match state machine: zones, FGZ, hog line, scoring, hammer, and banners.

import { RULES_CONFIG, SHEET, TEAMS } from './config.js';
import { getEndProfile, getRink } from './campaign.js';
import { fadeRiverBetweenEnds, finalizeActiveRiverCarve } from './river.js';
import { getEffectiveIceParams } from './physics.js';

export function otherTeam(team) {
  return team === TEAMS.PLAYER ? TEAMS.RIVAL : TEAMS.PLAYER;
}

export function distanceToButton(stone) {
  return Math.hypot(stone.x - SHEET.TEE_X, stone.y - SHEET.CENTER_Y);
}

export function isBitingHouse(stone) {
  return Boolean(stone.inPlay) && distanceToButton(stone) <= SHEET.HOUSE_12FT_R + stone.radius;
}

export function isGuardPosition(stone) {
  if (!stone.inPlay) return false;
  if (stone.x <= SHEET.FAR_HOG_X || stone.x >= SHEET.TEE_X) return false;
  return !isBitingHouse(stone);
}

export function isInFreeGuardZone(stone) {
  if (!stone.inPlay) return false;
  if (stone.x - stone.radius <= SHEET.FAR_HOG_X) return false;
  if (stone.x >= SHEET.TEE_X) return false;
  return !isBitingHouse(stone);
}

export function updateStoneZoneFlags(stones) {
  for (let i = 0; i < stones.length; i++) {
    const s = stones[i];
    s.bitingHouse = isBitingHouse(s);
    s.isGuard = s.inPlay && isGuardPosition(s);
  }
}

/** Rank all house-biting stones by distance to button and tally scoring stones. */
export function scoreHouse(stones) {
  const ranked = [];
  const closestByTeam = {
    [TEAMS.PLAYER]: Infinity,
    [TEAMS.RIVAL]: Infinity,
  };

  for (const stone of stones) {
    if (!stone.inPlay) continue;
    const dist = distanceToButton(stone);
    if (dist > SHEET.HOUSE_12FT_R + stone.radius) continue;
    ranked.push({
      stone,
      team: stone.team,
      dist,
      feet: (dist / SHEET.HOUSE_12FT_R) * 6,
    });
    if (dist < closestByTeam[stone.team]) {
      closestByTeam[stone.team] = dist;
    }
  }

  ranked.sort((a, b) => a.dist - b.dist);

  if (ranked.length === 0) {
    return {
      winner: null,
      points: 0,
      ranked,
      scoringStones: [],
      closestByTeam,
    };
  }

  const winner = ranked[0].team;
  const scoringStones = [];
  for (const item of ranked) {
    if (item.team !== winner) break;
    scoringStones.push(item);
  }

  return {
    winner,
    points: scoringStones.length,
    ranked,
    scoringStones,
    closestByTeam,
  };
}

function makeNotice(text, subtext, tone, timer) {
  return { text, subtext, tone, timer };
}

/** Initialize a match on the requested campaign rink. */
export function createMatchState(rinkIndex = 0, options = {}) {
  const rink = getRink(rinkIndex);
  const hammerTeam = options.startHammer !== undefined
    ? options.startHammer
    : (rinkIndex % 2 === 0 ? TEAMS.RIVAL : TEAMS.PLAYER);
  const endProfile = getEndProfile(rinkIndex, 1);

  return {
    rinkIndex,
    rink,
    endNumber: 1,
    totalEnds: RULES_CONFIG.ENDS_PER_MATCH,
    isExtraEnd: false,
    endProfile,
    iceParams: getEffectiveIceParams(rink, endProfile),

    hammerTeam,
    currentTeam: otherTeam(hammerTeam),
    throwsCompleted: 0,
    stonesRemaining: {
      [TEAMS.PLAYER]: RULES_CONFIG.STONES_PER_TEAM,
      [TEAMS.RIVAL]: RULES_CONFIG.STONES_PER_TEAM,
    },
    scores: {
      [TEAMS.PLAYER]: 0,
      [TEAMS.RIVAL]: 0,
    },
    endScores: [],

    stones: [],
    riverChannels: [],
    brushTrails: [],
    fgzSnapshot: null,
    phase: 'aiming',
    lastEndResult: null,
    matchWinner: null,

    banner: makeNotice(
      `${rink.name} · SWEEP TO CARVE YOUR RIVER`,
      `End 1 · ${hammerTeam === TEAMS.PLAYER ? 'You hold Hammer' : 'Rival holds Hammer'} · Hold Space while sliding to melt a steering channel`,
      'river',
      5.0,
    ),
  };
}

/** Record opponent guards currently protected by the 5-rock Free Guard Zone. */
export function captureFgzSnapshot(match) {
  if (match.throwsCompleted >= RULES_CONFIG.FGZ_PROTECTED_THROWS) {
    match.fgzSnapshot = null;
    return null;
  }

  const opp = otherTeam(match.currentTeam);
  const protectedStones = [];
  for (const stone of match.stones) {
    if (stone.inPlay && stone.team === opp && isInFreeGuardZone(stone)) {
      protectedStones.push({
        id: stone.id,
        x: stone.x,
        y: stone.y,
        angle: stone.angle,
      });
    }
  }

  match.fgzSnapshot = {
    throwIndex: match.throwsCompleted,
    thrower: match.currentTeam,
    protectedStones,
  };
  return match.fgzSnapshot;
}

/** Commit a newly launched stone to the match and transition to sliding. */
export function registerThrowLaunch(match, shooterStone) {
  captureFgzSnapshot(match);
  match.stones.push(shooterStone);
  const activeTeam = match.currentTeam;
  match.stonesRemaining[activeTeam] = Math.max(0, match.stonesRemaining[activeTeam] - 1);
  match.phase = 'sliding';
}

function checkHogViolation(shooter, events) {
  if (!shooter || !shooter.inPlay || shooter.hitInPlay) return null;
  if (shooter.x - shooter.radius > SHEET.FAR_HOG_X) return null;

  shooter.inPlay = false;
  shooter.removedReason = 'hog_line';
  events.push({ type: 'hog_line', stoneId: shooter.id });
  return makeNotice(
    'HOGGED STONE — SHORT OF FAR HOG LINE',
    'Dry ice grabbed it early — add weight or sweep a meltwater river!',
    'warn',
    4.2,
  );
}

function checkFgzViolation(match, shooter, events) {
  const snap = match.fgzSnapshot;
  match.fgzSnapshot = null;
  if (!snap || snap.protectedStones.length === 0) return null;

  const byId = new Map(match.stones.map((s) => [s.id, s]));
  let violated = false;

  for (const saved of snap.protectedStones) {
    const stone = byId.get(saved.id);
    if (stone && !stone.inPlay) {
      stone.inPlay = true;
      stone.x = saved.x;
      stone.y = saved.y;
      stone.vx = 0;
      stone.vy = 0;
      stone.angle = saved.angle;
      stone.removedReason = null;
      violated = true;
    }
  }

  if (!violated || !shooter) return null;

  shooter.inPlay = false;
  shooter.removedReason = 'fgz_violation';
  events.push({ type: 'fgz_violation' });
  return makeNotice(
    'FREE GUARD ZONE — GUARD RESTORED!',
    'First 5 stones cannot knock opponent guards out of play',
    'warn',
    4.2,
  );
}

function decayBrushFoam(match) {
  const kept = [];
  for (const trail of match.brushTrails) {
    trail.alpha *= 0.65;
    if (trail.alpha > 0.16) kept.push(trail);
  }
  match.brushTrails = kept;
}

function describeThrowOutcome(shooter, summary) {
  const pullMeters = shooter ? shooter.maxRiverPullMeters : 0;
  const oppCleared = summary?.removedOppCount ?? 0;

  if (oppCleared >= 2) {
    const headline = pullMeters >= 0.5
      ? `RIVER DOUBLE TAKEOUT — ${pullMeters.toFixed(1)}m PULL!`
      : 'DOUBLE TAKEOUT — HOUSE CLEARED!';
    return makeNotice(headline, 'Two opponent stones blasted out of play in one shot', 'action', 4.2);
  }

  if (oppCleared >= 1) {
    if (pullMeters >= 0.45) {
      return makeNotice(
        `RIVER-FED TAKEOUT (${pullMeters.toFixed(1)}m PULL) — TARGET OUT!`,
        'Meltwater current bent the rock straight into the strike',
        'action',
        4.2,
      );
    }
    return makeNotice(
      'CLEAN TAKEOUT — RIVAL ROCK CLEARED!',
      'Sharp granite contact opens the house',
      'action',
      4.2,
    );
  }

  if (shooter && shooter.inPlay && pullMeters >= 0.65) {
    const dist = distanceToButton(shooter);
    if (dist <= SHEET.BUTTON_R * 1.45) {
      return makeNotice(
        `THE RIVER PULLED IT ${pullMeters.toFixed(1)}m — ON THE BUTTON!`,
        'Low-friction meltwater steered the stone straight to the pin',
        'river',
        4.2,
      );
    }
    if (dist <= SHEET.HOUSE_4FT_R + shooter.radius * 0.5) {
      return makeNotice(
        `THE RIVER PULLED IT ${pullMeters.toFixed(1)}m — INTO THE FOUR-FOOT!`,
        'Channel current bent the line deep into scoring territory',
        'river',
        4.2,
      );
    }
    if (shooter.riverTeam && shooter.riverTeam !== shooter.team) {
      return makeNotice(
        `RIVAL RIVER PULLED IT ${pullMeters.toFixed(1)}m!`,
        'Caught in the opponent meltwater channel — watch the cross-current',
        'warn',
        4.2,
      );
    }
    return makeNotice(
      `MELTWATER PULLED IT ${pullMeters.toFixed(1)}m!`,
      'Carved river channels persist all end for both teams',
      'river',
      4.2,
    );
  }

  if (summary?.carvedNewRiver) {
    return makeNotice(
      'MELTWATER RIVER CARVED — STEERS LATER STONES!',
      'Low-friction channel stays active all end (both teams can ride it)',
      'river',
      4.2,
    );
  }

  return null;
}

function describeHammerNotice(match, currentNotice) {
  const finalEnd = match.endNumber >= match.totalEnds;
  const tied = match.scores[TEAMS.PLAYER] === match.scores[TEAMS.RIVAL];
  if (finalEnd && tied) {
    const holder = match.hammerTeam === TEAMS.PLAYER ? 'YOUR' : 'RIVAL';
    return makeNotice(
      `END ${match.endNumber} TIED — RIDE THE RIVER WITH HAMMER!`,
      `${holder} FINAL STONE FOR THE MATCH`,
      'hammer',
      4.2,
    );
  }
  if (currentNotice) return currentNotice;
  const teamLabel = match.hammerTeam === TEAMS.PLAYER ? 'Scarlet' : 'Gold';
  return makeNotice(
    `HAMMER STONE — LAST ROCK OF END ${match.endNumber}`,
    `${teamLabel} holds final shot advantage`,
    'hammer',
    4.2,
  );
}

/** Resolve rules, river finalization, and turn/end advancement after stones stop. */
export function finalizeThrow(match, shooterStone, collisionSummary = null) {
  const events = [];
  if (shooterStone) {
    finalizeActiveRiverCarve(match.riverChannels, shooterStone.id);
  }

  let notice = checkHogViolation(shooterStone, events);
  const fgzNotice = checkFgzViolation(match, shooterStone, events);
  if (fgzNotice) notice = fgzNotice;

  if (shooterStone) shooterStone.isShooter = false;
  match.throwsCompleted += 1;
  updateStoneZoneFlags(match.stones);
  decayBrushFoam(match);

  if (!notice) {
    notice = describeThrowOutcome(shooterStone, collisionSummary);
  }

  if (match.throwsCompleted >= RULES_CONFIG.THROWS_PER_END) {
    const endResult = concludeEnd(match);
    return { endFinished: true, endResult, events };
  }

  match.currentTeam = otherTeam(match.currentTeam);
  if (match.throwsCompleted === RULES_CONFIG.THROWS_PER_END - 1) {
    notice = describeHammerNotice(match, notice);
  }
  if (notice) match.banner = notice;
  match.phase = 'aiming';
  return { endFinished: false, endResult: null, events };
}

function describeMatchOutcome(match) {
  const playerPts = match.scores[TEAMS.PLAYER];
  const rivalPts = match.scores[TEAMS.RIVAL];

  if (playerPts > rivalPts) {
    match.matchWinner = TEAMS.PLAYER;
    return makeNotice(
      `MATCH VICTORY ${playerPts}–${rivalPts} — RINK CONQUERED!`,
      `Defeated ${match.rink.skip.name} at ${match.rink.name}`,
      'victory',
      99,
    );
  }
  if (rivalPts > playerPts) {
    match.matchWinner = TEAMS.RIVAL;
    return makeNotice(
      `MATCH FINAL ${playerPts}–${rivalPts} — RIVAL TAKES THE SHEET`,
      `${match.rink.skip.name} mastered the currents — press R for a rematch`,
      'warn',
      99,
    );
  }
  match.matchWinner = 'draw';
  return makeNotice(
    `EXTRA END TIED ${playerPts}–${rivalPts} — HONORS EVEN`,
    'Press R to replay the rink or L to pick your next sheet',
    'hammer',
    99,
  );
}

function describeEndOutcome(match, summary) {
  const hammerText = match.hammerTeam === TEAMS.PLAYER ? 'HAMMER TO YOU' : 'HAMMER TO RIVAL';
  const tally = `${match.scores[TEAMS.PLAYER]}–${match.scores[TEAMS.RIVAL]}`;

  if (summary.winner === TEAMS.PLAYER) {
    const sub = summary.wasSteal
      ? `Steal without hammer! Score now ${tally}`
      : `Scarlet takes ${summary.scarlet} · Score now ${tally}`;
    return makeNotice(
      `END ${match.endNumber} SCORED: +${summary.scarlet} SCARLET — ${hammerText}`,
      sub,
      'victory',
      99,
    );
  }

  if (summary.winner === TEAMS.RIVAL) {
    const sub = summary.wasSteal
      ? `Rival stole ${summary.gold}! You earn hammer next end`
      : `Gold scores ${summary.gold} · You hold hammer in End ${match.endNumber + 1}`;
    return makeNotice(
      `END ${match.endNumber}: RIVAL +${summary.gold} — ${hammerText}`,
      sub,
      'warn',
      99,
    );
  }

  return makeNotice(
    `END ${match.endNumber} BLANKED (0–0) — ${hammerText}`,
    'No stones in the house · Hammer stays with current holder',
    'hammer',
    99,
  );
}

/** Tally the finished end, rotate hammer, and decide end_scored vs match_over. */
export function concludeEnd(match) {
  updateStoneZoneFlags(match.stones);
  const house = scoreHouse(match.stones);

  const scarlet = house.winner === TEAMS.PLAYER ? house.points : 0;
  const gold = house.winner === TEAMS.RIVAL ? house.points : 0;
  match.scores[TEAMS.PLAYER] += scarlet;
  match.scores[TEAMS.RIVAL] += gold;

  const hammerNext = house.winner ? otherTeam(house.winner) : match.hammerTeam;
  const summary = {
    endNumber: match.endNumber,
    scarlet,
    gold,
    winner: house.winner,
    points: house.points,
    hammerNext,
    ranked: house.ranked,
    scoringStones: house.scoringStones,
    wasSteal: house.winner !== null && house.winner !== match.hammerTeam,
  };

  match.endScores.push(summary);
  match.lastEndResult = summary;
  match.hammerTeam = hammerNext;

  const finishedRegulation = match.endNumber >= match.totalEnds;
  const tied = match.scores[TEAMS.PLAYER] === match.scores[TEAMS.RIVAL];
  const canPlayExtra = finishedRegulation && tied
    && match.endNumber < RULES_CONFIG.ENDS_PER_MATCH + RULES_CONFIG.MAX_EXTRA_ENDS;

  if (finishedRegulation && !canPlayExtra) {
    match.phase = 'match_over';
    match.banner = describeMatchOutcome(match);
  } else {
    match.phase = 'end_scored';
    if (canPlayExtra) match.isExtraEnd = true;
    match.banner = describeEndOutcome(match, summary);
  }

  return summary;
}

/** Reset stones, fade meltwater channels, and advance into the next end. */
export function startNextEnd(match) {
  if (match.phase === 'match_over') return false;

  match.endNumber += 1;
  if (match.endNumber > match.totalEnds) {
    match.totalEnds = match.endNumber;
    match.isExtraEnd = true;
  }

  const endIdx = Math.min(RULES_CONFIG.ENDS_PER_MATCH, match.endNumber);
  match.endProfile = getEndProfile(match.rinkIndex, endIdx);
  match.iceParams = getEffectiveIceParams(match.rink, match.endProfile);

  match.throwsCompleted = 0;
  match.stonesRemaining[TEAMS.PLAYER] = RULES_CONFIG.STONES_PER_TEAM;
  match.stonesRemaining[TEAMS.RIVAL] = RULES_CONFIG.STONES_PER_TEAM;
  match.currentTeam = otherTeam(match.hammerTeam);
  match.stones = [];
  match.riverChannels = fadeRiverBetweenEnds(match.riverChannels);
  match.brushTrails = [];
  match.fgzSnapshot = null;
  match.lastEndResult = null;
  match.phase = 'aiming';

  const count = match.riverChannels.length;
  const iceNote = count > 0
    ? ` · ${count} faded channel${count > 1 ? 's' : ''} refreezing`
    : ' · Fresh pebbled ice';
  const heading = match.isExtraEnd
    ? 'EXTRA END'
    : `END ${match.endNumber} OF ${RULES_CONFIG.ENDS_PER_MATCH}`;
  const hammerNote = match.hammerTeam === TEAMS.PLAYER
    ? 'YOU HOLD HAMMER'
    : 'RIVAL HOLDS HAMMER';

  match.banner = makeNotice(
    `${heading} — ${hammerNote}`,
    `${match.endProfile.title}${iceNote}`,
    match.isExtraEnd ? 'hammer' : 'river',
    3.8,
  );
  return true;
}
