// Tidebound Causeway — game controller: screens, input, animation, sound, campaign flow.
// Rules live in engine.js, decisions in enemy-ai.js, pixels in render.js; this file conducts.

import { BOARD_X, BOARD_Y, CLASSES, GRID_H, GRID_W, MAPS, SCORE, TILE } from "./data.js";
import {
  activeUnit, advanceTurn, attackTargets, createBattle, dangerTiles, detonateKegs,
  forecast, inRange, initiativeOrder, key, living, manhattan, reachableTiles,
  resolveAttack, unitAt, useAbility,
} from "./engine.js";
import { planEnemyTurn } from "./enemy-ai.js";
import { draw, VIEW_H, VIEW_W } from "./render.js";

const canvas = document.getElementById("board");
const ctx = canvas.getContext("2d");
document.body.classList.add("ready");

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const game = {
  screen: "title",
  state: createBattle(0, null, mulberry(20261213)),
  phase: "player",
  mode: "attack",
  cursor: { x: 1, y: 3 },
  hoverPath: null,
  reachable: null,
  targets: [],
  forecast: null,
  forecastTarget: null,
  dangerOn: false,
  danger: null,
  score: 0,
  scoreAtMapStart: 0,
  heroHpCarry: null,
  buttons: [],
  floaters: [],
  projectiles: [],
  flashes: new Map(),
  animPos: new Map(),
  banner: null,
  shake: 0,
  help: false,
  muted: false,
  busy: false,
  audio: null,
};

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function tone(freq, dur = 0.12, type = "sine", gain = 0.06, slide = 0) {
  if (game.muted) return;
  try {
    game.audio = game.audio || new (window.AudioContext || window.webkitAudioContext)();
    const ac = game.audio;
    if (ac.state === "suspended") ac.resume();
    const osc = ac.createOscillator();
    const amp = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ac.currentTime);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), ac.currentTime + dur);
    amp.gain.setValueAtTime(gain, ac.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
    osc.connect(amp).connect(ac.destination);
    osc.start();
    osc.stop(ac.currentTime + dur);
  } catch { /* sound is decoration; never break the battle for it */ }
}

const sfx = {
  select: () => tone(660, 0.07, "sine", 0.04),
  move: () => tone(300, 0.09, "triangle", 0.035, 90),
  hit: () => { tone(140, 0.16, "square", 0.07, -70); tone(520, 0.08, "triangle", 0.05); },
  crit: () => { tone(880, 0.2, "sawtooth", 0.06, -420); tone(140, 0.2, "square", 0.08, -70); },
  miss: () => tone(900, 0.14, "sine", 0.04, -560),
  boom: () => tone(70, 0.42, "square", 0.11, -30),
  heal: () => { tone(523, 0.14, "sine", 0.05); setTimeout(() => tone(784, 0.18, "sine", 0.05), 110); },
  tide: () => tone(196, 0.5, "sine", 0.07, -60),
  win: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.24, "triangle", 0.06), i * 140)),
  lose: () => [392, 330, 262].forEach((f, i) => setTimeout(() => tone(f, 0.3, "triangle", 0.06), i * 180)),
};

function banner(title, sub = "", ms = 1500) {
  game.banner = { title, sub, until: performance.now() + ms };
}

function floater(unit, textStr, color, size = 21) {
  game.floaters.push({
    x: BOARD_X + unit.x * TILE + 32,
    y: BOARD_Y + unit.y * TILE + 6,
    text: textStr, color, size, born: performance.now(),
  });
}

async function present(events) {
  for (const ev of events) {
    if (ev.type === "hit") {
      game.flashes.set(ev.target.uid, 0.9);
      floater(ev.target, `-${ev.damage}${ev.crit ? " crit" : ""}`, ev.crit ? "#ffd98a" : "#ffffff", ev.crit ? 25 : 21);
      if (ev.crit) sfx.crit(); else sfx.hit();
      if (ev.blast) { game.shake = 9; sfx.boom(); }
      await wait(340);
    } else if (ev.type === "counter") {
      game.flashes.set(ev.target.uid, 0.9);
      floater(ev.target, `counter -${ev.damage}`, "#ffb3a3", 19);
      sfx.hit();
      await wait(340);
    } else if (ev.type === "miss" || ev.type === "counterMiss") {
      floater(ev.target, `miss ${ev.roll}/${ev.needed}%`, "#cfe8dd", 18);
      sfx.miss();
      await wait(340);
    } else if (ev.type === "death") {
      floater(ev.unit, "fallen", "#e05a4a", 22);
      tone(220, 0.35, "triangle", 0.07, -120);
      await wait(420);
    } else if (ev.type === "mark") {
      floater(ev.target, "marked +4", "#ffd98a", 19);
      tone(990, 0.16, "sine", 0.05);
      await wait(320);
    } else if (ev.type === "hex") {
      floater(ev.target, "weakened", "#cbb8ea", 19);
      tone(440, 0.2, "sine", 0.05, -160);
      await wait(320);
    } else if (ev.type === "slow") {
      floater(ev.target, "slowed", "#8fe3d4", 18);
      await wait(260);
    } else if (ev.type === "heal") {
      floater(ev.unit, `+${ev.amount}`, "#67c46a", 19);
      sfx.heal();
      await wait(280);
    } else if (ev.type === "slam" || ev.type === "dunk" || ev.type === "flood") {
      game.flashes.set(ev.unit.uid, 0.9);
      floater(ev.unit, `-${ev.damage}`, "#8fe3d4", 20);
      game.shake = Math.max(game.shake, 6);
      sfx.hit();
      await wait(360);
    } else if (ev.type === "explode") {
      game.shake = 12;
      sfx.boom();
      game.floaters.push({
        x: BOARD_X + ev.x * TILE + 32, y: BOARD_Y + ev.y * TILE + 20,
        text: "BOOM", color: "#e8a34b", size: 30, born: performance.now(),
      });
      await wait(420);
    } else if (ev.type === "keg") {
      tone(392, 0.12, "triangle", 0.05);
      await wait(260);
    } else if (ev.type === "surge" || ev.type === "shoved") {
      tone(330, 0.22, "sine", 0.05, 220);
      await wait(260);
    }
  }
}

async function animateMove(unit, path) {
  if (!path || path.length < 2) return;
  sfx.move();
  for (let i = 1; i < path.length; i++) {
    const from = path[i - 1];
    const to = path[i];
    unit.facing = to.x >= from.x ? 1 : -1;
    const steps = 7;
    for (let s = 1; s <= steps; s++) {
      game.animPos.set(unit.uid, {
        x: from.x + ((to.x - from.x) * s) / steps,
        y: from.y + ((to.y - from.y) * s) / steps,
      });
      await wait(17);
    }
    unit.x = to.x;
    unit.y = to.y;
  }
  game.animPos.delete(unit.uid);
}

async function animateShot(attacker, target) {
  const ranged = CLASSES[attacker.classId].range[1] > 1;
  if (!ranged) {
    // A short lunge toward the target and back.
    const dx = Math.sign(target.x - attacker.x) * 0.32;
    const dy = Math.sign(target.y - attacker.y) * 0.32;
    for (const k of [0.5, 1, 0.5, 0]) {
      game.animPos.set(attacker.uid, { x: attacker.x + dx * k, y: attacker.y + dy * k });
      await wait(45);
    }
    game.animPos.delete(attacker.uid);
    return;
  }
  const p = {
    x: BOARD_X + attacker.x * TILE + 32, y: BOARD_Y + attacker.y * TILE + 22,
    vx: 0, vy: 0, color: attacker.side === "hero" ? "#ffd98a" : "#cbb8ea",
  };
  const tx = BOARD_X + target.x * TILE + 32;
  const ty = BOARD_Y + target.y * TILE + 26;
  const dist = Math.hypot(tx - p.x, ty - p.y);
  const speed = 950;
  p.vx = ((tx - p.x) / dist) * speed;
  p.vy = ((ty - p.y) / dist) * speed;
  game.projectiles.push(p);
  const started = performance.now();
  let last = started;
  while (performance.now() - started < (dist / speed) * 1000) {
    const now = performance.now();
    const dt = (now - last) / 1000;
    last = now;
    p.x += p.vx * dt;
    p.y += p.vy * dt - 60 * dt;
    await wait(16);
  }
  game.projectiles = game.projectiles.filter((v) => v !== p);
}

function refreshPlayerOptions() {
  const state = game.state;
  const active = activeUnit(state);
  game.forecast = null;
  game.forecastTarget = null;
  game.hoverPath = null;
  if (!active || active.side !== "hero" || state.over) {
    game.reachable = null;
    game.targets = [];
    return;
  }
  game.reachable = active.moved ? new Map() : reachableTiles(state, active);
  game.targets = abilityOrAttackTargets(active);
  if (game.dangerOn) game.danger = dangerTiles(state);
}

function abilityOrAttackTargets(unit) {
  if (game.mode === "attack" || unit.acted || unit.cooldown > 0 && game.mode === "ability") {
    return attackTargets(game.state, unit);
  }
  switch (unit.classId) {
    case "warden":
      return attackTargets(game.state, unit);
    case "archer":
      return living(game.state, "enemy").filter((u) => inRange(unit, u));
    case "tidecaller":
      return game.state.units.filter((u) => u.alive && u.uid !== unit.uid && manhattan(unit, u) <= 3);
    case "sapper":
      return [];
    default:
      return attackTargets(game.state, unit);
  }
}

function startMap(mapIndex, heroHp = null) {
  game.state = createBattle(mapIndex, heroHp);
  game.screen = "battle";
  game.scoreAtMapStart = game.score;
  game.dangerOn = false;
  game.danger = null;
  game.mode = "attack";
  game.state.log.push(`${MAPS[mapIndex].title}. ${MAPS[mapIndex].objective}`);
  banner(MAPS[mapIndex].title, MAPS[mapIndex].objective, 1700);
  beginActivation();
}

function startCampaign() {
  game.score = 0;
  game.heroHpCarry = null;
  startMap(0);
}

async function beginActivation() {
  const state = game.state;
  if (state.over) return finishMap();
  const active = activeUnit(state);
  if (!active) return;
  game.cursor = { x: active.x, y: active.y };
  game.mode = "attack";
  // A planted keg bursts as its sapper's next activation begins.
  const kegEvents = detonateKegs(state, active.uid);
  if (kegEvents.length) {
    game.busy = true;
    await present(kegEvents);
    game.busy = false;
    if (state.over) return finishMap();
    if (!active.alive) return nextTurn();
  }
  if (active.side === "enemy") {
    game.phase = "enemy";
    refreshPlayerOptions();
    game.busy = true;
    await wait(520);
    await runEnemy(active);
    game.busy = false;
    if (!state.over) return nextTurn();
    return finishMap();
  }
  game.phase = "player";
  refreshPlayerOptions();
  const foes = living(state, "enemy").length;
  state.log.push(`${active.name} to act. ${foes} foe${foes === 1 ? "" : "s"} remain.`);
}

async function runEnemy(enemy) {
  const state = game.state;
  const plan = planEnemyTurn(state, enemy);
  if (plan.move) {
    await animateMove(enemy, plan.move);
    enemy.moved = true;
  }
  if (state.over || !enemy.alive) return;
  if ((plan.type === "attack" || plan.type === "ability") && plan.target && plan.target.alive) {
    await animateShot(enemy, plan.target);
    const events = plan.type === "ability"
      ? useAbility(state, enemy, plan.target)
      : resolveAttack(state, enemy, plan.target);
    await present(events);
  } else {
    enemy.acted = true;
    state.log.push(`${enemy.name} holds position.`);
    await wait(260);
  }
}

async function nextTurn() {
  const state = game.state;
  if (state.over) return finishMap();
  const before = state.round;
  const { newRound } = advanceTurn(state);
  if (newRound && state.round !== before) {
    if (state.map.flood[state.round]) {
      banner("The tide rises", "Low ground floods. Mind the amber tiles.", 1500);
      sfx.tide();
      await wait(900);
    } else {
      banner(`Round ${state.round}`, "", 950);
      await wait(560);
    }
  }
  if (state.over) return finishMap();
  await beginActivation();
}

function finishMap() {
  const state = game.state;
  game.phase = "done";
  refreshPlayerOptions();
  if (state.over === "defeat") {
    game.screen = "defeat";
    sfx.lose();
    return;
  }
  const heroes = living(state, "hero");
  const gained = SCORE.perMap
    + Math.max(0, state.map.par - state.round) * SCORE.perRoundUnderPar
    + heroes.length * SCORE.perHeroStanding
    + heroes.reduce((sum, u) => sum + u.hp, 0) * SCORE.perHpLeft;
  game.score += gained;
  state.log.push(`Map cleared. +${gained} score.`);
  // Wounds mend by half between maps; the fallen return at half strength.
  game.heroHpCarry = {};
  for (const u of state.units.filter((v) => v.side === "hero")) {
    game.heroHpCarry[u.heroId] = u.alive
      ? Math.min(u.maxHp, u.hp + Math.ceil((u.maxHp - u.hp) / 2))
      : Math.ceil(u.maxHp / 2);
  }
  if (state.mapIndex >= MAPS.length - 1) {
    game.screen = "victory";
    sfx.win();
  } else {
    game.screen = "mapclear";
    sfx.win();
  }
}

async function playerMove(tile) {
  const active = activeUnit(game.state);
  const reach = game.reachable.get(key(tile.x, tile.y));
  if (!reach || active.moved) return;
  game.busy = true;
  game.forecast = null;
  game.forecastTarget = null;
  await animateMove(active, reach.path);
  active.moved = true;
  game.cursor = { x: active.x, y: active.y };
  game.busy = false;
  refreshPlayerOptions();
  if (active.acted) await endPlayerTurn();
}

async function playerStrike(target) {
  const state = game.state;
  const active = activeUnit(state);
  game.busy = true;
  game.forecast = null;
  game.forecastTarget = null;
  await animateShot(active, target);
  const events = game.mode === "ability"
    ? useAbility(state, active, target)
    : resolveAttack(state, active, target);
  await present(events);
  game.busy = false;
  game.mode = "attack";
  if (state.over) return finishMap();
  refreshPlayerOptions();
  if (active.moved || !game.reachable.size) await endPlayerTurn();
}

async function playerPlantKeg(tile) {
  const active = activeUnit(game.state);
  game.busy = true;
  const events = useAbility(game.state, active, tile);
  await present(events);
  game.busy = false;
  game.mode = "attack";
  refreshPlayerOptions();
  if (active.moved) await endPlayerTurn();
}

async function endPlayerTurn() {
  if (game.busy || game.phase !== "player") return;
  game.busy = true;
  await nextTurn();
  game.busy = false;
}

function boardTileFromEvent(ev) {
  const rect = canvas.getBoundingClientRect();
  const x = ((ev.clientX - rect.left) / rect.width) * VIEW_W;
  const y = ((ev.clientY - rect.top) / rect.height) * VIEW_H;
  return { x, y };
}

function tileAtPoint(p) {
  const tx = Math.floor((p.x - BOARD_X) / TILE);
  const ty = Math.floor((p.y - BOARD_Y) / TILE);
  if (tx < 0 || ty < 0 || tx >= GRID_W || ty >= GRID_H) return null;
  return { x: tx, y: ty };
}

async function handleAction(id) {
  if (id === "start") { sfx.select(); return startCampaign(); }
  if (id === "advance") {
    sfx.select();
    if (game.screen === "mapclear") return startMap(game.state.mapIndex + 1, game.heroHpCarry);
    return startCampaign();
  }
  if (id === "help") { game.help = !game.help; return; }
  if (id === "danger") {
    game.dangerOn = !game.dangerOn;
    game.danger = game.dangerOn ? dangerTiles(game.state) : null;
    sfx.select();
    return;
  }
  if (game.phase !== "player" || game.busy) return;
  const active = activeUnit(game.state);
  if (id === "attack" && !active.acted) {
    game.mode = "attack";
    refreshPlayerOptions();
    sfx.select();
  } else if (id === "ability" && !active.acted && active.cooldown <= 0) {
    game.mode = "ability";
    refreshPlayerOptions();
    sfx.select();
  } else if (id === "wait") {
    await endPlayerTurn();
  }
}

async function handleBoardClick(tile) {
  if (game.screen !== "battle" || game.phase !== "player" || game.busy || game.help) return;
  const state = game.state;
  const active = activeUnit(state);
  game.cursor = tile;
  const occ = unitAt(state, tile.x, tile.y);

  // Sapper ability: click any tile within 3 to plant the keg there.
  if (game.mode === "ability" && active.classId === "sapper" && !active.acted && active.cooldown <= 0) {
    if (manhattan(active, tile) >= 1 && manhattan(active, tile) <= 3 && !occ) {
      await playerPlantKeg(tile);
      return;
    }
  }
  if (occ && game.targets.some((u) => u.uid === occ.uid) && !active.acted) {
    if (game.forecastTarget && game.forecastTarget.uid === occ.uid) {
      await playerStrike(occ);
    } else {
      game.forecastTarget = occ;
      game.forecast = forecast(state, active, occ);
      sfx.select();
    }
    return;
  }
  if (!active.moved && game.reachable && game.reachable.has(key(tile.x, tile.y))
      && !(tile.x === active.x && tile.y === active.y)) {
    await playerMove(tile);
    return;
  }
  game.forecast = null;
  game.forecastTarget = null;
}

canvas.addEventListener("pointermove", (ev) => {
  const p = boardTileFromEvent(ev);
  const tile = tileAtPoint(p);
  if (!tile || game.screen !== "battle") { game.hoverPath = null; return; }
  game.cursor = tile;
  const active = activeUnit(game.state);
  if (game.phase === "player" && active && !active.moved && game.reachable) {
    const reach = game.reachable.get(key(tile.x, tile.y));
    game.hoverPath = reach && reach.path.length > 1 ? reach.path : null;
  } else game.hoverPath = null;
  // Hovering a target previews the forecast without a click.
  const occ = unitAt(game.state, tile.x, tile.y);
  if (game.phase === "player" && active && occ && !active.acted
      && game.targets.some((u) => u.uid === occ.uid)) {
    if (!game.forecastTarget || game.forecastTarget.uid !== occ.uid) {
      game.forecastTarget = occ;
      game.forecast = forecast(game.state, active, occ);
    }
  }
});

canvas.addEventListener("click", async (ev) => {
  canvas.focus();
  const p = boardTileFromEvent(ev);
  const button = game.buttons.find((b) => b.enabled
    && p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
  if (button) return handleAction(button.id);
  const tile = tileAtPoint(p);
  if (tile) await handleBoardClick(tile);
});

window.addEventListener("keydown", async (ev) => {
  const k = ev.key.toLowerCase();
  if (k === "h") { game.help = !game.help; return; }
  if (k === "m") { game.muted = !game.muted; return; }
  if (game.help) {
    if (k === "escape") game.help = false;
    return;
  }
  if (game.screen === "title" && (k === "enter" || k === " ")) return handleAction("start");
  if ((game.screen === "mapclear" || game.screen === "victory" || game.screen === "defeat")
      && (k === "enter" || k === " ")) return handleAction("advance");
  if (game.screen !== "battle") return;
  if (k === "d") return handleAction("danger");
  if (k === "r" && !game.busy) {
    game.score = game.scoreAtMapStart;
    startMap(game.state.mapIndex, game.heroHpCarry);
    return;
  }
  const dirs = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
    arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: null };
  if (k in dirs && dirs[k]) {
    ev.preventDefault();
    game.cursor = {
      x: Math.max(0, Math.min(GRID_W - 1, game.cursor.x + dirs[k][0])),
      y: Math.max(0, Math.min(GRID_H - 1, game.cursor.y + dirs[k][1])),
    };
    const active = activeUnit(game.state);
    if (game.phase === "player" && active && !active.moved && game.reachable) {
      const reach = game.reachable.get(key(game.cursor.x, game.cursor.y));
      game.hoverPath = reach && reach.path.length > 1 ? reach.path : null;
    }
    return;
  }
  if (game.phase !== "player" || game.busy) return;
  if (k === "1") return handleAction("attack");
  if (k === "2") return handleAction("ability");
  if (k === " ") { ev.preventDefault(); return endPlayerTurn(); }
  if (k === "escape") {
    game.forecast = null;
    game.forecastTarget = null;
    game.mode = "attack";
    refreshPlayerOptions();
    return;
  }
  if (k === "enter") {
    ev.preventDefault();
    await handleBoardClick({ ...game.cursor });
  }
});

// Staged, deterministic scenes for screenshots: real battle states, posed mid-decision.
function stageShot(name) {
  game.muted = true;
  if (name === "title") {
    game.screen = "title";
    game.state = createBattle(0, null, mulberry(7));
    return;
  }
  if (name === "cover") {
    const state = createBattle(0, null, mulberry(11));
    game.state = state;
    game.screen = "battle";
    game.score = 0;
    const place = (namePart, x, y, hp) => {
      const u = state.units.find((v) => v.name.includes(namePart));
      u.x = x; u.y = y; if (hp) u.hp = hp;
      return u;
    };
    place("Mara", 4, 3, 29);
    const ivo = place("Ivo", 3, 2, 23);
    place("Sela", 4, 5, 21);
    place("Bram", 2, 6, 27);
    place("Skitter 1", 6, 2, 12);
    place("Husk", 7, 4, 24);
    place("Slinger", 9, 1, 19);
    place("Skitter 2", 6, 6, 18);
    const hexer = place("Hexer", 6, 3, 16);
    hexer.marked = 2;
    state.kegs.push({ x: 6, y: 4, owner: state.units.find((u) => u.name === "Bram").uid, fuse: 1 });
    state.round = 2;
    state.queue = initiativeOrder(state);
    state.turnIndex = state.queue.findIndex((u) => u.uid === ivo.uid);
    state.log = [
      "Round 2: the tide rises next round — amber tiles flood.",
      "Ivo to act. Flare Mark is on the Hexer: every hit lands +4.",
    ];
    game.phase = "player";
    game.mode = "attack";
    game.cursor = { x: hexer.x, y: hexer.y };
    game.dangerOn = false;
    refreshPlayerOptions();
    game.forecastTarget = hexer;
    game.forecast = forecast(state, ivo, hexer);
    return;
  }
  if (name === "surge") {
    const state = createBattle(1, null, mulberry(13));
    game.state = state;
    game.screen = "battle";
    game.score = 812;
    const place = (namePart, x, y, hp) => {
      const u = state.units.find((v) => v.name.includes(namePart));
      u.x = x; u.y = y; if (hp) u.hp = hp;
      return u;
    };
    place("Mara", 4, 3, 31);
    place("Ivo", 2, 1, 19);
    const sela = place("Sela", 5, 4, 25);
    place("Bram", 3, 6, 22);
    place("Skitter 1", 7, 2, 18);
    const husk = place("Husk", 7, 4, 26);
    place("Vane", 9, 4, 38);
    place("Slinger", 10, 0, 19);
    place("Hexer", 9, 6, 21);
    place("Skitter 2", 7, 5, 11);
    state.round = 3;
    state.queue = initiativeOrder(state);
    state.turnIndex = state.queue.findIndex((u) => u.uid === sela.uid);
    state.log = [
      "Round 3: the tide rises and low ground floods.",
      "Sela to act. Surge can shove the Husk toward the deep channel.",
    ];
    game.phase = "player";
    game.mode = "ability";
    game.cursor = { x: husk.x, y: husk.y };
    game.dangerOn = true;
    game.danger = dangerTiles(state);
    refreshPlayerOptions();
    game.forecastTarget = husk;
    game.forecast = forecast(state, sela, husk);
    return;
  }
  if (name === "shrine") {
    const state = createBattle(2, null, mulberry(17));
    game.state = state;
    game.screen = "battle";
    game.score = 1640;
    const place = (namePart, x, y, hp) => {
      const u = state.units.find((v) => v.name.includes(namePart));
      u.x = x; u.y = y; if (hp) u.hp = hp;
      return u;
    };
    const mara = place("Mara", 6, 3, 24);
    place("Ivo", 4, 2, 17);
    place("Sela", 5, 5, 20);
    place("Bram", 3, 6, 18);
    place("Skitter 1", 8, 2, 9);
    place("Husk 1", 9, 4, 21);
    const vane = place("Vane", 7, 3, 13);
    vane.marked = 2;
    place("Hexer", 10, 1, 14);
    place("Slinger", 10, 6, 19);
    place("Skitter 2", 8, 5, 14);
    state.round = 5;
    state.queue = initiativeOrder(state);
    state.turnIndex = state.queue.findIndex((u) => u.uid === mara.uid);
    state.log = [
      "The beacon shrine: high ground, cover, and Captain Vane bleeding.",
      "Mara to act. Shield Slam could end this — or shove him into the sea.",
    ];
    game.phase = "player";
    game.mode = "ability";
    game.cursor = { x: vane.x, y: vane.y };
    refreshPlayerOptions();
    game.forecastTarget = vane;
    game.forecast = forecast(state, mara, vane);
    return;
  }
  if (name === "victory") {
    const state = createBattle(2, null, mulberry(19));
    game.state = state;
    game.score = 2384;
    state.round = 7;
    for (const u of state.units) {
      if (u.side === "enemy") { u.alive = false; u.hp = 0; }
    }
    const hp = { Mara: 19, Ivo: 12, Sela: 16, Bram: 9 };
    for (const u of state.units.filter((v) => v.side === "hero")) u.hp = hp[u.name];
    state.over = "victory";
    game.screen = "victory";
  }
}

const params = new URLSearchParams(location.search);
const shot = params.get("shot");
if (shot) stageShot(shot);

window.__tidebound = { game, startCampaign, stageShot, handleBoardClick, endPlayerTurn };

function frame(t) {
  game.shake = Math.max(0, game.shake - 0.55);
  for (const [uid, v] of game.flashes) {
    if (v <= 0.02) game.flashes.delete(uid);
    else game.flashes.set(uid, v - 0.045);
  }
  game.floaters = game.floaters.filter((f) => t - f.born < 1150);
  draw(ctx, game, t);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
canvas.focus();
