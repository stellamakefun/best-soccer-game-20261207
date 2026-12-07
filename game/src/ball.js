// The ball: position, velocity and lift (z). A shot climbs and falls under
// gravity while its shadow stays on the grass, so a rising shot reads at speed.
// The ball bounces off the touchlines and the goal line outside the mouth;
// crossing the line inside the mouth is a goal, judged by main.js.
import { BALL, BALL_RADIUS, FIELD, GOAL } from './config.js';

export function makeBall() {
  return {
    x: FIELD.x + FIELD.width / 2,
    y: FIELD.y + FIELD.height / 2,
    vx: 0,
    vy: 0,
    z: 0, // height above the grass, in pixels
    vz: 0,
    owner: null, // the player dribbling it, or null when loose
    lastTouch: null, // team id of the last player to touch it
    airborne: false,
    trapGrace: 0, // seconds during which nobody may trap a fresh kick
  };
}

/** Centre spot, dead still, for a kickoff. */
export function resetBall(ball) {
  if (ball.owner) ball.owner.hasBall = false;
  ball.x = FIELD.x + FIELD.width / 2;
  ball.y = FIELD.y + FIELD.height / 2;
  ball.vx = 0;
  ball.vy = 0;
  ball.z = 0;
  ball.vz = 0;
  ball.owner = null;
  ball.lastTouch = null;
  ball.airborne = false;
}

/** Kick the ball in a direction: speed along the grass, optional lift. */
export function kick(ball, angle, speed, lift, teamId) {
  if (ball.owner) ball.owner.hasBall = false;
  ball.owner = null;
  // A freshly kicked ball cannot be trapped for a beat: a shot taken in a
  // crowd flies past the nearest boots instead of dying on them, and a pass
  // reaches its receiver instead of being cut off at the kicker's feet.
  ball.trapGrace = 0.15;
  ball.vx = Math.cos(angle) * speed;
  ball.vy = Math.sin(angle) * speed;
  ball.vz = lift;
  ball.z = Math.max(ball.z, 1);
  ball.lastTouch = teamId;
  ball.airborne = lift > 0;
}

/** Place the ball a dribble-gap ahead of its carrier. */
export function dribble(ball, carrier) {
  if (ball.owner && ball.owner !== carrier) ball.owner.hasBall = false;
  carrier.hasBall = true;
  ball.x = carrier.x + Math.cos(carrier.facing) * BALL.dribbleGap;
  ball.y = carrier.y + Math.sin(carrier.facing) * BALL.dribbleGap;
  ball.vx = carrier.vx;
  ball.vy = carrier.vy;
  ball.z = 0;
  ball.vz = 0;
  ball.owner = carrier;
  ball.lastTouch = carrier.team;
  ball.airborne = false;
}

/**
 * Step the ball. Returns 'goal-home' when it crossed the away goal line inside
 * the mouth (home scored), 'goal-away' for the other end, or null.
 */
export function stepBall(ball, dt) {
  if (ball.owner) return null;
  if (ball.trapGrace > 0) ball.trapGrace -= dt;

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;

  // Lift: rise, then fall back to the grass.
  if (ball.z > 0 || ball.vz > 0) {
    ball.z += ball.vz * dt;
    ball.vz -= BALL.gravity * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = 0;
      ball.airborne = false;
    }
  }

  // Ground friction, stronger while rolling than while flying.
  const drag = ball.z > 0 ? BALL.airDrag : BALL.friction;
  const slow = Math.max(0, 1 - drag * dt);
  ball.vx *= slow;
  ball.vy *= slow;
  if (Math.hypot(ball.vx, ball.vy) < 4) {
    ball.vx = 0;
    ball.vy = 0;
  }

  const goalTop = FIELD.y + (FIELD.height - GOAL.width) / 2;
  const goalBottom = goalTop + GOAL.width;
  // The goal fires once the ball's centre is well inside the net; the clamp
  // behind it only catches a ball that somehow slipped past the goal check,
  // so the goal threshold sits in front of the clamp threshold.
  const goalIn = GOAL.depth - BALL_RADIUS - 2;

  // Goal lines: inside the mouth the ball may cross (a goal); outside it the
  // line is a wall, and the net catches a ball that went in.
  if (ball.x - BALL_RADIUS < FIELD.x) {
    if (ball.y > goalTop && ball.y < goalBottom && ball.x < FIELD.x - goalIn) {
      return 'goal-away';
    }
    if (ball.x < FIELD.x - GOAL.depth + BALL_RADIUS && ball.y > goalTop && ball.y < goalBottom) {
      ball.x = FIELD.x - GOAL.depth + BALL_RADIUS;
      ball.vx = Math.abs(ball.vx) * 0.25;
    } else if (ball.y <= goalTop || ball.y >= goalBottom) {
      ball.x = FIELD.x + BALL_RADIUS;
      ball.vx = Math.abs(ball.vx) * 0.55;
    }
  }
  if (ball.x + BALL_RADIUS > FIELD.x + FIELD.width) {
    if (ball.y > goalTop && ball.y < goalBottom && ball.x > FIELD.x + FIELD.width + goalIn) {
      return 'goal-home';
    }
    if (ball.x > FIELD.x + FIELD.width + GOAL.depth - BALL_RADIUS && ball.y > goalTop && ball.y < goalBottom) {
      ball.x = FIELD.x + FIELD.width + GOAL.depth - BALL_RADIUS;
      ball.vx = -Math.abs(ball.vx) * 0.25;
    } else if (ball.y <= goalTop || ball.y >= goalBottom) {
      ball.x = FIELD.x + FIELD.width - BALL_RADIUS;
      ball.vx = -Math.abs(ball.vx) * 0.55;
    }
  }

  // Touchlines bounce, arcade style: the ball never leaves play.
  if (ball.y - BALL_RADIUS < FIELD.y) {
    ball.y = FIELD.y + BALL_RADIUS;
    ball.vy = Math.abs(ball.vy) * 0.55;
  }
  if (ball.y + BALL_RADIUS > FIELD.y + FIELD.height) {
    ball.y = FIELD.y + FIELD.height - BALL_RADIUS;
    ball.vy = -Math.abs(ball.vy) * 0.55;
  }
  return null;
}

/** Can this player trap a loose ball? Only when it is on the grass near them. */
export function canTrap(ball, player) {
  if (ball.owner || ball.z > 26) return false;
  return Math.hypot(ball.x - player.x, ball.y - player.y) < 30;
}
