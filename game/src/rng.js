// Deterministic seeded PRNG utilities (Mulberry32 + FNV-1a string hash).
// Pure module used across campaign generation, AI variance, frost cracks, and screenshots.

export function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function createRng(seed = 1) {
  let state = (typeof seed === 'string' ? hashString(seed) : seed >>> 0) || 1;

  function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function range(min, max) {
    return min + next() * (max - min);
  }

  function int(min, maxInclusive) {
    return Math.floor(range(min, maxInclusive + 1));
  }

  function pick(list) {
    if (!list || list.length === 0) return undefined;
    return list[Math.floor(next() * list.length)];
  }

  function chance(prob) {
    return next() < prob;
  }

  // Box-Muller approximate Gaussian with clamped tails for realistic execution error.
  function gaussian(mean = 0, stdDev = 1) {
    const u1 = Math.max(1e-7, next());
    const u2 = next();
    const z = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
    const clamped = Math.max(-2.6, Math.min(2.6, z));
    return mean + clamped * stdDev;
  }

  function fork(salt) {
    const mixed = (state ^ hashString(String(salt))) >>> 0;
    return createRng(mixed || 0x9e3779b9);
  }

  return {
    next,
    range,
    int,
    pick,
    chance,
    gaussian,
    fork,
    getState() {
      return state;
    },
  };
}
