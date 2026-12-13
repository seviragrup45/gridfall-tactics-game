// Gridfall Tactics — canvas renderer. Pure drawing: it reads a view
// model built by main.js and paints one 1280x720 frame. All art is
// geometric (terrain tiles, shape tokens, rings and bars) — no images,
// no fonts to load, no living beings, no sound.
import { COLS, ROWS, TERRAIN, TYPES, STAGES } from './config.js';
import { terrainChar, living, starsFor } from './world.js';

export const W = 1280, H = 720;
export const BX = 28, BY = 92, TILE = 72;
export const PX = 844, PW = 408;
export const tileCenter = (x, y) => ({ x: BX + x * TILE + TILE / 2, y: BY + y * TILE + TILE / 2 });
export const tileAtPx = (px, py) => {
  const x = Math.floor((px - BX) / TILE), y = Math.floor((py - BY) / TILE);
  return x >= 0 && y >= 0 && x < COLS && y < ROWS ? { x, y } : null;
};

const C = {
  bg: '#0d1521', bg2: '#12202f', panel: '#16263a', panelEdge: '#27435f',
  ink: '#eaf2fb', dim: '#9db4cc', faint: '#6d86a3',
  player: '#2fd4c4', playerDark: '#0e6e66', enemy: '#ff5468', enemyDark: '#8e2434',
  gold: '#ffc94d', blue: '#4da3ff', red: '#ff5468', green: '#5ee08a',
};
const FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function text(ctx, s, x, y, size, color, align = 'left', weight = 600) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}
function wrap(ctx, s, x, y, maxW, size, color, lh = size * 1.35) {
  ctx.font = `500 ${size}px ${FONT}`;
  const words = s.split(' ');
  let line = '', yy = y;
  for (const w of words) {
    if (ctx.measureText(line + w).width > maxW && line) {
      text(ctx, line.trim(), x, yy, size, color, 'left', 500);
      line = ''; yy += lh;
    }
    line += w + ' ';
  }
  if (line.trim()) text(ctx, line.trim(), x, yy, size, color, 'left', 500);
  return yy + lh;
}

// ------------------------------------------------------------- terrain
const TILE_FILL = {
  '.': ['#2c4a3c', '#31523f'], 'F': ['#1e3d2c', '#22452f'],
  'H': ['#6b5a38', '#75633d'], 'T': ['#4a5568', '#525f73'],
  '~': ['#1b4a6e', '#1f527a'], '#': ['#3a3f4a', '#414653'],
};
function drawTerrain(ctx, game, t) {
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const ch = terrainChar(game, x, y);
    const px = BX + x * TILE, py = BY + y * TILE;
    ctx.fillStyle = TILE_FILL[ch][(x + y) % 2];
    ctx.fillRect(px, py, TILE, TILE);
    ctx.strokeStyle = 'rgba(6,12,20,0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
    const cx = px + TILE / 2, cy = py + TILE / 2;
    if (ch === 'F') { // pine triangles
      for (const [ox, oy, s] of [[-16, 8, 15], [14, 10, 17], [0, -12, 19]]) {
        ctx.fillStyle = '#2e7d4f';
        ctx.beginPath();
        ctx.moveTo(cx + ox, cy + oy - s);
        ctx.lineTo(cx + ox - s * 0.62, cy + oy + s * 0.7);
        ctx.lineTo(cx + ox + s * 0.62, cy + oy + s * 0.7);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#5a4230';
        ctx.fillRect(cx + ox - 2, cy + oy + s * 0.7, 4, 6);
      }
    } else if (ch === 'H') { // hill chevrons
      ctx.strokeStyle = 'rgba(255,226,160,0.75)';
      ctx.lineWidth = 4; ctx.lineCap = 'round';
      for (const oy of [-8, 8]) {
        ctx.beginPath();
        ctx.moveTo(cx - 20, cy + oy + 8);
        ctx.lineTo(cx, cy + oy - 8);
        ctx.lineTo(cx + 20, cy + oy + 8);
        ctx.stroke();
      }
    } else if (ch === 'T') { // fort battlements
      ctx.fillStyle = '#66758c';
      rr(ctx, px + 10, py + 14, TILE - 20, TILE - 28, 5); ctx.fill();
      ctx.fillStyle = '#7c8da6';
      for (let i = 0; i < 4; i++) ctx.fillRect(px + 12 + i * 14, py + 8, 9, 10);
      ctx.fillStyle = '#2c3646';
      rr(ctx, cx - 7, cy + 2, 14, 18, 6); ctx.fill();
      text(ctx, '+', cx, py + 30, 17, C.gold, 'center', 800);
    } else if (ch === '~') { // water waves
      ctx.strokeStyle = 'rgba(140,210,255,0.8)';
      ctx.lineWidth = 3; ctx.lineCap = 'round';
      for (const oy of [-14, 2, 18]) {
        ctx.beginPath();
        for (let i = 0; i <= 4; i++) {
          const wx = px + 12 + i * 12, wy = cy + oy + (i % 2 ? -4 : 4);
          i === 0 ? ctx.moveTo(wx, wy) : ctx.lineTo(wx, wy);
        }
        ctx.stroke();
      }
    } else if (ch === '#') { // stone wall bricks
      ctx.fillStyle = '#565d6d';
      rr(ctx, px + 6, py + 10, TILE - 12, TILE - 20, 4); ctx.fill();
      ctx.strokeStyle = 'rgba(10,14,22,0.55)';
      ctx.lineWidth = 2;
      for (const oy of [24, 40]) {
        ctx.beginPath(); ctx.moveTo(px + 8, py + oy); ctx.lineTo(px + TILE - 8, py + oy); ctx.stroke();
      }
      for (const [ox, oy] of [[26, 10], [46, 24], [26, 40]]) {
        ctx.beginPath(); ctx.moveTo(px + ox, py + oy); ctx.lineTo(px + ox, py + oy + 14); ctx.stroke();
      }
    }
  }
  // board frame + coordinate labels (A-K across, 1-8 down) so a move
  // can be named out loud, chess-style.
  ctx.strokeStyle = C.panelEdge; ctx.lineWidth = 3;
  rr(ctx, BX - 3, BY - 3, COLS * TILE + 6, ROWS * TILE + 6, 8); ctx.stroke();
  for (let x = 0; x < COLS; x++) {
    text(ctx, 'ABCDEFGHIJK'[x], BX + x * TILE + 11, BY + 12, 12,
         'rgba(234,242,251,0.55)', 'center', 800);
  }
  for (let y = 0; y < ROWS; y++) {
    text(ctx, `${y + 1}`, BX + 11, BY + y * TILE + TILE - 12, 12,
         'rgba(234,242,251,0.55)', 'center', 800);
  }
}

// ------------------------------------------------------------- tokens
function drawShape(ctx, shape, cx, cy, s, color) {
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  if (shape === 'shield') {
    ctx.beginPath();
    ctx.moveTo(cx, cy - s);
    ctx.lineTo(cx + s * 0.85, cy - s * 0.55);
    ctx.lineTo(cx + s * 0.85, cy + s * 0.25);
    ctx.quadraticCurveTo(cx + s * 0.85, cy + s * 0.85, cx, cy + s);
    ctx.quadraticCurveTo(cx - s * 0.85, cy + s * 0.85, cx - s * 0.85, cy + s * 0.25);
    ctx.lineTo(cx - s * 0.85, cy - s * 0.55);
    ctx.closePath(); ctx.fill();
  } else if (shape === 'lance') {
    ctx.lineWidth = s * 0.34; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx - s * 0.8, cy + s * 0.8); ctx.lineTo(cx + s * 0.55, cy - s * 0.55); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + s, cy - s);
    ctx.lineTo(cx + s * 0.25, cy - s * 0.72);
    ctx.lineTo(cx + s * 0.72, cy - s * 0.25);
    ctx.closePath(); ctx.fill();
  } else if (shape === 'prism') {
    ctx.beginPath();
    ctx.moveTo(cx, cy - s);
    ctx.lineTo(cx + s * 0.9, cy + s * 0.8);
    ctx.lineTo(cx - s * 0.9, cy + s * 0.8);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(10,20,34,0.85)';
    ctx.beginPath();
    ctx.moveTo(cx, cy - s * 0.35);
    ctx.lineTo(cx + s * 0.42, cy + s * 0.55);
    ctx.lineTo(cx - s * 0.42, cy + s * 0.55);
    ctx.closePath(); ctx.fill();
  } else { // cross
    const a = s * 0.38;
    ctx.beginPath();
    ctx.rect(cx - a, cy - s, a * 2, s * 2);
    ctx.rect(cx - s, cy - a, s * 2, a * 2);
    ctx.fill();
  }
}

function drawToken(ctx, unit, cx, cy, opts = {}) {
  const t = TYPES[unit.type];
  const sideColor = unit.side === 'player' ? C.player : C.enemy;
  const sideDark = unit.side === 'player' ? C.playerDark : C.enemyDark;
  const r = opts.r ?? 26;
  ctx.save();
  if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;
  // shadow + disc
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(cx, cy + r * 0.92, r * 0.85, r * 0.3, 0, 0, Math.PI * 2); ctx.fill();
  const grad = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.2, cx, cy, r);
  grad.addColorStop(0, sideColor); grad.addColorStop(1, sideDark);
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(240,248,255,0.9)'; ctx.stroke();
  drawShape(ctx, t.shape, cx, cy - 1, r * 0.52, '#f4f9ff');
  if (opts.acted) {
    ctx.fillStyle = 'rgba(8,14,24,0.55)';
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    text(ctx, '✓', cx, cy, r * 0.9, '#cfe3f5', 'center', 800);
  }
  if (opts.selected) {
    ctx.strokeStyle = C.gold; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(cx, cy, r + 6, 0, Math.PI * 2); ctx.stroke();
  }
  if (opts.targetable) {
    ctx.strokeStyle = opts.heal ? C.green : C.red; ctx.lineWidth = 4;
    ctx.setLineDash([8, 6]);
    ctx.beginPath(); ctx.arc(cx, cy, r + 7, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }
  // HP bar
  if (!opts.noHp) {
    const bw = r * 2, bx = cx - r, by = cy + r + 4;
    ctx.fillStyle = 'rgba(6,12,20,0.8)';
    rr(ctx, bx - 1, by - 1, bw + 2, 9, 4); ctx.fill();
    const frac = Math.max(0, unit.hp / unit.maxHp);
    ctx.fillStyle = frac > 0.5 ? C.green : frac > 0.25 ? C.gold : C.red;
    if (frac > 0) { rr(ctx, bx, by, bw * frac, 7, 3); ctx.fill(); }
    text(ctx, `${unit.hp}`, cx, by + 13, 13, '#ffffff', 'center', 800);
  }
  ctx.restore();
}

// ------------------------------------------------------------- overlays
function drawHighlights(ctx, view, t) {
  const { reach, rangeTilesShown, pathPreview, cursor, hover } = view;
  if (rangeTilesShown) {
    for (const tile of rangeTilesShown) {
      const px = BX + tile.x * TILE, py = BY + tile.y * TILE;
      ctx.fillStyle = 'rgba(255,84,104,0.20)';
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(255,84,104,0.55)'; ctx.lineWidth = 2;
      ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
    }
  }
  if (reach) {
    for (const node of reach.values()) {
      const px = BX + node.x * TILE, py = BY + node.y * TILE;
      const isHover = hover && hover.x === node.x && hover.y === node.y;
      ctx.fillStyle = isHover ? 'rgba(120,190,255,0.55)' : 'rgba(77,163,255,0.34)';
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(150,205,255,0.8)'; ctx.lineWidth = 2;
      ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
    }
  }
  if (pathPreview && pathPreview.length > 1) {
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.setLineDash([1, 14]);
    ctx.beginPath();
    pathPreview.forEach((p, i) => {
      const c = tileCenter(p.x, p.y);
      i === 0 ? ctx.moveTo(c.x, c.y) : ctx.lineTo(c.x, c.y);
    });
    ctx.stroke(); ctx.setLineDash([]);
    const end = tileCenter(pathPreview[pathPreview.length - 1].x, pathPreview[pathPreview.length - 1].y);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(end.x, end.y, 17, 0, Math.PI * 2); ctx.stroke();
  }
  const focus = cursor || hover;
  if (focus && view.screen === 'battle') {
    const px = BX + focus.x * TILE, py = BY + focus.y * TILE, L = 18;
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    for (const [sx, sy, dx, dy] of [[0, 0, 1, 1], [1, 0, -1, 1], [0, 1, 1, -1], [1, 1, -1, -1]]) {
      const x0 = px + sx * TILE, y0 = py + sy * TILE;
      ctx.beginPath();
      ctx.moveTo(x0 + dx * L, y0); ctx.lineTo(x0, y0); ctx.lineTo(x0, y0 + dy * L);
      ctx.stroke();
    }
  }
}

// ------------------------------------------------------------- panel
export function buttonRects(view) {
  const rects = [];
  if (view.screen === 'title') {
    STAGES.forEach((s, i) => rects.push({ id: `stage${i}`, x: PX + 18, y: 300 + i * 92, w: PW - 36, h: 80 }));
  } else if (view.screen === 'battle') {
    rects.push({ id: 'wait', x: PX + 18, y: 470, w: 112, h: 46 });
    rects.push({ id: 'undo', x: PX + 142, y: 470, w: 112, h: 46 });
    rects.push({ id: 'end', x: PX + 266, y: 470, w: 124, h: 46 });
    if (view.pending) rects.push({ id: 'confirm', x: PX + 18, y: 406, w: PW - 36, h: 50 });
  } else if (view.screen === 'over') {
    rects.push({ id: 'next', x: PX + 18, y: 430, w: PW - 36, h: 54 });
    rects.push({ id: 'replay', x: PX + 18, y: 496, w: 180, h: 48 });
    rects.push({ id: 'title', x: PX + 210, y: 496, w: 180, h: 48 });
  }
  return rects;
}

function drawButton(ctx, rect, label, opts = {}) {
  const { primary, disabled, hover } = opts;
  ctx.fillStyle = disabled ? '#22344a' : primary ? '#0e7a6e' : hover ? '#2a4a6e' : '#1d3550';
  rr(ctx, rect.x, rect.y, rect.w, rect.h, 10); ctx.fill();
  ctx.strokeStyle = primary && !disabled ? C.player : C.panelEdge; ctx.lineWidth = 2;
  rr(ctx, rect.x, rect.y, rect.w, rect.h, 10); ctx.stroke();
  text(ctx, label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 1, 19,
       disabled ? C.faint : '#ffffff', 'center', 800);
}

function drawTurnOrder(ctx, game, view) {
  text(ctx, 'TURN ORDER', PX + 18, 116, 15, C.faint, 'left', 800);
  const rows = [['player', 'Your force', C.player], ['enemy', 'Crimson', C.enemy]];
  rows.forEach(([side, label, color], ri) => {
    const y = 148 + ri * 54;
    text(ctx, label, PX + 18, y, 16, color, 'left', 800);
    living(game, side).forEach((u, i) => {
      const cx = PX + 140 + i * 37;
      drawToken(ctx, u, cx, y, {
        r: 16, noHp: true, acted: u.acted && game.phase === side,
        selected: view.selected && view.selected.id === u.id,
      });
      const bw = 30, frac = Math.max(0, u.hp / u.maxHp);
      ctx.fillStyle = 'rgba(6,12,20,0.8)'; rr(ctx, cx - 15, y + 19, bw, 5, 2); ctx.fill();
      ctx.fillStyle = frac > 0.5 ? C.green : frac > 0.25 ? C.gold : C.red;
      if (frac > 0) { rr(ctx, cx - 15, y + 19, bw * frac, 5, 2); ctx.fill(); }
    });
    const total = living(game, side).length;
    const ready = living(game, side).filter((u) => !u.acted).length;
    text(ctx, game.phase === side ? `${ready}/${total} ready` : `${total} left`,
         PX + PW - 18, y, 15, C.dim, 'right', 700);
  });
}

function drawUnitCard(ctx, unit, game, heading) {
  const t = TYPES[unit.type];
  const x = PX + 18, y = 258, w = PW - 36;
  ctx.fillStyle = '#101f31'; rr(ctx, x, y, w, 138, 12); ctx.fill();
  ctx.strokeStyle = unit.side === 'player' ? C.playerDark : C.enemyDark; ctx.lineWidth = 2;
  rr(ctx, x, y, w, 138, 12); ctx.stroke();
  drawToken(ctx, unit, x + 42, y + 46, { r: 27, noHp: true });
  text(ctx, heading || t.name, x + 84, y + 26, 23, C.ink, 'left', 800);
  text(ctx, unit.side === 'player' ? 'Your token' : 'Crimson token', x + 84, y + 50, 15,
       unit.side === 'player' ? C.player : C.enemy, 'left', 700);
  const terr = TERRAIN[terrainChar(game, unit.x, unit.y)];
  const stats = [
    [`HP ${unit.hp}/${unit.maxHp}`, `ATK ${t.atk}`, `DEF ${t.def}`],
    [`MOV ${t.mov}`, `RNG ${t.range[0]}-${t.range[1]}`, t.heal ? `HEAL ${t.heal}` : t.charge ? `CHG +${t.charge}` : '—'],
  ];
  stats.forEach((row, ri) => row.forEach((s, ci) =>
    text(ctx, s, x + 84 + ci * 96, y + 74 + ri * 23, 17, C.ink, 'left', 800)));
  wrap(ctx, `${t.blurb} On ${terr.name}: ${terr.blurb}`, x + 16, y + 118, w - 32, 13.5, C.dim, 17);
}

function drawForecast(ctx, view) {
  const { pending, game } = view;
  const fc = pending.forecast;
  const x = PX + 18, y = 258, w = PW - 36;
  ctx.fillStyle = '#101f31'; rr(ctx, x, y, w, 138, 12); ctx.fill();
  ctx.strokeStyle = C.gold; ctx.lineWidth = 2; rr(ctx, x, y, w, 138, 12); ctx.stroke();
  const att = pending.attacker, def = pending.target;
  drawToken(ctx, att, x + 62, y + 40, { r: 25, noHp: true });
  text(ctx, '➜', x + w / 2, y + 40, 30, C.gold, 'center', 800);
  drawToken(ctx, def, x + w - 62, y + 40, { r: 25, noHp: true });
  text(ctx, TYPES[att.type].name, x + 62, y + 80, 14, C.ink, 'center', 800);
  text(ctx, TYPES[def.type].name, x + w - 62, y + 80, 14, C.ink, 'center', 800);
  if (pending.kind === 'heal') {
    text(ctx, `Restores ${pending.heal} HP  (${def.hp} → ${def.hp + pending.heal})`,
         x + w / 2, y + 112, 19, C.green, 'center', 800);
  } else {
    const counter = fc.counter
      ? `Counter ${fc.counter.damage}  (${att.hp} → ${fc.counter.attHpAfter})`
      : 'No counterattack';
    text(ctx, `Damage ${fc.damage}${fc.charge ? ` (charge +${fc.charge})` : ''}  (${def.hp} → ${fc.defHpAfter})${fc.kills ? '  DEFEATS IT' : ''}`,
         x + w / 2, y + 112, 20, fc.kills ? C.gold : C.ink, 'center', 800);
    text(ctx, counter, x + w / 2, y + 80, 15, C.dim, 'center', 700);
  }
}

function drawLegend(ctx, y) {
  text(ctx, 'TERRAIN', PX + 18, y, 15, C.faint, 'left', 800);
  const items = [['F', 'Forest +2 DEF'], ['H', 'Hill +2 ATK/+1 RNG'], ['T', 'Fort +3 DEF, heal 4'],
                 ['~', 'Water impassable'], ['#', 'Wall impassable'], ['.', 'Plain']];
  items.forEach(([ch, label], i) => {
    const x = PX + 18 + (i % 2) * 196, yy = y + 26 + Math.floor(i / 2) * 30;
    ctx.fillStyle = TILE_FILL[ch][0];
    rr(ctx, x, yy - 11, 26, 22, 5); ctx.fill();
    ctx.strokeStyle = C.panelEdge; ctx.lineWidth = 1; rr(ctx, x, yy - 11, 26, 22, 5); ctx.stroke();
    text(ctx, label, x + 34, yy, 15, C.dim, 'left', 600);
  });
}

function drawTopBar(ctx, view) {
  const { game } = view;
  text(ctx, 'GRIDFALL TACTICS', 28, 34, 30, C.ink, 'left', 900);
  text(ctx, game.stage.name, 28, 64, 17, C.dim, 'left', 700);
  // phase pill + round
  const pillW = 250, pillX = 470;
  ctx.fillStyle = game.phase === 'player' ? '#0e4a44' : '#5c1a26';
  rr(ctx, pillX, 16, pillW, 40, 20); ctx.fill();
  ctx.strokeStyle = game.phase === 'player' ? C.player : C.enemy; ctx.lineWidth = 2;
  rr(ctx, pillX, 16, pillW, 40, 20); ctx.stroke();
  text(ctx, game.over ? (game.over === 'victory' ? 'VICTORY' : 'DEFEAT')
       : game.phase === 'player' ? '● YOUR PHASE' : '● CRIMSON PHASE',
       pillX + pillW / 2, 37, 19, '#ffffff', 'center', 900);
  text(ctx, `Round ${game.round}`, pillX + pillW + 22, 37, 20, C.ink, 'left', 800);
  text(ctx, game.stage.objective, PX + PW, 30, 17, C.gold, 'right', 800);
  text(ctx, `Seed ${game.seed} · H help`, PX + PW, 58, 15, C.faint, 'right', 600);
}

function drawPanelBase(ctx) {
  ctx.fillStyle = C.panel;
  rr(ctx, PX, BY - 3, PW, ROWS * TILE + 6, 14); ctx.fill();
  ctx.strokeStyle = C.panelEdge; ctx.lineWidth = 2;
  rr(ctx, PX, BY - 3, PW, ROWS * TILE + 6, 14); ctx.stroke();
}

function drawTitlePanel(ctx, view) {
  text(ctx, 'GRIDFALL', PX + PW / 2, 138, 46, C.ink, 'center', 900);
  text(ctx, 'T A C T I C S', PX + PW / 2, 176, 26, C.player, 'center', 900);
  wrap(ctx, 'Command geometric tokens across river, pine and keep. ' +
            'Every forecast is exact — out-think the crimson force.',
       PX + 34, 208, PW - 68, 16, C.dim, 22);
  text(ctx, 'CHOOSE A STAGE', PX + 18, 278, 15, C.faint, 'left', 800);
  for (const rect of buttonRects(view)) {
    const i = Number(rect.id.slice(5));
    const stage = STAGES[i];
    const locked = i > view.progress.unlocked;
    const stars = view.progress.stars[i] || 0;
    ctx.fillStyle = locked ? '#142336' : view.hoverButton === rect.id ? '#1f3d5c' : '#18304a';
    rr(ctx, rect.x, rect.y, rect.w, rect.h, 12); ctx.fill();
    ctx.strokeStyle = locked ? '#22344a' : C.panelEdge; ctx.lineWidth = 2;
    rr(ctx, rect.x, rect.y, rect.w, rect.h, 12); ctx.stroke();
    text(ctx, locked ? `🔒 ${stage.name}` : stage.name, rect.x + 18, rect.y + 26, 20,
         locked ? C.faint : C.ink, 'left', 800);
    text(ctx, `${stage.player.length} vs ${stage.enemy.length} tokens · par ${stage.par} rounds`,
         rect.x + 18, rect.y + 54, 16, C.dim, 'left', 600);
    text(ctx, '★★★'.slice(0, stars) + '☆☆☆'.slice(0, 3 - stars),
         rect.x + rect.w - 18, rect.y + 28, 24, C.gold, 'right', 800);
  }
  text(ctx, 'Click a token: blue = move, red rings = range.',
       PX + 18, 592, 15, C.dim, 'left', 600);
  text(ctx, 'Keys: arrows/WASD + Enter · E end turn · Esc cancel',
       PX + 18, 618, 15, C.dim, 'left', 600);
  drawTurnOrderMini(ctx, view);
}

function drawTurnOrderMini(ctx, view) {
  const game = view.game;
  text(ctx, 'TURN ORDER', PX + 18, 648, 14, C.faint, 'left', 800);
  const np = living(game, 'player').length;
  living(game, 'player').forEach((u, i) =>
    drawToken(ctx, u, PX + 118 + i * 27, 648, { r: 12, noHp: true }));
  text(ctx, 'then', PX + 108 + np * 27, 648, 14, C.dim, 'left', 700);
  living(game, 'enemy').forEach((u, i) =>
    drawToken(ctx, u, PX + 156 + np * 27 + i * 27, 648, { r: 12, noHp: true }));
}

function drawBattlePanel(ctx, view) {
  const { game } = view;
  drawTurnOrder(ctx, game, view);
  if (view.pending) drawForecast(ctx, view);
  else if (view.selected) drawUnitCard(ctx, view.selected, game);
  else if (view.hoverUnit) drawUnitCard(ctx, view.hoverUnit, game);
  else {
    const x = PX + 18, y = 258;
    ctx.fillStyle = '#101f31'; rr(ctx, x, y, PW - 36, 138, 12); ctx.fill();
    ctx.strokeStyle = C.panelEdge; rr(ctx, x, y, PW - 36, 138, 12); ctx.stroke();
    text(ctx, game.phase === 'player' ? 'Your move' : 'Crimson is moving…',
         x + 18, y + 30, 23, C.ink, 'left', 800);
    wrap(ctx, game.phase === 'player'
      ? 'Select a teal token. Blue tiles show where it can move; ' +
        'red rings show what it can strike. Terrain wins battles: ' +
        'forests and forts blunt every blow.'
      : 'The crimson planner weighs every tile and forecast. ' +
        'Hold cover and protect your Mender.',
      x + 18, y + 62, PW - 72, 16, C.dim, 22);
  }
  for (const rect of buttonRects(view)) {
    if (rect.id === 'confirm') {
      drawButton(ctx, rect, view.pending.kind === 'heal' ? '✚  CONFIRM MEND' : '⚔  CONFIRM ATTACK',
                 { primary: true, hover: view.hoverButton === rect.id });
    } else if (rect.id === 'wait') {
      drawButton(ctx, rect, 'Wait', { disabled: !view.canWait, hover: view.hoverButton === rect.id });
    } else if (rect.id === 'undo') {
      drawButton(ctx, rect, 'Undo move', { disabled: !view.canUndo, hover: view.hoverButton === rect.id });
    } else if (rect.id === 'end') {
      drawButton(ctx, rect, 'End Turn ⏎', { primary: view.allActed, disabled: game.phase !== 'player',
                                            hover: view.hoverButton === rect.id });
    }
  }
  drawLegend(ctx, 540);
  const log = game.log.slice(-2);
  log.forEach((line, i) => text(ctx, line, PX + 18, 652 + i * 22, 15, C.faint, 'left', 600));
}

function drawOverPanel(ctx, view) {
  const { game } = view;
  const victory = game.over === 'victory';
  text(ctx, victory ? 'VICTORY' : 'DEFEAT', PX + PW / 2, 150, 48,
       victory ? C.gold : C.enemy, 'center', 900);
  text(ctx, victory ? `${game.stage.name} is yours.` : 'The crimson force holds the field.',
       PX + PW / 2, 192, 18, C.dim, 'center', 600);
  if (victory) {
    const stars = starsFor(game);
    text(ctx, '★★★'.slice(0, stars) + '☆☆☆'.slice(0, 3 - stars),
         PX + PW / 2, 238, 44, C.gold, 'center', 900);
    text(ctx, stars === 3 ? 'Flawless and fast.' : stars === 2 ? 'A fine command.' : 'Hard won.',
         PX + PW / 2, 276, 16, C.dim, 'center', 600);
  }
  const rows = [
    ['Rounds', `${game.round} (par ${game.stage.par})`],
    ['Damage dealt', `${game.stats.dealt}`],
    ['Damage taken', `${game.stats.taken}`],
    ['Tokens felled', `${game.stats.felled}`],
    ['Tokens lost', `${game.stats.lost}`],
    ['HP mended', `${game.stats.healed}`],
  ];
  rows.forEach(([k, v], i) => {
    const y = 302 + i * 23;
    text(ctx, k, PX + 60, y, 17, C.dim, 'left', 600);
    text(ctx, v, PX + PW - 60, y, 17, C.ink, 'right', 800);
  });
  for (const rect of buttonRects(view)) {
    const label = rect.id === 'next'
      ? (victory && game.stageIdx < 2 ? 'Next Stage ➜' : victory ? 'Play Again' : 'Try Again')
      : rect.id === 'replay' ? 'Replay Stage' : 'Stage Select';
    drawButton(ctx, rect, label, { primary: rect.id === 'next', hover: view.hoverButton === rect.id });
  }
  drawLegend(ctx, 566);
}

function drawFloaters(ctx, view) {
  for (const f of view.floaters) {
    const c = tileCenter(f.x, f.y);
    const rise = (1 - f.life) * 44;
    ctx.save();
    ctx.globalAlpha = Math.min(1, f.life * 1.6);
    text(ctx, f.text, c.x, c.y - 34 - rise, 26, f.color, 'center', 900);
    ctx.restore();
  }
  for (const fl of view.flashes) {
    const px = BX + fl.x * TILE, py = BY + fl.y * TILE;
    ctx.fillStyle = `rgba(255,240,200,${0.45 * fl.life})`;
    ctx.fillRect(px, py, TILE, TILE);
  }
}

function drawHelp(ctx) {
  ctx.fillStyle = 'rgba(5,10,18,0.82)';
  ctx.fillRect(0, 0, W, H);
  const x = 340, y = 110, w = 600, h = 500;
  ctx.fillStyle = C.panel; rr(ctx, x, y, w, h, 16); ctx.fill();
  ctx.strokeStyle = C.panelEdge; ctx.lineWidth = 2; rr(ctx, x, y, w, h, 16); ctx.stroke();
  text(ctx, 'HOW TO PLAY', x + w / 2, y + 44, 30, C.ink, 'center', 900);
  const lines = [
    'Goal: defeat every crimson token on the map.',
    '',
    '1. Click a teal token (or Tab to cycle, Enter to select).',
    '2. Blue tiles are its move; the dotted line previews the path.',
    '3. After moving, red-ringed foes can be attacked. Click one',
    '   to see the exact forecast — damage and counterattack —',
    '   then Confirm. Menders click a wounded ally to heal.',
    '4. Wait ends a token; Undo takes back a move before acting.',
    '5. End Turn (E) hands over to the crimson planner.',
    '   The TURN ORDER panel tracks who is ready, acted, or fallen:',
    '   your whole force acts, then the whole crimson force replies.',
    '',
    'Terrain: Forest +2 DEF · Hill +2 ATK and +1 ranged reach ·',
    'Fort +3 DEF and mends 4 HP a round · Water/Wall block movement.',
    'Lancers and Stingers gain charge ATK after moving 3+ tiles.',
    'Archers strike at range 2-3 and cannot hit adjacent foes.',
    '',
    'Keys: Arrows/WASD cursor · Enter/Space select · Esc cancel',
    'E end turn · U undo · Tab next token · H help · ?seed=N replay',
  ];
  lines.forEach((line, i) => text(ctx, line, x + 44, y + 86 + i * 21, 16, C.dim, 'left', 600));
  text(ctx, 'Press H or Esc to close', x + w / 2, y + h - 30, 16, C.faint, 'center', 700);
}

// ------------------------------------------------------------- frame
export function draw(ctx, view) {
  const t = view.time;
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, C.bg2); grad.addColorStop(1, C.bg);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  drawTopBar(ctx, view);
  drawTerrain(ctx, view.game, t);
  drawHighlights(ctx, view, t);

  // dying tokens fade under the living
  for (const d of view.dying) {
    const c = tileCenter(d.unit.x, d.unit.y);
    drawToken(ctx, d.unit, c.x, c.y, { alpha: d.life * 0.85, noHp: true });
  }
  const targetIds = new Map((view.targets || []).map((tg) => [tg.unit.id, tg.kind]));
  for (const unit of living(view.game)) {
    const pos = view.positions.get(unit.id);
    const c = pos || tileCenter(unit.x, unit.y);
    const bob = view.screen === 'battle' && unit.side === 'player' && !unit.acted &&
                view.game.phase === 'player' ? Math.sin(t / 280 + unit.id) * 2 : 0;
    drawToken(ctx, unit, c.x, c.y + bob, {
      acted: unit.acted && view.game.phase === unit.side && view.screen === 'battle',
      selected: view.selected && view.selected.id === unit.id,
      targetable: targetIds.has(unit.id),
      heal: targetIds.get(unit.id) === 'heal',
    });
  }
  drawFloaters(ctx, view);

  drawPanelBase(ctx);
  if (view.screen === 'title') drawTitlePanel(ctx, view);
  else if (view.screen === 'over') drawOverPanel(ctx, view);
  else drawBattlePanel(ctx, view);

  text(ctx, view.message || 'Click a teal token · blue = move · red = range · E = end turn',
       BX, H - 24, 16, C.dim, 'left', 600);
  if (view.help) drawHelp(ctx);
}
