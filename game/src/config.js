// Gridfall Tactics — static data: terrain, unit archetypes, stages.
// Every combatant is an abstract geometric token (shield, lance, prism,
// cross); there are no characters, faces, or living beings anywhere.

export const COLS = 11;
export const ROWS = 8;

export const TERRAIN = {
  '.': { name: 'Plain',  cost: 1, def: 0, atk: 0, range: 0, heal: 0, pass: true,
         blurb: 'Open ground. No bonus.' },
  'F': { name: 'Forest', cost: 2, def: 2, atk: 0, range: 0, heal: 0, pass: true,
         blurb: '+2 DEF. Costs 2 to enter.' },
  'H': { name: 'Hill',   cost: 2, def: 0, atk: 2, range: 1, heal: 0, pass: true,
         blurb: '+2 ATK, +1 range for ranged units.' },
  'T': { name: 'Fort',   cost: 1, def: 3, atk: 0, range: 0, heal: 4, pass: true,
         blurb: '+3 DEF. Restores 4 HP each round.' },
  '~': { name: 'Water',  cost: 99, def: 0, atk: 0, range: 0, heal: 0, pass: false,
         blurb: 'Impassable. Ranged shots fly over it.' },
  '#': { name: 'Wall',   cost: 99, def: 0, atk: 0, range: 0, heal: 0, pass: false,
         blurb: 'Impassable stone. Shots fly over it.' },
};

// shape: which geometric token the renderer draws for the archetype.
// range is [min, max] in Manhattan tiles. heal > 0 means the unit can
// spend its action restoring an ally instead of attacking.
export const TYPES = {
  vanguard: { name: 'Vanguard', side: 'player', hp: 34, atk: 12, def: 4, mov: 4,
              range: [1, 1], heal: 0, charge: 0, shape: 'shield',
              blurb: 'Armoured front line. Holds forts and forests.' },
  lancer:   { name: 'Lancer', side: 'player', hp: 28, atk: 10, def: 3, mov: 6,
              range: [1, 1], heal: 0, charge: 3, shape: 'lance',
              blurb: 'Charge: +3 ATK after moving 3+ tiles.' },
  archer:   { name: 'Prism Archer', side: 'player', hp: 24, atk: 11, def: 2, mov: 4,
              range: [2, 3], heal: 0, charge: 0, shape: 'prism',
              blurb: 'Shoots 2-3 tiles. Cannot hit adjacent foes.' },
  mender:   { name: 'Mender', side: 'player', hp: 24, atk: 6, def: 2, mov: 4,
              range: [1, 2], heal: 10, charge: 0, shape: 'cross',
              blurb: 'Restores 10 HP to an ally, or strikes weakly.' },
  brute:    { name: 'Crimson Brute', side: 'enemy', hp: 34, atk: 12, def: 4, mov: 3,
              range: [1, 1], heal: 0, charge: 0, shape: 'shield',
              blurb: 'Slow crimson wall of armour.' },
  stinger:  { name: 'Crimson Stinger', side: 'enemy', hp: 24, atk: 9, def: 2, mov: 6,
              range: [1, 1], heal: 0, charge: 2, shape: 'lance',
              blurb: 'Fast charger: +2 ATK after moving 3+ tiles.' },
  hexbow:   { name: 'Crimson Hexbow', side: 'enemy', hp: 24, atk: 10, def: 2, mov: 4,
              range: [2, 3], heal: 0, charge: 0, shape: 'prism',
              blurb: 'Crimson prism artillery, range 2-3.' },
  warden:   { name: 'Crimson Warden', side: 'enemy', hp: 28, atk: 9, def: 5, mov: 3,
              range: [1, 2], heal: 6, charge: 0, shape: 'cross',
              blurb: 'Mends crimson allies for 6 HP.' },
};

const P = (type, x, y) => ({ type, x, y });
const E = (type, x, y) => ({ type, x, y });

export const STAGES = [
  {
    name: 'Stage 1 · River Ford',
    objective: 'Defeat all 5 crimson tokens',
    par: 6,
    map: [
      '..F....F...',
      '.F..HH...F.',
      '....~~..#..',
      '.T..~~...T.',
      '.T..##...T.',
      '....~~..#..',
      '.F..HH...F.',
      '..F....F...',
    ],
    player: [P('vanguard', 1, 3), P('vanguard', 1, 4), P('lancer', 0, 5),
             P('archer', 0, 2), P('mender', 0, 4)],
    enemy: [E('brute', 9, 3), E('brute', 9, 4), E('stinger', 10, 5),
            E('hexbow', 10, 2), E('warden', 10, 4)],
  },
  {
    name: 'Stage 2 · Pine Ambush',
    objective: 'Defeat all 5 crimson tokens',
    par: 7,
    map: [
      '.FF...FF...',
      '.F..#...F..',
      '...F..H....',
      '.T...~~..T.',
      '....F~~....',
      '..H....#F..',
      '.F...F...F.',
      '...FF...FF.',
    ],
    player: [P('vanguard', 1, 3), P('lancer', 0, 1), P('lancer', 0, 6),
             P('archer', 0, 3), P('archer', 1, 5), P('mender', 0, 4)],
    enemy: [E('brute', 9, 3), E('brute', 9, 4), E('stinger', 10, 1),
            E('hexbow', 9, 5), E('warden', 10, 4)],
  },
  {
    name: 'Stage 3 · Crimson Keep',
    objective: 'Defeat all 6 crimson tokens',
    par: 8,
    map: [
      '..F..##..F.',
      '.F...TT...F',
      '....#..#...',
      '.H...~~..H.',
      '.H...~~..H.',
      '....#..#...',
      '.F...TT...F',
      '..F..##..F.',
    ],
    player: [P('vanguard', 1, 3), P('vanguard', 1, 4), P('lancer', 0, 1),
             P('lancer', 0, 6), P('archer', 0, 3), P('archer', 0, 4),
             P('mender', 1, 2)],
    enemy: [E('brute', 9, 3), E('brute', 9, 4), E('stinger', 10, 1),
            E('stinger', 10, 6), E('hexbow', 9, 2), E('warden', 9, 5)],
  },
];
