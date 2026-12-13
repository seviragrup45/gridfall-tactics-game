// Gridfall Tactics — controller: input, animation clock, enemy phase
// sequencing, stage progression, and the deterministic ?shot= states
// used for screenshots (built from the same functions as real play).
import { COLS, ROWS, TYPES, STAGES } from './config.js';
import {
  createGame, reachable, rangeTiles, targetsFrom, forecast, healAmount,
  applyMove, applyAttack, applyHeal, startPhase, planUnit, executePlan,
  living, unitAt, allActed, updateOver, starsFor, key,
} from './world.js';
import { draw, W, H, tileAtPx, tileCenter, buttonRects } from './render.js';
import { seedFromUrl } from './random.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const seed = seedFromUrl(location.search);
const shot = params.get('shot');

const view = {
  screen: 'title', game: createGame(0, seed), time: 0,
  selected: null, reach: null, hover: null, hoverUnit: null, cursor: null,
  pathPreview: null, rangeTilesShown: null, targets: [], pending: null,
  positions: new Map(), floaters: [], flashes: [], dying: [],
  message: '', help: false, hoverButton: null,
  progress: loadProgress(), canWait: false, canUndo: false, allActed: false,
};
let undoSnapshot = null;   // {unit, x, y} before the selected unit moved
let movedThisSelect = false;
let animating = false;
let enemyQueue = [];
let lastFrame = performance.now();

function loadProgress() {
  try {
    const raw = localStorage.getItem('gridfall-progress');
    if (raw) { const p = JSON.parse(raw); if (p && p.stars) return p; }
  } catch { /* private mode: progress simply does not persist */ }
  return { unlocked: 0, stars: [0, 0, 0] };
}
function saveProgress() {
  try { localStorage.setItem('gridfall-progress', JSON.stringify(view.progress)); } catch { /* ignore */ }
}

function syncFlags() {
  const g = view.game;
  view.canWait = view.screen === 'battle' && g.phase === 'player' &&
    !!view.selected && !view.selected.acted && !animating;
  view.canUndo = view.canWait && !!undoSnapshot;
  view.allActed = g.phase === 'player' && allActed(g, 'player');
}

function clearSelection() {
  view.selected = null; view.reach = null; view.pathPreview = null;
  view.rangeTilesShown = null; view.targets = []; view.pending = null;
  undoSnapshot = null; movedThisSelect = false;
  syncFlags();
}

function select(unit) {
  clearSelection();
  view.selected = unit;
  view.cursor = { x: unit.x, y: unit.y };
  view.reach = reachable(view.game, unit);
  view.message = `${TYPES[unit.type].name}: click a blue tile to move, or click itself to stay.`;
  syncFlags();
}

// After the move (or staying put): show strike range and legal targets.
function enterActionMode() {
  const unit = view.selected;
  view.reach = null; view.pathPreview = null;
  view.rangeTilesShown = rangeTiles(view.game, unit, unit.x, unit.y);
  view.targets = targetsFrom(view.game, unit, unit.x, unit.y);
  view.message = view.targets.length
    ? 'Red-ringed tokens can be struck — click one for the exact forecast.'
    : 'No target in range. Wait to end this token, or Undo the move.';
  syncFlags();
}

function startStage(idx) {
  view.game = createGame(idx, seed);
  view.screen = 'battle';
  view.positions.clear(); view.floaters = []; view.flashes = []; view.dying = [];
  enemyQueue = []; animating = false;
  clearSelection();
  view.cursor = { x: view.game.units[0].x, y: view.game.units[0].y };
  view.message = `${STAGES[idx].name} — your phase. Select a teal token.`;
  syncFlags();
}

function finishIfOver() {
  const g = view.game;
  if (!updateOver(g)) return false;
  view.screen = 'over';
  clearSelection();
  if (g.over === 'victory') {
    const stars = starsFor(g);
    view.progress.stars[g.stageIdx] = Math.max(view.progress.stars[g.stageIdx], stars);
    view.progress.unlocked = Math.max(view.progress.unlocked, Math.min(2, g.stageIdx + 1));
    saveProgress();
  }
  view.message = g.over === 'victory' ? 'Victory! Choose what next.' : 'Defeat. Rework the plan and retry.';
  syncFlags();
  return true;
}

// ---------------------------------------------------------- animation
function animateMove(unit, path, done) {
  if (!path || path.length < 2) { done(); return; }
  animating = true; syncFlags();
  const pts = path.map((p) => tileCenter(p.x, p.y));
  const per = 130, start = performance.now();
  const step = (now) => {
    const elapsed = now - start;
    const seg = Math.min(pts.length - 2, Math.floor(elapsed / per));
    const frac = Math.min(1, (elapsed - seg * per) / per);
    const a = pts[seg], b = pts[seg + 1];
    view.positions.set(unit.id, { x: a.x + (b.x - a.x) * frac, y: a.y + (b.y - a.y) * frac });
    if (elapsed < per * (pts.length - 1)) requestAnimationFrame(step);
    else { view.positions.delete(unit.id); animating = false; syncFlags(); done(); }
  };
  requestAnimationFrame(step);
}

function showEvents(events) {
  for (const ev of events) {
    if (ev.kind === 'hit' || ev.kind === 'counter') {
      view.flashes.push({ x: ev.unit.x, y: ev.unit.y, life: 1 });
      view.floaters.push({ x: ev.unit.x, y: ev.unit.y, life: 1,
                           text: `-${ev.amount}`, color: '#ffd9de' });
      if (ev.killed) view.dying.push({ unit: ev.unit, life: 1 });
    } else if (ev.kind === 'heal') {
      view.floaters.push({ x: ev.unit.x, y: ev.unit.y, life: 1,
                           text: `+${ev.amount}`, color: '#5ee08a' });
    }
  }
}

function afterPlayerAction() {
  clearSelection();
  if (finishIfOver()) return;
  if (allActed(view.game, 'player')) {
    view.message = 'Every token has acted — press End Turn (E).';
  } else {
    view.message = 'Select the next teal token (Tab cycles).';
  }
  syncFlags();
}

// ---------------------------------------------------------- enemy phase
function endTurn() {
  const g = view.game;
  if (g.phase !== 'player' || animating || view.screen !== 'battle') return;
  clearSelection();
  showEvents(startPhase(g, 'enemy'));
  enemyQueue = living(g, 'enemy').slice();
  view.message = 'Crimson phase — the planner is weighing every tile…';
  syncFlags();
  setTimeout(enemyStep, 550);
}

function enemyStep() {
  const g = view.game;
  if (finishIfOver()) return;
  const unit = enemyQueue.find((u) => u.hp > 0 && !u.acted);
  if (!unit) {
    showEvents(startPhase(g, 'player'));
    view.message = `Round ${g.round} — your phase.`;
    if (!finishIfOver()) syncFlags();
    return;
  }
  const plan = planUnit(g, unit);
  const fromPath = plan.node.path;
  const events = executePlan(g, unit, plan);
  view.selected = unit;
  animateMove(unit, fromPath, () => {
    showEvents(events.filter((e) => e.kind !== 'move'));
    view.selected = null;
    setTimeout(enemyStep, 620);
  });
}

// ---------------------------------------------------------- actions
function confirmPending() {
  const p = view.pending;
  if (!p) return;
  const events = p.kind === 'heal'
    ? applyHeal(view.game, p.attacker, p.target)
    : applyAttack(view.game, p.attacker, p.target);
  showEvents(events);
  view.pending = null;
  afterPlayerAction();
}

function pressButton(id) {
  const g = view.game;
  if (id.startsWith('stage')) {
    const idx = Number(id.slice(5));
    if (idx <= view.progress.unlocked) startStage(idx);
    else view.message = 'That stage is locked — win the previous one first.';
  } else if (id === 'wait' && view.canWait) {
    view.selected.acted = true;
    afterPlayerAction();
  } else if (id === 'undo' && view.canUndo) {
    const u = view.selected;
    u.x = undoSnapshot.x; u.y = undoSnapshot.y; u.movedDist = 0;
    select(u);
  } else if (id === 'end') endTurn();
  else if (id === 'confirm') confirmPending();
  else if (id === 'next') {
    startStage(g.over === 'victory' && g.stageIdx < 2 ? g.stageIdx + 1 : g.stageIdx);
  } else if (id === 'replay') startStage(g.stageIdx);
  else if (id === 'title') {
    view.screen = 'title';
    view.game = createGame(0, seed);
    clearSelection();
    view.message = 'Choose a stage.';
  }
  syncFlags();
}

function clickTile(tile) {
  const g = view.game;
  if (view.screen !== 'battle' || g.phase !== 'player' || animating) return;
  view.cursor = tile;
  const occupant = unitAt(g, tile.x, tile.y);

  if (view.pending) { // clicking the pending target again confirms
    if (occupant && occupant.id === view.pending.target.id) { confirmPending(); return; }
    view.pending = null; syncFlags(); return;
  }
  if (view.selected && view.targets.length) {
    const hit = view.targets.find((t) => t.unit.x === tile.x && t.unit.y === tile.y);
    if (hit) {
      view.pending = {
        attacker: view.selected, target: hit.unit, kind: hit.kind,
        forecast: hit.kind === 'attack' ? forecast(g, view.selected, hit.unit) : null,
        heal: hit.kind === 'heal' ? healAmount(g, view.selected, hit.unit) : 0,
      };
      view.message = 'Exact forecast shown — Confirm, or click elsewhere to reconsider.';
      syncFlags(); return;
    }
  }
  if (view.selected && view.reach) {
    const node = view.reach.get(key(tile.x, tile.y));
    if (node) {
      const unit = view.selected;
      undoSnapshot = { x: unit.x, y: unit.y };
      const ev = applyMove(g, unit, node);
      movedThisSelect = node.path.length > 1;
      animateMove(unit, ev.path, enterActionMode);
      return;
    }
  }
  if (occupant && occupant.side === 'player' && !occupant.acted) select(occupant);
  else if (occupant) { view.hoverUnit = occupant; clearSelection(); }
  else clearSelection();
}

// ---------------------------------------------------------- input
function toLogical(ev) {
  const rect = canvas.getBoundingClientRect();
  const scale = Math.min(rect.width / W, rect.height / H);
  const ox = (rect.width - W * scale) / 2, oy = (rect.height - H * scale) / 2;
  return { x: (ev.clientX - rect.left - ox) / scale, y: (ev.clientY - rect.top - oy) / scale };
}

canvas.addEventListener('pointermove', (ev) => {
  const p = toLogical(ev);
  const tile = tileAtPx(p.x, p.y);
  view.hover = tile;
  view.hoverUnit = tile ? unitAt(view.game, tile.x, tile.y) : null;
  if (tile && view.selected && view.reach) {
    const node = view.reach.get(key(tile.x, tile.y));
    view.pathPreview = node ? node.path : null;
  } else view.pathPreview = null;
  const btn = buttonRects(view).find((r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h);
  view.hoverButton = btn ? btn.id : null;
  canvas.style.cursor = btn || tile ? 'pointer' : 'default';
});

canvas.addEventListener('pointerdown', (ev) => {
  const p = toLogical(ev);
  const btn = buttonRects(view).find((r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h);
  if (btn) { pressButton(btn.id); return; }
  const tile = tileAtPx(p.x, p.y);
  if (tile) clickTile(tile);
});

function cycleUnit() {
  const ready = living(view.game, 'player').filter((u) => !u.acted);
  if (!ready.length) return;
  const idx = view.selected ? ready.findIndex((u) => u.id === view.selected.id) : -1;
  select(ready[(idx + 1) % ready.length]);
}

addEventListener('keydown', (ev) => {
  const k = ev.key.toLowerCase();
  if (k === 'h') { view.help = !view.help; return; }
  if (view.help && (k === 'escape')) { view.help = false; return; }
  if (view.screen === 'title') {
    if (['1', '2', '3'].includes(k)) pressButton(`stage${Number(k) - 1}`);
    if (k === 'enter' || k === ' ') pressButton('stage0');
    return;
  }
  if (view.screen === 'over') {
    if (k === 'enter' || k === ' ') pressButton('next');
    if (k === 'escape') pressButton('title');
    return;
  }
  const cur = view.cursor || { x: 0, y: 0 };
  const moves = { arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0],
                  arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1] };
  if (moves[k]) {
    ev.preventDefault();
    view.cursor = {
      x: Math.max(0, Math.min(COLS - 1, cur.x + moves[k][0])),
      y: Math.max(0, Math.min(ROWS - 1, cur.y + moves[k][1])),
    };
    view.hover = view.cursor;
    view.hoverUnit = unitAt(view.game, view.cursor.x, view.cursor.y);
    if (view.selected && view.reach) {
      const node = view.reach.get(key(view.cursor.x, view.cursor.y));
      view.pathPreview = node ? node.path : null;
    }
  } else if (k === 'enter' || k === ' ') { ev.preventDefault(); clickTile(view.cursor); }
  else if (k === 'escape') { view.pending = null; clearSelection(); }
  else if (k === 'e') endTurn();
  else if (k === 'u') pressButton('undo');
  else if (k === 'tab') { ev.preventDefault(); cycleUnit(); }
});

// ---------------------------------------------------------- shot states
// Deterministic scenes for screenshots, assembled with the real rules:
// units are placed, selected, moved and forecast exactly as in play.
function setupShot(name) {
  view.progress = { unlocked: 2, stars: [3, 2, 0] };
  if (name === 'start') {
    view.screen = 'title';
    view.game = createGame(0, seed);
    view.message = 'Three stages · exact forecasts · terrain wins battles.';
  } else if (name === 'play') {
    startStage(0);
    const lancer = view.game.units.find((u) => u.type === 'lancer');
    select(lancer);
    const node = view.reach.get(key(3, 6));
    view.hover = { x: 3, y: 6 };
    view.cursor = { x: 3, y: 6 };
    view.pathPreview = node ? node.path : null;
    view.message = 'Lancer selected — blue tiles are its move, dotted line previews the path.';
  } else if (name === 'attack') {
    startStage(0);
    const g = view.game;
    const archer = g.units.find((u) => u.type === 'archer');
    const brute = g.units.find((u) => u.type === 'brute');
    archer.x = 7; archer.y = 2; // brute at (9,3) is exactly 3 tiles away
    brute.x = 9; brute.y = 3; brute.hp = 21;
    const van = g.units.find((u) => u.type === 'vanguard');
    van.x = 5; van.y = 3; van.hp = 27;
    select(archer);
    enterActionMode();
    const hit = view.targets.find((t) => t.unit.id === brute.id);
    if (hit) {
      view.pending = { attacker: archer, target: brute, kind: 'attack',
                       forecast: forecast(g, archer, brute), heal: 0 };
    }
    view.cursor = { x: brute.x, y: brute.y };
    view.message = 'Exact forecast: damage and counterattack, no dice.';
  } else if (name === 'end') {
    startStage(0);
    const g = view.game;
    for (const u of living(g, 'enemy')) u.hp = 0;
    g.units.find((u) => u.type === 'lancer').hp = 19;
    g.round = 5;
    g.stats = { dealt: 148, taken: 57, lost: 0, felled: 5, healed: 20 };
    g.over = 'victory';
    view.screen = 'over';
    clearSelection();
    view.message = 'Victory — the ford is yours.';
  }
  syncFlags();
}

// ---------------------------------------------------------- main loop
function resize() {
  const dpr = Math.min(2, devicePixelRatio || 1);
  canvas.width = Math.round(innerWidth * dpr);
  canvas.height = Math.round(innerHeight * dpr);
}
addEventListener('resize', resize);
resize();

function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  view.time = shot ? 1200 : now;
  if (!shot) {
    for (const f of view.floaters) f.life -= dt * 0.9;
    for (const f of view.flashes) f.life -= dt * 2.4;
    for (const d of view.dying) d.life -= dt * 1.1;
    view.floaters = view.floaters.filter((f) => f.life > 0);
    view.flashes = view.flashes.filter((f) => f.life > 0);
    view.dying = view.dying.filter((d) => d.life > 0);
  }
  const scale = Math.min(canvas.width / W, canvas.height / H);
  ctx.setTransform(scale, 0, 0, scale, (canvas.width - W * scale) / 2, (canvas.height - H * scale) / 2);
  draw(ctx, view);
  requestAnimationFrame(frame);
}

if (shot) setupShot(shot);
else view.message = 'Choose a stage — or press 1, 2, 3.';
syncFlags();
requestAnimationFrame(frame);
