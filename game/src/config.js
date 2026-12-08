// Lighthouse Cup — shared constants: pitch geometry, teams, match rules, tuning.
// Every number the simulation and the renderer agree on lives here, so a balance
// change is one edit and the screenshots always match the rules.
export const CANVAS_WIDTH = 1280;
export const CANVAS_HEIGHT = 720;

// The pitch sits inside the stands; the top strip is the scoreboard's home.
export const FIELD = {
  x: 96,
  y: 118,
  width: 1088,
  height: 524,
};
export const GOAL = {
  width: 116, // mouth, along the goal line
  depth: 26, // how far the net sticks out behind the line
  postRadius: 5,
};
export const BALL_RADIUS = 9;
export const PLAYER_RADIUS = 15;

// A full match is 90 game-minutes. One real second plays one game-minute, so a
// match lasts about a minute and a half of real play — short enough to finish,
// long enough for a comeback.
export const MATCH_MINUTES = 90;
export const MINUTES_PER_SECOND = 1;

// Movement, in pitch pixels per second.
export const PLAYER = {
  walkSpeed: 168,
  sprintSpeed: 258,
  dribbleSpeed: 196,
  accel: 1500,
  tackleRadius: 30,
  tackleCooldown: 0.9,
  stealChance: 0.55,
  // Slide tackle: a lunging steal. Fast and long, but a miss leaves the
  // tackler on the ground for a beat, and it has its own cooldown.
  slideSpeed: 540,
  slideTime: 0.28,
  slideCooldown: 1.4,
  slideRadius: 40,
  slideStealChance: 0.75,
  stumbleTime: 0.7,
};

// Charged shots: hold K, release to shoot. A full charge is faster and rises
// higher, but the spread grows, so a wild blast can miss the target.
export const SHOT = {
  chargeMax: 1.0, // seconds to a full charge
  minPower: 0.55, // a tap is a placed shot, not a pea-roller
  maxPower: 1.25,
  baseSpread: 0.05, // radians, at minimum power
  fullSpread: 0.22, // radians, at full power
};

// Through balls: a pass into space ahead of a runner, not at their feet.
export const THROUGH = {
  lead: 0.9, // seconds of the runner's motion to aim ahead of
  speedBonus: 120,
};

// Halftime: one break at 45', two fresh legs per team. A sub restores a tired
// outfielder to full stamina and takes their formation slot.
export const SUBS = {
  halftimeMinute: 45,
  perTeam: 2,
  bench: [
    { role: 'MF', number: 7 },
    { role: 'FW', number: 11 },
  ],
};

// Stamina: sprinting drains, walking and standing refill. An empty tank walks.
export const STAMINA = {
  max: 100,
  sprintDrain: 26,
  regen: 13,
  exhaustedBelow: 12,
};

// Ball: ground friction, air drag, gravity for lifted shots, and kick powers.
export const BALL = {
  friction: 0.55, // per second, ground roll
  airDrag: 0.12,
  gravity: 1500, // px/s^2 on the lifted (z) axis
  maxSpeed: 980,
  passSpeed: 560,
  passLead: 0.35, // seconds of the receiver's motion to aim ahead of
  shootSpeed: 860,
  shootLift: 260,
  dribbleGap: 22, // ball sits this far ahead of its carrier
};

// Original clubs for the Lighthouse Cup final. No real team, league or player
// names anywhere in this game.
export const TEAMS = [
  {
    id: 'home',
    name: '灯塔港',
    short: 'LHP',
    latin: 'Lighthouse Port',
    primary: '#1d6fd1',
    secondary: '#ffffff',
    trim: '#ffd23e',
    attackRight: true,
  },
  {
    id: 'away',
    name: '星帆联',
    short: 'XFL',
    latin: 'Star Sail United',
    primary: '#e4572e',
    secondary: '#ffe9d6',
    trim: '#17252e',
    attackRight: false,
  },
];

// 5-a-side: goalkeeper, two defenders, one midfielder, one forward. Anchors are
// fractions of the pitch (0..1 from the team's own goal line), so the same shape
// works for either side.
export const FORMATION = [
  { role: 'GK', number: 1, x: 0.045, y: 0.5 },
  { role: 'DF', number: 2, x: 0.26, y: 0.28 },
  { role: 'DF', number: 3, x: 0.26, y: 0.72 },
  { role: 'MF', number: 8, x: 0.48, y: 0.5 },
  { role: 'FW', number: 9, x: 0.68, y: 0.5 },
];

// Crowd and celebration.
export const CROWD = {
  rows: 3,
  excitementDecay: 0.25, // per second after a goal
};

// Fixed-step simulation: the loop always steps the world at this rate.
export const STEP = 1 / 60;
