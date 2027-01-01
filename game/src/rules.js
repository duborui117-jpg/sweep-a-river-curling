// Match rules: ends, hammer, hog line, free guard zone, scoring.
//
// A match is 8 ends (plus extra ends while tied), 8 stones per team
// per end, throws alternating. This module owns the state transitions
// around each throw — launch bookkeeping, rule enforcement once the
// stones stop, end scoring, hammer rotation — and the consequence
// banners that narrate what the physics just did. It is pure logic:
// no DOM, no rendering, and the river channels it carries between
// ends are handed to river.js for fading.
//
// Phase flow: 'aiming' → 'sliding' → 'aiming' … → 'end_scored' →
// 'aiming' (next end) or 'match_over'.

import { RULES_CONFIG, SHEET, TEAMS } from './config.js';
import { getEndProfile, getRink } from './campaign.js';
import { fadeRiverBetweenEnds, finalizeActiveRiverCarve } from './river.js';
import { getEffectiveIceParams } from './physics.js';

export function otherTeam(team) {
  return team === TEAMS.PLAYER ? TEAMS.RIVAL : TEAMS.PLAYER;
}

/** Straight-line distance from a stone's centre to the pin. */
export function distanceToButton(stone) {
  return Math.hypot(stone.x - SHEET.TEE_X, stone.y - SHEET.CENTER_Y);
}

/**
 * In the house: any part of the stone's base bites the 12-foot ring.
 * Out-of-play stones never count, wherever they came to rest.
 */
export function isBitingHouse(stone) {
  return stone.inPlay
    && distanceToButton(stone) <= SHEET.HOUSE_12FT_R + stone.radius;
}

/** Guard position: between far hog line and tee, outside the house. */
export function isGuardPosition(stone) {
  if (!stone.inPlay) return false;
  if (stone.x <= SHEET.FAR_HOG_X || stone.x >= SHEET.TEE_X) return false;
  return !isBitingHouse(stone);
}

/**
 * Free Guard Zone: fully past the far hog line (the whole stone, not
 * just its centre), in front of the tee line, and not biting the
 * house. Guards here are protected for the first five throws.
 */
export function isInFreeGuardZone(stone) {
  if (!stone.inPlay) return false;
  if (stone.x - stone.radius <= SHEET.FAR_HOG_X) return false;
  if (stone.x >= SHEET.TEE_X) return false;
  return !isBitingHouse(stone);
}

/** Refresh the cached zone flags renderers and AI read every frame. */
export function updateStoneZoneFlags(stones) {
  for (const stone of stones) {
    stone.bitingHouse = isBitingHouse(stone);
    stone.isGuard = stone.inPlay && isGuardPosition(stone);
  }
}

/**
 * Rank the house and count the score. Only the team holding shot rock
 * scores, one point per stone closer than the opponent's best.
 * Distances are also expressed in feet for the caliper readout
 * (12-foot ring = 6.0 ft radius).
 */
export function scoreHouse(stones) {
  const ranked = stones
    .filter((stone) => stone.inPlay)
    .map((stone) => ({ stone, team: stone.team, dist: distanceToButton(stone) }))
    .filter((entry) => entry.dist <= SHEET.HOUSE_12FT_R + entry.stone.radius)
    .map((entry) => ({ ...entry, feet: (entry.dist / SHEET.HOUSE_12FT_R) * 6 }))
    .sort((a, b) => a.dist - b.dist);

  const closestByTeam = {
    [TEAMS.PLAYER]: Infinity,
    [TEAMS.RIVAL]: Infinity,
  };
  for (const entry of ranked) {
    closestByTeam[entry.team] = Math.min(closestByTeam[entry.team], entry.dist);
  }

  if (ranked.length === 0) {
    return { winner: null, points: 0, ranked, scoringStones: [], closestByTeam };
  }
  const winner = ranked[0].team;
  const scoringStones = [];
  for (const entry of ranked) {
    if (entry.team !== winner) break;
    scoringStones.push(entry);
  }
  return {
    winner,
    points: scoringStones.length,
    ranked,
    scoringStones,
    closestByTeam,
  };
}

function banner(text, subtext, tone, timer) {
  return { text, subtext, tone, timer };
}

/** Fresh match on a campaign rink, ready for the first throw. */
export function createMatchState(rinkIndex = 0, options = {}) {
  const rink = getRink(rinkIndex);
  // Even rinks give the rival first hammer so the player throws first;
  // odd rinks flip it. Callers may force either via options.
  const hammerTeam = options.startHammer
    ?? (rinkIndex % 2 === 0 ? TEAMS.RIVAL : TEAMS.PLAYER);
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
    scores: { [TEAMS.PLAYER]: 0, [TEAMS.RIVAL]: 0 },
    endScores: [],

    stones: [],
    riverChannels: [],
    brushTrails: [],
    fgzSnapshot: null,
    phase: 'aiming',
    lastEndResult: null,
    matchWinner: null,

    banner: banner(
      `${rink.name} · SWEEP TO CARVE YOUR RIVER`,
      `End 1 · ${hammerTeam === TEAMS.PLAYER ? 'You hold Hammer' : 'Rival holds Hammer'}`
        + ' · Hold Space while sliding to melt a steering channel',
      'river',
      5.0,
    ),
  };
}

/**
 * Snapshot protected opponent guards before a throw, so a violation
 * can restore them exactly. No protection once the FGZ window closes.
 */
export function captureFgzSnapshot(match) {
  if (match.throwsCompleted >= RULES_CONFIG.FGZ_PROTECTED_THROWS) {
    match.fgzSnapshot = null;
    return null;
  }
  const opponent = otherTeam(match.currentTeam);
  match.fgzSnapshot = {
    throwIndex: match.throwsCompleted,
    thrower: match.currentTeam,
    protectedStones: match.stones
      .filter((s) => s.inPlay && s.team === opponent && isInFreeGuardZone(s))
      .map((s) => ({ id: s.id, x: s.x, y: s.y, angle: s.angle })),
  };
  return match.fgzSnapshot;
}

/** Bookkeeping at launch: snapshot guards, count the stone, slide. */
export function registerThrowLaunch(match, shooterStone) {
  captureFgzSnapshot(match);
  match.stones.push(shooterStone);
  const team = match.currentTeam;
  match.stonesRemaining[team] = Math.max(0, match.stonesRemaining[team] - 1);
  match.phase = 'sliding';
}

// --- throw finalization steps -------------------------------------------

/** Far hog line: a stone that never reaches it (and hit nothing) goes. */
function enforceHogLine(shooter, events) {
  if (!shooter?.inPlay || shooter.hitInPlay) return null;
  if (shooter.x - shooter.radius > SHEET.FAR_HOG_X) return null;
  shooter.inPlay = false;
  shooter.removedReason = 'hog_line';
  events.push({ type: 'hog_line', stoneId: shooter.id });
  return banner(
    'HOGGED STONE — SHORT OF FAR HOG LINE',
    'Dry ice grabbed it early — add weight or sweep a meltwater river!',
    'warn',
    4.2,
  );
}

/**
 * Five-rock rule: if a protected guard was knocked out, put every
 * displaced guard back and remove the shooter's stone instead.
 */
function enforceFreeGuardZone(match, shooter, events) {
  const snapshot = match.fgzSnapshot;
  match.fgzSnapshot = null;
  if (!snapshot?.protectedStones.length) return null;

  let restoredAny = false;
  for (const saved of snapshot.protectedStones) {
    const stone = match.stones.find((s) => s.id === saved.id);
    if (stone && !stone.inPlay) {
      Object.assign(stone, {
        inPlay: true,
        x: saved.x,
        y: saved.y,
        vx: 0,
        vy: 0,
        angle: saved.angle,
        removedReason: null,
      });
      restoredAny = true;
    }
  }
  if (!restoredAny || !shooter) return null;

  shooter.inPlay = false;
  shooter.removedReason = 'fgz_violation';
  events.push({ type: 'fgz_violation' });
  return banner(
    'FREE GUARD ZONE — GUARD RESTORED!',
    'First 5 stones cannot knock opponent guards out of play',
    'warn',
    4.2,
  );
}

/** Brush foam fades between throws; the carved river does not. */
function fadeBrushTrails(match) {
  for (const trail of match.brushTrails) trail.alpha *= 0.65;
  match.brushTrails = match.brushTrails.filter((t) => t.alpha > 0.16);
}

/**
 * Pick the celebration/warning banner for what just happened, in
 * priority order: takeouts, then big river pulls, then a fresh carve.
 * Returns null when nothing dramatic occurred.
 */
function consequenceBanner(shooter, collisionSummary) {
  const pull = shooter ? shooter.maxRiverPullMeters : 0;
  const removed = collisionSummary?.removedOppCount ?? 0;

  if (removed >= 2) {
    return banner(
      pull >= 0.5
        ? `RIVER DOUBLE TAKEOUT — ${pull.toFixed(1)}m PULL!`
        : 'DOUBLE TAKEOUT — HOUSE CLEARED!',
      'Two opponent stones blasted out of play in one shot',
      'action',
      4.2,
    );
  }
  if (removed >= 1) {
    const riverFed = pull >= 0.45;
    return banner(
      riverFed
        ? `RIVER-FED TAKEOUT (${pull.toFixed(1)}m PULL) — TARGET OUT!`
        : 'CLEAN TAKEOUT — RIVAL ROCK CLEARED!',
      riverFed
        ? 'Meltwater current bent the rock straight into the strike'
        : 'Sharp granite contact opens the house',
      'action',
      4.2,
    );
  }

  if (shooter?.inPlay && pull >= 0.65) {
    const dist = distanceToButton(shooter);
    if (dist <= SHEET.BUTTON_R * 1.45) {
      return banner(
        `THE RIVER PULLED IT ${pull.toFixed(1)}m — ON THE BUTTON!`,
        'Low-friction meltwater steered the stone straight to the pin',
        'river',
        4.2,
      );
    }
    if (dist <= SHEET.HOUSE_4FT_R + shooter.radius * 0.5) {
      return banner(
        `THE RIVER PULLED IT ${pull.toFixed(1)}m — INTO THE FOUR-FOOT!`,
        'Channel current bent the line deep into scoring territory',
        'river',
        4.2,
      );
    }
    if (shooter.riverTeam && shooter.riverTeam !== shooter.team) {
      return banner(
        `RIVAL RIVER PULLED IT ${pull.toFixed(1)}m!`,
        'Caught in the opponent meltwater channel — watch the cross-current',
        'warn',
        4.2,
      );
    }
    return banner(
      `MELTWATER PULLED IT ${pull.toFixed(1)}m!`,
      'Carved river channels persist all end for both teams',
      'river',
      4.2,
    );
  }

  if (collisionSummary?.carvedNewRiver) {
    return banner(
      'MELTWATER RIVER CARVED — STEERS LATER STONES!',
      'Low-friction channel stays active all end (both teams can ride it)',
      'river',
      4.2,
    );
  }
  return null;
}

/** Callout when the next throw is the hammer stone of the end. */
function hammerCallout(match, existing) {
  const isFinalEnd = match.endNumber >= match.totalEnds;
  const tied = match.scores[TEAMS.PLAYER] === match.scores[TEAMS.RIVAL];
  if (isFinalEnd && tied) {
    // Overrides even a takeout banner: the match is on this stone.
    return banner(
      `END ${match.endNumber} TIED — RIDE THE RIVER WITH HAMMER!`,
      `${match.hammerTeam === TEAMS.PLAYER ? 'YOUR' : 'RIVAL'} FINAL STONE FOR THE MATCH`,
      'hammer',
      4.2,
    );
  }
  if (existing) return existing;
  return banner(
    `HAMMER STONE — LAST ROCK OF END ${match.endNumber}`,
    `${match.hammerTeam === TEAMS.PLAYER ? 'Scarlet' : 'Gold'} holds final shot advantage`,
    'hammer',
    4.2,
  );
}

/**
 * Settle a throw once every stone has stopped: finish the river
 * carve, enforce hog line and FGZ, narrate, then either score the
 * end or hand over to the other team.
 */
export function finalizeThrow(match, shooterStone, collisionSummary = null) {
  const events = [];
  if (shooterStone) {
    finalizeActiveRiverCarve(match.riverChannels, shooterStone.id);
  }

  let announcement = enforceHogLine(shooterStone, events);
  announcement = enforceFreeGuardZone(match, shooterStone, events) ?? announcement;

  if (shooterStone) shooterStone.isShooter = false;
  match.throwsCompleted += 1;
  updateStoneZoneFlags(match.stones);
  fadeBrushTrails(match);

  announcement ??= consequenceBanner(shooterStone, collisionSummary);

  if (match.throwsCompleted >= RULES_CONFIG.THROWS_PER_END) {
    return { endFinished: true, endResult: concludeEnd(match), events };
  }

  match.currentTeam = otherTeam(match.currentTeam);
  if (match.throwsCompleted === RULES_CONFIG.THROWS_PER_END - 1) {
    announcement = hammerCallout(match, announcement);
  }
  if (announcement) match.banner = announcement;
  match.phase = 'aiming';
  return { endFinished: false, endResult: null, events };
}

// --- end / match conclusion ----------------------------------------------

/**
 * Score the end, rotate hammer (scoring team loses it; a blank end
 * keeps it), and decide whether the match is over, tied into an extra
 * end, or simply moving on.
 */
export function concludeEnd(match) {
  updateStoneZoneFlags(match.stones);
  const house = scoreHouse(match.stones);
  const scarletPts = house.winner === TEAMS.PLAYER ? house.points : 0;
  const goldPts = house.winner === TEAMS.RIVAL ? house.points : 0;
  match.scores[TEAMS.PLAYER] += scarletPts;
  match.scores[TEAMS.RIVAL] += goldPts;

  const hammerNext = house.winner ? otherTeam(house.winner) : match.hammerTeam;
  const record = {
    endNumber: match.endNumber,
    scarlet: scarletPts,
    gold: goldPts,
    winner: house.winner,
    points: house.points,
    hammerNext,
    ranked: house.ranked,
    scoringStones: house.scoringStones,
    wasSteal: house.winner !== null && house.winner !== match.hammerTeam,
  };
  match.endScores.push(record);
  match.lastEndResult = record;
  match.hammerTeam = hammerNext;

  const regulationDone = match.endNumber >= match.totalEnds;
  const tied = match.scores[TEAMS.PLAYER] === match.scores[TEAMS.RIVAL];
  const extraEndAvailable = regulationDone && tied
    && match.endNumber < RULES_CONFIG.ENDS_PER_MATCH + RULES_CONFIG.MAX_EXTRA_ENDS;

  if (regulationDone && !extraEndAvailable) {
    match.phase = 'match_over';
    match.banner = matchOverBanner(match);
  } else {
    match.phase = 'end_scored';
    if (extraEndAvailable) match.isExtraEnd = true;
    match.banner = endScoredBanner(match, record, scarletPts, goldPts);
  }
  return record;
}

function matchOverBanner(match) {
  const mine = match.scores[TEAMS.PLAYER];
  const theirs = match.scores[TEAMS.RIVAL];
  if (mine > theirs) {
    match.matchWinner = TEAMS.PLAYER;
    return banner(
      `MATCH VICTORY ${mine}–${theirs} — RINK CONQUERED!`,
      `Defeated ${match.rink.skip.name} at ${match.rink.name}`,
      'victory',
      99,
    );
  }
  if (theirs > mine) {
    match.matchWinner = TEAMS.RIVAL;
    return banner(
      `MATCH FINAL ${mine}–${theirs} — RIVAL TAKES THE SHEET`,
      `${match.rink.skip.name} mastered the currents — press R for a rematch`,
      'warn',
      99,
    );
  }
  match.matchWinner = 'draw';
  return banner(
    `EXTRA END TIED ${mine}–${theirs} — HONORS EVEN`,
    'Press R to replay the rink or L to pick your next sheet',
    'hammer',
    99,
  );
}

function endScoredBanner(match, record, scarletPts, goldPts) {
  const hammerLabel = match.hammerTeam === TEAMS.PLAYER
    ? 'HAMMER TO YOU'
    : 'HAMMER TO RIVAL';
  const scoreLine = `${match.scores[TEAMS.PLAYER]}–${match.scores[TEAMS.RIVAL]}`;
  if (record.winner === TEAMS.PLAYER) {
    return banner(
      `END ${match.endNumber} SCORED: +${scarletPts} SCARLET — ${hammerLabel}`,
      record.wasSteal
        ? `Steal without hammer! Score now ${scoreLine}`
        : `Scarlet takes ${scarletPts} · Score now ${scoreLine}`,
      'victory',
      99,
    );
  }
  if (record.winner === TEAMS.RIVAL) {
    return banner(
      `END ${match.endNumber}: RIVAL +${goldPts} — ${hammerLabel}`,
      record.wasSteal
        ? `Rival stole ${goldPts}! You earn hammer next end`
        : `Gold scores ${goldPts} · You hold hammer in End ${match.endNumber + 1}`,
      'warn',
      99,
    );
  }
  return banner(
    `END ${match.endNumber} BLANKED (0–0) — ${hammerLabel}`,
    'No stones in the house · Hammer stays with current holder',
    'hammer',
    99,
  );
}

/**
 * Advance to the next end: fresh stones, faded (not erased) rivers,
 * new ice profile. Returns false when the match is already over.
 */
export function startNextEnd(match) {
  if (match.phase === 'match_over') return false;

  match.endNumber += 1;
  if (match.endNumber > match.totalEnds) {
    match.totalEnds = match.endNumber;
    match.isExtraEnd = true;
  }
  // Extra ends reuse the final end's profile rather than inventing one.
  const profileIdx = Math.min(RULES_CONFIG.ENDS_PER_MATCH, match.endNumber);
  match.endProfile = getEndProfile(match.rinkIndex, profileIdx);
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

  const channels = match.riverChannels.length;
  const residual = channels > 0
    ? ` · ${channels} faded channel${channels > 1 ? 's' : ''} refreezing`
    : ' · Fresh pebbled ice';
  match.banner = banner(
    `${match.isExtraEnd ? 'EXTRA END' : `END ${match.endNumber} OF ${RULES_CONFIG.ENDS_PER_MATCH}`}`
      + ` — ${match.hammerTeam === TEAMS.PLAYER ? 'YOU HOLD HAMMER' : 'RIVAL HOLDS HAMMER'}`,
    `${match.endProfile.title}${residual}`,
    match.isExtraEnd ? 'hammer' : 'river',
    3.8,
  );
  return true;
}
