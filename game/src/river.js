// Meltwater River Law Module ("SWEEP A RIVER"):
// Sweeping melts wide, vivid blue river channels into the pebbled ice that persist all end
// (and fade slowly between ends). Stones inside a river glide with lower friction, stronger curl,
// and active centerline/current pull that steers later stones around guards toward the button.
// Pure logic module (no DOM) so headless physics tests & browser rendering share exact fields.

import { RIVER_CONFIG, SHEET } from './config.js';

let nextRiverChannelId = 1;

export function resetRiverIdCounter(start = 1) {
  nextRiverChannelId = start;
}

// Create a fresh meltwater channel container carved by a sliding stone's sweepers.
export function createRiverChannel({
  id = null,
  team,
  stoneId = null,
  endNumber = 1,
  strength = 1.0,
  width = RIVER_CONFIG.BASE_WIDTH,
  points = [],
}) {
  return {
    id: id ?? nextRiverChannelId++,
    team,
    stoneId,
    endNumber,
    strength,
    baseWidth: width,
    ageEnds: 0,
    points: points.map((p) => ({ ...p })),
    // Temporary leading meltwater tongue sculpted just ahead of active brooms.
    leadTip: null,
  };
}

// Recompute smooth unit tangents and curvature along a river channel polyline.
export function refreshChannelTangents(channel) {
  const pts = channel.points;
  const n = pts.length;
  if (n === 0) return channel;
  if (n === 1) {
    pts[0].ux = pts[0].ux ?? 1;
    pts[0].uy = pts[0].uy ?? 0;
    pts[0].bend = 0;
    return channel;
  }

  for (let i = 0; i < n; i++) {
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(n - 1, i + 1)];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy);
    if (len > 1e-5) {
      pts[i].ux = dx / len;
      pts[i].uy = dy / len;
    } else {
      pts[i].ux = 1;
      pts[i].uy = 0;
    }
  }

  for (let i = 0; i < n; i++) {
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(n - 1, i + 1)];
    pts[i].bend = prev.ux * next.uy - prev.uy * next.ux;
  }
  return channel;
}

// Carve and extend a river channel dynamically while a team's brooms sweep ahead of a stone.
// Also widens/deepens nearby existing channels if the brooms sweep through them!
export function carveRiverFromSweep(riverChannels, stone, options = {}) {
  const {
    endNumber = 1,
    meltRate = 1.0,
    bendBias = 0,
    sweepPhase = 0,
  } = options;

  const speed = Math.hypot(stone.vx, stone.vy);
  if (speed < 0.35) return null;

  const ux = stone.vx / speed;
  const uy = stone.vy / speed;
  const nx = -uy;
  const ny = ux;

  // Sweepers scrub slightly ahead of the stone, angling the meltwater tongue subtly with the turn!
  const steerLat = (stone.turn * RIVER_CONFIG.SWEEP_AHEAD_BIAS + bendBias * 0.14);
  const carveX = Math.max(
    SHEET.NEAR_HOG_X * 0.72,
    Math.min(SHEET.BACK_LINE_X - 0.35, stone.x + ux * (stone.radius * 0.78))
  );
  const carveY = Math.max(
    -SHEET.HALF_WIDTH + 0.9,
    Math.min(SHEET.HALF_WIDTH - 0.9, stone.y + uy * (stone.radius * 0.78) + ny * steerLat * 0.22)
  );

  let channel = riverChannels.find((c) => c.stoneId === stone.id && c.ageEnds === 0);
  const targetWidth = Math.min(
    RIVER_CONFIG.MAX_WIDTH,
    RIVER_CONFIG.BASE_WIDTH * (0.94 + meltRate * 0.12)
  );

  if (!channel) {
    channel = createRiverChannel({
      team: stone.team,
      stoneId: stone.id,
      endNumber,
      strength: Math.min(1.15, 0.92 + meltRate * 0.12),
      width: targetWidth,
      points: [
        {
          x: Math.max(SHEET.HACK_X + 1.8, carveX - ux * 1.1),
          y: Math.max(-SHEET.HALF_WIDTH + 0.9, Math.min(SHEET.HALF_WIDTH - 0.9, carveY - uy * 1.1)),
          ux,
          uy,
          width: targetWidth * 0.84,
          strength: 0.92,
          phase: sweepPhase,
        },
        {
          x: carveX,
          y: carveY,
          ux,
          uy,
          width: targetWidth,
          strength: 1.0,
          phase: sweepPhase,
        },
      ],
    });
    riverChannels.push(channel);
    if (riverChannels.length > RIVER_CONFIG.MAX_CHANNELS_PER_END) {
      riverChannels.shift();
    }
  } else {
    const last = channel.points[channel.points.length - 1];
    const dist = Math.hypot(carveX - last.x, carveY - last.y);
    if (dist >= RIVER_CONFIG.SEGMENT_SPACING) {
      channel.points.push({
        x: carveX,
        y: carveY,
        ux,
        uy,
        width: targetWidth,
        strength: 1.0,
        phase: sweepPhase,
      });
    }
  }

  // Extend a living meltwater tongue ahead of the brooms so sweeping actively pulls/extends the channel!
  const leadDist = RIVER_CONFIG.AHEAD_EXTENSION * Math.min(1.15, 0.65 + speed * 0.06);
  const tipX = Math.min(SHEET.BACK_LINE_X - 0.3, stone.x + ux * leadDist + nx * steerLat * 0.55);
  const tipY = Math.max(
    -SHEET.HALF_WIDTH + 0.9,
    Math.min(SHEET.HALF_WIDTH - 0.9, stone.y + uy * leadDist + ny * steerLat * 0.55)
  );
  channel.leadTip = {
    x: tipX,
    y: tipY,
    ux,
    uy,
    width: targetWidth * 0.82,
    strength: 0.96,
  };

  // Reshaping interaction: if sweeping near an existing channel, deepen & widen that bank slightly!
  for (let i = 0; i < riverChannels.length; i++) {
    const other = riverChannels[i];
    if (other.id === channel.id) continue;
    for (let j = 0; j < other.points.length; j++) {
      const pt = other.points[j];
      const d = Math.hypot(pt.x - carveX, pt.y - carveY);
      if (d < targetWidth * 0.95) {
        pt.width = Math.min(RIVER_CONFIG.MAX_WIDTH, (pt.width || other.baseWidth) + 0.04);
        other.strength = Math.min(1.18, other.strength + 0.012);
      }
    }
  }

  refreshChannelTangents(channel);
  return channel;
}

// Clear temporary lead tips once a throw finishes sliding (leaving the carved permanent channel).
export function finalizeActiveRiverCarve(riverChannels, stoneId = null) {
  for (let i = 0; i < riverChannels.length; i++) {
    const ch = riverChannels[i];
    if (stoneId !== null && ch.stoneId !== stoneId) continue;
    if (ch.leadTip && ch.points.length >= 2) {
      const last = ch.points[ch.points.length - 1];
      if (Math.hypot(ch.leadTip.x - last.x, ch.leadTip.y - last.y) >= 0.4) {
        ch.points.push({
          x: ch.leadTip.x,
          y: ch.leadTip.y,
          ux: ch.leadTip.ux,
          uy: ch.leadTip.uy,
          width: ch.leadTip.width,
          strength: 0.92,
          phase: 0,
        });
      }
      ch.leadTip = null;
      refreshChannelTangents(ch);
    }
  }
}

// Fade existing rivers slowly between ends (persistent all end, gradual fade across ends!).
export function fadeRiverBetweenEnds(riverChannels) {
  const next = [];
  for (let i = 0; i < riverChannels.length; i++) {
    const ch = riverChannels[i];
    const nextStrength = ch.strength * RIVER_CONFIG.BETWEEN_END_DECAY;
    if (nextStrength >= RIVER_CONFIG.MIN_ACTIVE_STRENGTH) {
      next.push({
        ...ch,
        strength: Number(nextStrength.toFixed(3)),
        ageEnds: ch.ageEnds + 1,
        leadTip: null,
        points: ch.points.map((p) => ({
          ...p,
          width: Math.max(1.5, (p.width || ch.baseWidth) * 0.90),
        })),
      });
    }
  }
  return next;
}

// Clone river channels for deterministic trajectory lookahead & AI solver evaluation.
export function cloneRiverChannels(riverChannels) {
  if (!riverChannels || riverChannels.length === 0) return [];
  return riverChannels.map((ch) => ({
    id: ch.id,
    team: ch.team,
    stoneId: ch.stoneId,
    endNumber: ch.endNumber,
    strength: ch.strength,
    baseWidth: ch.baseWidth,
    ageEnds: ch.ageEnds,
    leadTip: ch.leadTip ? { ...ch.leadTip } : null,
    points: ch.points.map((p) => ({ ...p })),
  }));
}

// Build a smooth parametric S-curve or arc river channel (used by deterministic scenario setup
// and river-physics verification tests; produces the exact same segment structure as live sweeping).
export function buildCurvedRiverChannel({
  id = null,
  team,
  stoneId = -1,
  endNumber = 1,
  strength = 1.0,
  width = 2.95,
  waypoints,
  samples = 40,
}) {
  if (!waypoints || waypoints.length < 2) {
    return createRiverChannel({ id, team, stoneId, endNumber, strength, width, points: [] });
  }

  // Catmull-Rom spline interpolation through waypoints for natural flowing river S-bends!
  const pts = [];
  const segCount = waypoints.length - 1;
  const totalSteps = Math.max(10, samples);

  for (let step = 0; step <= totalSteps; step++) {
    const u = (step / totalSteps) * segCount;
    const idx = Math.min(segCount - 1, Math.floor(u));
    const t = u - idx;

    const p0 = waypoints[Math.max(0, idx - 1)];
    const p1 = waypoints[idx];
    const p2 = waypoints[Math.min(segCount, idx + 1)];
    const p3 = waypoints[Math.min(segCount, idx + 2)];

    const t2 = t * t;
    const t3 = t2 * t;

    const x =
      0.5 *
      (2 * p1.x +
        (-p0.x + p2.x) * t +
        (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
        (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
    const y =
      0.5 *
      (2 * p1.y +
        (-p0.y + p2.y) * t +
        (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
        (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);

    // Taper width organically at headwaters and mouth while staying wide across the S-curve!
    const frac = step / totalSteps;
    const taper = 0.80 + 0.24 * Math.sin(Math.min(1, frac) * Math.PI);
    const w = width * Math.max(0.76, Math.min(1.08, taper));

    pts.push({
      x,
      y,
      ux: 1,
      uy: 0,
      width: w,
      strength: 1.0,
      phase: step * 0.6,
    });
  }

  const ch = createRiverChannel({ id, team, stoneId, endNumber, strength, width, points: pts });
  return refreshChannelTangents(ch);
}

// Sample the continuous meltwater pull field at stone position (x, y) moving with (vx, vy).
// Returns:
//   immersion (0..1): depth of meltwater contact
//   frictionMult: interpolated dry -> river friction factor
//   curlMult: interpolated dry -> river spin curl factor
//   pullAx, pullAy: lateral centerline + flow-alignment steering acceleration
//   channelTeam, channelId, flowUx, flowUy, signedOffset
export function sampleRiverPullField(
  riverChannels,
  x,
  y,
  vx,
  vy,
  stoneRadius = SHEET.BASE_STONE_R,
  rinkPullScale = 1.0
) {
  if (!riverChannels || riverChannels.length === 0) {
    return {
      immersion: 0,
      frictionMult: RIVER_CONFIG.DRY_FRICTION_MULT,
      curlMult: RIVER_CONFIG.DRY_CURL_MULT,
      pullAx: 0,
      pullAy: 0,
      flowUx: 1,
      flowUy: 0,
      signedOffset: 0,
      channelTeam: null,
      channelId: null,
    };
  }

  let bestWeight = 0;
  let sumWeight = 0;
  let accImmersion = 0;
  let accUx = 0;
  let accUy = 0;
  let accPullX = 0;
  let accPullY = 0;
  let bestTeam = null;
  let bestId = null;
  let bestSignedOffset = 0;

  const speed = Math.hypot(vx, vy);
  const hx = speed > 1e-5 ? vx / speed : 1;
  const hy = speed > 1e-5 ? vy / speed : 0;

  for (let c = 0; c < riverChannels.length; c++) {
    const ch = riverChannels[c];
    if (!ch || ch.strength < RIVER_CONFIG.MIN_ACTIVE_STRENGTH || ch.points.length < 2) continue;

    // Evaluate all segments of this channel (+ live leadTip segment if sweeping) and find closest point.
    const pts = ch.leadTip ? [...ch.points, ch.leadTip] : ch.points;
    let minDistSq = Infinity;
    let closestX = 0;
    let closestY = 0;
    let segUx = 1;
    let segUy = 0;
    let segWidth = ch.baseWidth;

    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const abx = b.x - a.x;
      const aby = b.y - a.y;
      const abLenSq = abx * abx + aby * aby;
      if (abLenSq < 1e-6) continue;

      let t = ((x - a.x) * abx + (y - a.y) * aby) / abLenSq;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;

      const px = a.x + abx * t;
      const py = a.y + aby * t;
      const dx = x - px;
      const dy = y - py;
      const dSq = dx * dx + dy * dy;
      if (dSq < minDistSq) {
        minDistSq = dSq;
        closestX = px;
        closestY = py;
        const len = Math.sqrt(abLenSq);
        segUx = abx / len;
        segUy = aby / len;
        segWidth = (a.width || ch.baseWidth) * (1 - t) + (b.width || ch.baseWidth) * t;
      }
    }

    const halfW = segWidth * 0.5;
    const captureR = halfW + stoneRadius * 0.62;
    if (minDistSq >= captureR * captureR) continue;

    const dist = Math.sqrt(minDistSq);
    const uNorm = Math.min(1, dist / captureR);
    // Smooth cosine profile: strong & flat across channel trough, gentle feathering at icy banks.
    const profile = 0.5 * (1 + Math.cos(Math.PI * uNorm));
    const immersion = Math.min(1, profile * Math.min(1.15, ch.strength));
    if (immersion <= 0.01) continue;

    // Right-hand normal to river segment direction (segUx, segUy).
    const rnx = -segUy;
    const rny = segUx;
    const signedOffset = (x - closestX) * rnx + (y - closestY) * rny;

    // 1) Trough centering pull: gently pulls stones from river banks into the fast centerline.
    const bankSlope = Math.max(-1.05, Math.min(1.05, signedOffset / Math.max(0.5, halfW)));
    const centerMag = -RIVER_CONFIG.CENTER_PULL_ACCEL * immersion * rinkPullScale * bankSlope;
    // Lateral velocity relative to channel normal is softly damped so stone tracks the groove cleanly.
    const vPerp = vx * rnx + vy * rny;
    const dampMag = -vPerp * RIVER_CONFIG.BANK_DAMPING * immersion;

    let ax = rnx * (centerMag + dampMag);
    let ay = rny * (centerMag + dampMag);

    // 2) Flow alignment / bend steering: steers stone along the curving meltwater ribbon!
    const alignDot = hx * segUx + hy * segUy;
    if (speed > 0.25 && alignDot > 0.05) {
      const cross = hx * segUy - hy * segUx; // >0 means river bends to right-hand normal
      const vnx = -hy;
      const vny = hx;
      const speedFactor = Math.min(1.32, 0.42 + speed / 6.8);
      const steerMag =
        RIVER_CONFIG.FLOW_STEER_ACCEL * immersion * rinkPullScale * cross * speedFactor;
      ax += vnx * steerMag;
      ay += vny * steerMag;
    }

    const w = immersion * immersion;
    sumWeight += w;
    accImmersion = Math.max(accImmersion, immersion);
    accUx += segUx * w;
    accUy += segUy * w;
    accPullX += ax * w;
    accPullY += ay * w;

    if (immersion > bestWeight) {
      bestWeight = immersion;
      bestTeam = ch.team;
      bestId = ch.id;
      bestSignedOffset = signedOffset;
    }
  }

  if (sumWeight <= 1e-6) {
    return {
      immersion: 0,
      frictionMult: RIVER_CONFIG.DRY_FRICTION_MULT,
      curlMult: RIVER_CONFIG.DRY_CURL_MULT,
      pullAx: 0,
      pullAy: 0,
      flowUx: 1,
      flowUy: 0,
      signedOffset: 0,
      channelTeam: null,
      channelId: null,
    };
  }

  const flowLen = Math.hypot(accUx, accUy) || 1;
  const effImm = Math.max(0, Math.min(1, accImmersion));

  const frictionMult =
    RIVER_CONFIG.DRY_FRICTION_MULT +
    (RIVER_CONFIG.RIVER_FRICTION_MULT - RIVER_CONFIG.DRY_FRICTION_MULT) * effImm;
  const curlMult =
    RIVER_CONFIG.DRY_CURL_MULT +
    (RIVER_CONFIG.RIVER_CURL_MULT - RIVER_CONFIG.DRY_CURL_MULT) * effImm;

  return {
    immersion: effImm,
    frictionMult,
    curlMult,
    pullAx: accPullX / sumWeight,
    pullAy: accPullY / sumWeight,
    flowUx: accUx / flowLen,
    flowUy: accUy / flowLen,
    signedOffset: bestSignedOffset,
    channelTeam: bestTeam,
    channelId: bestId,
  };
}

// Summarize carved rivers on the sheet for AI skip strategy & HUD telemetry.
export function summarizeRivers(riverChannels) {
  let activeCount = 0;
  let totalLengthUnits = 0;
  let buttonFeeder = null;

  for (let i = 0; i < riverChannels.length; i++) {
    const ch = riverChannels[i];
    if (ch.strength < RIVER_CONFIG.MIN_ACTIVE_STRENGTH || ch.points.length < 2) continue;
    activeCount++;
    for (let j = 1; j < ch.points.length; j++) {
      totalLengthUnits += Math.hypot(
        ch.points[j].x - ch.points[j - 1].x,
        ch.points[j].y - ch.points[j - 1].y
      );
    }
    const endPt = ch.points[ch.points.length - 1];
    const distToBtn = Math.hypot(endPt.x - SHEET.TEE_X, endPt.y - SHEET.CENTER_Y);
    if (distToBtn < SHEET.HOUSE_8FT_R && (!buttonFeeder || ch.strength > buttonFeeder.strength)) {
      buttonFeeder = { channel: ch, endPt, distToBtn };
    }
  }

  return {
    activeCount,
    totalLengthMeters: Number((totalLengthUnits * SHEET.METERS_PER_UNIT).toFixed(1)),
    buttonFeeder,
  };
}

// Identify usable river entry points for AI skip & decision cards.
export function findRiverCorridors(riverChannels) {
  const corridors = [];
  for (let i = 0; i < riverChannels.length; i++) {
    const ch = riverChannels[i];
    if (ch.strength < 0.35 || ch.points.length < 4) continue;
    const entry = ch.points[Math.min(3, Math.floor(ch.points.length * 0.2))];
    const mid = ch.points[Math.floor(ch.points.length * 0.55)];
    const exit = ch.points[ch.points.length - 1];
    corridors.push({
      id: ch.id,
      team: ch.team,
      strength: ch.strength,
      entryX: entry.x,
      entryY: entry.y,
      midX: mid.x,
      midY: mid.y,
      exitX: exit.x,
      exitY: exit.y,
      distToButton: Math.hypot(exit.x - SHEET.TEE_X, exit.y - SHEET.CENTER_Y),
    });
  }
  corridors.sort((a, b) => a.distToButton - b.distToButton);
  return corridors;
}
