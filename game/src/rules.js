// Full Curling Rules & Match State Engine ("SWEEP A RIVER"):
// 8 ends (+ extra end on tie), 8 stones per team (16/end), alternating throws,
// Hammer advantage (non-scoring team gets hammer; blank end keeps hammer),
// Hog-line removal, 5-rock Free Guard Zone (FGZ) protection & restore,
// House biting & brass-caliper scoring, and persistent meltwater river channels
// that stay vivid all end and fade slowly between ends.
// Pure logic module (no DOM).

import { RIVER_CONFIG, RULES_CONFIG, SHEET, TEAMS } from './config.js';
import { getEndProfile, getRink } from './campaign.js';
import { fadeRiverBetweenEnds, finalizeActiveRiverCarve } from './river.js';
import { getEffectiveIceParams } from './physics.js';

export function otherTeam(team) {
  return team === TEAMS.PLAYER ? TEAMS.RIVAL : TEAMS.PLAYER;
}

export function distanceToButton(stone) {
  return Math.hypot(stone.x - SHEET.TEE_X, stone.y - SHEET.CENTER_Y);
}

// Standard curling: a stone counts as in the house if any part of its base bites the 12ft ring.
export function isBitingHouse(stone) {
  if (!stone.inPlay) return false;
  return distanceToButton(stone) <= SHEET.HOUSE_12FT_R + stone.radius;
}

export function isGuardPosition(stone) {
  if (!stone.inPlay) return false;
  if (stone.x <= SHEET.FAR_HOG_X || stone.x >= SHEET.TEE_X) return false;
  return !isBitingHouse(stone);
}

// Free Guard Zone: completely past far hog line, in front of tee line, and NOT biting the house.
export function isInFreeGuardZone(stone) {
  if (!stone.inPlay) return false;
  if (stone.x - stone.radius <= SHEET.FAR_HOG_X) return false;
  if (stone.x >= SHEET.TEE_X) return false;
  return !isBitingHouse(stone);
}

export function updateStoneZoneFlags(stones) {
  for (let i = 0; i < stones.length; i++) {
    const s = stones[i];
    if (!s.inPlay) {
      s.bitingHouse = false;
      s.isGuard = false;
      continue;
    }
    s.bitingHouse = isBitingHouse(s);
    s.isGuard = isGuardPosition(s);
  }
}

// Evaluate current house standings & exact caliper rankings (12ft diameter = 6.0ft radius).
export function scoreHouse(stones) {
  const houseStones = [];
  for (let i = 0; i < stones.length; i++) {
    const s = stones[i];
    if (!s.inPlay) continue;
    const dist = distanceToButton(s);
    if (dist <= SHEET.HOUSE_12FT_R + s.radius) {
      houseStones.push({
        stone: s,
        team: s.team,
        dist,
        feet: (dist / SHEET.HOUSE_12FT_R) * 6.0,
      });
    }
  }

  houseStones.sort((a, b) => a.dist - b.dist);

  if (houseStones.length === 0) {
    return {
      winner: null,
      points: 0,
      ranked: [],
      scoringStones: [],
      closestByTeam: { [TEAMS.PLAYER]: Infinity, [TEAMS.RIVAL]: Infinity },
    };
  }

  const winner = houseStones[0].team;
  let points = 0;
  const scoringStones = [];
  for (let i = 0; i < houseStones.length; i++) {
    if (houseStones[i].team === winner) {
      points++;
      scoringStones.push(houseStones[i]);
    } else {
      break;
    }
  }

  let bestPlayer = Infinity;
  let bestRival = Infinity;
  for (let i = 0; i < houseStones.length; i++) {
    const item = houseStones[i];
    if (item.team === TEAMS.PLAYER && item.dist < bestPlayer) bestPlayer = item.dist;
    if (item.team === TEAMS.RIVAL && item.dist < bestRival) bestRival = item.dist;
  }

  return {
    winner,
    points,
    ranked: houseStones,
    scoringStones,
    closestByTeam: { [TEAMS.PLAYER]: bestPlayer, [TEAMS.RIVAL]: bestRival },
  };
}

// Create a fresh full 8-end curling match on a campaign rink.
export function createMatchState(rinkIndex = 0, options = {}) {
  const rink = getRink(rinkIndex);
  // On Rink 1 (index 0), Rival holds initial hammer so Player throws immediately on frame 1.
  const startHammer =
    options.startHammer ?? (rinkIndex % 2 === 0 ? TEAMS.RIVAL : TEAMS.PLAYER);
  const endProfile = getEndProfile(rinkIndex, 1);

  return {
    rinkIndex,
    rink,
    endNumber: 1,
    totalEnds: RULES_CONFIG.ENDS_PER_MATCH,
    isExtraEnd: false,
    endProfile,
    iceParams: getEffectiveIceParams(rink, endProfile),

    hammerTeam: startHammer,
    currentTeam: otherTeam(startHammer),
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
    phase: 'aiming', // 'aiming' | 'sliding' | 'end_scored' | 'match_over'
    lastEndResult: null,
    matchWinner: null,

    banner: {
      text: `${rink.name} · SWEEP TO CARVE YOUR RIVER`,
      subtext: `End 1 · ${startHammer === TEAMS.PLAYER ? 'You hold Hammer' : 'Rival holds Hammer'} · Hold Space while sliding to melt a steering channel`,
      tone: 'river',
      timer: 5.0,
    },
  };
}

export function captureFgzSnapshot(match) {
  if (match.throwsCompleted >= RULES_CONFIG.FGZ_PROTECTED_THROWS) {
    match.fgzSnapshot = null;
    return null;
  }
  const opponent = otherTeam(match.currentTeam);
  const protectedStones = [];
  for (let i = 0; i < match.stones.length; i++) {
    const s = match.stones[i];
    if (s.inPlay && s.team === opponent && isInFreeGuardZone(s)) {
      protectedStones.push({
        id: s.id,
        x: s.x,
        y: s.y,
        angle: s.angle,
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

export function registerThrowLaunch(match, shooterStone) {
  captureFgzSnapshot(match);
  match.stones.push(shooterStone);
  match.stonesRemaining[match.currentTeam] = Math.max(
    0,
    match.stonesRemaining[match.currentTeam] - 1
  );
  match.phase = 'sliding';
}

// Finalize a throw once all stones stop sliding:
// 1) Finalize any freshly carved meltwater channel
// 2) Enforce far hog-line rule & 5-rock Free Guard Zone
// 3) Announce dramatic river-pull / takeout consequences
// 4) Either score the end or alternate to the next thrower
export function finalizeThrow(match, shooterStone, collisionSummary = null) {
  const events = [];
  let bannerText = null;
  let bannerSub = null;
  let bannerTone = 'normal';

  if (shooterStone) {
    finalizeActiveRiverCarve(match.riverChannels, shooterStone.id);
  }

  // 1. Far hog-line enforcement.
  if (
    shooterStone &&
    shooterStone.inPlay &&
    !shooterStone.hitInPlay &&
    shooterStone.x - shooterStone.radius <= SHEET.FAR_HOG_X
  ) {
    shooterStone.inPlay = false;
    shooterStone.removedReason = 'hog_line';
    events.push({ type: 'hog_line', stoneId: shooterStone.id });
    bannerText = 'HOGGED STONE — SHORT OF FAR HOG LINE';
    bannerSub = 'Dry ice grabbed it early — add weight or sweep a meltwater river!';
    bannerTone = 'warn';
  }

  // 2. 5-rock Free Guard Zone enforcement.
  let fgzRestored = false;
  if (match.fgzSnapshot && match.fgzSnapshot.protectedStones.length > 0) {
    for (let i = 0; i < match.fgzSnapshot.protectedStones.length; i++) {
      const snap = match.fgzSnapshot.protectedStones[i];
      const stone = match.stones.find((s) => s.id === snap.id);
      if (stone && !stone.inPlay) {
        stone.inPlay = true;
        stone.x = snap.x;
        stone.y = snap.y;
        stone.vx = 0;
        stone.vy = 0;
        stone.angle = snap.angle;
        stone.removedReason = null;
        fgzRestored = true;
      }
    }
    if (fgzRestored && shooterStone) {
      shooterStone.inPlay = false;
      shooterStone.removedReason = 'fgz_violation';
      events.push({ type: 'fgz_violation' });
      bannerText = 'FREE GUARD ZONE — GUARD RESTORED!';
      bannerSub = 'First 5 stones cannot knock opponent guards out of play';
      bannerTone = 'warn';
    }
  }
  match.fgzSnapshot = null;

  if (shooterStone) {
    shooterStone.isShooter = false;
  }

  match.throwsCompleted++;
  updateStoneZoneFlags(match.stones);

  // Fade surface brush foam gently while keeping the carved blue river channel persistent all end!
  for (let i = 0; i < match.brushTrails.length; i++) {
    match.brushTrails[i].alpha *= 0.65;
  }
  match.brushTrails = match.brushTrails.filter((b) => b.alpha > 0.16);

  // 3. Consequence banners celebrating real physics events (river pull, takeouts, new channels).
  const pullM = shooterStone ? shooterStone.maxRiverPullMeters : 0;
  const distBtn = shooterStone && shooterStone.inPlay ? distanceToButton(shooterStone) : Infinity;

  if (!bannerText && collisionSummary) {
    if (collisionSummary.removedOppCount >= 2) {
      bannerText = pullM >= 0.5
        ? `RIVER DOUBLE TAKEOUT — ${pullM.toFixed(1)}m PULL!`
        : 'DOUBLE TAKEOUT — HOUSE CLEARED!';
      bannerSub = 'Two opponent stones blasted out of play in one shot';
      bannerTone = 'action';
    } else if (collisionSummary.removedOppCount >= 1) {
      bannerText = pullM >= 0.45
        ? `RIVER-FED TAKEOUT (${pullM.toFixed(1)}m PULL) — TARGET OUT!`
        : 'CLEAN TAKEOUT — RIVAL ROCK CLEARED!';
      bannerSub =
        pullM >= 0.45
          ? 'Meltwater current bent the rock straight into the strike'
          : 'Sharp granite contact opens the house';
      bannerTone = 'action';
    }
  }

  if (!bannerText && shooterStone && shooterStone.inPlay && pullM >= 0.65) {
    if (distBtn <= SHEET.BUTTON_R * 1.45) {
      bannerText = `THE RIVER PULLED IT ${pullM.toFixed(1)}m — ON THE BUTTON!`;
      bannerSub = 'Low-friction meltwater steered the stone straight to the pin';
      bannerTone = 'river';
    } else if (distBtn <= SHEET.HOUSE_4FT_R + shooterStone.radius * 0.5) {
      bannerText = `THE RIVER PULLED IT ${pullM.toFixed(1)}m — INTO THE FOUR-FOOT!`;
      bannerSub = 'Channel current bent the line deep into scoring territory';
      bannerTone = 'river';
    } else if (shooterStone.riverTeam && shooterStone.riverTeam !== shooterStone.team) {
      bannerText = `RIVAL RIVER PULLED IT ${pullM.toFixed(1)}m!`;
      bannerSub = 'Caught in the opponent meltwater channel — watch the cross-current';
      bannerTone = 'warn';
    } else {
      bannerText = `MELTWATER PULLED IT ${pullM.toFixed(1)}m!`;
      bannerSub = 'Carved river channels persist all end for both teams';
      bannerTone = 'river';
    }
  } else if (!bannerText && collisionSummary && collisionSummary.carvedNewRiver) {
    bannerText = 'MELTWATER RIVER CARVED — STEERS LATER STONES!';
    bannerSub = 'Low-friction channel stays active all end (both teams can ride it)';
    bannerTone = 'river';
  }

  // 4. Check if all 16 stones of the end have been thrown.
  if (match.throwsCompleted >= RULES_CONFIG.THROWS_PER_END) {
    const result = concludeEnd(match);
    return { endFinished: true, endResult: result, events };
  }

  // Alternate active throwing team.
  match.currentTeam = otherTeam(match.currentTeam);

  // Final hammer stone callout.
  if (match.throwsCompleted === RULES_CONFIG.THROWS_PER_END - 1) {
    const isFinalEnd = match.endNumber >= match.totalEnds;
    const tied = match.scores[TEAMS.PLAYER] === match.scores[TEAMS.RIVAL];
    if (isFinalEnd && tied) {
      bannerText = `END ${match.endNumber} TIED — RIDE THE RIVER WITH HAMMER!`;
      bannerSub = `${match.hammerTeam === TEAMS.PLAYER ? 'YOUR' : 'RIVAL'} FINAL STONE FOR THE MATCH`;
      bannerTone = 'hammer';
    } else if (!bannerText) {
      bannerText = `HAMMER STONE — LAST ROCK OF END ${match.endNumber}`;
      bannerSub = `${match.hammerTeam === TEAMS.PLAYER ? 'Scarlet' : 'Gold'} holds final shot advantage`;
      bannerTone = 'hammer';
    }
  }

  if (bannerText) {
    match.banner = {
      text: bannerText,
      subtext: bannerSub || '',
      tone: bannerTone,
      timer: 4.2,
    };
  }

  match.phase = 'aiming';

  return {
    endFinished: false,
    endResult: null,
    events,
  };
}

export function concludeEnd(match) {
  updateStoneZoneFlags(match.stones);
  const house = scoreHouse(match.stones);

  const scarletPts = house.winner === TEAMS.PLAYER ? house.points : 0;
  const goldPts = house.winner === TEAMS.RIVAL ? house.points : 0;

  match.scores[TEAMS.PLAYER] += scarletPts;
  match.scores[TEAMS.RIVAL] += goldPts;

  // Hammer transfer: scoring team loses hammer; blank end retains hammer.
  let nextHammer = match.hammerTeam;
  if (house.winner === TEAMS.PLAYER) nextHammer = TEAMS.RIVAL;
  else if (house.winner === TEAMS.RIVAL) nextHammer = TEAMS.PLAYER;

  const endRecord = {
    endNumber: match.endNumber,
    scarlet: scarletPts,
    gold: goldPts,
    winner: house.winner,
    points: house.points,
    hammerNext: nextHammer,
    ranked: house.ranked,
    scoringStones: house.scoringStones,
    wasSteal: house.winner !== null && house.winner !== match.hammerTeam,
  };

  match.endScores.push(endRecord);
  match.lastEndResult = endRecord;
  match.hammerTeam = nextHammer;

  const reachedRegulationEnd = match.endNumber >= match.totalEnds;
  const tied = match.scores[TEAMS.PLAYER] === match.scores[TEAMS.RIVAL];
  const canPlayExtraEnd =
    reachedRegulationEnd &&
    tied &&
    match.endNumber < RULES_CONFIG.ENDS_PER_MATCH + RULES_CONFIG.MAX_EXTRA_ENDS;

  if (reachedRegulationEnd && !canPlayExtraEnd) {
    match.phase = 'match_over';
    if (match.scores[TEAMS.PLAYER] > match.scores[TEAMS.RIVAL]) {
      match.matchWinner = TEAMS.PLAYER;
      match.banner = {
        text: `MATCH VICTORY ${match.scores[TEAMS.PLAYER]}–${match.scores[TEAMS.RIVAL]} — RINK CONQUERED!`,
        subtext: `Defeated ${match.rink.skip.name} at ${match.rink.name}`,
        tone: 'victory',
        timer: 99,
      };
    } else if (match.scores[TEAMS.RIVAL] > match.scores[TEAMS.PLAYER]) {
      match.matchWinner = TEAMS.RIVAL;
      match.banner = {
        text: `MATCH FINAL ${match.scores[TEAMS.PLAYER]}–${match.scores[TEAMS.RIVAL]} — RIVAL TAKES THE SHEET`,
        subtext: `${match.rink.skip.name} mastered the currents — press R for a rematch`,
        tone: 'warn',
        timer: 99,
      };
    } else {
      match.matchWinner = 'draw';
      match.banner = {
        text: `EXTRA END TIED ${match.scores[TEAMS.PLAYER]}–${match.scores[TEAMS.RIVAL]} — HONORS EVEN`,
        subtext: 'Press R to replay the rink or L to pick your next sheet',
        tone: 'hammer',
        timer: 99,
      };
    }
  } else {
    match.phase = 'end_scored';
    if (canPlayExtraEnd) {
      match.isExtraEnd = true;
    }
    const hammerLabel = nextHammer === TEAMS.PLAYER ? 'HAMMER TO YOU' : 'HAMMER TO RIVAL';
    if (house.winner === TEAMS.PLAYER) {
      match.banner = {
        text: `END ${match.endNumber} SCORED: +${scarletPts} SCARLET — ${hammerLabel}`,
        subtext: endRecord.wasSteal
          ? `Steal without hammer! Score now ${match.scores[TEAMS.PLAYER]}–${match.scores[TEAMS.RIVAL]}`
          : `Scarlet takes ${scarletPts} · Score now ${match.scores[TEAMS.PLAYER]}–${match.scores[TEAMS.RIVAL]}`,
        tone: 'victory',
        timer: 99,
      };
    } else if (house.winner === TEAMS.RIVAL) {
      match.banner = {
        text: `END ${match.endNumber}: RIVAL +${goldPts} — ${hammerLabel}`,
        subtext: endRecord.wasSteal
          ? `Rival stole ${goldPts}! You earn hammer next end`
          : `Gold scores ${goldPts} · You hold hammer in End ${match.endNumber + 1}`,
        tone: 'warn',
        timer: 99,
      };
    } else {
      match.banner = {
        text: `END ${match.endNumber} BLANKED (0–0) — ${hammerLabel}`,
        subtext: 'No stones in the house · Hammer stays with current holder',
        tone: 'hammer',
        timer: 99,
      };
    }
  }

  return endRecord;
}

export function startNextEnd(match) {
  if (match.phase === 'match_over') return false;

  match.endNumber++;
  if (match.endNumber > match.totalEnds) {
    match.totalEnds = match.endNumber;
    match.isExtraEnd = true;
  }

  const profileIdx = Math.min(RULES_CONFIG.ENDS_PER_MATCH, match.endNumber);
  match.endProfile = getEndProfile(match.rinkIndex, profileIdx);
  match.iceParams = getEffectiveIceParams(match.rink, match.endProfile);

  match.throwsCompleted = 0;
  match.stonesRemaining[TEAMS.PLAYER] = RULES_CONFIG.STONES_PER_TEAM;
  match.stonesRemaining[TEAMS.RIVAL] = RULES_CONFIG.STONES_PER_TEAM;
  match.currentTeam = otherTeam(match.hammerTeam);
  match.stones = [];
  // Rivers persist all end and fade slowly between ends!
  match.riverChannels = fadeRiverBetweenEnds(match.riverChannels);
  match.brushTrails = [];
  match.fgzSnapshot = null;
  match.lastEndResult = null;
  match.phase = 'aiming';

  const hammerTag = match.hammerTeam === TEAMS.PLAYER ? 'YOU HOLD HAMMER' : 'RIVAL HOLDS HAMMER';
  const extraPrefix = match.isExtraEnd ? 'EXTRA END' : `END ${match.endNumber} OF ${RULES_CONFIG.ENDS_PER_MATCH}`;
  const residualNote =
    match.riverChannels.length > 0
      ? ` · ${match.riverChannels.length} faded channel${match.riverChannels.length > 1 ? 's' : ''} refreezing`
      : ' · Fresh pebbled ice';
  match.banner = {
    text: `${extraPrefix} — ${hammerTag}`,
    subtext: `${match.endProfile.title}${residualNote}`,
    tone: match.isExtraEnd ? 'hammer' : 'river',
    timer: 3.8,
  };
  return true;
}
