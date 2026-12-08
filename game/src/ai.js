// Team intelligence: off-ball runs, pressing, goalkeeping and passing choices.
// The home side is the player's team; the away side is driven entirely by this
// file. The aim is a simple truth of football: shaping a move — a teammate
// running into space, a pass that finds them — beats chasing the ball.
import { BALL, FIELD, FORMATION, GOAL, PLAYER } from './config.js';
import { anchorFor, goalkeeper, integratePlayer, outfield, startSlide, steerToward } from './teams.js';

/** The goal a team attacks: its centre, in pitch coordinates. */
export function attackGoal(team) {
  const x = team.def.attackRight ? FIELD.x + FIELD.width : FIELD.x;
  return { x, y: FIELD.y + FIELD.height / 2 };
}

/** The goal a team defends. */
export function defendGoal(team) {
  const x = team.def.attackRight ? FIELD.x : FIELD.x + FIELD.width;
  return { x, y: FIELD.y + FIELD.height / 2 };
}

/** Distance from a point to the goal a team attacks. */
function distToGoal(team, x, y) {
  const goal = attackGoal(team);
  return Math.hypot(goal.x - x, goal.y - y);
}

/**
 * Pick the best pass target for `carrier`: the teammate most in the direction
 * the carrier faces (or toward `aim`, when given), weighted toward players
 * ahead of the ball and in space. Returns null when nobody is a good pass.
 */
export function choosePassTarget(team, carrier, aim, random) {
  const mates = team.players.filter((player) => player !== carrier && player.role !== 'GK');
  let best = null;
  let bestScore = -Infinity;
  for (const mate of mates) {
    const dx = mate.x - carrier.x;
    const dy = mate.y - carrier.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 40 || dist > 620) continue;
    // Direction: toward the aim point when one is given, else where the
    // carrier faces.
    const want = aim
      ? Math.atan2(aim.y - carrier.y, aim.x - carrier.x)
      : carrier.facing;
    const angle = Math.atan2(dy, dx);
    let diff = Math.abs(angle - want);
    if (diff > Math.PI) diff = 2 * Math.PI - diff;
    if (diff > 1.1) continue;
    // Ahead of the ball is worth more; a long ball is worth a little less.
    const forward = team.def.attackRight ? dx : -dx;
    const score = forward * 1.4 - dist * 0.45 - diff * 160 + (random ? random() * 24 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

/** Lead a moving target: where it will be when the pass arrives. */
export function leadPosition(player, seconds) {
  return { x: player.x + player.vx * seconds, y: player.y + player.vy * seconds };
}

/**
 * Pick the runner for a through ball: the furthest-forward teammate with
 * open grass ahead of them, so the pass lands in space they can run onto
 * rather than at their feet. Returns null when nobody is making that run.
 */
export function chooseThroughTarget(team, carrier, opponents, random) {
  const mates = team.players.filter((player) => player !== carrier && player.role !== 'GK');
  let best = null;
  let bestScore = -Infinity;
  for (const mate of mates) {
    const dx = mate.x - carrier.x;
    const dy = mate.y - carrier.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 60 || dist > 560) continue;
    // Ahead of the ball, and in space: the nearest opponent should be
    // further from the runner than the runner is from the carrier.
    const forward = team.def.attackRight ? dx : -dx;
    if (forward < 30) continue;
    let nearestOpp = Infinity;
    for (const opp of opponents) {
      nearestOpp = Math.min(nearestOpp, Math.hypot(opp.x - mate.x, opp.y - mate.y));
    }
    if (nearestOpp < 55) continue;
    const score = forward * 1.6 - dist * 0.3 + nearestOpp * 0.4 + (random ? random() * 20 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

/** Angle from a shooter to the far post of the goal they attack, with spread. */
export function shootAngle(team, from, random) {
  const goal = attackGoal(team);
  const dir = team.def.attackRight ? 1 : -1;
  // Aim at the far post: a shot across the keeper beats one straight at them.
  const farPostY = goal.y + (from.y < goal.y ? 1 : -1) * (GOAL.width / 2 - 12);
  const base = Math.atan2(farPostY - from.y, goal.x - from.x);
  const spread = (random ? random() - 0.5 : 0) * 0.12;
  return { angle: base + spread, dir };
}

/** A carrier shoots when close enough that the keeper cannot cover the angle. */
export function shouldShoot(team, carrier, random) {
  const dist = distToGoal(team, carrier.x, carrier.y);
  if (dist > 300) return false;
  // Closer is surer; a forward takes the shot sooner than a defender would.
  // The small per-step chance is a beat of composure: the carrier sizes the
  // shot up for a moment instead of blasting the instant they are in range,
  // which gives the keeper and the pressers a chance to react.
  const threshold = carrier.role === 'FW' ? 0.45 : carrier.role === 'MF' ? 0.3 : 0.18;
  return random() < (threshold + (300 - dist) / 900) * 0.1;
}

/** A carrier passes when a defender is closing in and a mate is open. */
export function shouldPass(team, carrier, opponents, random) {
  if (carrier.passCooldown > 0) return false;
  let nearest = Infinity;
  for (const opp of opponents) {
    nearest = Math.min(nearest, Math.hypot(opp.x - carrier.x, opp.y - carrier.y));
  }
  return nearest < 95 && random() < 0.55;
}

/**
 * Drive the home team's off-ball players: hold a shifted formation, and when
 * the home side has the ball, the furthest forward free mate makes a run
 * behind the defence.
 */
export function updateTeammates(world, dt) {
  const home = world.teams[0];
  const away = world.teams[1];
  const ball = world.ball;
  const shift = (ball.x - (FIELD.x + FIELD.width / 2)) / FIELD.width;
  const homeHasBall = ball.owner && ball.owner.team === 'home';

  home.players.forEach((player, index) => {
    if (player === world.controlled) return;
    if (player.hasBall) return;
    const anchor = anchorFor(home, FORMATION[index]);
    let target = {
      x: anchor.x + shift * 130,
      y: anchor.y + (ball.y - (FIELD.y + FIELD.height / 2)) * 0.25,
    };
    if (player.role === 'GK') {
      target = goalkeeperTarget(home, ball);
    } else if (homeHasBall) {
      // The furthest forward free mate runs into the space ahead.
      const carrier = ball.owner;
      const ahead = home.players
        .filter((mate) => mate.role !== 'GK' && mate !== carrier && !mate.hasBall)
        .sort((a, b) => (home.def.attackRight ? b.x - a.x : a.x - b.x))[0];
      if (player === ahead && !player.runTarget) {
        const goal = attackGoal(home);
        player.runTarget = {
          x: goal.x + (home.def.attackRight ? -170 : 170),
          y: FIELD.y + FIELD.height * (0.2 + 0.6 * world.random()),
        };
      }
      if (player.runTarget) {
        target = player.runTarget;
        if (Math.hypot(target.x - player.x, target.y - player.y) < 26) player.runTarget = null;
      }
      // Receivers of a pass run to meet it; everyone else keeps shape.
      if (world.passTarget === player) {
        target = leadPosition(player, 0.1);
      }
    } else if (ball.owner && ball.owner.team === 'away') {
      // Out of possession: the nearest two press, the rest drop into shape.
      const dist = Math.hypot(ball.x - player.x, ball.y - player.y);
      const pressers = home.players
        .filter((mate) => mate.role !== 'GK')
        .sort((a, b) => Math.hypot(ball.x - a.x, ball.y - a.y) - Math.hypot(ball.x - b.x, ball.y - b.y))
        .slice(0, 2);
      if (pressers.includes(player)) target = { x: ball.x, y: ball.y };
      else if (dist < 140) target = { x: ball.x, y: ball.y };
    }
    const speed = player.role === 'GK' ? PLAYER.walkSpeed * 0.85 : PLAYER.walkSpeed;
    steerToward(player, target, speed, dt);
    integratePlayer(player, dt);
  });
  void away;
}

/** Where a goalkeeper stands: on the line between the ball and their goal. */
export function goalkeeperTarget(team, ball) {
  const goal = defendGoal(team);
  const t = 0.12;
  return {
    x: goal.x + (ball.x - goal.x) * t,
    y: goal.y + (ball.y - goal.y) * t,
  };
}

/**
 * Drive the away team. With the ball they dribble upfield, pass when pressed
 * and shoot in range; without it they press the carrier and the keeper tracks
 * the ball. Returns an event string when the away side does something the
 * match loop must act on ('pass', 'shoot', or null).
 */
export function updateOpponents(world, dt) {
  const away = world.teams[1];
  const home = world.teams[0];
  const ball = world.ball;
  const awayHasBall = ball.owner && ball.owner.team === 'away';
  let event = null;

  away.players.forEach((player, index) => {
    if (player.role === 'GK') {
      steerToward(player, goalkeeperTarget(away, ball), PLAYER.walkSpeed * 0.85, dt);
      integratePlayer(player, dt);
      return;
    }
    if (awayHasBall && player.hasBall) {
      // Dribble toward the goal the away side attacks.
      const goal = attackGoal(away);
      const dist = distToGoal(away, player.x, player.y);
      if (shouldShoot(away, player, world.random)) {
        event = 'shoot';
        return;
      }
      if (shouldPass(away, player, home.players, world.random)) {
        event = 'pass';
        return;
      }
      // Near the byline and wide: cut it back across the face of goal
      // instead of running it into the corner.
      const goalLineX = away.def.attackRight ? FIELD.x + FIELD.width : FIELD.x;
      const nearByline = away.def.attackRight
        ? player.x > goalLineX - 190
        : player.x < goalLineX + 190;
      const wide = Math.abs(player.y - (FIELD.y + FIELD.height / 2)) > 130;
      if (nearByline && wide && world.random() < 0.06) {
        event = 'cross';
        return;
      }
      const target = { x: goal.x, y: player.y + (goal.y - player.y) * 0.3 };
      steerToward(player, target, PLAYER.dribbleSpeed * 0.95, dt);
      integratePlayer(player, dt);
      void dist;
      return;
    }
    if (awayHasBall) {
      // Support the carrier: push up, keep width.
      const anchor = anchorFor(away, FORMATION[index]);
      const target = {
        x: anchor.x + (away.def.attackRight ? 60 : -60),
        y: anchor.y + (ball.y - (FIELD.y + FIELD.height / 2)) * 0.3,
      };
      steerToward(player, target, PLAYER.walkSpeed, dt);
      integratePlayer(player, dt);
      return;
    }
    // No one has the ball, or the home side has it: press the carrier.
    const carrier = ball.owner;
    const dist = Math.hypot(ball.x - player.x, ball.y - player.y);
    const pressers = away.players
      .filter((mate) => mate.role !== 'GK')
      .sort((a, b) => Math.hypot(ball.x - a.x, ball.y - a.y) - Math.hypot(ball.x - b.x, ball.y - b.y))
      .slice(0, 2);
    if (carrier && pressers.includes(player)) {
      // Close enough and fresh: lunge in with a slide tackle.
      if (dist < 48 && player.slideCooldown <= 0 && world.random() < 0.03) {
        player.facing = Math.atan2(ball.y - player.y, ball.x - player.x);
        startSlide(player);
      }
      steerToward(player, { x: ball.x, y: ball.y }, PLAYER.sprintSpeed * 0.92, dt);
    } else if (!carrier && dist < 120) {
      steerToward(player, { x: ball.x, y: ball.y }, PLAYER.walkSpeed, dt);
    } else {
      const anchor = anchorFor(away, FORMATION[index]);
      steerToward(player, {
        x: anchor.x + (ball.x - (FIELD.x + FIELD.width / 2)) * 0.12,
        y: anchor.y,
      }, PLAYER.walkSpeed, dt);
    }
    integratePlayer(player, dt);
  });
  return event;
}

/** A defender close to the carrier may win the ball; returns the thief or null. */
export function tryTackle(world, carrier, dt) {
  const carrierTeam = world.teams.find((team) => team.def.id === carrier.team);
  const otherTeam = world.teams.find((team) => team !== carrierTeam);
  for (const opp of otherTeam.players) {
    if (opp.role === 'GK') continue;
    opp.tackleTimer = Math.max(0, opp.tackleTimer - dt);
    if (opp.tackleTimer > 0) continue;
    const dist = Math.hypot(opp.x - carrier.x, opp.y - carrier.y);
    if (dist < PLAYER.tackleRadius) {
      opp.tackleTimer = PLAYER.tackleCooldown;
      if (world.random() < PLAYER.stealChance) return opp;
    }
  }
  return null;
}

// ---- Autopilot: steers the home side for the screenshot scenes ----

/**
 * An input-like object for the world step, driving the controlled home player
 * the way a decent player would: chase a loose ball, dribble upfield, pass
 * when pressed, thread a through ball when a runner breaks free, charge a
 * shot in range, and slide in when defending.
 */
export function autopilotInput(world) {
  const ball = world.ball;
  const controlled = world.controlled;
  const away = world.teams[1];
  const input = { x: 0, y: 0, sprint: false, pass: false, shootHold: false, shootRelease: false, through: false, slide: false };
  if (!controlled) return input;

  if (ball.owner === controlled) {
    // Charge the shot, then let it fly once it is mostly wound up.
    if (shouldShoot(world.teams[0], controlled, world.random) || (controlled.charge || 0) > 0) {
      if ((controlled.charge || 0) < 0.65) {
        input.shootHold = true;
        return input;
      }
      input.shootRelease = true;
      return input;
    }
    if (shouldPass(world.teams[0], controlled, away.players, world.random)) {
      input.pass = true;
      return input;
    }
    // A through ball when a runner has broken free.
    const target = chooseThroughTarget(world.teams[0], controlled, away.players, world.random);
    if (target && world.random() < 0.5) {
      input.through = true;
      return input;
    }
    const goal = attackGoal(world.teams[0]);
    const dx = goal.x - controlled.x;
    const dy = goal.y - controlled.y;
    const dist = Math.hypot(dx, dy) || 1;
    input.x = dx / dist;
    input.y = dy / dist;
    input.sprint = world.random() < 0.3;
    return input;
  }

  // Chase the ball when it is loose or the away side has it; slide in when
  // right on the carrier.
  const dx = ball.x - controlled.x;
  const dy = ball.y - controlled.y;
  const dist = Math.hypot(dx, dy) || 1;
  input.x = dx / dist;
  input.y = dy / dist;
  input.sprint = dist > 200;
  if (ball.owner && ball.owner.team === 'away' && dist < 48
    && controlled.slideCooldown <= 0 && world.random() < 0.3) {
    input.slide = true;
  }
  return input;
}
