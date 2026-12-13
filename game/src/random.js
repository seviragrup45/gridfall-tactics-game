// Deterministic seeded RNG (mulberry32). Combat itself has no dice —
// forecasts are exact — the seed only breaks AI ties and orders the
// decorative sparkle, so ?seed=N always replays the same battle.
export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return function next() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seedFromUrl(search) {
  const raw = new URLSearchParams(search || '').get('seed');
  const n = raw === null ? 1 : Number.parseInt(raw, 10);
  return Number.isFinite(n) ? n : 1;
}
