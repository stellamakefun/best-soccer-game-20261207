// Teams and players: who is on the pitch, where they stand, and what they can do.
// A player is a small record the simulation moves and the renderer draws; all
// behaviour (running, tackling, shooting) lives in ai.js and main.js.
import { FIELD, FORMATION, PLAYER, PLAYER_RADIUS, STAMINA, TEAMS } from './config.js';

/** A seeded generator so screenshot scenes replay exactly. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makePlayer(team, formation, index) {
  return {
    id: `${team.id}-${index}`,
    team: team.id,
    role: formation.role,
    number: formation.number,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    facing: team.attackRight ? 0 : Math.PI, // radians; 0 faces right
    stamina: STAMINA.max,
    sprinting: false,
    tackleTimer: 0,
    passCooldown: 0, // seconds before this player will choose to pass again
    hasBall: false,
    runTarget: null, // {x, y} an off-ball run is aiming at, or null
    speedBoost: 1,
  };
}

export function makeTeam(teamIndex) {
  const def = TEAMS[teamIndex];
  const players = FORMATION.map((slot, index) => makePlayer(def, slot, index));
  return { def, players };
}

/** Anchor of a formation slot in pitch coordinates for a team. */
export function anchorFor(team, slot) {
  const fx = team.def.attackRight ? slot.x : 1 - slot.x;
  return {
    x: FIELD.x + fx * FIELD.width,
    y: FIELD.y + slot.y * FIELD.height,
  };
}

/**
 * Line both teams up for a kickoff. `kickoffTeamId` ('home' or 'away') takes the
 * centre; the other side stands off in its own half.
 */
export function resetPositions(teams, kickoffTeamId) {
  for (const team of teams) {
    team.players.forEach((player, index) => {
      const anchor = anchorFor(team, FORMATION[index]);
      player.x = anchor.x;
      player.y = anchor.y;
      player.vx = 0;
      player.vy = 0;
      player.facing = team.def.attackRight ? 0 : Math.PI;
      player.hasBall = false;
      player.runTarget = null;
      player.tackleTimer = 0;
      player.stamina = STAMINA.max;
    });
  }
  const kickoff = teams.find((team) => team.def.id === kickoffTeamId);
  const forward = kickoff.players.find((player) => player.role === 'FW');
  const mid = kickoff.players.find((player) => player.role === 'MF');
  forward.x = FIELD.x + FIELD.width / 2 - 14;
  forward.y = FIELD.y + FIELD.height / 2;
  mid.x = FIELD.x + FIELD.width / 2 + 14;
  mid.y = FIELD.y + FIELD.height / 2 + 26;
}

/** The goalkeeper of a team. */
export function goalkeeper(team) {
  return team.players[0];
}

/** Outfield players of a team. */
export function outfield(team) {
  return team.players.slice(1);
}

/** Move a player toward a target point at a speed, with acceleration. */
export function steerToward(player, target, speed, dt) {
  const dx = target.x - player.x;
  const dy = target.y - player.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 2) {
    player.vx *= Math.max(0, 1 - 8 * dt);
    player.vy *= Math.max(0, 1 - 8 * dt);
    return;
  }
  const wantX = (dx / dist) * speed;
  const wantY = (dy / dist) * speed;
  player.vx += (wantX - player.vx) * Math.min(1, PLAYER.accel * dt / speed);
  player.vy += (wantY - player.vy) * Math.min(1, PLAYER.accel * dt / speed);
  player.facing = Math.atan2(player.vy, player.vx);
}

/** Integrate a player's velocity, keeping them inside the pitch. */
export function integratePlayer(player, dt) {
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  const margin = PLAYER_RADIUS;
  player.x = Math.min(FIELD.x + FIELD.width - margin, Math.max(FIELD.x + margin, player.x));
  player.y = Math.min(FIELD.y + FIELD.height - margin, Math.max(FIELD.y + margin, player.y));
}

/** Sprint costs stamina; walking restores it. Returns the speed multiplier. */
export function updateStamina(player, sprinting, dt) {
  player.sprinting = sprinting && player.stamina > STAMINA.exhaustedBelow;
  if (player.sprinting) {
    player.stamina = Math.max(0, player.stamina - STAMINA.sprintDrain * dt);
  } else {
    player.stamina = Math.min(STAMINA.max, player.stamina + STAMINA.regen * dt);
  }
  return player.sprinting ? PLAYER.sprintSpeed / PLAYER.walkSpeed : 1;
}
