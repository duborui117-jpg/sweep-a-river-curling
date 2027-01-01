// Headless physics, river-pull, campaign & full-match verification for SWEEP A RIVER.
// Run with: node test-river.mjs

import assert from 'node:assert/strict';
import { CAMPAIGN } from './game/src/campaign.js';
import { PHYSICS_CONFIG, SHEET, TEAMS } from './game/src/config.js';
import {
  areAnyStonesMoving,
  getEffectiveIceParams,
  launchStoneFromHack,
  predictTrajectory,
  resetStoneIdCounter,
  stepPhysics,
} from './game/src/physics.js';
import { buildCurvedRiverChannel, fadeRiverBetweenEnds } from './game/src/river.js';
import { createMatchState, finalizeThrow, registerThrowLaunch, startNextEnd } from './game/src/rules.js';
import { chooseAiShot, decideAiSweep } from './game/src/ai-skip.js';
import { buildStagedShot } from './game/src/shots.js';
import { createRng } from './game/src/rng.js';

// 1. Verify 12 rinks x 8 ends x 16 stones = 1,536 deterministic river bends.
assert.equal(CAMPAIGN.stats.rinkCount, 12, 'Expected 12 rinks');
assert.equal(CAMPAIGN.stats.endCount, 96, 'Expected 96 ends');
assert.equal(CAMPAIGN.stats.riverBendCount, 1536, 'Expected 1,536 river bends');
console.log(
  `[PASS] Campaign: ${CAMPAIGN.stats.rinkCount} rinks · ${CAMPAIGN.stats.endCount} ends · ${CAMPAIGN.stats.riverBendCount} river bends`
);

// 2. River Pull Physics Proof: identical throw on dry ice vs inside a carved S-curve river.
resetStoneIdCounter(1);
const iceParams = getEffectiveIceParams(CAMPAIGN.rinks[5], CAMPAIGN.rinks[5].ends[5]);
const sCurveRiver = buildCurvedRiverChannel({
  team: TEAMS.PLAYER,
  endNumber: 1,
  strength: 1.05,
  width: 3.1,
  samples: 44,
  waypoints: [
    { x: 7.4, y: 0.4 },
    { x: 11.4, y: -1.65 },
    { x: 15.6, y: -3.10 },
    { x: 20.8, y: -1.55 },
    { x: 25.4, y: 0.85 },
    { x: 28.8, y: 0.72 },
    { x: 31.1, y: 0.02 },
  ],
});

const throwCfg = {
  existingStones: [],
  team: TEAMS.PLAYER,
  aimAngle: -0.22,
  weight: 0.42,
  turn: 1,
  iceParams,
  sweeping: false,
};

const dryResult = predictTrajectory({ ...throwCfg, riverChannels: [] });
const riverResult = predictTrajectory({ ...throwCfg, riverChannels: [sCurveRiver] });

const dxUnits = riverResult.shooter.x - dryResult.shooter.x;
const dyUnits = riverResult.shooter.y - dryResult.shooter.y;
const totalDevUnits = Math.hypot(dxUnits, dyUnits);
const latDevMeters = Math.abs(dyUnits) * SHEET.METERS_PER_UNIT;
const extraReachMeters = dxUnits * SHEET.METERS_PER_UNIT;
const totalDevMeters = totalDevUnits * SHEET.METERS_PER_UNIT;

console.log(
  `[PASS] River Pull Proof (identical throw aim=${throwCfg.aimAngle}, weight=${throwCfg.weight}, turn=+1):`
);
console.log(
  `       Dry ice stop:   (${dryResult.shooter.x.toFixed(2)}, ${dryResult.shooter.y.toFixed(2)})`
);
console.log(
  `       River stop:     (${riverResult.shooter.x.toFixed(2)}, ${riverResult.shooter.y.toFixed(2)})`
);
console.log(
  `       Lateral delta:  ${Math.abs(dyUnits).toFixed(2)} u (${latDevMeters.toFixed(2)} m) | Extra glide: +${dxUnits.toFixed(2)} u (+${extraReachMeters.toFixed(2)} m) | Total shift: ${totalDevUnits.toFixed(2)} u (${totalDevMeters.toFixed(2)} m) | Telemetry: +${riverResult.riverPullMeters.toFixed(2)} m`
);

assert.ok(Math.abs(dyUnits) > 2.0, `Expected strong lateral deviation > 2.0u, got ${Math.abs(dyUnits)}`);
assert.ok(dxUnits > 2.0, `Expected longer low-friction glide > 2.0u, got ${dxUnits}`);
assert.ok(riverResult.everEnteredRiver, 'Stone must register entering river');
assert.ok(riverResult.riverPullMeters > 1.0, `Expected telemetry > 1.0m, got ${riverResult.riverPullMeters}`);

// 3. Live Sweep Carving & Between-End Decay Proof.
const match = createMatchState(0);
const stone = launchStoneFromHack({
  team: TEAMS.PLAYER,
  throwIndex: 0,
  aimAngle: -0.08,
  weight: 0.44,
  turn: 1,
});
registerThrowLaunch(match, stone);
for (let step = 0; step < 1200; step++) {
  const sweeping = stone.inPlay && stone.x >= SHEET.NEAR_HOG_X * 0.75;
  stepPhysics(match.stones, PHYSICS_CONFIG.FIXED_DT, {
    sweeping,
    shooterId: stone.id,
    iceParams: match.iceParams,
    riverChannels: match.riverChannels,
    brushTrails: match.brushTrails,
    recordTrail: true,
    carveRiver: true,
    endNumber: 1,
  });
  if (!areAnyStonesMoving(match.stones)) break;
}
finalizeThrow(match, stone, { maxImpulse: 0, removedOppCount: 0, carvedNewRiver: true });
assert.ok(match.riverChannels.length >= 1, 'Sweeping must dynamically carve a persistent river channel');
const carvedPts = match.riverChannels[0].points.length;
const strengthEnd1 = match.riverChannels[0].strength;
assert.ok(carvedPts >= 8, `Expected multi-segment carved river, got ${carvedPts} points`);

const faded1 = fadeRiverBetweenEnds(match.riverChannels);
assert.ok(faded1.length === 1 && faded1[0].strength < strengthEnd1 && faded1[0].strength > 0.2, 'River must persist & fade gently across 1 end');
const faded2 = fadeRiverBetweenEnds(faded1);
const faded3 = fadeRiverBetweenEnds(faded2);
assert.equal(faded3.length, 0, 'River must eventually refreeze after several ends');
console.log(
  `[PASS] Live Sweep Carving: ${carvedPts} points carved, strength ${strengthEnd1.toFixed(2)} -> ${faded1[0].strength.toFixed(2)} (End+1) -> ${faded2[0]?.strength?.toFixed(2) ?? '0'} (End+2) -> refrozen`
);

// 4. Staged Shots Physics Telemetry Verification.
for (const name of ['cover', 'takeout', 'house', 'score']) {
  const st = buildStagedShot(name, name === 'cover' ? 1 : name === 'takeout' ? 2 : name === 'house' ? 3 : 4);
  assert.ok(st.match.riverChannels.length >= 1, `${name} shot must have river channels`);
  const pullInfo = st.shooter
    ? `live pull=${st.shooter.riverPullMeters.toFixed(2)}m at (${st.shooter.x.toFixed(1)}, ${st.shooter.y.toFixed(1)})`
    : st.preview
      ? `predicted pull=${st.preview.riverPullMeters.toFixed(2)}m stop=(${st.preview.shooter.x.toFixed(1)}, ${st.preview.shooter.y.toFixed(1)})`
      : `scored ${st.match.lastEndResult?.points ?? 0} pts`;
  console.log(`[PASS] Shot "${name}": banner="${st.match.banner.text}" | ${pullInfo}`);
}

// 5. Headless Full 8-End AI-vs-AI Match Verification (proves AI carves rivers & completes match cleanly).
const simMatch = createMatchState(3);
const rng = createRng(4242);
let totalThrows = 0;
let aiCarvedRivers = 0;
while (simMatch.phase !== 'match_over' && totalThrows < 200) {
  if (simMatch.phase === 'end_scored') {
    startNextEnd(simMatch);
    continue;
  }
  const plan = chooseAiShot(simMatch, rng);
  const sh = launchStoneFromHack({
    team: simMatch.currentTeam,
    throwIndex: simMatch.throwsCompleted,
    aimAngle: plan.aimAngle,
    weight: plan.weight,
    turn: plan.turn,
  });
  registerThrowLaunch(simMatch, sh);
  const beforeRivers = simMatch.riverChannels.length;
  for (let step = 0; step < 1600; step++) {
    const sw = decideAiSweep(simMatch, sh, plan);
    stepPhysics(simMatch.stones, PHYSICS_CONFIG.FIXED_DT, {
      sweeping: sw,
      shooterId: sh.id,
      iceParams: simMatch.iceParams,
      riverChannels: simMatch.riverChannels,
      recordTrail: false,
      carveRiver: true,
      endNumber: simMatch.endNumber,
    });
    if (!areAnyStonesMoving(simMatch.stones)) break;
  }
  if (simMatch.riverChannels.length > beforeRivers) aiCarvedRivers++;
  finalizeThrow(simMatch, sh, { maxImpulse: 0, removedOppCount: 0, carvedNewRiver: simMatch.riverChannels.length > beforeRivers });
  totalThrows++;
}
assert.equal(simMatch.phase, 'match_over', 'Full 8-end AI match must reach match_over');
assert.ok(aiCarvedRivers >= 4, `Expected AI to sweep and carve multiple rivers, got ${aiCarvedRivers}`);
console.log(
  `[PASS] Full Match Sim: ${simMatch.endScores.length} ends, ${totalThrows} throws, final score Scarlet ${simMatch.scores.scarlet}–${simMatch.scores.gold} Gold, AI carved ${aiCarvedRivers} rivers`
);
