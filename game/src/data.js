// Tidebound Causeway — static design data: terrain, unit classes, and the three maps.
// Everything the balance depends on lives here so the engine stays honest and testable.

export const GRID_W = 12;
export const GRID_H = 8;
export const TILE = 64;
export const BOARD_X = 16;
export const BOARD_Y = 148;

// Terrain keyed by the map glyphs below.
// cost: movement points to enter. cover: ranged hit penalty for a defender standing here.
// height: elevation tier (high ground grants accuracy and damage). passable false = deep water / rock.
export const TERRAIN = {
  ".": { name: "Causeway stone", cost: 1, cover: 0, height: 0, passable: true },
  H: { name: "High stone", cost: 1, cover: 0, height: 1, passable: true },
  R: { name: "Reed bed", cost: 2, cover: 20, height: 0, passable: true },
  "~": { name: "Shallows", cost: 2, cover: 0, height: 0, passable: true },
  B: { name: "Bridge planks", cost: 1, cover: 0, height: 0, passable: true },
  S: { name: "Beacon shrine", cost: 1, cover: 10, height: 1, passable: true },
  D: { name: "Deep channel", cost: 99, cover: 0, height: -1, passable: false },
  "#": { name: "Broken pillar", cost: 99, cover: 0, height: 1, passable: false },
};

// Unit classes. range is [min, max] in Manhattan tiles. speed sets initiative order.
// ability: the one signature move each class carries, with its cooldown in rounds.
export const CLASSES = {
  warden: {
    name: "Warden", side: "hero", hp: 38, move: 4, range: [1, 1], damage: 11, armor: 3, speed: 5,
    color: "#e8b34b", dark: "#8a5a1d", weapon: "Oath maul",
    ability: { name: "Shield Slam", cooldown: 3, blurb: "Melee hit that knocks the target back 2 tiles. Walls and deep water add 6 damage." },
    blurb: "Holds the line. Armour turns aside 3 of every hit.",
  },
  archer: {
    name: "Lantern Archer", side: "hero", hp: 24, move: 4, range: [2, 4], damage: 9, armor: 0, speed: 8,
    color: "#f2d492", dark: "#9a742f", weapon: "Lantern bow",
    ability: { name: "Flare Mark", cooldown: 2, blurb: "Mark an enemy in range: it takes +4 from every hit and loses reed cover until your next turn." },
    blurb: "Shoots over the shallows. Cannot fire point-blank.",
  },
  tidecaller: {
    name: "Tidecaller", side: "hero", hp: 26, move: 4, range: [1, 3], damage: 8, armor: 1, speed: 6,
    color: "#57c4ad", dark: "#1f6f5f", weapon: "Surge staff",
    ability: { name: "Surge", cooldown: 2, blurb: "Push or pull a unit within 3 tiles by 2 tiles. Shoving a foe into deep water or stone adds 6 damage." },
    blurb: "Walks the shallows at full speed; the tide answers her.",
  },
  sapper: {
    name: "Sapper", side: "hero", hp: 28, move: 4, range: [2, 3], damage: 7, armor: 1, speed: 4,
    color: "#e08a3c", dark: "#8a4d1a", weapon: "Lobbed charges",
    ability: { name: "Powder Keg", cooldown: 3, blurb: "Plant a keg within 3 tiles. It bursts for 11 in a 3x3 square when your next turn begins." },
    blurb: "Slow, cheerful, and carrying far too much powder.",
  },
  husk: {
    name: "Husk Brute", side: "enemy", hp: 28, move: 3, range: [1, 1], damage: 9, armor: 2, speed: 3,
    color: "#7d8aa0", dark: "#3c4657", weapon: "Drowned anchor",
    ability: { name: "Crushing Blow", cooldown: 3, blurb: "A heavier swing that also slows the target." },
    blurb: "Slow as the tide, and just as patient.",
  },
  skitter: {
    name: "Skitter", side: "enemy", hp: 16, move: 6, range: [1, 1], damage: 6, armor: 0, speed: 9,
    color: "#a8b8c8", dark: "#54687c", weapon: "Shell knives",
    ability: { name: "Flank Bite", cooldown: 2, blurb: "+5 damage when another enemy stands beside the target." },
    blurb: "Fast, fragile, and always looking for a flank.",
  },
  hexer: {
    name: "Hexer", side: "enemy", hp: 19, move: 4, range: [2, 3], damage: 7, armor: 0, speed: 6,
    color: "#9a7fc4", dark: "#54407c", weapon: "Salt hex",
    ability: { name: "Withering Hex", cooldown: 3, blurb: "Weakens a hero: -4 damage until the hexer's next turn." },
    blurb: "Keeps her distance and unpicks your strength.",
  },
  slinger: {
    name: "Slinger", side: "enemy", hp: 17, move: 4, range: [2, 4], damage: 6, armor: 0, speed: 7,
    color: "#8fa3b8", dark: "#4a5a6c", weapon: "Lead sling",
    ability: { name: "Skipping Stone", cooldown: 3, blurb: "A shot that ricochets to a second hero for half damage." },
    blurb: "Hurls harbour lead from the high stone.",
  },
  captain: {
    name: "Captain Vane", side: "enemy", hp: 40, move: 4, range: [1, 1], damage: 11, armor: 2, speed: 5,
    color: "#c94f42", dark: "#6e241c", weapon: "Tidebrand sabre",
    ability: { name: "Rally the Drowned", cooldown: 4, blurb: "Heals nearby allies for 8. His presence adds +1 damage to adjacent allies." },
    blurb: "The Hollow Tide made flesh. Break him and the causeway holds.",
  },
};

export const HEROES = [
  { id: "mara", classId: "warden", name: "Mara" },
  { id: "ivo", classId: "archer", name: "Ivo" },
  { id: "sela", classId: "tidecaller", name: "Sela" },
  { id: "bram", classId: "sapper", name: "Bram" },
];

// Three maps. rows: 8 strings of 12 glyphs. flood: tiles that sink when the tide rises
// (round 3: stone -> shallows, round 6: shallows -> deep), listed as [x, y] pairs.
export const MAPS = [
  {
    id: "lantern-steps",
    title: "Map 1/3 · The Lantern Steps",
    objective: "Defeat the Hollow Tide raiding party.",
    par: 7,
    rows: [
      "....H..R....",
      "..R....~~.H.",
      ".H..##.~~...",
      "....#..B..R.",
      "..R....B....",
      "....~~.~~.H.",
      ".H..~~....R.",
      "....R...H...",
    ],
    heroes: [[1, 3], [0, 2], [1, 5], [0, 6]],
    enemies: [
      { classId: "skitter", at: [8, 2] },
      { classId: "husk", at: [9, 4] },
      { classId: "slinger", at: [10, 1] },
      { classId: "skitter", at: [8, 6] },
      { classId: "hexer", at: [10, 5] },
    ],
    flood: { 3: [[5, 3], [5, 4], [6, 0], [6, 7]], 6: [[7, 1], [7, 2], [7, 5], [7, 6]] },
  },
  {
    id: "reed-channels",
    title: "Map 2/3 · The Reed Channels",
    objective: "Break Captain Vane's vanguard — defeat every foe.",
    par: 8,
    rows: [
      "..R..DD..H..",
      ".H...DD.R...",
      "....RBB..#..",
      "..~~.BB..~~.",
      ".R~~....R...",
      "....##..~~H.",
      "..H...DD....",
      "....R.DD..R.",
    ],
    heroes: [[1, 3], [0, 1], [1, 5], [0, 6]],
    enemies: [
      { classId: "skitter", at: [8, 1] },
      { classId: "husk", at: [9, 3] },
      { classId: "captain", at: [10, 4] },
      { classId: "slinger", at: [10, 0] },
      { classId: "hexer", at: [9, 6] },
      { classId: "skitter", at: [7, 5] },
    ],
    flood: { 3: [[4, 3], [4, 4], [3, 6], [8, 4]], 6: [[6, 2], [6, 3], [5, 4], [9, 2]] },
  },
  {
    id: "beacon-shrine",
    title: "Map 3/3 · The Beacon Shrine",
    objective: "Defeat Captain Vane at the shrine. The tide will not wait.",
    par: 9,
    rows: [
      ".H...DD...H.",
      "....R.DD.R..",
      "..#...BB....",
      ".R..H.SB..#.",
      "....H.SB.R..",
      "..~~..BB....",
      ".H..R.DD..H.",
      "....~~DD....",
    ],
    heroes: [[1, 3], [0, 2], [1, 5], [0, 6]],
    enemies: [
      { classId: "skitter", at: [8, 2] },
      { classId: "husk", at: [9, 4] },
      { classId: "captain", at: [7, 3] },
      { classId: "hexer", at: [10, 1] },
      { classId: "slinger", at: [10, 6] },
      { classId: "skitter", at: [8, 5] },
    ],
    flood: { 3: [[5, 2], [5, 5], [4, 3], [4, 4]], 6: [[6, 2], [6, 5], [3, 3], [3, 4]] },
  },
];

export const TIDE_ROUNDS = [3, 6];
export const SCORE = { perMap: 400, perRoundUnderPar: 60, perHeroStanding: 120, perHpLeft: 2 };
