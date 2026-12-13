// Tidebound Causeway — enemy decision making.
// Each enemy scores every tile it can reach by the best attack from there,
// the damage it would take back, cover, height, and distance to its prey.

import { CLASSES } from "./data.js";
import {
  attackTargets, forecast, inRange, living, manhattan, reachableTiles, terrainAt,
} from "./engine.js";

function targetValue(state, enemy, hero, fromTile) {
  const ghost = { ...enemy, x: fromTile.x, y: fromTile.y };
  if (!inRange(ghost, hero)) return null;
  const f = forecast(state, ghost, hero);
  const expected = (f.hit / 100) * f.damage;
  let score = expected * 10;
  if (f.kills) score += 500;
  if (hero.hp <= f.damage + 4) score += 120; // finish wounded heroes
  if (hero.classId === "archer" || hero.classId === "tidecaller") score += 25; // hunt the back line
  if (f.counter) score -= (f.counter.hit / 100) * f.counter.damage * 6;
  if (f.counter && f.counter.kills) score -= 260;
  return { hero, forecast: f, score };
}

export function planEnemyTurn(state, enemy) {
  const heroes = living(state, "hero");
  if (!heroes.length) return { type: "wait" };

  // Captain rallies instead of swinging when two or more allies are hurt nearby.
  if (enemy.classId === "captain" && enemy.cooldown <= 0) {
    const hurt = living(state, "enemy").filter(
      (a) => manhattan(a, enemy) <= 2 && a.hp <= a.maxHp - 8,
    );
    if (hurt.length >= 2) return { type: "ability", target: enemy };
  }
  // Hexer weakens the strongest hero in reach rather than chipping.
  if (enemy.classId === "hexer" && enemy.cooldown <= 0) {
    const inReach = heroes.filter((h) => manhattan(enemy, h) <= 5 && h.weakened <= 0);
    const strong = inReach.sort((a, b) => CLASSES[b.classId].damage - CLASSES[a.classId].damage)[0];
    if (strong && CLASSES[strong.classId].damage >= 8) {
      return planToward(state, enemy, strong, 3, { type: "ability", target: strong });
    }
  }

  const reach = reachableTiles(state, enemy);
  let best = null;
  for (const tile of reach.values()) {
    const terrain = terrainAt(state, tile.x, tile.y);
    let score = terrain.height * 14 + terrain.cover * 0.7;
    if (state.grid[tile.y][tile.x] === "~") score -= 18; // nobody likes standing in the tide
    const nearest = Math.min(...heroes.map((h) => manhattan(tile, h)));
    score -= nearest * 7;
    let bestShot = null;
    for (const hero of heroes) {
      const shot = targetValue(state, enemy, hero, tile);
      if (shot && (!bestShot || shot.score > bestShot.score)) bestShot = shot;
    }
    if (bestShot) score += bestShot.score;
    // Skitters and brutes prefer tiles beside a friend: flanks and the captain's aura.
    const friends = living(state, "enemy").filter(
      (a) => a.uid !== enemy.uid && Math.abs(a.x - tile.x) + Math.abs(a.y - tile.y) === 1,
    ).length;
    score += friends * 9;
    if (!best || score > best.score) best = { tile, shot: bestShot, score };
  }

  if (!best) return { type: "wait" };
  const move = best.tile.path.length > 1 ? best.tile.path : null;
  if (best.shot) {
    const useAbility =
      enemy.cooldown <= 0 &&
      (enemy.classId === "husk" || enemy.classId === "skitter" || enemy.classId === "slinger");
    return {
      type: useAbility ? "ability" : "attack",
      move, target: best.shot.hero,
    };
  }
  return { type: "move", move };
}

// Move into ability range of a chosen hero, if a reachable tile allows it.
function planToward(state, enemy, hero, range, action) {
  const reach = reachableTiles(state, enemy);
  let best = null;
  for (const tile of reach.values()) {
    const d = Math.abs(tile.x - hero.x) + Math.abs(tile.y - hero.y);
    const score = -Math.abs(d - range) * 20 - tile.cost;
    if (d <= range && d >= 2 && (!best || score > best.score)) best = { tile, score };
  }
  if (!best) return { type: "move", move: null };
  return { ...action, move: best.tile.path.length > 1 ? best.tile.path : null };
}

export function describePlan(plan) {
  if (!plan || plan.type === "wait") return "waits";
  if (plan.type === "attack") return `attacks ${plan.target.name}`;
  if (plan.type === "ability") return `uses its ability on ${plan.target.name}`;
  return "advances";
}

export { attackTargets };
