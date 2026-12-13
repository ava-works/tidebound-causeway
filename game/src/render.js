// Tidebound Causeway — canvas rendering: dusk causeway, readable grid, distinct silhouettes,
// initiative queue, honest forecast card, and every overlay a tactician needs at a glance.

import { BOARD_X, BOARD_Y, CLASSES, GRID_H, GRID_W, MAPS, TERRAIN, TILE } from "./data.js";
import { activeUnit, key, terrainAt, tideWarningTiles, unitAt } from "./engine.js";

export const VIEW_W = 1280;
export const VIEW_H = 800;
const PANEL_X = 800;
const PANEL_W = 464;

const INK = "#10151d";
const PAPER = "#f4ecd8";
const FOAM = "#cfe8dd";
const EMBER = "#e8a34b";
const BLOOD = "#e05a4a";
const SEA = "#2e8b96";
const PANEL = "rgba(13, 24, 33, 0.92)";
const PANEL_LINE = "rgba(207, 232, 221, 0.22)";

function hash(x, y, salt = 0) {
  let n = (x * 374761393 + y * 668265263 + salt * 974634211) | 0;
  n = (n ^ (n >> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color = PAPER, weight = 600, align = "left", font = "Segoe UI, system-ui, sans-serif") {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = "alphabetic";
  ctx.fillText(str, x, y);
}

function wrap(ctx, str, x, y, maxWidth, size, color, lineHeight = size * 1.35, weight = 500) {
  ctx.font = `${weight} ${size}px Segoe UI, system-ui, sans-serif`;
  const words = str.split(" ");
  let line = "";
  let yy = y;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      text(ctx, line, x, yy, size, color, weight);
      line = word;
      yy += lineHeight;
    } else line = trial;
  }
  if (line) text(ctx, line, x, yy, size, color, weight);
  return yy;
}

function drawBackdrop(ctx, t) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, "#0d2233");
  grad.addColorStop(0.45, "#0a2e35");
  grad.addColorStop(1, "#07141d");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Low moon and its road on the water.
  ctx.fillStyle = "#f2e3ba";
  ctx.beginPath(); ctx.arc(748, 42, 20, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(13,34,51,0.85)";
  ctx.beginPath(); ctx.arc(738, 36, 17, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "rgba(207,232,221,0.16)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 26; i++) {
    const y = 640 + i * 6.4;
    const w = 30 + hash(i, 3) * 90;
    const x = 1080 + Math.sin(t / 900 + i) * 14 + hash(i, 7) * 120;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.stroke();
  }
  // Drowned pillars on the horizon.
  ctx.fillStyle = "rgba(6,18,26,0.75)";
  for (const [x, h, w] of [[40, 90, 22], [96, 130, 26], [700, 70, 18], [1230, 110, 24]]) {
    ctx.fillRect(x, 150 - h, w, h);
    ctx.fillRect(x - 4, 150 - h, w + 8, 8);
  }
}

function drawTile(ctx, state, x, y, t) {
  const px = BOARD_X + x * TILE;
  const py = BOARD_Y + y * TILE;
  const glyph = state.grid[y][x];
  const v = hash(x, y);
  const checker = (x + y) % 2 === 0;
  if (glyph === "D") {
    ctx.fillStyle = checker ? "#0c3d4d" : "#0a3646";
    ctx.fillRect(px, py, TILE, TILE);
    ctx.strokeStyle = "rgba(120,200,205,0.35)";
    ctx.lineWidth = 2;
    for (let i = 0; i < 2; i++) {
      const wy = py + 18 + i * 26 + Math.sin(t / 500 + x + i * 2) * 2;
      ctx.beginPath();
      ctx.moveTo(px + 8, wy);
      ctx.quadraticCurveTo(px + 22, wy - 5, px + 34, wy);
      ctx.quadraticCurveTo(px + 46, wy + 5, px + 56, wy);
      ctx.stroke();
    }
  } else if (glyph === "~") {
    ctx.fillStyle = checker ? "#1d6a72" : "#1a626b";
    ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = "rgba(232,217,176,0.25)";
    ctx.fillRect(px + 6 + v * 30, py + 40, 18, 5);
    ctx.strokeStyle = "rgba(207,232,221,0.5)";
    ctx.lineWidth = 2;
    const wy = py + 22 + Math.sin(t / 600 + x * 1.3 + y) * 2;
    ctx.beginPath();
    ctx.moveTo(px + 10, wy);
    ctx.quadraticCurveTo(px + 24, wy - 5, px + 38, wy);
    ctx.quadraticCurveTo(px + 48, wy + 4, px + 55, wy);
    ctx.stroke();
  } else if (glyph === "B") {
    ctx.fillStyle = "#6d4c2c";
    ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = checker ? "#7d5834" : "#75502f";
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 2, py + 3 + i * 16, TILE - 4, 12);
    ctx.fillStyle = "#4c341e";
    ctx.fillRect(px + 8, py, 5, TILE);
    ctx.fillRect(px + TILE - 13, py, 5, TILE);
  } else {
    const base = glyph === "H" || glyph === "S"
      ? (checker ? "#8d8271" : "#847866")
      : glyph === "R"
        ? (checker ? "#4c6b4a" : "#456344")
        : (checker ? "#6f7a72" : "#66726a");
    ctx.fillStyle = base;
    ctx.fillRect(px, py, TILE, TILE);
    // Stone joints and speckle.
    ctx.strokeStyle = "rgba(16,21,29,0.28)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(px + 1, py + 1, TILE - 2, TILE - 2);
    ctx.fillStyle = "rgba(244,236,216,0.13)";
    ctx.fillRect(px + 6 + v * 36, py + 8 + hash(y, x) * 36, 7, 4);
    ctx.strokeStyle = "rgba(16,21,29,0.18)";
    ctx.beginPath();
    ctx.moveTo(px + 4, py + 32 + (v - 0.5) * 8);
    ctx.lineTo(px + TILE - 4, py + 32 + (hash(y, x, 5) - 0.5) * 8);
    ctx.stroke();
    ctx.fillStyle = "rgba(16,21,29,0.16)";
    ctx.fillRect(px, py + TILE - 5, TILE, 5);
    if (glyph === "H" || glyph === "S") {
      ctx.fillStyle = "rgba(16,21,29,0.35)";
      ctx.fillRect(px, py + TILE - 9, TILE, 9);
      ctx.fillStyle = "rgba(244,236,216,0.35)";
      ctx.fillRect(px, py, TILE, 4);
      // A small chevron marks high ground without a legend hunt.
      ctx.strokeStyle = "#f4ecd8";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(px + 24, py + 16); ctx.lineTo(px + 32, py + 9); ctx.lineTo(px + 40, py + 16);
      ctx.stroke();
    }
    if (glyph === "R") {
      ctx.strokeStyle = "#7fae6d";
      ctx.lineWidth = 2.5;
      for (let i = 0; i < 7; i++) {
        const rx = px + 8 + hash(x, y, i) * 48;
        const sway = Math.sin(t / 700 + i + x) * 2;
        ctx.beginPath();
        ctx.moveTo(rx, py + TILE - 6);
        ctx.quadraticCurveTo(rx + sway, py + 34, rx + sway * 2, py + 12 + hash(y, x, i) * 14);
        ctx.stroke();
      }
    }
    if (glyph === "S") {
      const glow = 0.65 + Math.sin(t / 420) * 0.2;
      ctx.fillStyle = `rgba(232,163,75,${glow})`;
      ctx.beginPath(); ctx.arc(px + 32, py + 30, 9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#fff3d6";
      ctx.beginPath(); ctx.arc(px + 32, py + 30, 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#3c3428";
      ctx.lineWidth = 3;
      ctx.strokeRect(px + 22, py + 18, 20, 24);
    }
    if (glyph === "#") {
      ctx.fillStyle = "#4a4f52";
      ctx.fillRect(px + 14, py + 6, 36, 52);
      ctx.fillStyle = "#5d6468";
      ctx.fillRect(px + 10, py + 2, 44, 10);
      ctx.fillStyle = "rgba(16,21,29,0.4)";
      ctx.fillRect(px + 14, py + 44, 36, 14);
      ctx.strokeStyle = "rgba(207,232,221,0.5)";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(px + 24, py + 14); ctx.lineTo(px + 32, py + 30); ctx.lineTo(px + 26, py + 42); ctx.stroke();
    }
  }
}

function drawOverlays(ctx, game, t) {
  const { state } = game;
  const active = activeUnit(state);
  if (game.dangerOn && game.danger) {
    ctx.fillStyle = "rgba(224,90,74,0.13)";
    for (const k of game.danger) {
      const [x, y] = k.split(",").map(Number);
      ctx.fillRect(BOARD_X + x * TILE + 2, BOARD_Y + y * TILE + 2, TILE - 4, TILE - 4);
    }
    ctx.fillStyle = "rgba(224,90,74,0.45)";
    for (const k of game.danger) {
      const [x, y] = k.split(",").map(Number);
      ctx.beginPath();
      ctx.arc(BOARD_X + x * TILE + 32, BOARD_Y + y * TILE + 32, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Tide warning: amber dashed tiles that flood next.
  ctx.strokeStyle = EMBER;
  ctx.lineWidth = 2.5;
  ctx.setLineDash([7, 6]);
  for (const tile of tideWarningTiles(state)) {
    ctx.strokeRect(BOARD_X + tile.x * TILE + 4, BOARD_Y + tile.y * TILE + 4, TILE - 8, TILE - 8);
  }
  ctx.setLineDash([]);

  if (game.reachable && active && active.side === "hero" && !active.moved && game.phase === "player") {
    for (const tile of game.reachable.values()) {
      if (tile.x === active.x && tile.y === active.y) continue;
      const px = BOARD_X + tile.x * TILE;
      const py = BOARD_Y + tile.y * TILE;
      ctx.fillStyle = "rgba(87,196,173,0.38)";
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = "rgba(143,227,212,0.55)";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
      ctx.fillStyle = "rgba(207,232,221,0.9)";
      ctx.beginPath(); ctx.arc(px + 32, py + 32, 3, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (game.hoverPath && game.hoverPath.length > 1) {
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 3.5;
    ctx.lineJoin = "round";
    ctx.beginPath();
    game.hoverPath.forEach((p, i) => {
      const cx = BOARD_X + p.x * TILE + 32;
      const cy = BOARD_Y + p.y * TILE + 32;
      if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
    });
    ctx.stroke();
  }
  // Attackable foes get red corner brackets; ability targets get ember brackets.
  const bracket = (u, color) => {
    const px = BOARD_X + u.x * TILE;
    const py = BOARD_Y + u.y * TILE;
    ctx.strokeStyle = color;
    ctx.lineWidth = 4;
    const L = 15, o = 3;
    for (const [cx, cy, dx, dy] of [[px + o, py + o, 1, 1], [px + TILE - o, py + o, -1, 1],
      [px + o, py + TILE - o, 1, -1], [px + TILE - o, py + TILE - o, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(cx + dx * L, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + dy * L);
      ctx.stroke();
    }
  };
  if (game.phase === "player" && active && !active.acted) {
    for (const u of game.targets || []) bracket(u, game.mode === "ability" ? EMBER : BLOOD);
  }
  if (game.forecastTarget) bracket(game.forecastTarget, "#ffffff");
  // Cursor.
  if (game.cursor) {
    const px = BOARD_X + game.cursor.x * TILE;
    const py = BOARD_Y + game.cursor.y * TILE;
    ctx.strokeStyle = "rgba(255,255,255,0.95)";
    ctx.lineWidth = 3;
    ctx.strokeRect(px + 1.5, py + 1.5, TILE - 3, TILE - 3);
  }
  void t;
}

// Distinct silhouettes per class, drawn around (cx, cy) with unit height ~52px at scale 1.
export function drawUnitFigure(ctx, unit, cx, cy, scale = 1, t = 0) {
  const cls = CLASSES[unit.classId];
  const f = unit.facing || 1;
  const bob = Math.sin(t / 480 + unit.uid * 1.7) * 1.6 * scale;
  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.scale(scale * f, scale);
  // Shadow.
  ctx.fillStyle = "rgba(4,10,14,0.42)";
  ctx.beginPath(); ctx.ellipse(0, 24, 20, 6, 0, 0, Math.PI * 2); ctx.fill();
  const body = cls.color;
  const dark = cls.dark;
  const skin = unit.side === "hero" ? "#e8c39a" : "#b9c4c9";
  const cloak = (w, h, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-w / 2, 22); ctx.lineTo(-w / 3, -h); ctx.lineTo(w / 3, -h); ctx.lineTo(w / 2, 22);
    ctx.closePath(); ctx.fill();
  };
  const head = (y = -22, r = 8) => {
    ctx.fillStyle = skin;
    ctx.beginPath(); ctx.arc(0, y, r, 0, Math.PI * 2); ctx.fill();
  };
  switch (unit.classId) {
    case "warden":
      cloak(34, 12, dark);
      ctx.fillStyle = body; ctx.fillRect(-13, -16, 26, 30);
      head(-24);
      ctx.fillStyle = "#c8ccd2"; ctx.fillRect(-9, -33, 18, 7); // helm band
      ctx.fillStyle = "#d9dee6"; // tower shield
      roundRect(ctx, 8, -14, 17, 34, 5); ctx.fill();
      ctx.strokeStyle = dark; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = EMBER; ctx.beginPath(); ctx.arc(16.5, 2, 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#5d4630"; ctx.lineWidth = 4; // maul haft
      ctx.beginPath(); ctx.moveTo(-12, 8); ctx.lineTo(-20, -16); ctx.stroke();
      ctx.fillStyle = "#8d939c"; ctx.fillRect(-27, -24, 15, 11);
      break;
    case "archer":
      cloak(28, 14, "#3f5a3a");
      ctx.fillStyle = body; ctx.fillRect(-10, -14, 20, 28);
      head(-22, 7.5);
      ctx.fillStyle = "#3f5a3a"; // hood
      ctx.beginPath(); ctx.arc(0, -24, 10, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = "#6d4c2c"; ctx.lineWidth = 3.5; // bow
      ctx.beginPath(); ctx.arc(16, -2, 19, -1.25, 1.25); ctx.stroke();
      ctx.strokeStyle = "rgba(244,236,216,0.8)"; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(22, -20); ctx.lineTo(22, 16); ctx.stroke();
      ctx.fillStyle = "#ffd98a"; // lantern glow
      ctx.beginPath(); ctx.arc(-16, 4, 6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#5d4630"; ctx.lineWidth = 2.5; ctx.strokeRect(-21, -2, 10, 13);
      break;
    case "tidecaller":
      ctx.fillStyle = dark; // wave dress
      ctx.beginPath();
      ctx.moveTo(-16, 23);
      ctx.quadraticCurveTo(-8, 8, -9, -12);
      ctx.lineTo(9, -12);
      ctx.quadraticCurveTo(10, 8, 17, 23);
      ctx.quadraticCurveTo(8, 17, 0, 23);
      ctx.quadraticCurveTo(-8, 17, -16, 23);
      ctx.fill();
      ctx.fillStyle = body; ctx.fillRect(-9, -16, 18, 16);
      head(-24, 7.5);
      ctx.fillStyle = "#173f3a"; ctx.beginPath(); ctx.arc(-2, -27, 8, Math.PI * 0.9, Math.PI * 2.05); ctx.fill();
      ctx.strokeStyle = "#5d4630"; ctx.lineWidth = 3.5; // staff
      ctx.beginPath(); ctx.moveTo(15, 20); ctx.lineTo(18, -26); ctx.stroke();
      ctx.fillStyle = "#8fe3d4";
      ctx.beginPath(); ctx.arc(18, -30, 6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "rgba(143,227,212,0.6)"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(18, -30, 10 + Math.sin(t / 300) * 1.5, 0, Math.PI * 2); ctx.stroke();
      break;
    case "sapper":
      cloak(30, 10, dark);
      ctx.fillStyle = body; ctx.fillRect(-12, -13, 24, 27);
      head(-21, 8);
      ctx.fillStyle = "#4c341e"; ctx.fillRect(-10, -30, 20, 6); // cap
      ctx.fillStyle = "#7d5834"; // keg backpack
      roundRect(ctx, -24, -12, 13, 24, 5); ctx.fill();
      ctx.strokeStyle = "#3c2a18"; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(-24, -4); ctx.lineTo(-11, -4); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-24, 5); ctx.lineTo(-11, 5); ctx.stroke();
      ctx.fillStyle = "#2e2a26"; // held charge
      ctx.beginPath(); ctx.arc(16, 2, 8, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = EMBER; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(16, -6); ctx.quadraticCurveTo(20, -13, 24, -12); ctx.stroke();
      break;
    case "husk":
      cloak(40, 8, dark);
      ctx.fillStyle = body; ctx.fillRect(-17, -14, 34, 34);
      head(-22, 9);
      ctx.strokeStyle = dark; ctx.lineWidth = 5; // anchor arms
      ctx.beginPath(); ctx.moveTo(14, -4); ctx.lineTo(26, 14); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-14, -4); ctx.lineTo(-24, 12); ctx.stroke();
      ctx.strokeStyle = "#39424e"; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(27, 10, 9, 0.4, Math.PI - 0.4); ctx.stroke();
      ctx.fillStyle = "#9fb4a8"; // barnacles
      for (const [bx, by] of [[-10, 4], [6, 10], [-2, -8]]) {
        ctx.beginPath(); ctx.arc(bx, by, 3.4, 0, Math.PI * 2); ctx.fill();
      }
      break;
    case "skitter":
      ctx.strokeStyle = dark; ctx.lineWidth = 3.5; // crab legs
      for (const s of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.moveTo(s * 10, 6 + i * 4);
          ctx.lineTo(s * 22, 12 + i * 5);
          ctx.lineTo(s * 26, 22);
          ctx.stroke();
        }
      }
      ctx.fillStyle = body; // low shell
      ctx.beginPath(); ctx.ellipse(0, 2, 19, 13, 0, Math.PI, 0); ctx.fill();
      ctx.fillRect(-19, 2, 38, 8);
      head(2, 6.5);
      ctx.fillStyle = BLOOD;
      ctx.beginPath(); ctx.arc(3, 0, 2, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#d9dee6"; ctx.lineWidth = 3; // shell knives
      ctx.beginPath(); ctx.moveTo(14, 6); ctx.lineTo(25, -4); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-14, 6); ctx.lineTo(-24, -2); ctx.stroke();
      break;
    case "hexer":
      cloak(30, 16, dark);
      ctx.fillStyle = body; ctx.fillRect(-10, -14, 20, 28);
      head(-22, 7.5);
      ctx.fillStyle = dark; // tall salt hat
      ctx.beginPath(); ctx.moveTo(-11, -27); ctx.lineTo(2, -46); ctx.lineTo(11, -27); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "#cbb8ea"; ctx.lineWidth = 3; // hex wand
      ctx.beginPath(); ctx.moveTo(12, 6); ctx.lineTo(24, -14); ctx.stroke();
      ctx.fillStyle = "#cbb8ea";
      ctx.beginPath(); ctx.arc(25, -16, 4.5, 0, Math.PI * 2); ctx.fill();
      break;
    case "slinger":
      cloak(28, 12, dark);
      ctx.fillStyle = body; ctx.fillRect(-10, -14, 20, 28);
      head(-22, 7.5);
      ctx.strokeStyle = skin; ctx.lineWidth = 5; // raised sling arm
      ctx.beginPath(); ctx.moveTo(8, -8); ctx.lineTo(20, -24); ctx.stroke();
      ctx.strokeStyle = "#3c2a18"; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(24, -28, 9, 0, Math.PI * 1.5); ctx.stroke();
      ctx.fillStyle = "#39424e";
      ctx.beginPath(); ctx.arc(31, -21, 4, 0, Math.PI * 2); ctx.fill();
      break;
    case "captain":
      ctx.fillStyle = "#5c1f18"; // cape
      ctx.beginPath();
      ctx.moveTo(-20, 24); ctx.lineTo(-12, -14); ctx.lineTo(8, -14); ctx.lineTo(14, 24);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = body; ctx.fillRect(-13, -16, 26, 32);
      head(-24, 8.5);
      ctx.strokeStyle = "#d9dee6"; ctx.lineWidth = 4; // horned helm
      ctx.beginPath(); ctx.arc(-11, -30, 8, Math.PI * 0.6, Math.PI * 1.5); ctx.stroke();
      ctx.beginPath(); ctx.arc(11, -30, 8, Math.PI * 1.5, Math.PI * 0.4, true); ctx.stroke();
      ctx.fillStyle = "#39424e"; ctx.fillRect(-9, -33, 18, 7);
      ctx.strokeStyle = "#e8edf2"; ctx.lineWidth = 4; // sabre
      ctx.beginPath(); ctx.moveTo(13, 4); ctx.quadraticCurveTo(28, -4, 30, -20); ctx.stroke();
      ctx.fillStyle = EMBER; ctx.beginPath(); ctx.arc(0, -4, 4.5, 0, Math.PI * 2); ctx.fill();
      break;
    default:
      cloak(28, 12, dark);
      head(-22);
  }
  ctx.restore();
}

function drawUnits(ctx, game, t) {
  const { state } = game;
  const active = activeUnit(state);
  // Kegs first, under feet.
  for (const keg of state.kegs) {
    const cx = BOARD_X + keg.x * TILE + 32;
    const cy = BOARD_Y + keg.y * TILE + 42;
    ctx.fillStyle = "#7d5834";
    roundRect(ctx, cx - 11, cy - 12, 22, 24, 6); ctx.fill();
    ctx.strokeStyle = "#3c2a18"; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(cx - 11, cy - 3); ctx.lineTo(cx + 11, cy - 3); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx - 11, cy + 5); ctx.lineTo(cx + 11, cy + 5); ctx.stroke();
    ctx.fillStyle = EMBER;
    ctx.beginPath(); ctx.arc(cx, cy - 16, 3.5 + Math.sin(t / 90) * 1.2, 0, Math.PI * 2); ctx.fill();
  }
  const sorted = [...state.units].filter((u) => u.alive).sort((a, b) => a.y - b.y);
  for (const u of sorted) {
    const pos = game.animPos.get(u.uid) || { x: u.x, y: u.y };
    const cx = BOARD_X + pos.x * TILE + 32;
    const cy = BOARD_Y + pos.y * TILE + 36;
    // Thick base rings keep heroes and foes apart even at thumbnail size.
    ctx.strokeStyle = u.side === "hero" ? "rgba(255,244,214,0.95)" : "rgba(122,18,12,0.95)";
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.ellipse(cx, cy + 23, 21, 7, 0, 0, Math.PI * 2); ctx.stroke();
    if (active && u.uid === active.uid && !state.over) {
      ctx.strokeStyle = "#ffe27a";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 23, 26 + Math.sin(t / 260) * 2.5, 9, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    const flash = game.flashes.get(u.uid);
    drawUnitFigure(ctx, u, cx, cy, 1.14, t);
    if (flash && flash > 0) {
      ctx.fillStyle = `rgba(255,240,220,${Math.min(0.75, flash)})`;
      ctx.beginPath(); ctx.ellipse(cx, cy - 4, 20, 27, 0, 0, Math.PI * 2); ctx.fill();
    }
    // HP bar with numbers: readable when the screenshot shrinks.
    const bw = 46;
    const bx = cx - bw / 2;
    const by = cy - 46;
    ctx.fillStyle = "rgba(8,14,20,0.82)";
    roundRect(ctx, bx - 2, by - 2, bw + 4, 11, 4); ctx.fill();
    ctx.fillStyle = u.side === "hero" ? "#67c46a" : BLOOD;
    const frac = Math.max(0, u.hp / u.maxHp);
    if (frac > 0) { roundRect(ctx, bx, by, bw * frac, 7, 3); ctx.fill(); }
    text(ctx, `${u.hp}`, cx, by + 7, 10, "#ffffff", 800, "center");
    // Status pips.
    let pipX = cx - 16;
    const pip = (color, glyph) => {
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(pipX, by - 9, 7, 0, Math.PI * 2); ctx.fill();
      text(ctx, glyph, pipX, by - 5.5, 10, INK, 900, "center");
      pipX += 17;
    };
    if (u.marked > 0) pip("#ffd98a", "!");
    if (u.weakened > 0) pip("#cbb8ea", "v");
    if (u.slowed > 0) pip("#8fe3d4", "~");
    if (u.cooldown > 0 && u.side === "hero") pip("rgba(207,232,221,0.9)", `${u.cooldown}`);
  }
}

function drawQueue(ctx, game, t) {
  const { state } = game;
  text(ctx, "Turn order", BOARD_X, 96, 15, FOAM, 700);
  const chipW = 80;
  state.queue.forEach((u, i) => {
    const x = BOARD_X + i * (chipW + 4);
    if (x + chipW > PANEL_X - 8) return;
    const y = 104;
    const isActive = i === state.turnIndex && u.alive;
    const done = i < state.turnIndex || !u.alive;
    ctx.fillStyle = isActive ? "rgba(232,163,75,0.22)" : PANEL;
    roundRect(ctx, x, y, chipW, 38, 8); ctx.fill();
    ctx.strokeStyle = isActive ? EMBER : PANEL_LINE;
    ctx.lineWidth = isActive ? 2.5 : 1.5;
    roundRect(ctx, x, y, chipW, 38, 8); ctx.stroke();
    ctx.save();
    if (done) ctx.globalAlpha = 0.38;
    drawUnitFigure(ctx, u, x + 16, y + 22, 0.48, t);
    text(ctx, u.name.replace("Captain ", ""), x + 30, y + 17, 11.5, PAPER, 700);
    text(ctx, `spd ${CLASSES[u.classId].speed}`, x + 30, y + 32, 10.5, FOAM, 500);
    ctx.restore();
    if (isActive) {
      ctx.fillStyle = EMBER;
      ctx.beginPath();
      ctx.moveTo(x + chipW / 2 - 6, y - 7);
      ctx.lineTo(x + chipW / 2 + 6, y - 7);
      ctx.lineTo(x + chipW / 2, y - 1);
      ctx.closePath(); ctx.fill();
    }
  });
}

function statLine(ctx, label, value, x, y) {
  text(ctx, label, x, y, 14, FOAM, 500);
  text(ctx, value, PANEL_X + PANEL_W - 22, y, 15, PAPER, 750, "right");
}

function drawPanel(ctx, game, t) {
  const { state } = game;
  const active = activeUnit(state);
  ctx.fillStyle = PANEL;
  roundRect(ctx, PANEL_X, 104, PANEL_W, 556, 14); ctx.fill();
  ctx.strokeStyle = PANEL_LINE; ctx.lineWidth = 1.5;
  roundRect(ctx, PANEL_X, 104, PANEL_W, 556, 14); ctx.stroke();
  const x = PANEL_X + 22;
  let y = 140;

  if (game.forecast && game.forecastTarget && active) {
    const f = game.forecast;
    const target = game.forecastTarget;
    text(ctx, game.mode === "ability" ? CLASSES[active.classId].ability.name : "Attack forecast", x, y, 21, EMBER, 800);
    y += 30;
    drawUnitFigure(ctx, active, x + 34, y + 26, 0.95, t);
    text(ctx, "vs", x + 84, y + 30, 18, FOAM, 700, "center");
    drawUnitFigure(ctx, target, x + 140, y + 26, 0.95, t);
    text(ctx, `${active.name} · ${CLASSES[active.classId].name}`, x + 196, y + 12, 16, PAPER, 750);
    text(ctx, `${target.name} · ${CLASSES[target.classId].name}`, x + 196, y + 36, 16, PAPER, 750);
    text(ctx, `HP ${active.hp}/${active.maxHp}`, x + 196, y + 58, 14, FOAM, 600);
    text(ctx, `HP ${target.hp}/${target.maxHp}`, x + 300, y + 58, 14, FOAM, 600);
    y += 92;
    const rows = [
      ["Hit chance", `${f.hit}%`],
      ["Damage", `${f.damage}${f.kills ? "  — lethal" : ""}`],
      ["Critical", `${f.critChance}% for ${f.critDamage}`],
      ["Counter", f.counter ? `${f.counter.hit}% for ${f.counter.damage}${f.counter.kills ? " — lethal" : ""}` : f.kills ? "none — target dies first" : "none — out of reach"],
    ];
    for (const [label, value] of rows) {
      statLine(ctx, label, value, x, y);
      y += 27;
    }
    if (f.reasons.length) {
      y += 2;
      y = wrap(ctx, f.reasons.join(" · "), x, y, PANEL_W - 44, 14, EMBER, 19, 600) + 12;
    }
    y += 6;
    y = wrap(ctx, game.mode === "ability"
      ? CLASSES[active.classId].ability.blurb
      : "Click the target again, or press Enter, to strike. Esc steps back.", x, y, PANEL_W - 44, 14.5, FOAM, 20) + 22;
    ctx.strokeStyle = PANEL_LINE;
    ctx.beginPath(); ctx.moveTo(x, y - 8); ctx.lineTo(PANEL_X + PANEL_W - 22, y - 8); ctx.stroke();
    const targetTerrain = TERRAIN[state.grid[target.y][target.x]];
    statLine(ctx, "Distance", `${f.distance} tiles`, x, y + 14);
    statLine(ctx, "Target ground", targetTerrain.name, x, y + 41);
    statLine(ctx, "Target armour", `${CLASSES[target.classId].armor}`, x, y + 68);
    const after = f.kills
      ? `${target.name} falls if this lands. No counter follows a killing blow.`
      : f.counter && f.counter.kills
        ? `Warning: the counter could drop ${active.name}. Move or mark first.`
        : `${target.name} survives on ${Math.max(0, target.hp - f.damage)} HP if this lands.`;
    wrap(ctx, after, x, y + 100, PANEL_W - 44, 14.5, EMBER, 20, 600);
  } else if (active) {
    const cls = CLASSES[active.classId];
    text(ctx, active.side === "hero" ? "Your move" : "Enemy move", x, y, 15, active.side === "hero" ? EMBER : BLOOD, 800);
    y += 34;
    drawUnitFigure(ctx, active, x + 40, y + 30, 1.15, t);
    text(ctx, active.name, x + 92, y + 8, 26, PAPER, 800, "left", "Georgia, serif");
    text(ctx, `${cls.name} · ${cls.weapon}`, x + 92, y + 34, 15, FOAM, 600);
    text(ctx, `HP ${active.hp}/${active.maxHp}`, x + 92, y + 58, 16, active.hp <= 8 ? BLOOD : PAPER, 750);
    y += 96;
    const rows = [
      ["Move", `${cls.move}${active.slowed > 0 ? " (slowed)" : ""}`],
      ["Range", cls.range[0] === cls.range[1] ? `${cls.range[0]}` : `${cls.range[0]}–${cls.range[1]}`],
      ["Damage", `${cls.damage}${active.weakened > 0 ? " (weakened)" : ""}`],
      ["Armour", `${cls.armor}`],
      ["Speed", `${cls.speed}`],
    ];
    for (const [label, value] of rows) { statLine(ctx, label, value, x, y); y += 26; }
    y += 8;
    text(ctx, cls.ability.name, x, y, 17, EMBER, 800);
    text(ctx, active.cooldown > 0 ? `ready in ${active.cooldown}` : "ready", x + PANEL_W - 44, y, 14,
      active.cooldown > 0 ? FOAM : "#67c46a", 750, "right");
    y += 8;
    y = wrap(ctx, cls.ability.blurb, x, y + 16, PANEL_W - 44, 14.5, FOAM, 20) + 26;
    y = wrap(ctx, cls.blurb, x, y, PANEL_W - 44, 14.5, "rgba(207,232,221,0.75)", 20) + 16;
  }

  // Cursor terrain readout, pinned low in the panel.
  if (game.cursor && state.grid[game.cursor.y]) {
    const glyph = state.grid[game.cursor.y][game.cursor.x];
    const terrain = TERRAIN[glyph];
    const occ = unitAt(state, game.cursor.x, game.cursor.y);
    const ty = 596;
    ctx.strokeStyle = PANEL_LINE;
    ctx.beginPath(); ctx.moveTo(x, ty - 22); ctx.lineTo(PANEL_X + PANEL_W - 22, ty - 22); ctx.stroke();
    text(ctx, terrain.name, x, ty, 16, PAPER, 750);
    const bits = [];
    if (terrain.passable) bits.push(`move cost ${terrain.cost}`);
    else bits.push("impassable");
    if (terrain.cover) bits.push(`cover -${terrain.cover}%`);
    if (terrain.height > 0) bits.push("high ground");
    text(ctx, bits.join(" · "), x, ty + 22, 14, FOAM, 550);
    if (occ) text(ctx, `${occ.name} stands here · HP ${occ.hp}/${occ.maxHp}`, x, ty + 44, 14, EMBER, 650);
  }
  void terrainAt;
}

function drawButtons(ctx, game) {
  game.buttons = [];
  if (game.screen !== "battle") return;
  const { state } = game;
  const active = activeUnit(state);
  const mine = game.phase === "player" && active && active.side === "hero" && !state.over;
  const defs = [
    { id: "attack", label: "Attack  [1]", enabled: mine && !active.acted, hot: game.mode === "attack" },
    { id: "ability", label: "Ability  [2]", enabled: mine && !active.acted && active.cooldown <= 0, hot: game.mode === "ability" },
    { id: "wait", label: "End turn  [Space]", enabled: mine, hot: false },
    { id: "danger", label: game.dangerOn ? "Danger zone on  [D]" : "Danger zone  [D]", enabled: true, hot: game.dangerOn },
    { id: "help", label: "Help  [H]", enabled: true, hot: false },
  ];
  const bw = 148, bh = 40, gap = 10;
  let x = BOARD_X;
  const y = 752 - bh;
  for (const def of defs) {
    const w = def.id === "wait" || def.id === "danger" ? 178 : bw;
    ctx.fillStyle = def.hot ? "rgba(232,163,75,0.30)" : PANEL;
    roundRect(ctx, x, y, w, bh, 9); ctx.fill();
    ctx.strokeStyle = def.hot ? EMBER : PANEL_LINE;
    ctx.lineWidth = def.hot ? 2.5 : 1.5;
    roundRect(ctx, x, y, w, bh, 9); ctx.stroke();
    text(ctx, def.label, x + w / 2, y + 26, 15, def.enabled ? PAPER : "rgba(207,232,221,0.4)", 700, "center");
    game.buttons.push({ ...def, x, y, w, h: bh });
    x += w + gap;
  }
}

function drawHeader(ctx, game) {
  const { state } = game;
  text(ctx, "TIDEBOUND CAUSEWAY", BOARD_X, 40, 27, PAPER, 800, "left", "Georgia, serif");
  text(ctx, state.map.title, BOARD_X, 66, 16, EMBER, 700);
  text(ctx, state.map.objective, BOARD_X + 232, 66, 15.5, FOAM, 550);
  const tideNext = [3, 6].find((r) => r > state.round);
  const pill = `Round ${state.round} · par ${state.map.par}` +
    (tideNext ? ` · tide floods in ${tideNext - state.round} round${tideNext - state.round === 1 ? "" : "s"}` : " · tide at its height");
  ctx.font = "700 15px Segoe UI, system-ui, sans-serif";
  const w = ctx.measureText(pill).width + 30;
  ctx.fillStyle = PANEL;
  roundRect(ctx, PANEL_X + PANEL_W - w, 18, w, 34, 17); ctx.fill();
  ctx.strokeStyle = EMBER; ctx.lineWidth = 1.5;
  roundRect(ctx, PANEL_X + PANEL_W - w, 18, w, 34, 17); ctx.stroke();
  text(ctx, pill, PANEL_X + PANEL_W - w / 2, 41, 15, PAPER, 700, "center");
  text(ctx, `Score ${game.score}`, PANEL_X + PANEL_W, 78, 16, FOAM, 700, "right");
  text(ctx, `Heroes ${state.units.filter((u) => u.alive && u.side === "hero").length}/4 · Foes ${state.units.filter((u) => u.alive && u.side === "enemy").length}`, PANEL_X + PANEL_W, 100 - 4, 14.5, FOAM, 600, "right");
}

function drawLog(ctx, game) {
  const lines = game.state.log.slice(-2);
  lines.forEach((line, i) => {
    text(ctx, line, BOARD_X, 684 + i * 20, 15, i === lines.length - 1 ? PAPER : "rgba(207,232,221,0.65)", 550);
  });
  text(ctx, "Click a blue tile to move · click a bracketed foe to preview, again to strike · arrows + Enter work too",
    BOARD_X, 792, 13.5, "rgba(207,232,221,0.55)", 500);
}

function drawFloaters(ctx, game, t) {
  for (const p of game.projectiles) {
    ctx.strokeStyle = p.color;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(p.x - p.vx * 0.045, p.y - p.vy * 0.045);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, 4, 0, Math.PI * 2); ctx.fill();
  }
  for (const fl of game.floaters) {
    const age = (t - fl.born) / 1100;
    if (age > 1) continue;
    ctx.globalAlpha = 1 - age * age;
    text(ctx, fl.text, fl.x, fl.y - age * 44, fl.size || 21, fl.color, 900, "center", "Georgia, serif");
    ctx.globalAlpha = 1;
  }
  if (game.banner && t < game.banner.until) {
    const remain = (game.banner.until - t) / 400;
    ctx.globalAlpha = Math.min(1, remain);
    ctx.fillStyle = "rgba(8,16,24,0.72)";
    ctx.fillRect(0, 330, VIEW_W, 92);
    ctx.fillStyle = EMBER;
    ctx.fillRect(0, 330, VIEW_W, 3);
    ctx.fillRect(0, 419, VIEW_W, 3);
    text(ctx, game.banner.title, VIEW_W / 2, 378, 40, PAPER, 800, "center", "Georgia, serif");
    if (game.banner.sub) text(ctx, game.banner.sub, VIEW_W / 2, 406, 17, FOAM, 600, "center");
    ctx.globalAlpha = 1;
  }
}

function drawTitle(ctx, game, t) {
  drawBackdrop(ctx, t);
  // A posed causeway strip behind the title: the game itself, not clip art.
  const state = game.state;
  for (let y = 0; y < GRID_H; y++) {
    for (let x = 0; x < GRID_W; x++) drawTile(ctx, state, x, y, t);
  }
  ctx.fillStyle = "rgba(7,16,24,0.55)";
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  for (const u of state.units.filter((v) => v.alive)) {
    drawUnitFigure(ctx, u, BOARD_X + u.x * TILE + 32, BOARD_Y + u.y * TILE + 36, 1, t);
  }
  text(ctx, "TIDEBOUND", VIEW_W / 2, 168, 92, PAPER, 800, "center", "Georgia, serif");
  text(ctx, "CAUSEWAY", VIEW_W / 2, 252, 92, EMBER, 800, "center", "Georgia, serif");
  text(ctx, "Four wardens. One flooding road. Every forecast honest; the tide is not.",
    VIEW_W / 2, 300, 21, FOAM, 600, "center");
  const lines = [
    "Units act in initiative order — the queue at the top never lies.",
    "Move on blue tiles, preview every strike, shove foes into the deep channel.",
    "Low ground floods on rounds 3 and 6. Three maps, one captain, no mercy.",
  ];
  lines.forEach((line, i) => text(ctx, line, VIEW_W / 2, 348 + i * 30, 18, PAPER, 550, "center"));
  // Campaign cards.
  MAPS.forEach((map, i) => {
    const x = 190 + i * 310;
    const y = 468;
    ctx.fillStyle = PANEL;
    roundRect(ctx, x, y, 280, 118, 14); ctx.fill();
    ctx.strokeStyle = i === 0 ? EMBER : PANEL_LINE;
    ctx.lineWidth = i === 0 ? 2.5 : 1.5;
    roundRect(ctx, x, y, 280, 118, 14); ctx.stroke();
    text(ctx, map.title, x + 20, y + 36, 18, PAPER, 800);
    wrap(ctx, map.objective, x + 20, y + 64, 240, 15, FOAM, 21);
    text(ctx, `par ${map.par} rounds`, x + 20, y + 104, 14, EMBER, 700);
  });
  const bx = VIEW_W / 2 - 170;
  const by = 632;
  ctx.fillStyle = EMBER;
  roundRect(ctx, bx, by, 340, 62, 14); ctx.fill();
  text(ctx, "Take the causeway  [Enter]", VIEW_W / 2, by + 40, 22, INK, 850, "center");
  game.buttons = [{ id: "start", x: bx, y: by, w: 340, h: 62, enabled: true }];
  text(ctx, "Mouse or keyboard · H for help · M for sound", VIEW_W / 2, 740, 16, FOAM, 550, "center");
}

function drawOverlayScreen(ctx, game, t) {
  drawBattle(ctx, game, t);
  ctx.fillStyle = "rgba(7,16,24,0.68)";
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = "rgba(10,24,34,0.94)";
  roundRect(ctx, 250, 150, 780, 580, 20); ctx.fill();
  ctx.strokeStyle = "rgba(232,163,75,0.65)";
  ctx.lineWidth = 2;
  roundRect(ctx, 250, 150, 780, 580, 20); ctx.stroke();
  const { screen, state } = game;
  const title = screen === "victory" ? "The causeway holds"
    : screen === "defeat" ? "The tide takes the road"
      : `${state.map.title} — cleared`;
  text(ctx, title, VIEW_W / 2, 250, 58, screen === "defeat" ? BLOOD : PAPER, 800, "center", "Georgia, serif");
  const sub = screen === "victory"
    ? "Captain Vane is broken and the beacon burns again."
    : screen === "defeat"
      ? "The wardens fall, but the lanterns can be lit again."
      : "The wardens catch their breath. Wounds mend by half.";
  text(ctx, sub, VIEW_W / 2, 298, 20, FOAM, 600, "center");
  const rows = [
    [`Rounds taken (par ${state.map.par})`, `${state.round}`],
    ["Heroes standing", `${state.units.filter((u) => u.alive && u.side === "hero").length} of 4`],
    ["Score", `${game.score}`],
  ];
  rows.forEach(([label, value], i) => {
    text(ctx, label, VIEW_W / 2 - 190, 368 + i * 38, 19, FOAM, 550);
    text(ctx, value, VIEW_W / 2 + 190, 368 + i * 38, 20, PAPER, 800, "right");
  });
  // Surviving heroes take a bow.
  state.units.filter((u) => u.side === "hero").forEach((u, i) => {
    ctx.save();
    if (!u.alive) ctx.globalAlpha = 0.3;
    drawUnitFigure(ctx, u, VIEW_W / 2 - 150 + i * 100, 540, 1.25, t);
    ctx.restore();
    text(ctx, u.alive ? `${u.name} ${u.hp} HP` : `${u.name} fell`, VIEW_W / 2 - 150 + i * 100, 592, 15, FOAM, 650, "center");
  });
  const label = screen === "mapclear" ? "Onward  [Enter]" : "Play again  [Enter]";
  const bx = VIEW_W / 2 - 160;
  const by = 636;
  ctx.fillStyle = EMBER;
  roundRect(ctx, bx, by, 320, 58, 14); ctx.fill();
  text(ctx, label, VIEW_W / 2, by + 38, 21, INK, 850, "center");
  game.buttons = [{ id: "advance", x: bx, y: by, w: 320, h: 58, enabled: true }];
}

function drawHelp(ctx, game) {
  ctx.fillStyle = "rgba(7,16,24,0.82)";
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const x = 240, y = 90, w = 800, h = 620;
  ctx.fillStyle = PANEL;
  roundRect(ctx, x, y, w, h, 18); ctx.fill();
  ctx.strokeStyle = EMBER; ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 18); ctx.stroke();
  text(ctx, "How the causeway is fought", x + 40, y + 58, 32, PAPER, 800, "left", "Georgia, serif");
  const lines = [
    ["Initiative", "Every unit acts once per round, fastest first. The queue at the top shows who is next; gold is acting now."],
    ["Your activation", "Move up to your Move on blue tiles, and attack or use your ability, in either order. Space ends the turn early."],
    ["Forecasts", "Click a red-bracketed foe to see hit chance, damage, crit and counter before you commit. Click again to strike."],
    ["Terrain", "High stone (chevron): +10% hit, +2 damage. Reeds: -20% to be shot. Shallows cost 2 to cross. Deep channel is impassable — but a shove into it hurts."],
    ["The tide", "Amber dashed tiles flood next: stone becomes shallows on round 3, shallows become deep on round 6. Standing in deepening water costs 5 HP."],
    ["Combos", "Flare Mark strips cover and adds +4 to every hit. Surge and Shield Slam shove foes into stone or sea. A keg bursts for 11 in 3x3 when Bram next acts — allies included."],
    ["Danger zone", "Press D to paint every tile an enemy could strike next activation. Plan your endings there."],
    ["Keys", "Arrows/WASD cursor · Enter select/strike · 1 attack · 2 ability · Space end turn · Esc cancel · D danger · R restart map · M sound · H help"],
  ];
  let yy = y + 104;
  for (const [head, body] of lines) {
    text(ctx, head, x + 40, yy, 17, EMBER, 800);
    yy = wrap(ctx, body, x + 40, yy + 24, w - 80, 16, PAPER, 22) + 34;
  }
  text(ctx, "Press H or Esc to return", x + w / 2, y + h - 26, 16, FOAM, 650, "center");
  void game;
}

function drawBattle(ctx, game, t) {
  drawBackdrop(ctx, t);
  drawHeader(ctx, game);
  drawQueue(ctx, game, t);
  // Board frame.
  ctx.fillStyle = "#2c2118";
  roundRect(ctx, BOARD_X - 8, BOARD_Y - 8, GRID_W * TILE + 16, GRID_H * TILE + 16, 12); ctx.fill();
  ctx.strokeStyle = "rgba(232,163,75,0.5)";
  ctx.lineWidth = 2;
  roundRect(ctx, BOARD_X - 8, BOARD_Y - 8, GRID_W * TILE + 16, GRID_H * TILE + 16, 12); ctx.stroke();
  ctx.save();
  if (game.shake > 0) {
    ctx.translate((Math.random() - 0.5) * game.shake, (Math.random() - 0.5) * game.shake);
  }
  for (let y = 0; y < GRID_H; y++) {
    for (let x = 0; x < GRID_W; x++) drawTile(ctx, game.state, x, y, t);
  }
  drawOverlays(ctx, game, t);
  drawUnits(ctx, game, t);
  ctx.restore();
  drawPanel(ctx, game, t);
  drawLog(ctx, game);
  drawButtons(ctx, game);
  drawFloaters(ctx, game, t);
}

export function draw(ctx, game, t) {
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  if (game.screen === "title") drawTitle(ctx, game, t);
  else if (game.screen === "battle") drawBattle(ctx, game, t);
  else drawOverlayScreen(ctx, game, t);
  if (game.help) drawHelp(ctx, game);
}

export { key };
