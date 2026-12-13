// Tidebound Causeway — battle engine: grid, movement, forecasts, resolution, tide.
// Pure rules with an injected random source, so the headless tests can replay a battle exactly.

import { CLASSES, GRID_H, GRID_W, HEROES, MAPS, TERRAIN } from "./data.js";

export const key = (x, y) => `${x},${y}`;
export const inside = (x, y) => x >= 0 && y >= 0 && x < GRID_W && y < GRID_H;
export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

let unitSeq = 0;
function makeUnit(classId, name, x, y) {
  const c = CLASSES[classId];
  return {
    uid: ++unitSeq, classId, name, side: c.side, x, y,
    hp: c.hp, maxHp: c.hp, cooldown: 0, marked: 0, weakened: 0, slowed: 0,
    moved: false, acted: false, alive: true, facing: c.side === "hero" ? 1 : -1,
  };
}

export function createBattle(mapIndex, heroHp = null, rng = Math.random) {
  const map = MAPS[mapIndex];
  const grid = map.rows.map((row) => row.split(""));
  const units = [];
  HEROES.forEach((h, i) => {
    const u = makeUnit(h.classId, h.name, map.heroes[i][0], map.heroes[i][1]);
    if (heroHp && heroHp[h.id] != null) u.hp = Math.max(1, Math.min(u.maxHp, heroHp[h.id]));
    u.heroId = h.id;
    units.push(u);
  });
  const names = { husk: "Husk", skitter: "Skitter", hexer: "Hexer", slinger: "Slinger", captain: "Vane" };
  const counts = {};
  for (const e of map.enemies) {
    counts[e.classId] = (counts[e.classId] || 0) + 1;
    const label = e.classId === "captain" ? "Captain Vane" : `${names[e.classId]} ${counts[e.classId]}`;
    units.push(makeUnit(e.classId, label, e.at[0], e.at[1]));
  }
  const state = {
    mapIndex, map, grid, units, round: 1, queue: [], turnIndex: 0,
    kegs: [], log: [], over: null, rng, tideWarned: false,
  };
  startRound(state);
  return state;
}

export function terrainAt(state, x, y) {
  return TERRAIN[state.grid[y][x]];
}
export function unitAt(state, x, y) {
  return state.units.find((u) => u.alive && u.x === x && u.y === y) || null;
}
export function living(state, side) {
  return state.units.filter((u) => u.alive && u.side === side);
}
export function activeUnit(state) {
  return state.queue[state.turnIndex] || null;
}

// Initiative: fastest first; ties break heroes before enemies, then by name for determinism.
export function initiativeOrder(state) {
  return living(state, "hero").concat(living(state, "enemy")).sort((a, b) => {
    const d = CLASSES[b.classId].speed - CLASSES[a.classId].speed;
    if (d) return d;
    if (a.side !== b.side) return a.side === "hero" ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
}

export function startRound(state) {
  state.queue = initiativeOrder(state);
  state.turnIndex = 0;
  for (const u of state.units) {
    u.moved = false;
    u.acted = false;
    if (u.cooldown > 0) u.cooldown -= 1;
    if (u.marked > 0) u.marked -= 1;
    if (u.weakened > 0) u.weakened -= 1;
    if (u.slowed > 0) u.slowed -= 1;
  }
  applyTide(state);
}

export function applyTide(state) {
  const flood = state.map.flood[state.round];
  if (!flood) return [];
  const events = [];
  for (const [x, y] of flood) {
    const glyph = state.grid[y][x];
    if (glyph === "D" || glyph === "#") continue;
    state.grid[y][x] = glyph === "~" ? "D" : "~";
    const u = unitAt(state, x, y);
    if (u && state.grid[y][x] === "D") {
      u.hp -= 5;
      events.push({ type: "flood", unit: u, damage: 5, x, y });
      if (u.hp <= 0) kill(state, u, events);
    } else if (u) {
      events.push({ type: "soaked", unit: u, x, y });
    }
  }
  if (events.length || flood.length) {
    state.log.push(`Round ${state.round}: the tide rises and low ground floods.`);
  }
  return events;
}

export function tideWarningTiles(state) {
  const next = state.map.flood[state.round + 1] || state.map.flood[state.round + 2];
  if (!next) return [];
  const when = state.map.flood[state.round + 1] ? state.round + 1 : state.round + 2;
  return next.map(([x, y]) => ({ x, y, when }));
}

// Dijkstra over terrain costs. Enemies block passage; allies may be passed but not stopped on.
export function reachableTiles(state, unit) {
  const cls = CLASSES[unit.classId];
  let budget = cls.move - (unit.slowed > 0 ? 2 : 0);
  if (budget < 1) budget = 1;
  const cost = new Map([[key(unit.x, unit.y), 0]]);
  const prev = new Map();
  const frontier = [{ x: unit.x, y: unit.y, c: 0 }];
  while (frontier.length) {
    frontier.sort((a, b) => a.c - b.c);
    const cur = frontier.shift();
    if (cur.c > cost.get(key(cur.x, cur.y))) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inside(nx, ny)) continue;
      const t = terrainAt(state, nx, ny);
      if (!t.passable) continue;
      const occ = unitAt(state, nx, ny);
      if (occ && occ.side !== unit.side) continue;
      let step = t.cost;
      if (unit.classId === "tidecaller" && state.grid[ny][nx] === "~") step = 1;
      const nc = cur.c + step;
      if (nc > budget) continue;
      if (nc < (cost.get(key(nx, ny)) ?? Infinity)) {
        cost.set(key(nx, ny), nc);
        prev.set(key(nx, ny), key(cur.x, cur.y));
        frontier.push({ x: nx, y: ny, c: nc });
      }
    }
  }
  const tiles = new Map();
  for (const [k, c] of cost) {
    const [x, y] = k.split(",").map(Number);
    if (unitAt(state, x, y) && !(x === unit.x && y === unit.y)) continue;
    const path = [];
    let node = k;
    while (node) {
      const [px, py] = node.split(",").map(Number);
      path.unshift({ x: px, y: py });
      node = prev.get(node);
    }
    tiles.set(k, { x, y, cost: c, path });
  }
  return tiles;
}

export function inRange(attacker, target, rangeOverride = null) {
  const [lo, hi] = rangeOverride || CLASSES[attacker.classId].range;
  const d = manhattan(attacker, target);
  return d >= lo && d <= hi;
}

export function attackTargets(state, unit) {
  return state.units.filter((u) => u.alive && u.side !== unit.side && inRange(unit, u));
}

// The honest forecast shown before any attack is confirmed.
export function forecast(state, attacker, target, depth = 0) {
  const a = CLASSES[attacker.classId];
  const d = manhattan(attacker, target);
  const ranged = a.range[1] > 1;
  const aHeight = terrainAt(state, attacker.x, attacker.y).height;
  const tHeight = terrainAt(state, target.x, target.y).height;
  let hit = ranged ? 82 : 88;
  const reasons = [];
  if (aHeight > tHeight) { hit += 10; reasons.push("high ground +10"); }
  if (aHeight < tHeight) { hit -= 10; reasons.push("shooting uphill -10"); }
  const cover = terrainAt(state, target.x, target.y).cover;
  if (ranged && cover && target.marked <= 0) { hit -= cover; reasons.push(`cover -${cover}`); }
  if (ranged && cover && target.marked > 0) reasons.push("flare mark ignores cover");
  const flankers = state.units.filter((u) =>
    u.alive && u.side === attacker.side && u.uid !== attacker.uid && manhattan(u, target) === 1).length;
  if (!ranged && flankers > 0) { hit += 10; reasons.push("flanked +10"); }
  hit = Math.max(35, Math.min(98, hit));

  let damage = a.damage;
  if (attacker.weakened > 0) { damage -= 4; reasons.push("weakened -4"); }
  if (aHeight > tHeight) { damage += 2; reasons.push("high stone +2"); }
  if (target.marked > 0) { damage += 4; reasons.push("flare mark +4"); }
  if (attacker.side === "enemy") {
    const captain = state.units.find((u) => u.alive && u.classId === "captain" && u.uid !== attacker.uid);
    if (captain && manhattan(captain, attacker) === 1) { damage += 1; reasons.push("Vane's aura +1"); }
  }
  if (attacker.classId === "skitter" && flankers > 0) damage += 5;
  damage = Math.max(1, damage - CLASSES[target.classId].armor);
  const critChance = 10;
  const critDamage = Math.ceil(damage * 1.5);

  let counter = null;
  if (depth === 0 && target.hp > damage && inRange(target, attacker)) {
    const c = forecastRaw(state, target, attacker);
    counter = { hit: c.hit, damage: Math.max(1, Math.ceil(c.damage * 0.6)), kills: Math.ceil(c.damage * 0.6) >= attacker.hp };
  }
  return {
    hit, damage, critChance, critDamage, reasons, distance: d,
    kills: damage >= target.hp, counter,
  };
}

function forecastRaw(state, attacker, target) {
  const saved = target.hp;
  target.hp = 9999;
  const f = forecast(state, attacker, target, 1);
  target.hp = saved;
  return f;
}

function kill(state, unit, events) {
  unit.hp = 0;
  unit.alive = false;
  events.push({ type: "death", unit });
  state.log.push(`${unit.name} falls.`);
  checkOver(state);
}

export function checkOver(state) {
  if (state.over) return state.over;
  if (living(state, "enemy").length === 0) state.over = "victory";
  else if (living(state, "hero").length === 0) state.over = "defeat";
  return state.over;
}

export function resolveAttack(state, attacker, target, opts = {}) {
  const f = forecast(state, attacker, target);
  const events = [];
  const roll = Math.floor(state.rng() * 100) + 1;
  attacker.facing = target.x >= attacker.x ? 1 : -1;
  if (roll > f.hit) {
    events.push({ type: "miss", attacker, target, roll, needed: f.hit, reasons: f.reasons });
    state.log.push(`${attacker.name} misses ${target.name} (${roll} vs ${f.hit}%).`);
  } else {
    const crit = state.rng() * 100 < f.critChance;
    const dmg = crit ? f.critDamage : f.damage;
    target.hp -= dmg;
    events.push({ type: "hit", attacker, target, damage: dmg, crit, roll });
    state.log.push(`${attacker.name} hits ${target.name} for ${dmg}${crit ? " (critical)" : ""}.`);
    if (target.hp <= 0) kill(state, target, events);
  }
  if (!opts.noCounter && target.alive && attacker.alive && inRange(target, attacker) && f.counter) {
    const cRoll = Math.floor(state.rng() * 100) + 1;
    if (cRoll <= f.counter.hit) {
      attacker.hp -= f.counter.damage;
      events.push({ type: "counter", attacker: target, target: attacker, damage: f.counter.damage });
      state.log.push(`${target.name} counters for ${f.counter.damage}.`);
      if (attacker.hp <= 0) kill(state, attacker, events);
    } else {
      events.push({ type: "counterMiss", attacker: target, target: attacker, roll: cRoll, needed: f.counter.hit });
      state.log.push(`${target.name}'s counter misses (${cRoll} vs ${f.counter.hit}%).`);
    }
  }
  attacker.acted = true;
  checkOver(state);
  return events;
}

// Shove a unit dx,dy tiles; blocked shoves and deep water hurt. Returns event list.
export function shove(state, unit, dx, dy, tiles = 2) {
  const events = [];
  let moved = 0;
  for (let i = 0; i < tiles; i++) {
    const nx = unit.x + dx, ny = unit.y + dy;
    if (!inside(nx, ny) || unitAt(state, nx, ny) || state.grid[ny][nx] === "#") {
      unit.hp -= 6;
      events.push({ type: "slam", unit, damage: 6, x: unit.x, y: unit.y });
      state.log.push(`${unit.name} slams into stone for 6.`);
      if (unit.hp <= 0) kill(state, unit, events);
      break;
    }
    if (state.grid[ny][nx] === "D") {
      unit.x = nx; unit.y = ny; moved++;
      unit.hp -= 6;
      events.push({ type: "dunk", unit, damage: 6, x: nx, y: ny });
      state.log.push(`${unit.name} is shoved into the deep channel for 6.`);
      // Scramble back to the nearest passable free tile; the channel never holds anyone.
      const spot = nearestFreeTile(state, nx, ny);
      if (spot) { unit.x = spot.x; unit.y = spot.y; }
      if (unit.hp <= 0) kill(state, unit, events);
      break;
    }
    unit.x = nx; unit.y = ny; moved++;
  }
  if (moved) events.push({ type: "shoved", unit, x: unit.x, y: unit.y });
  return events;
}

function nearestFreeTile(state, x, y) {
  const seen = new Set([key(x, y)]);
  const queue = [{ x, y }];
  while (queue.length) {
    const cur = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inside(nx, ny) || seen.has(key(nx, ny))) continue;
      seen.add(key(nx, ny));
      if (terrainAt(state, nx, ny).passable && !unitAt(state, nx, ny)) return { x: nx, y: ny };
      queue.push({ x: nx, y: ny });
    }
  }
  return null;
}

export function useAbility(state, unit, target) {
  const cls = CLASSES[unit.classId];
  const events = [];
  unit.cooldown = cls.ability.cooldown;
  unit.acted = true;
  switch (unit.classId) {
    case "warden": {
      events.push(...resolveAttack(state, unit, target, { noCounter: true }));
      if (target.alive) {
        const dx = Math.sign(target.x - unit.x), dy = Math.sign(target.y - unit.y);
        const step = Math.abs(target.x - unit.x) >= Math.abs(target.y - unit.y) ? [dx, 0] : [0, dy];
        events.push(...shove(state, target, step[0], step[1], 2));
      }
      break;
    }
    case "archer":
      target.marked = 2;
      events.push({ type: "mark", attacker: unit, target });
      state.log.push(`${unit.name} flares ${target.name}: marked, cover stripped.`);
      break;
    case "tidecaller": {
      // Surge pushes away from Sela when target is beyond her, pulls when she clicks herself-side:
      // direction is away from the caster; holding the far side is the player's positioning puzzle.
      const dx = Math.sign(target.x - unit.x), dy = Math.sign(target.y - unit.y);
      const step = Math.abs(target.x - unit.x) >= Math.abs(target.y - unit.y) ? [dx || 1, 0] : [0, dy || 1];
      events.push({ type: "surge", attacker: unit, target });
      events.push(...shove(state, target, step[0], step[1], 2));
      if (target.side !== unit.side && target.alive) {
        target.hp -= 3;
        events.push({ type: "hit", attacker: unit, target, damage: 3, crit: false });
        if (target.hp <= 0) kill(state, target, events);
      }
      state.log.push(`${unit.name} surges ${target.name} across the stones.`);
      break;
    }
    case "sapper":
      state.kegs.push({ x: target.x, y: target.y, owner: unit.uid, fuse: 1 });
      events.push({ type: "keg", attacker: unit, x: target.x, y: target.y });
      state.log.push(`${unit.name} plants a powder keg. It bursts when Bram next acts.`);
      break;
    case "husk":
      events.push(...resolveAttack(state, unit, target));
      if (target.alive) { target.slowed = 2; events.push({ type: "slow", target }); }
      break;
    case "skitter":
    case "slinger":
      events.push(...resolveAttack(state, unit, target));
      break;
    case "hexer":
      target.weakened = 2;
      events.push({ type: "hex", attacker: unit, target });
      state.log.push(`${unit.name} hexes ${target.name}: damage weakened.`);
      break;
    case "captain": {
      let healed = 0;
      for (const ally of living(state, "enemy")) {
        if (manhattan(ally, unit) <= 2 && ally.hp < ally.maxHp) {
          ally.hp = Math.min(ally.maxHp, ally.hp + 8);
          healed++;
          events.push({ type: "heal", unit: ally, amount: 8 });
        }
      }
      state.log.push(`${unit.name} rallies the drowned (${healed} healed).`);
      break;
    }
    default:
      break;
  }
  checkOver(state);
  return events;
}

// Kegs burst at the start of their owner's activation.
export function detonateKegs(state, ownerUid) {
  const events = [];
  const ready = state.kegs.filter((k) => k.owner === ownerUid);
  state.kegs = state.kegs.filter((k) => k.owner !== ownerUid);
  for (const keg of ready) {
    events.push({ type: "explode", x: keg.x, y: keg.y });
    for (const u of state.units.filter((v) => v.alive && Math.abs(v.x - keg.x) <= 1 && Math.abs(v.y - keg.y) <= 1)) {
      u.hp -= 11;
      events.push({ type: "hit", attacker: null, target: u, damage: 11, crit: false, blast: true });
      if (u.hp <= 0) kill(state, u, events);
    }
    state.log.push("The powder keg bursts for 11 in a 3x3 square.");
  }
  checkOver(state);
  return events;
}

// Every tile any enemy could strike next activation (move + range), for the danger overlay.
export function dangerTiles(state) {
  const danger = new Set();
  for (const e of living(state, "enemy")) {
    const reach = reachableTiles(state, e);
    const [lo, hi] = CLASSES[e.classId].range;
    for (const t of reach.values()) {
      for (let x = 0; x < GRID_W; x++) {
        for (let y = 0; y < GRID_H; y++) {
          const d = Math.abs(x - t.x) + Math.abs(y - t.y);
          if (d >= lo && d <= hi) danger.add(key(x, y));
        }
      }
    }
  }
  return danger;
}

export function advanceTurn(state) {
  do {
    state.turnIndex += 1;
    if (state.turnIndex >= state.queue.length) {
      state.round += 1;
      startRound(state);
      state.log.push(`Round ${state.round} begins.`);
      return { newRound: true, unit: activeUnit(state) };
    }
  } while (!state.queue[state.turnIndex].alive);
  return { newRound: false, unit: activeUnit(state) };
}
