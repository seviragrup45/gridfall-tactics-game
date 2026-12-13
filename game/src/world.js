// Gridfall Tactics — pure battle logic. No DOM, no canvas: the same
// module drives the browser game and the Node logic tests / bot matches.
import { COLS, ROWS, TERRAIN, TYPES, STAGES } from './config.js';
import { makeRng } from './random.js';

export const key = (x, y) => `${x},${y}`;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const manhattan = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);

let nextId = 1;
function spawn(spec) {
  const t = TYPES[spec.type];
  return {
    id: nextId++, type: spec.type, side: t.side, x: spec.x, y: spec.y,
    hp: t.hp, maxHp: t.hp, acted: false, movedDist: 0,
  };
}

export function createGame(stageIdx, seed = 1) {
  const stage = STAGES[stageIdx];
  nextId = 1;
  return {
    stageIdx, stage, seed, rng: makeRng(seed * 7919 + stageIdx * 104729 + 13),
    units: [...stage.player.map(spawn), ...stage.enemy.map(spawn)],
    phase: 'player', round: 1, over: null,
    stats: { dealt: 0, taken: 0, lost: 0, felled: 0, healed: 0 },
    log: [`${stage.name} — ${stage.objective}.`],
  };
}

export const alive = (u) => u.hp > 0;
export const living = (state, side) =>
  state.units.filter((u) => alive(u) && (!side || u.side === side));
export const unitAt = (state, x, y) =>
  state.units.find((u) => alive(u) && u.x === x && u.y === y) || null;
export const terrainAt = (state, x, y) => TERRAIN[state.stage.map[y][x]];
export const terrainChar = (state, x, y) => state.stage.map[y][x];
export const foeOf = (side) => (side === 'player' ? 'enemy' : 'player');

// Effective [min,max] range for a unit standing on (x,y): hills extend
// the reach of ranged units only.
export function rangeOf(state, unit, x = unit.x, y = unit.y) {
  const t = TYPES[unit.type];
  const bonus = t.range[1] > 1 ? terrainAt(state, x, y).range : 0;
  return [t.range[0], t.range[1] + bonus];
}

export function inRange(state, unit, fromX, fromY, target) {
  const [lo, hi] = rangeOf(state, unit, fromX, fromY);
  const d = manhattan(fromX, fromY, target.x, target.y);
  return d >= lo && d <= hi;
}

// Dijkstra over terrain costs. Enemies block passage entirely; allies
// may be passed through but not stopped on. Returns a Map keyed "x,y"
// of {x, y, cost, path:[{x,y}...]} including the start tile (cost 0).
export function reachable(state, unit) {
  const mov = TYPES[unit.type].mov;
  const best = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] };
  best.set(key(unit.x, unit.y), start);
  const queue = [start];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    if (best.get(key(cur.x, cur.y)).cost < cur.cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBounds(x, y)) continue;
      const terr = terrainAt(state, x, y);
      if (!terr.pass) continue;
      const occupant = unitAt(state, x, y);
      if (occupant && occupant.side !== unit.side) continue;
      const cost = cur.cost + terr.cost;
      if (cost > mov) continue;
      const prev = best.get(key(x, y));
      if (prev && prev.cost <= cost) continue;
      const node = { x, y, cost, path: [...cur.path, { x, y }] };
      best.set(key(x, y), node);
      queue.push(node);
    }
  }
  // Cannot end the move on an occupied tile (other than staying put).
  for (const [k, node] of [...best]) {
    const occupant = unitAt(state, node.x, node.y);
    if (occupant && occupant.id !== unit.id) best.delete(k);
  }
  return best;
}

// Tiles a unit could strike from a given tile (for the red range ring),
// ignoring who stands there.
export function rangeTiles(state, unit, fromX, fromY) {
  const [lo, hi] = rangeOf(state, unit, fromX, fromY);
  const tiles = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const d = manhattan(fromX, fromY, x, y);
    if (d >= lo && d <= hi) tiles.push({ x, y });
  }
  return tiles;
}

// Legal action targets from a tile: foes to attack, wounded allies to mend.
export function targetsFrom(state, unit, fromX, fromY) {
  const t = TYPES[unit.type];
  const out = [];
  for (const other of living(state)) {
    if (other.id === unit.id) continue;
    if (!inRange(state, unit, fromX, fromY, other)) continue;
    if (other.side !== unit.side) out.push({ unit: other, kind: 'attack' });
    else if (t.heal > 0 && other.hp < other.maxHp) out.push({ unit: other, kind: 'heal' });
  }
  return out;
}

function strikeDamage(state, attacker, defender, attX, attY, movedDist) {
  const t = TYPES[attacker.type];
  const charge = t.charge > 0 && movedDist >= 3 ? t.charge : 0;
  const atk = t.atk + terrainAt(state, attX, attY).atk + charge;
  const def = TYPES[defender.type].def + terrainAt(state, defender.x, defender.y).def;
  return { damage: Math.max(1, atk - def), charge };
}

// Exact combat forecast: no dice anywhere, so what the panel shows is
// precisely what applyAttack will do, counterattack included.
export function forecast(state, attacker, defender, attX = attacker.x, attY = attacker.y,
                         movedDist = attacker.movedDist) {
  const hit = strikeDamage(state, attacker, defender, attX, attY, movedDist);
  const defHpAfter = Math.max(0, defender.hp - hit.damage);
  let counter = null;
  if (defHpAfter > 0 && inRange(state, defender, defender.x, defender.y,
                                { x: attX, y: attY })) {
    const back = strikeDamage(state, defender, attacker, defender.x, defender.y, 0);
    const dmg = Math.max(1, Math.round(back.damage * 0.6));
    counter = { damage: dmg, attHpAfter: Math.max(0, attacker.hp - dmg) };
  }
  return {
    damage: hit.damage, charge: hit.charge, defHpAfter,
    kills: defHpAfter === 0, counter,
  };
}

export function healAmount(state, healer, ally) {
  return Math.min(TYPES[healer.type].heal, ally.maxHp - ally.hp);
}

// Move a unit along a reachable path; records tiles travelled for Charge.
export function applyMove(state, unit, node) {
  unit.x = node.x; unit.y = node.y;
  unit.movedDist = Math.max(0, node.path.length - 1);
  return { kind: 'move', unit, path: node.path };
}

// Resolve an attack. Returns event objects the renderer animates.
export function applyAttack(state, attacker, defender) {
  const fc = forecast(state, attacker, defender);
  const events = [];
  defender.hp = fc.defHpAfter;
  if (attacker.side === 'player') state.stats.dealt += fc.damage;
  else state.stats.taken += fc.damage;
  events.push({ kind: 'hit', unit: defender, amount: fc.damage, killed: fc.kills });
  if (fc.kills) {
    if (defender.side === 'enemy') state.stats.felled++;
    else state.stats.lost++;
    state.log.push(`${TYPES[defender.type].name} falls.`);
  } else if (fc.counter) {
    attacker.hp = fc.counter.attHpAfter;
    if (defender.side === 'player') state.stats.dealt += fc.counter.damage;
    else state.stats.taken += fc.counter.damage;
    events.push({ kind: 'counter', unit: attacker, amount: fc.counter.damage,
                  killed: attacker.hp === 0 });
    if (attacker.hp === 0) {
      if (attacker.side === 'enemy') state.stats.felled++;
      else state.stats.lost++;
      state.log.push(`${TYPES[attacker.type].name} falls to the counter.`);
    }
  }
  attacker.acted = true;
  updateOver(state);
  return events;
}

export function applyHeal(state, healer, ally) {
  const amount = healAmount(state, healer, ally);
  ally.hp += amount;
  if (healer.side === 'player') state.stats.healed += amount;
  healer.acted = true;
  return [{ kind: 'heal', unit: ally, amount, killed: false }];
}

export function updateOver(state) {
  if (state.over) return state.over;
  if (living(state, 'enemy').length === 0) state.over = 'victory';
  else if (living(state, 'player').length === 0) state.over = 'defeat';
  return state.over;
}

export const allActed = (state, side) =>
  living(state, side).every((u) => u.acted);

// Begin a side's phase: refresh actions, forts mend their occupants.
export function startPhase(state, side) {
  state.phase = side;
  const events = [];
  for (const u of living(state, side)) {
    u.acted = false; u.movedDist = 0;
    const heal = terrainAt(state, u.x, u.y).heal;
    if (heal > 0 && u.hp < u.maxHp) {
      const amount = Math.min(heal, u.maxHp - u.hp);
      u.hp += amount;
      events.push({ kind: 'heal', unit: u, amount, killed: false });
    }
  }
  if (side === 'player') state.round++;
  return events;
}

export function starsFor(state) {
  if (state.over !== 'victory') return 0;
  let stars = 1;
  if (state.stats.lost === 0) stars++;
  if (state.round <= state.stage.par) stars++;
  return stars;
}

// ---------------------------------------------------------------- AI
// The planner scores every reachable tile paired with every legal
// action (attack / heal / wait) using the exact forecast, then picks
// the best. It is used for the crimson force and, in tests, as the
// player-side bot — so both sides play by identical rules.
// Path distance (in movement cost) from every tile to the nearest foe,
// so the planner routes around water and walls instead of pressing
// against them in a straight line.
function foeDistanceField(state, foes) {
  const dist = new Map();
  const queue = [];
  for (const f of foes) { dist.set(key(f.x, f.y), 0); queue.push(f); }
  while (queue.length) {
    const cur = queue.shift();
    const d = dist.get(key(cur.x, cur.y));
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBounds(x, y) || dist.has(key(x, y))) continue;
      const terr = terrainAt(state, x, y);
      if (!terr.pass) continue;
      dist.set(key(x, y), d + terr.cost);
      queue.push({ x, y });
    }
  }
  return dist;
}

export function planUnit(state, unit) {
  const tiles = reachable(state, unit);
  const foes = living(state, foeOf(unit.side));
  const field = foeDistanceField(state, foes);
  let best = null;
  for (const node of tiles.values()) {
    const moved = Math.max(0, node.path.length - 1);
    const terr = terrainAt(state, node.x, node.y);
    const nearest = field.get(key(node.x, node.y)) ?? 24;
    // Baseline: drift toward the fight, prefer cover, dislike exposure.
    // Aggression rises with the round so a battle always ends: late in
    // the game nobody camps a fort forever.
    const urgency = Math.min(3, Math.max(0, state.round - 8) * 0.25);
    let waitScore = -nearest * (1.6 + urgency) + terr.def * 1.1 + (terr.heal > 0 ? 2 : 0);
    if (unit.hp <= unit.maxHp * 0.35 && state.round < 12) {
      waitScore += terr.def * 1.5 + nearest * 0.8;
    }
    const consider = (score, target, kind, fc) => {
      const jitter = state.rng() * 0.01;
      if (!best || score + jitter > best.score) {
        best = { node, target, kind, forecast: fc, score: score + jitter };
      }
    };
    consider(waitScore, null, 'wait', null);
    for (const { unit: target, kind } of targetsFrom(state, unit, node.x, node.y)) {
      if (kind === 'heal') {
        const amount = healAmount(state, unit, target);
        const urgency = target.hp <= target.maxHp * 0.4 ? 6 : 0;
        consider(amount * 2.2 + urgency + terr.def, target, 'heal', null);
      } else {
        const fc = forecast(state, unit, target, node.x, node.y, moved);
        let score = fc.damage * 3 + terr.def * 0.8;
        if (fc.kills) score += 40 + TYPES[target.type].atk * 2;
        if (target.hp - fc.damage <= 6) score += 8; // set up a finish
        if (fc.counter) {
          score -= fc.counter.damage * 1.8;
          if (fc.counter.attHpAfter === 0) score -= 60;
        }
        // Focus fire: prefer targets already wounded.
        score += (1 - target.hp / target.maxHp) * 10;
        // Archers keep their distance; melee wants contact next round.
        if (TYPES[unit.type].range[0] > 1) score += Math.min(nearest, 3) * 1.2;
        consider(score, target, 'attack', fc);
      }
    }
  }
  return best;
}

// Execute one planned activation (move + action) and return events.
export function executePlan(state, unit, plan) {
  const events = [applyMove(state, unit, plan.node)];
  if (plan.kind === 'attack' && plan.target && alive(plan.target)) {
    events.push(...applyAttack(state, unit, plan.target));
  } else if (plan.kind === 'heal' && plan.target && alive(plan.target)) {
    events.push(...applyHeal(state, unit, plan.target));
  } else {
    unit.acted = true;
  }
  updateOver(state);
  return events;
}
