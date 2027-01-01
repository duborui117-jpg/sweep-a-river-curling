// Deterministic PRNG utilities (FNV-1a string hashing + Mulberry32).

const FNV1A_INIT = 0x811c9dc5;
const FNV1A_PRIME = 0x01000193;
const STEP_INCREMENT = 0x6d2b79f5;
const INV_UINT32 = 1 / 0x100000000;
const GOLDEN_FALLBACK = 0x9e3779b9;
const GAUSS_CLAMP = 2.6;

/** Hash an arbitrary string to an unsigned 32-bit FNV-1a digest. */
export function hashString(input) {
  let acc = FNV1A_INIT;
  for (let idx = 0; idx < input.length; idx++) {
    acc ^= input.charCodeAt(idx);
    acc = Math.imul(acc, FNV1A_PRIME);
  }
  return acc >>> 0;
}

function normalizeSeed(seed) {
  const raw = typeof seed === 'string' ? hashString(seed) : seed >>> 0;
  return raw === 0 ? 1 : raw;
}

function stepMulberry32(current) {
  const advanced = (current + STEP_INCREMENT) >>> 0;
  let mixed = Math.imul(advanced ^ (advanced >>> 15), advanced | 1);
  mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
  const floatVal = ((mixed ^ (mixed >>> 14)) >>> 0) * INV_UINT32;
  return [advanced, floatVal];
}

/** Construct a deterministic generator from a numeric or string seed. */
export function createRng(seed = 1) {
  let state = normalizeSeed(seed);

  function next() {
    const [nextState, value] = stepMulberry32(state);
    state = nextState;
    return value;
  }

  function range(min, max) {
    return min + (max - min) * next();
  }

  function int(min, maxInclusive) {
    return Math.floor(range(min, maxInclusive + 1));
  }

  function pick(collection) {
    if (!collection || collection.length === 0) return undefined;
    return collection[Math.floor(next() * collection.length)];
  }

  function chance(prob) {
    return next() < prob;
  }

  function gaussian(mean = 0, stdDev = 1) {
    const u1 = Math.max(1e-7, next());
    const u2 = next();
    const zRaw = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    const z = zRaw < -GAUSS_CLAMP ? -GAUSS_CLAMP : zRaw > GAUSS_CLAMP ? GAUSS_CLAMP : zRaw;
    return mean + z * stdDev;
  }

  function fork(label) {
    const derived = (state ^ hashString(String(label))) >>> 0;
    return createRng(derived || GOLDEN_FALLBACK);
  }

  function getState() {
    return state;
  }

  return {
    next,
    range,
    int,
    pick,
    chance,
    gaussian,
    fork,
    getState,
  };
}
